// Audio/video stream resolution and the short-lived stream URL cache.

import { getActiveChannel, getInnertube, onInnertubeReset } from './innertube';
import { mediaProxyUrl } from './mediaProxy';
import { CherryError, isRegionRestricted } from '$lib/core/errors';
import type { AuthSession, StreamInfo } from '$lib/core/models';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyNode = any;

/** Pick the best audio-only stream and resolve its final URL.
 *  Prefers the (possibly logged-in) WEB client for best/Premium quality.
 *  Reality check (probed live): YouTube currently withholds direct URLs from
 *  audio-only formats unless the request carries a PO token — even authed.
 *  Progressive (muxed) formats still carry URLs, so they are the fallback:
 *  audio-only first, then known audio-bearing progressive itags. */
const PROGRESSIVE_WITH_AUDIO = new Set([17, 18, 22, 36, 43]);

interface AudioStreamResult {
  track: { durationSeconds?: number };
  stream: StreamInfo;
  /** Player client that produced the URL ('' = default WEB), so a refresh after
   *  the CDN rejects it can try the other clients first. */
  client?: string;
}

/**
 * Longest wait for one player client's /player response. A client that hangs
 * must not use up the player's whole stream deadline: the other clients would
 * never be tried and the retry would start with the same hung client.
 */
export const CLIENT_ATTEMPT_MS = 7000;

function attemptDeadline<T>(request: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    request,
    new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('The player client did not answer in time.')), CLIENT_ATTEMPT_MS);
    }),
  ]).finally(() => clearTimeout(timer));
}

/**
 * YouTube now caps some adaptive URLs it hands out without a proof-of-origin
 * token: the first ~1 MB is served, any range reaching past it is answered 403.
 * The media element asks for `bytes=0-`, so such a URL fails at once and
 * Chromium reports "no supported source"; under DASH the stream stops after the
 * first segments. Probed 2026-12-08: YTMUSIC was capped on two of the three
 * songs tried; ANDROID_VR was capped on both songs it was tried on and
 * refused its progressive itag 18 outright. Files no larger than this are
 * served whole either way and need no tail check.
 */
export const CAPPED_STREAM_BYTES = 1_000_000;
const TAIL_PROBE_MS = 4000;

/**
 * Whether the CDN refuses a URL, through the media proxy (the path the media
 * element takes). `whole` sends the media element's own first request,
 * `bytes=0-`, and reads only the headers. It covers a URL refused outright, a
 * capped one (ranges past ~1 MB are refused, an open-ended one too), and a URL
 * of unknown length. The bounded checks that passed before still let such URLs
 * fail on first play. `tail` asks for the last KB, for DASH files that are
 * read in segments. Any 4xx counts as refused. A network error, a timeout or a
 * proxy 5xx is inconclusive and keeps the URL, as before this check existed.
 */
