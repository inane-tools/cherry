// The Library page's contents: the sidebar's playlists and folders (its pinned
// albums, artists and songs are not part of the library), in the sidebar's own
// order or A to Z.

import type { Playlist } from './models';
import type { SidebarItem } from './sidebarItems';

export type LibrarySort = 'custom' | 'alpha';
export type LibraryItem = Exclude<SidebarItem, { type: 'pin' }>;

const collator = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true });

/** A folder's or playlist's shown name. */
export function libraryItemName(item: LibraryItem): string {
  return item.type === 'folder' ? item.folder.name : item.playlist.title;
}

export function libraryItems(items: SidebarItem[], sort: LibrarySort): LibraryItem[] {
  const library = items.filter((item): item is LibraryItem => item.type !== 'pin');
  if (sort !== 'alpha') return library;
  return library
    .map(item => item.type === 'folder' ? { ...item, items: sortPlaylists(item.items) } : item)
    .sort((a, b) => collator.compare(libraryItemName(a), libraryItemName(b)));
}

/** Playlists A to Z (a folder's contents, when the page is sorted so). */
export function sortPlaylists(playlists: Playlist[]): Playlist[] {
  return [...playlists].sort((a, b) => collator.compare(a.title, b.title));
}
