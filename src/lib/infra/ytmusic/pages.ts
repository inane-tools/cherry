// Browse pages: home feed, generic browse, artist, album and collection tracks.

import { TTL, getActiveChannel, getInnertube, sessionKey } from './innertube';
import { mapTrack } from './mappers';
import { homeContinuation, isNoiseSegment, scanHome, scanHomeFilters, scanPageHeader, type HomeFilter, type HomeSection } from './rawHome';
import type { ArtistRef, AuthSession, Thumbnail, Track } from '$lib/core/models';
import { cacheGet, cacheRevision, cacheSet, cached } from '$lib/infra/storage/cache';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyNode = any;

/** The real YouTube Music home feed: carousel shelves of cards and songs. */
export async function getHomeSections(session?: AuthSession | null): Promise<HomeSection[]> {
  return (await getHomePage(session)).sections;
}

export interface HomeFeedPage { sections: HomeSection[]; continuation: string | null; filters?: HomeFilter[]; header?: import('./rawHome').PageHeader | null }

export async function getHomePage(session?: AuthSession | null, continuation?: string, filter?: HomeFilter | null): Promise<HomeFeedPage> {
  return getBrowsePage('FEmusic_home', session, filter?.params, continuation);
}

export async function getBrowsePage(browseId: string, session?: AuthSession | null, params?: string, continuation?: string): Promise<HomeFeedPage> {
  return cached(`${browseId === 'FEmusic_home' ? 'home' : 'browse'}:${getActiveChannel()}:shelves-v4:${sessionKey(session)}:${browseId}:${params ?? ''}:${continuation ?? 'first'}`, TTL.home, async () => {
    const client = await getInnertube(session, { retrievePlayer: false });
    const response: AnyNode = await client.actions.execute('/browse', {
      ...(continuation ? { continuation } : { browseId, ...(params ? { params } : {}) }), client: 'YTMUSIC',
    });
    return { sections: scanHome(response?.data), continuation: homeContinuation(response?.data), filters: scanHomeFilters(response?.data), header: scanPageHeader(response?.data) };
  }, { shouldCache: (page) => page.sections.length > 0 });
}

export interface ArtistPage {
  title: string;
  subtitle?: string;
  description?: string;
  thumbnails: Thumbnail[];
  banner?: Thumbnail[];
  sections: HomeSection[];
}

export async function getArtistPage(
  browseId: string,
  session?: AuthSession | null,
): Promise<ArtistPage> {
  return cached(`artist:${getActiveChannel()}:songs-v3:${browseId}`, TTL.playlist, async () => {
    const client = await getInnertube(session, { retrievePlayer: false });
    const response: AnyNode = await client.actions.execute('/browse', {
      browseId,
      client: 'YTMUSIC',
    });
    const raw = response?.data;
    const header = scanPageHeader(raw);
    return {
      title: header?.title ?? '',
      subtitle: header?.subtitle,
      description: header?.description,
      thumbnails: header?.thumbnails ?? [],
      banner: header?.banner,
      sections: scanHome(raw),
    };
  });
}

export interface AlbumPage {
  title: string;
  subtitle?: string;
  description?: string;
  thumbnails: Thumbnail[];
  /** Album artist (from the detail header's `author`). */
  artists: ArtistRef[];
  /** The album artist's small avatar, when the header has one. */
  artistAvatar?: string;
  year?: string;
  tracks: Track[];
}

// Results cut short by a failed continuation. They are still returned (a partial
// list is playable) but must never be cached: the playlist page shares the
// collection cache key and would show the short list, and its count, for the
// whole TTL.
const truncatedResults = new WeakSet<object>();