async function refusesFullFile(url: string, contentLength: unknown, mode: 'whole' | 'tail'): Promise<boolean> {
  const length = Number(contentLength);
  let range: string;
  if (mode === 'whole') range = 'bytes=0-';
  else if (Number.isFinite(length) && length > CAPPED_STREAM_BYTES) range = `bytes=${length - 1024}-${length - 1}`;
  else return false;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TAIL_PROBE_MS);
  try {
    const response = await fetch(mediaProxyUrl(new URL(url)).href, {
      headers: { Range: range },
      signal: controller.signal,
    });
    // Headers are enough; cancelling stops the relay downloading the file.
    void response.body?.cancel().catch(() => {});
    return response.status >= 400 && response.status < 500;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Recently resolved streams, so replaying a track and — more importantly —
 * skipping to a prefetched one is instant. URLs are valid for hours; the TTL is
 * a conservative memory bound, not an expiry check.
 */
const STREAM_TTL_MS = 20 * 60_000;
const STREAM_CACHE_MAX = 24;
const STREAMS = new Map<string, { result: AudioStreamResult; expires: number }>();
const STREAM_REQUESTS = new Map<string, Promise<AudioStreamResult>>();
let streamGeneration = 0;

function rememberStream(videoId: string, result: AudioStreamResult): void {
  STREAMS.set(videoId, { result, expires: Date.now() + STREAM_TTL_MS });
  while (STREAMS.size > STREAM_CACHE_MAX) {
    const oldest = STREAMS.keys().next().value;
    if (oldest === undefined) break;
    STREAMS.delete(oldest);
  }
}

/** Forget resolved streams (sign-out: the URLs were minted for that session). */
export function clearStreamCache(): void {
  STREAMS.clear();
  STREAM_REQUESTS.clear();
  streamGeneration++;
  preferredPlayerClient = undefined;
  preferredVideoClient = undefined;
}
onInnertubeReset(clearStreamCache);

/**
 * Which player client worked last. Trying the known-good one first avoids a
 * wasted round trip per track on accounts where WEB is bot-walled (the default
 * attempt order is WEB, YTMUSIC, TV, ANDROID).
 */
let preferredPlayerClient: string | undefined;
let preferredVideoClient: string | undefined;

/**
 * Caching wrapper around stream resolution (also the entry point used by the
 * player's next-track prefetch). `refresh` bypasses the cache for the one retry
 * after a URL is rejected.
 */
export async function getAudioStream(
  videoId: string,
  session?: AuthSession | null,
  options: { refresh?: boolean; video?: boolean } = {},
): Promise<AudioStreamResult> {
  const key = JSON.stringify([session?.cookie ?? '', getActiveChannel(), videoId, options.video === true]);
  // The client whose URL was just rejected. Re-resolving with the same client
  // first (it is also the remembered preference) returned the same kind of URL,
  // so a refresh failed the same way and the track never started.
  let rejected: string | undefined;
  if (options.refresh) {
    rejected = STREAMS.get(key)?.result.client;
    STREAMS.delete(key);
  } else {
    const hit = STREAMS.get(key);
    if (hit && hit.expires > Date.now()) return hit.result;
    const pending = STREAM_REQUESTS.get(key);
    if (pending) return pending;
  }
  const generation = streamGeneration;
  const request = resolveAudioStream(videoId, session, options.video === true, rejected);
  STREAM_REQUESTS.set(key, request);
  try {
    const result = await request;
    if (generation === streamGeneration && STREAM_REQUESTS.get(key) === request) rememberStream(key, result);
    return result;
  } finally {
    if (STREAM_REQUESTS.get(key) === request) STREAM_REQUESTS.delete(key);
  }
}

/**
 * Warm the stream for a track we expect to play next. Best-effort: any failure
 * is swallowed (the real load will report it if it matters).
 */
export async function prefetchAudioStream(
  videoId: string,
  session?: AuthSession | null,
  options: { video?: boolean } = {},
): Promise<void> {
  await getAudioStream(videoId, session, options).catch(() => undefined);
}

async function resolveAudioStream(
  videoId: string,
  session?: AuthSession | null,
  video = false,
  rejected?: string,
): Promise<AudioStreamResult> {
  // Playback is the one place the player JS is genuinely required, so this is
  // the only call that opts into fetching it.
  const client = await getInnertube(session, { retrievePlayer: true });
  let lastError: unknown;
  // `undefined` = default WEB client (authed when logged in). YTMUSIC is the
  // music.youtube.com client itself — best odds of audio URLs when authed.
  // WEB can advertise HD formats without file URLs (SABR-only). VR still
  // exposes ordinary adaptive files, but since 2026-12 they came back capped
  // (see CAPPED_STREAM_BYTES) on every video probed, while YTMUSIC served HD
  // whole on some, so YTMUSIC leads and VR follows. Don't let a working 360p
  // file end the HD search. Audio keeps its existing client order.
  const base: (string | undefined)[] = video ? ['YTMUSIC', 'ANDROID_VR', undefined, 'TV', 'ANDROID'] : [undefined, 'YTMUSIC', 'TV', 'ANDROID'];
  const avoid = rejected === undefined ? null : rejected || undefined;
  if (avoid !== null) {
    // Stop leading every later track with the client whose URL just failed.
    if (video && preferredVideoClient === avoid) preferredVideoClient = undefined;
    if (!video && preferredPlayerClient === avoid) preferredPlayerClient = undefined;
  }
  const preferred = video ? preferredVideoClient : preferredPlayerClient;
  const ordered: (string | undefined)[] = preferred
    ? [preferred, ...base.filter((c) => c !== preferred)]
    : base;
  // Still tried last: the rejection may have been a one-off.
  const attempts = avoid === null ? ordered : [...ordered.filter((c) => c !== avoid), avoid];
  let videoFallback: { result: AudioStreamResult; height: number; client?: string } | undefined;
  let pendingManifest: string | undefined;
  // A client answered with URLs, but only capped ones (see CAPPED_STREAM_BYTES).
  let capped = false;
  for (const playerClient of attempts) {
    let info: AnyNode;
    try {
      // getBasicInfo, not getInfo: getInfo also awaits a WEB /next (watch page)
      // request that nothing here reads. It doubled the wait per client, and a
      // failed /next threw away a playable /player response for every client.
      info = await attemptDeadline(playerClient
        ? client.getBasicInfo(videoId, { client: playerClient })
        : client.getBasicInfo(videoId));
    } catch (e) {
      if (isRegionRestricted(e)) throw new CherryError('region-restricted', 'This song is not available in your region.', e);
      lastError = e;
      continue;
    }
    if (info.playability_status?.status !== 'OK' || !info.streaming_data) {
      if (isRegionRestricted(info.playability_status)) throw new CherryError('region-restricted', 'This song is not available in your region.', info.playability_status);
      continue;
    }
    // Live stations often expose a manifest rather than a progressive file.
    if (info.basic_info?.is_live && info.streaming_data.hls_manifest_url) {
      return { track: {}, stream: { url: info.streaming_data.hls_manifest_url, mimeType: 'application/vnd.apple.mpegurl', isLive: true }, client: playerClient ?? '' };
    }
    const usable = (f: AnyNode) => f?.url || f?.signature_cipher || f?.cipher;
    const pool: AnyNode[] = [
      ...(info.streaming_data.adaptive_formats ?? []),
      ...(info.streaming_data.formats ?? []),
    ].filter(usable);
    const byBitrate = (a: AnyNode, b: AnyNode) => (b?.bitrate ?? 0) - (a?.bitrate ?? 0);
    // Prefer direct progressive URLs. YouTube frequently returns signed
    // adaptive audio URLs that decipher correctly but are rejected when the
    // HTMLAudioElement requests them. Progressive itag 18 is less fancy but
    // used as the fallback when adaptive audio requests are rejected.
    const progressive = pool
      .filter((f) => PROGRESSIVE_WITH_AUDIO.has(Number(f?.itag)))
      .sort(video ? (a, b) => (b.height ?? 0) - (a.height ?? 0) || byBitrate(a, b) : byBitrate);
    // All adaptive URLs of one /player response carry the same limit, so one
    // tail check (the largest file, the one most likely past the cap) stands
    // for the whole manifest. A capped manifest would play its first seconds
    // and then stall, so skip it and let the progressive file or another
    // client take over.
    const adaptiveCapped = async (formats: AnyNode[]): Promise<boolean> => {
      const largest = [...formats].sort((a, b) => Number(b.content_length ?? 0) - Number(a.content_length ?? 0))[0];
      if (!largest || Number(largest.content_length ?? 0) <= CAPPED_STREAM_BYTES) return false;
      let url = '';
      try { url = String((await largest.decipher(client.session.player)) ?? ''); } catch { url = ''; }
      if (!url) return false;
      if (!(await refusesFullFile(url, largest.content_length, 'tail'))) return false;
      capped = true;
      return true;
    };
    let dashManifest: string | undefined;
    if (video && typeof MediaSource !== 'undefined') {
      // YouTube's HD formats separate audio and video. Keep them on one MSE
      // clock, limiting resolution to 1080p and excluding unsupported codecs.
      const supported = (f: AnyNode) => usable(f) && !!f.init_range && !!f.index_range
        && !!f.mime_type && MediaSource.isTypeSupported(f.mime_type)
        && (!f.has_video || (f.height > 0 && f.height <= 1080)) && !f.has_text;
      const adaptive = (info.streaming_data.adaptive_formats ?? []).filter(supported);
      if (adaptive.some((f: AnyNode) => f.has_video && f.height > (progressive[0]?.height ?? 0))
        && adaptive.some((f: AnyNode) => f.has_audio)
        && !(await adaptiveCapped(adaptive))) {
        try {
          dashManifest = await info.toDash({ format_filter: (f: AnyNode) => !supported(f), url_transformer: mediaProxyUrl });
          pendingManifest = dashManifest;
        } catch {
          console.warn('[cherry] HD manifest generation failed; trying another player client.');
        }
      }
    }
    if (dashManifest && videoFallback) {
      preferredVideoClient = playerClient;
      return { ...videoFallback.result, stream: { ...videoFallback.result.stream, dashManifest } };
    }
    const audio = pool.filter((f) => /audio/i.test(f?.mime_type ?? '')).sort(byBitrate);
    const ranked = video ? progressive : [...progressive, ...audio];
    if (!ranked.length && info.streaming_data.hls_manifest_url) return { track: {}, stream: { url: info.streaming_data.hls_manifest_url, mimeType: 'application/vnd.apple.mpegurl', isLive: true }, client: playerClient ?? '' };
    for (const format of ranked.slice(0, 12)) {
      // ALWAYS run decipher, even when a plain `url` exists.
      //
      // Measured against a real library (12/12 tracks): using `format.url`
      // verbatim failed with HTTP 403 for every URL that carried YouTube's
      // `n` throttling parameter, while the deciphered URL returned 206. The
      // `n` transform happens inside decipher, so the "direct url" shortcut
      // was silently breaking a sizable share of tracks.
      let url = '';
      try {
        url = String((await format.decipher(client.session.player)) ?? '');
      } catch {
        url = '';
      }
      if (!url && format.url) url = String(format.url);
      if (!url) continue;
      // Check every candidate before keeping it. Audio-only URLs may be capped
      // past ~1 MB, and a progressive itag 18 can be refused from the first
      // byte (seen on ANDROID_VR). An unchecked refused file reached the media
      // element as "no supported source", and the retries usually got another
      // refused URL. The check is the media element's own first request
      // (headers only), so it costs one request per song.
      const progressiveFile = PROGRESSIVE_WITH_AUDIO.has(Number(format.itag));
      if (await refusesFullFile(url, format.content_length, 'whole')) {
        capped = true;
        // All adaptive URLs of one /player response carry the same limit, so
        // move on to the next client rather than checking each of them.
        if (!video && !progressiveFile) break;
        continue;
      }
      // Remember the client that produced a usable stream.
      const result: AudioStreamResult = {
        client: playerClient ?? '',
        track: { durationSeconds: info.basic_info?.duration },
        stream: {
          url,
          mimeType: String(format.mime_type ?? 'audio/mp4'),
          bitrate: format.bitrate,
          ...(pendingManifest ? { dashManifest: pendingManifest } : {}),
        },
      };
      if (!video) { preferredPlayerClient = playerClient; return result; }
      if (pendingManifest) { preferredVideoClient = playerClient; return result; }
      if (!videoFallback || (format.height ?? 0) > videoFallback.height) {
        videoFallback = { result, height: format.height ?? 0, client: playerClient };
      }
      break;
    }
  }
  if (videoFallback) {
    console.warn('[cherry] No usable HD stream was returned; using progressive video.');
    preferredVideoClient = videoFallback.client;
    return videoFallback.result;
  }
  if (capped) {
    throw new CherryError(
      'stream-unavailable',
      'YouTube only allowed the first part of this track: its full audio needs a token Cherry cannot create. Try again later.',
      lastError,
    );
  }
  throw new CherryError(
    'stream-unavailable',
    session?.cookie
      ? 'This track is unavailable (region / age restriction?).'
      : 'Playback needs a login right now — sign in with your Premium account.',
    lastError,
  );
}
