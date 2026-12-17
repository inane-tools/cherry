// Single-track lookups: metadata, album, credits, playlist meta, lyrics,
// radio and the music-video counterpart.

import { TTL, deepFind, getActiveChannel, getInnertube, onInnertubeReset, sessionKey } from './innertube';
import { scanPageHeader } from './rawHome';
import { findPlaybackNode, lyricsBrowseId, musicVideoCounterpart, panelTrack, parseLyrics, parseRadio } from './rawPlayback';
import { videoTimings, type VideoTiming } from './videoTiming';
import type { AuthSession, Lyrics, RadioEndpoint, Thumbnail, Track } from '$lib/core/models';
import { cached } from '$lib/infra/storage/cache';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyNode = any;

/**
 * Minimal track metadata for a bare video id (used when a song link is pasted
 * into the search box, where there is no row to map from).
 */
export async function getTrack(
  videoId: string,
  session?: AuthSession | null,
): Promise<Track | null> {
  return cached(
    `track:${getActiveChannel()}:${videoId}`,
    TTL.playlist,
    async () => {
      const client = await getInnertube(session, { retrievePlayer: false });
      try {
        const info: AnyNode = await client.getInfo(videoId);
        const basic: AnyNode = info?.basic_info ?? {};
        const title = basic.title;
        if (!title) return null;
        const thumbnails = (basic.thumbnail ?? [])
          .map((t: AnyNode) => ({ url: String(t?.url ?? ''), width: t?.width, height: t?.height }))
          .filter((t: Thumbnail) => t.url.length > 0);
        return {
          videoId,
          title: String(title),
          artists: basic.author ? [{ name: String(basic.author) }] : [],
          durationSeconds: typeof basic.duration === 'number' ? basic.duration : undefined,
          thumbnails,
        };
      } catch {
        return null;
      }
    },
    { shouldCache: (value) => value !== null },
  );
}

/** Resolve the exact song's album only when navigation needs missing metadata. */
export async function getTrackAlbum(videoId: string, session?: AuthSession | null): Promise<Track['album']> {
  return cached(`track-album:${getActiveChannel()}:${videoId}`, TTL.playlist, async () => {
    const client = await getInnertube(session, { retrievePlayer: false });
    const response = await client.actions.execute('next', { videoId, client: 'YTMUSIC', isAudioOnly: true });
    const node = findPlaybackNode(response?.data ?? response, n => n.playlistPanelVideoRenderer?.videoId === videoId);
    return panelTrack(node?.playlistPanelVideoRenderer)?.album;
  }, { shouldCache: value => !!value?.browseId });
}

/** One credits group, e.g. `{ title: 'Written by', entries: ['…'] }`. */
export interface CreditSection {
  title: string;
  entries: string[];
}