export async function getAlbumPage(
  browseId: string,
  session?: AuthSession | null,
): Promise<AlbumPage> {
  return cached(`album:${getActiveChannel()}:plays-v3:${browseId}`, TTL.playlist, async () => {
    const client = await getInnertube(session, { retrievePlayer: false });
    // Raw browse for a robust header/cover, typed album for artist + year.
    const response: AnyNode = await client.actions.execute('/browse', {
      browseId,
      client: 'YTMUSIC',
    });
    const header = scanPageHeader(response?.data);

    let artist: ArtistRef | undefined;
    let year: string | undefined;
    let tracks: Track[] = [];
    let complete = true;
    try {
      const album = await client.music.getAlbum(browseId);
      const info: AnyNode = album?.header;
      const author = info?.author;
      // youtubei exposes the header author as a `Text` (`.text`) in some
      // versions, an object with `.name` in others, and occasionally a plain
      // string — checking only `.name` is why albums lost their artist.
      const authorName = typeof author === 'string' ? author : (author?.name ?? author?.text);
      if (authorName) {
        artist = {
          name: String(authorName),
          browseId:
            typeof author === 'object' && author?.channel_id
              ? String(author.channel_id)
              : undefined,
        };
      }
      if (info?.year) year = String(info.year);
      const loaded = await loadAllRows(album);
      complete = loaded.complete;
      tracks = loaded.rows
        .map((row) => mapTrack(row))
        .filter((track: Track | null): track is Track => Boolean(track));
    } catch (e) {
      // The typed parser can throw on unexpected nodes; fall back.
      // eslint-disable-next-line no-console
      console.warn('[cherry] typed album failed, using generic expander', e);
      tracks = await getCollectionTracks(browseId, session);
      complete = !truncatedResults.has(tracks);
    }

    const art = header?.thumbnails ?? [];
    const meta = (header?.subtitle ?? '')
      .split('•')
      .map((s) => s.trim())
      .filter(Boolean);
    const albumYear = year ?? meta.find((s) => /^(19|20)\d{2}$/.test(s));

    // The typed header's `author` is the reliable artist; the header subtitle
    // ("Artist • Single • 2026") is the fallback when it is missing, so an album
    // never loses its artist.
    if (!artist) {
      const derived = header?.artist ?? meta.find((s) => !isNoiseSegment(s));
      if (derived) artist = { name: derived };
    }

    // Individual album tracks carry neither artwork nor artists: borrow both.
    const filled = tracks.map((track) => {
      const withArt =
        art.length > 0 && track.thumbnails.length === 0 ? { ...track, thumbnails: art } : track;
      return { ...withArt,
        ...(withArt.artists.length === 0 && artist ? { artists: [artist] } : {}),
        album: { name: header?.title ?? '', browseId },
      };
    });

    const page: AlbumPage = {
      title: header?.title ?? '',
      subtitle: header?.subtitle,
      description: header?.description,
      thumbnails: art,
      artists: artist ? [artist] : [],
      ...(header?.authorAvatar ? { artistAvatar: header.authorAvatar } : {}),
      year: albumYear,
      tracks: filled,
    };
    if (!complete) truncatedResults.add(page);
    return page;
  }, { shouldCache: (page) => !truncatedResults.has(page) });
}

/**
 * Tracks of an album or playlist, for playing a home-feed card.
 * Returns an empty list rather than throwing: a card that cannot be expanded
 * should not break the page.
 *
 * YouTube returns playlists one page (~100) at a time, so continuations are
 * followed until exhausted — otherwise long playlists were silently truncated
 * to their first hundred tracks. Measured on a large public playlist: 10 pages,
 * 1067 tracks.
 */
async function loadAllRows(container: AnyNode): Promise<{ rows: AnyNode[]; complete: boolean }> {
  const rows: AnyNode[] = [...(container?.contents ?? container?.items ?? [])];
  let current = container;
  // Guard against a runaway continuation loop.
  for (let page = 0; page < 200 && current?.has_continuation; page++) {
    try {
      current = await current.getContinuation();
    } catch (e) {
      // eslint-disable-next-line no-console
      console.warn('[cherry] playlist continuation failed; keeping loaded tracks', e);
      break;
    }
    const next: AnyNode[] = current?.contents ?? current?.items ?? [];
    if (next.length === 0) break;
    rows.push(...next);
  }
  return { rows, complete: !current?.has_continuation };
}


