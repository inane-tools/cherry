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
  if (options.refresh) {
    STREAMS.delete(key);
  } else {
    const hit = STREAMS.get(key);
    if (hit && hit.expires > Date.now()) return hit.result;
    const pending = STREAM_REQUESTS.get(key);
    if (pending) return pending;
  }
  const generation = streamGeneration;
  const request = resolveAudioStream(videoId, session, options.video === true);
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
): Promise<AudioStreamResult> {
  // Playback is the one place the player JS is genuinely required, so this is
  // the only call that opts into fetching it.
  const client = await getInnertube(session, { retrievePlayer: true });
  let lastError: unknown;
  // `undefined` = default WEB client (authed when logged in). YTMUSIC is the
  // music.youtube.com client itself — best odds of audio URLs when authed.
  // WEB can advertise HD formats without file URLs (SABR-only). VR still
  // exposes ordinary adaptive files; don't let a working 360p WEB file end
  // the HD search. Audio keeps its existing client order.
  const base: (string | undefined)[] = video ? ['ANDROID_VR', undefined, 'YTMUSIC', 'TV', 'ANDROID'] : [undefined, 'YTMUSIC', 'TV', 'ANDROID'];
  const preferred = video ? preferredVideoClient : preferredPlayerClient;
  const attempts: (string | undefined)[] = preferred
    ? [preferred, ...base.filter((c) => c !== preferred)]
    : base;
  let videoFallback: { result: AudioStreamResult; height: number; client?: string } | undefined;
  let pendingManifest: string | undefined;
  for (const playerClient of attempts) {
    let info: AnyNode;
    try {
      info = playerClient
        ? await client.getInfo(videoId, { client: playerClient })
        : await client.getInfo(videoId);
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
      return { track: {}, stream: { url: info.streaming_data.hls_manifest_url, mimeType: 'application/vnd.apple.mpegurl', isLive: true } };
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
    let dashManifest: string | undefined;
    if (video && typeof MediaSource !== 'undefined') {
      // YouTube's HD formats separate audio and video. Keep them on one MSE
      // clock, limiting resolution to 1080p and excluding unsupported codecs.
      const supported = (f: AnyNode) => usable(f) && !!f.init_range && !!f.index_range
        && !!f.mime_type && MediaSource.isTypeSupported(f.mime_type)
        && (!f.has_video || (f.height > 0 && f.height <= 1080)) && !f.has_text;
      const adaptive = (info.streaming_data.adaptive_formats ?? []).filter(supported);
      if (adaptive.some((f: AnyNode) => f.has_video && f.height > (progressive[0]?.height ?? 0))
        && adaptive.some((f: AnyNode) => f.has_audio)) {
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
    if (!ranked.length && info.streaming_data.hls_manifest_url) return { track: {}, stream: { url: info.streaming_data.hls_manifest_url, mimeType: 'application/vnd.apple.mpegurl', isLive: true } };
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
      // Remember the client that produced a usable stream.
      const result: AudioStreamResult = {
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
  throw new CherryError(
    'stream-unavailable',
    session?.cookie
      ? 'This track is unavailable (region / age restriction?).'
      : 'Playback needs a login right now — sign in with your Premium account.',
    lastError,
  );
}
