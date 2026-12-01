// Search (all results and filtered shelves).

import { TTL, getActiveChannel, getInnertube, sessionKey } from './innertube';
import { mapAlbum, mapArtistRef, mapCardShelfResult, mapPlaylist, mapTrack } from './mappers';
import { CherryError } from '$lib/core/errors';
import type { Album, ArtistRef, AuthSession, Playlist, SearchResults, Track } from '$lib/core/models';
import { onlySearchFilter, type SearchFilter } from '$lib/core/searchFilter';
import { cached } from '$lib/infra/storage/cache';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyNode = any;

function walkMusicShelves(contents: AnyNode[]): AnyNode[] {
  const items: AnyNode[] = [];
  for (const entry of contents ?? []) {
    if (!entry) continue;
    if (entry.type === 'ItemSection' || entry.type === 'MusicShelf' || entry.type === 'MusicShelfContinuation') {
      for (const it of entry.contents ?? []) if (it) items.push(it);
    } else if (entry.type === 'MusicCardShelf') {
      items.push(entry);
    }
  }
  return items;
}

/** Resolve to `null` if `promise` does not settle within `ms`. */
function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  return new Promise((resolve) => {
    let done = false;
    const timer = setTimeout(() => {
      if (done) return;
      done = true;
      resolve(null);
    }, ms);
    promise.then(
      (value) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        resolve(value);
      },
      () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        resolve(null);
      },
    );
  });
}

/**
 * Find a search result shelf by (lower-cased) title. Matching on the title is
 * more reliable than youtubei.js' typed getters, which look for specific names
 * like "Community playlists".
 */
function findShelf(search: AnyNode, test: (title: string) => boolean): AnyNode | undefined {
  const shelves: AnyNode[] = (search?.contents ?? []).filter(
    (entry: AnyNode) => entry?.type === 'MusicShelf',
  );
  return shelves.find((shelf) => test(String(shelf?.title ?? '').toLowerCase()));
}

/**
 * Load the next page of a shelf ("Show more"), as a best-effort extra: a shelf
 * without an endpoint, a failure, or a slow request contributes nothing rather
 * than failing the whole search.
 */
async function expandShelf(search: AnyNode, shelf: AnyNode | undefined): Promise<AnyNode[]> {
  if (!shelf) return [];
  try {
    const more = await withTimeout(search.getMore(shelf) as Promise<AnyNode>, 8000);
    if (!more) return [];
    return walkMusicShelves(more.contents ?? []);
  } catch {
    return [];
  }
}

export async function searchAll(query: string, session?: AuthSession | null, filter: SearchFilter = 'all'): Promise<SearchResults> {
  const q = query.trim();
  if (!q) return { songs: [], albums: [], artists: [], playlists: [] };
  // Search is the most repeated request in the app; cache it briefly.
  return cached(`search:${getActiveChannel()}:${sessionKey(session)}:${filter}:${q.toLowerCase()}`, TTL.search, () => runSearch(q, session, filter));
}