export async function getCollectionTracks(
  browseId: string,
  session?: AuthSession | null,
): Promise<Track[]> {
  // Playlists are the expensive ones (one request per ~100 tracks), so they get
  // the longest TTL and are persisted for instant re-opens.
  // `runCollectionTracks` turns a failure into `[]`; caching (and persisting)
  // that made a playlist look empty for half an hour after one network blip.
  return cached(
    `collection:${getActiveChannel()}:${browseId}`,
    TTL.playlist,
    () => runCollectionTracks(browseId, session),
    { shouldCache: (tracks) => tracks.length > 0 && !truncatedResults.has(tracks) },
  );
}

async function runCollectionTracks(
  browseId: string,
  session?: AuthSession | null,
): Promise<Track[]> {
  const client = await getInnertube(session, { retrievePlayer: false });
  try {
    const isAlbum = browseId.startsWith('MPR') || browseId.startsWith('FEmusic_library_privately_owned_release');
    const container = isAlbum
      ? await client.music.getAlbum(browseId)
      : await client.music.getPlaylist(browseId);
    const { rows, complete } = await loadAllRows(container);
    const tracks: Track[] = [];
    for (const row of rows) {
      const track = mapTrack(row);
      if (track) tracks.push(track);
    }
    if (!complete) truncatedResults.add(tracks);
    return tracks;
  } catch (e) {
    // eslint-disable-next-line no-console
    console.warn('[cherry] could not expand collection', browseId, e);
    return [];
  }
}

/**
 * Progressive `getCollectionTracks` for the playlist page.
 *
 * A large playlist is one request per ~100 tracks and continuations are serial,
 * so awaiting the whole thing made a big page look stuck. This emits the first
 * page immediately and then each following page, so the list and its Play button
 * are usable at once while the rest streams in. The final list is cached exactly
 * like the one-shot version, so a second open is instant.
 */
export async function streamCollectionTracks(
  browseId: string,
  session: AuthSession | null | undefined,
  /** `complete` (only meaningful with `done`) is false when a continuation
   *  failed and the list is shorter than the playlist. */
  onPage: (tracks: Track[], done: boolean, complete?: boolean) => void,
): Promise<Track[]> {
  const key = `collection:${getActiveChannel()}:${browseId}`;
  const revision = cacheRevision();
  const cachedTracks = cacheGet<Track[]>(key);
  if (cachedTracks) {
    onPage(cachedTracks, true, true);
    return cachedTracks;
  }

  const client = await getInnertube(session, { retrievePlayer: false });
  const isAlbum =
    browseId.startsWith('MPR') || browseId.startsWith('FEmusic_library_privately_owned_release');
  let container: AnyNode = isAlbum
    ? await client.music.getAlbum(browseId)
    : await client.music.getPlaylist(browseId);

  const all: Track[] = [];
  const addRows = (rows: AnyNode[]) => {
    for (const row of rows) {
      const track = mapTrack(row);
      if (track) all.push(track);
    }
  };
  const emit = (done: boolean, complete = false) => onPage([...all], done, complete);

  addRows(container?.contents ?? container?.items ?? []);
  emit(false);

  for (let page = 0; page < 200 && container?.has_continuation; page++) {
    try {
      container = await container.getContinuation();
    } catch (e) {
      // eslint-disable-next-line no-console
      console.warn('[cherry] playlist continuation failed; keeping loaded tracks', e);
      break;
    }
    const next: AnyNode[] = container?.contents ?? container?.items ?? [];
    if (next.length === 0) break;
    addRows(next);
    emit(false);
  }

  const complete = !container?.has_continuation;
  emit(true, complete);
  if (complete && revision === cacheRevision()) cacheSet(key, all, TTL.playlist);
  return all;
}

/** Home feed (quick picks) for logged-in users; empty anonymously. */
export async function getHomeFeed(session?: AuthSession | null): Promise<Track[]> {
  if (!session?.cookie) return [];
  const client = await getInnertube(session);
  try {
    const home = await client.music.getHomeFeed();
    const out: Track[] = [];
    const seen = new Set<string>();
    for (const section of home.sections ?? home.contents ?? []) {
      for (const item of section?.contents ?? []) {
        const t = mapTrack(item);
        if (t && !seen.has(t.videoId)) {
          seen.add(t.videoId);
          out.push(t);
        }
      }
    }
    return out.slice(0, 30);
  } catch {
    return [];
  }
}
