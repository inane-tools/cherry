// Small artist pictures for buttons that name an artist (the pinned queue's
// Song tab). Track artists carry no picture, so it comes from the artist
// page, whose fetch is cached by the client and warms the page for a click.

import { get, writable } from 'svelte/store';
import type { ArtistRef, Thumbnail } from '$lib/core/models';
import { getArtistPage } from '$lib/infra/ytmusic/InnertubeClient';
import { authStore } from './auth';

/** browseId → picture (empty when the page has none or failed to load). */
export const artistAvatars = writable<Record<string, Thumbnail[]>>({});
const requested = new Set<string>();
/** Bounded: one entry per artist shown in a long session would only grow.
 *  An artist dropped here is read again from the client's page cache. */
export const ARTIST_AVATARS_MAX = 64;

function store(id: string, thumbnails: Thumbnail[]): void {
  artistAvatars.update(map => {
    const next = { ...map, [id]: thumbnails };
    for (const old of Object.keys(next)) {
      if (Object.keys(next).length <= ARTIST_AVATARS_MAX) break;
      delete next[old]; requested.delete(old);
    }
    return next;
  });
}

export async function loadArtistAvatar(artist: ArtistRef): Promise<void> {
  const id = artist.browseId;
  if (!id || requested.has(id)) return;
  requested.add(id);
  if (artist.thumbnails?.length) { store(id, artist.thumbnails); return; }
  let thumbnails: Thumbnail[] = [];
  try { thumbnails = (await getArtistPage(id, get(authStore))).thumbnails ?? []; } catch { /* the button keeps its icon */ }
  store(id, thumbnails);
}