function textFromRuns(node: AnyNode, separateNames = false): string {
  if (!node) return '';
  const format = (text: string): string => {
    if (!separateNames) return text;
    // Credits use newline runs between contributors. HTML collapses those
    // into spaces, so turn the provider's boundaries into visible separators.
    return text.split(/\r\n?|\n|\u2028|\u2029/).map(part => part.trim()).filter(Boolean)
      .reduce((joined, part) => joined ? joined + (/[,;]$/.test(joined) ? ' ' : ', ') + part : part, '');
  };
  if (typeof node === 'string') return format(node);
  if (typeof node.simpleText === 'string') return format(node.simpleText);
  if (Array.isArray(node.runs)) {
    return format(node.runs.reduce((text: string, run: AnyNode) => {
      const part = String(run?.text ?? '');
      // Some credits list adjacent names without supplying separator runs.
      // Preserve explicit whitespace/punctuation and formatted text fragments.
      const comma = separateNames && /[\p{L}\p{N})]$/u.test(text) && /^[\p{L}\p{N}(]/u.test(part);
      const space = separateNames && /[,;]$/.test(text) && /^[\p{L}\p{N}(]/u.test(part);
      return text + (comma ? ', ' : space ? ' ' : '') + part;
    }, '').trim());
  }
  return '';
}

/**
 * Find a server-issued `MPTC…` credits browse id anywhere in a response. It is
 * not derivable from the video id and its exact location varies (menu items,
 * service/navigation endpoints), so match on the value rather than a fixed key.
 */
function findMptc(node: AnyNode, depth = 0): string | null {
  if (node == null || depth > 16) return null;
  if (typeof node === 'string') return node.startsWith('MPTC') ? node : null;
  if (typeof node !== 'object') return null;
  if (Array.isArray(node)) {
    for (const item of node) {
      const found = findMptc(item, depth + 1);
      if (found) return found;
    }
    return null;
  }
  for (const value of Object.values(node)) {
    const found = findMptc(value, depth + 1);
    if (found) return found;
  }
  return null;
}

function parseCreditSections(raw: AnyNode): CreditSection[] | null {
  const dialog = deepFind(raw, 'dismissableDialogRenderer');
  if (!dialog) return null;
  const sections: CreditSection[] = [];
  const visit = (node: AnyNode): void => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      node.forEach(visit);
      return;
    }
    const section = node.dismissableDialogContentSectionRenderer;
    if (section) {
      const title = textFromRuns(section.header) || textFromRuns(section.title) || 'Credits';
      const entries: string[] = [];
      const collect = (n: AnyNode): void => {
        if (!n || typeof n !== 'object') return;
        if (Array.isArray(n)) {
          n.forEach(collect);
          return;
        }
        const text = textFromRuns(n.subtitle, true);
        if (text) entries.push(text);
        for (const [k, v] of Object.entries(n)) if (k !== 'subtitle') collect(v);
      };
      collect(section.contents ?? section);
      const unique = [...new Set(entries)].filter(Boolean);
      if (unique.length > 0 || title !== 'Credits') sections.push({ title, entries: unique });
      return;
    }
    for (const value of Object.values(node)) visit(value);
  };
  visit(dialog);
  return sections.length > 0 ? sections : null;
}

/**
 * Song credits (writers, producers, performers, …).
 *
 * Only some songs have credits, and their browse id is server-issued rather
 * than derivable from the video id. Prefer the id captured from the track's row
 * menu; otherwise scan the watch response for it. Returns `null` when the song
 * has no credits.
 */
export async function getSongCredits(
  videoId: string,
  creditsBrowseId?: string,
  session?: AuthSession | null,
): Promise<CreditSection[] | null> {
  const client = await getInnertube(session, { retrievePlayer: false });
  let browseId: string | null = creditsBrowseId ?? null;
  if (!browseId) {
    try {
      const next: AnyNode = await client.actions.execute('next', {
        videoId,
        isAudioOnly: true,
        enablePersistentPlaylistPanel: false,
      });
      browseId = findMptc(next?.data ?? next);
    } catch {
      return null;
    }
  }
  if (!browseId) return null;
  try {
    const response: AnyNode = await client.actions.execute('/browse', {
      browseId,
      client: 'YTMUSIC',
    });
    return parseCreditSections(response?.data ?? response);
  } catch {
    return null;
  }
}

export interface PlaylistMeta {
  canEdit?: boolean;
  title?: string;
  author?: string;
  authorAvatar?: string;
  authorTarget?: { browseId: string; params?: string; pageType?: string };
  description?: string;
  thumbnails?: Thumbnail[];
}

/**
 * Current title/description of a playlist, for the edit dialog.
 *
 * The list row does not carry the description, and `setDescription('')` would
 * erase it, so the editor reads the live value before offering to change it.
 * Returns `null` on failure so the caller can avoid writing a description it
 * never managed to read.
 */
export async function getPlaylistMeta(
  browseId: string,
  session?: AuthSession | null,
): Promise<PlaylistMeta | null> {
  // Cached (and persisted). Opening a playlist used to refetch the header every
  // time just to show its description/art, so the description always lagged
  // behind the (already-streamed) track list; now a re-open shows it instantly.
  return cached(
    `meta:${getActiveChannel()}:${browseId}:creator-v5:${sessionKey(session)}`,
    TTL.playlist,
    async () => {
      try {
        const client = await getInnertube(session, { retrievePlayer: false });
        const response: AnyNode = await client.actions.execute('/browse', {
          browseId,
          client: 'YTMUSIC',
        });
        const header = scanPageHeader(response?.data);
        if (!header) return null;
        return {
          canEdit: header.canEdit,
          title: header.title,
          author: header.author,
          authorAvatar: header.authorAvatar,
          authorTarget: header.authorTarget,
          description: header.description,
          thumbnails: header.thumbnails,
        };
      } catch {
        return null;
      }
    },
    { shouldCache: (value) => value !== null },
  );
}

