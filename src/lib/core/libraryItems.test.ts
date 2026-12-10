import { expect, it } from 'vitest';
import type { SidebarItem } from './sidebarItems';
import { libraryItems } from './libraryItems';

const playlist = (title: string) => ({ browseId: title, title, thumbnails: [] });
const items: SidebarItem[] = [
  { id: 'pin', type: 'pin', pin: { kind: 'artist', browseId: 'pin', title: 'Pinned artist' } as never },
  { id: 'b', type: 'playlist', playlist: playlist('beta') },
  { id: 'f', type: 'folder', folder: { id: 'f', name: 'Chill', playlistIds: ['z', 'a'] }, items: [playlist('Zed'), playlist('alpha')] },
  { id: 'a', type: 'playlist', playlist: playlist('Album 10') },
  { id: 'a2', type: 'playlist', playlist: playlist('Album 9') },
];

it('lists playlists and folders in the sidebar order, without the other pins', () => {
  expect(libraryItems(items, 'custom').map(item => item.id)).toEqual(['b', 'f', 'a', 'a2']);
});

it('sorts A to Z, ignoring case and reading numbers as numbers, folders\' contents too', () => {
  const sorted = libraryItems(items, 'alpha');
  expect(sorted.map(item => item.id)).toEqual(['a2', 'a', 'b', 'f']);
  const folder = sorted.find(item => item.type === 'folder');
  expect(folder?.type === 'folder' && folder.items.map(p => p.title)).toEqual(['alpha', 'Zed']);
  // The input is left as it was.
  expect(items[2].type === 'folder' && items[2].items[0].title).toBe('Zed');
});