async function runSearch(q: string, session: AuthSession | null | undefined, filter: SearchFilter): Promise<SearchResults> {
  const client = await getInnertube(session, { retrievePlayer: false });
  try {
    const types = { all: 'all', songs: 'song', artists: 'artist', albums: 'album', playlists: 'playlist' } as const;
    const res = await client.music.search(q, { type: types[filter] });
    const songs: Track[] = [];
    const albums: Album[] = [];
    const artists: ArtistRef[] = [];
    const playlists: Playlist[] = [];
    const seenSongs = new Set<string>();
    const seenRest = new Set<string>();

    const pushRow = (item: AnyNode) => {
      if (!item || typeof item !== 'object') return;
      const kind = item.item_type as string | undefined;
      if (item.type === 'MusicCardShelf') {
        // The top result can be a song, artist, album or playlist. An artist
        // search's top result is the artist itself, so it must land in
        // `artists` (dropping it is why the artist you searched never showed).
        const r = mapCardShelfResult(item);
        if (r.track && !seenSongs.has(r.track.videoId)) {
          seenSongs.add(r.track.videoId);
          songs.unshift(r.track); // top result first
        } else if (r.artist?.browseId && !seenRest.has(r.artist.browseId)) {
          seenRest.add(r.artist.browseId);
          artists.unshift(r.artist);
        } else if (r.album && !seenRest.has(r.album.browseId)) {
          seenRest.add(r.album.browseId);
          albums.unshift(r.album);
        } else if (r.playlist && !seenRest.has(r.playlist.browseId)) {
          seenRest.add(r.playlist.browseId);
          playlists.unshift(r.playlist);
        }
        return;
      }
      if (kind === 'song' || kind === 'video' || (!kind && (item.video_id || item.endpoint?.name === 'watchEndpoint'))) {
        const t = mapTrack(item);
        if (t && !seenSongs.has(t.videoId)) {
          seenSongs.add(t.videoId);
          songs.push(t);
        }
      } else if (kind === 'album') {
        const a = mapAlbum(item);
        if (a && !seenRest.has(a.browseId)) {
          seenRest.add(a.browseId);
          albums.push(a);
        }
      } else if (kind === 'artist') {
        const a = mapArtistRef(item);
        if (a && a.browseId && !seenRest.has(a.browseId)) {
          seenRest.add(a.browseId);
          artists.push(a);
        }
      } else if (kind === 'playlist' || kind === 'podcast') {
        const p = mapPlaylist(item);
        if (p && !seenRest.has(p.browseId)) {
          seenRest.add(p.browseId);
          playlists.push(p);
        }
      } else {
        // Unknown row: best-effort track mapping (covers legacy shelves).
        const t = mapTrack(item);
        if (t && !seenSongs.has(t.videoId)) {
          seenSongs.add(t.videoId);
          songs.push(t);
        }
      }
    };

    for (const item of walkMusicShelves(res.contents ?? [])) pushRow(item);
    // Legacy parsed shelves (older youtubei.js / responses) — keep as fallback.
    for (const item of res.songs?.contents ?? []) pushRow({ ...item, item_type: 'song' });
    for (const item of res.albums?.contents ?? []) pushRow({ ...item, item_type: 'album' });
    for (const item of res.playlists?.contents ?? []) pushRow({ ...item, item_type: 'playlist' });
    for (const item of res.artists?.contents ?? []) {
      const a = mapArtistRef(item);
      if (a && a.browseId && !seenRest.has(a.browseId)) {
        seenRest.add(a.browseId);
        artists.push(a);
      }
    }

    // The first page only holds ~20 rows per shelf. Ask for the next page of
    // each in parallel so a search surfaces more of what YouTube actually has;
    // any shelf without a continuation simply adds nothing.
    const expanded: AnyNode[][] = filter === 'all' ? await Promise.all([
      expandShelf(res, findShelf(res, (t) => t === 'songs')),
      expandShelf(res, findShelf(res, (t) => t === 'albums')),
      expandShelf(res, findShelf(res, (t) => t === 'artists')),
      expandShelf(res, findShelf(res, (t) => /playlist/.test(t))),
    ]) : [];
    if (filter !== 'all' && typeof res.getContinuation === 'function') {
      const more = await withTimeout(res.getContinuation() as Promise<AnyNode>, 8000);
      if (more?.contents) expanded.push(walkMusicShelves(Array.isArray(more.contents) ? more.contents : [more.contents]));
    }
    for (const items of expanded) {
      for (const item of items) pushRow(item);
    }

    return onlySearchFilter({
      songs: songs.slice(0, 60),
      albums: albums.slice(0, 30),
      artists: artists.slice(0, 20),
      playlists: playlists.slice(0, 30),
    }, filter);
  } catch (e) {
    if (e instanceof CherryError) throw e;
    throw new CherryError('network', 'Search failed. Try again in a moment.', e);
  }
}