// Share the request, retaining only what lyrics/video lookup needs rather than
// whole recommendation and playlist response trees for the last 32 songs.
interface PlaybackContext { lyricsId?: string; video: Track | null; timings: VideoTiming[] }
const playbackContexts = new Map<string, { expires: number; value: Promise<PlaybackContext> }>();
onInnertubeReset(() => playbackContexts.clear());
async function playbackContext(videoId: string, session?: AuthSession | null): Promise<PlaybackContext> {
  const key = `${session?.cookie ?? ''}:${getActiveChannel()}:${videoId}`;
  const cached = playbackContexts.get(key);
  if (cached && cached.expires > Date.now()) return cached.value;
  const value = getInnertube(session).then(client => client.actions.execute('/next', { videoId, client: 'YTMUSIC' }))
    .then(response => {
      const raw = response.data ?? response;
      return { lyricsId: lyricsBrowseId(raw), video: musicVideoCounterpart(raw, videoId),
        timings: videoTimings(raw).filter(timing => timing.song.videoId === videoId || timing.videoId === videoId) };
    }).catch(error => {
      if (playbackContexts.get(key)?.value === value) playbackContexts.delete(key);
      throw error;
    });
  playbackContexts.set(key, { expires: Date.now() + 120000, value });
  if (playbackContexts.size > 32) playbackContexts.delete(playbackContexts.keys().next().value!);
  return value;
}

/**
 * How the album track of a music video maps onto the video, from the /next
 * queue of the song (already fetched when the player looked up the video) or,
 * for a video played on its own, of the video. Null when YouTube gives none.
 */
export async function getVideoTiming(videoId: string, songId?: string, session?: AuthSession | null): Promise<VideoTiming | null> {
  for (const id of songId && songId !== videoId ? [songId, videoId] : [videoId]) {
    const context = await playbackContext(id, session);
    const timing = context.timings.find(item => item.videoId === videoId && (!songId || songId === videoId || item.song.videoId === songId));
    if (timing) return timing;
  }
  return null;
}

/** Lyrics stay on YouTube's own endpoint, with a plain-text fallback. */
export async function getTrackLyrics(videoId: string, session?: AuthSession | null): Promise<Lyrics | null> {
  const client = await getInnertube(session);
  const next = await playbackContext(videoId, session);
  const browseId = next.lyricsId;
  if (!browseId) return null;
  for (const clientName of ['YTMUSIC_ANDROID', 'YTMUSIC']) {
    try {
      const response = await client.actions.execute('/browse', { browseId, client: clientName });
      const lyrics = parseLyrics(response.data ?? response);
      if (lyrics) return lyrics;
    } catch (error) { if (clientName === 'YTMUSIC') throw error; }
  }
  return null;
}
export async function getRadioPage(endpoint: RadioEndpoint, session?: AuthSession | null, continuation?: string) {
  const client = await getInnertube(session);
  const response = await client.actions.execute('/next', { ...endpoint, ...(continuation ? { continuation } : {}),
    client: 'YTMUSIC', isAudioOnly: true, enablePersistentPlaylistPanel: true });
  const raw = response.data ?? response;
  const automix = findPlaybackNode(raw, node => node.automixPlaylistVideoRenderer)?.automixPlaylistVideoRenderer?.navigationEndpoint;
  const mixEndpoint = automix?.watchPlaylistEndpoint ?? automix?.watchEndpoint;
  if (!continuation && mixEndpoint?.playlistId) {
    const mixed = await client.actions.execute('/next', { ...mixEndpoint, videoId: mixEndpoint.videoId ?? endpoint.videoId,
      client: 'YTMUSIC', isAudioOnly: true, enablePersistentPlaylistPanel: true });
    return { ...parseRadio(mixed.data ?? mixed), endpoint: mixEndpoint as RadioEndpoint };
  }
  return { ...parseRadio(raw), endpoint };
}
export async function getMusicVideo(videoId: string, session?: AuthSession | null): Promise<Track | null> {
  return (await playbackContext(videoId, session)).video;
}
