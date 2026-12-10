import { afterEach, expect, it, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import { get } from 'svelte/store';
import LibraryView from '../../src/lib/ui/views/LibraryView.svelte';
import { settingsStore, updateSettings } from '../../src/lib/app/services/settings';
import { playlistStore } from '../../src/lib/app/services/playlists';
import { foldersStore, sidebarOrderStore } from '../../src/lib/app/services/folders';
import { openPage } from '../../src/lib/app/services/navigation';
import { openPlaylistPicker } from '../../src/lib/app/services/playlistPicker';
import { openFolderDialog } from '../../src/lib/app/services/folderDialog';

vi.mock('$lib/app/services/settings', async () => ({ settingsStore: (await import('svelte/store')).writable({ librarySort: 'custom', showYoutubePlaylists: true }), updateSettings: vi.fn() }));
vi.mock('$lib/app/services/pins', async () => ({ pinnedStore: (await import('svelte/store')).writable([]) }));
vi.mock('$lib/app/services/playlists', async () => {
  const { writable } = await import('svelte/store');
  return { playlistStore: writable([]), libraryLoading: writable(false), libraryError: writable(null), refreshLibrary: vi.fn() };
});
vi.mock('$lib/app/services/auth', async () => ({ authStore: (await import('svelte/store')).writable({ cookie: 'SID=fixture' }) }));
vi.mock('$lib/app/services/navigation', () => ({ openPage: vi.fn() }));
vi.mock('$lib/app/services/contextMenu', () => ({ openContextMenu: vi.fn() }));
vi.mock('$lib/app/services/menus', () => ({ playlistMenu: vi.fn(() => []), folderMenu: vi.fn(() => []) }));
vi.mock('$lib/app/services/playlistPicker', () => ({ openPlaylistPicker: vi.fn() }));
vi.mock('$lib/app/services/folderDialog', () => ({ openFolderDialog: vi.fn() }));
vi.mock('$lib/app/services/folders', async () => {
  const { writable } = await import('svelte/store');
  return { foldersStore: writable([]), sidebarOrderStore: writable([]) };
});

const playlist = (id: string, title: string) => ({ browseId: id, title, author: 'Me', thumbnails: [] });
let component: ReturnType<typeof mount> | undefined;
afterEach(() => { if (component) unmount(component); component = undefined; document.body.innerHTML = ''; });

function open() {
  playlistStore.set([playlist('p1', 'Zebra'), playlist('p2', 'apple'), playlist('p3', 'Mango')]);
  foldersStore.set([{ id: 'f1', name: 'Bands', playlistIds: ['p3'] }]);
  sidebarOrderStore.set(['p1', 'f1', 'p2']);
  const target = document.createElement('div'); document.body.append(target);
  component = mount(LibraryView, { target }); flushSync();
  return target;
}
const cards = (target: HTMLElement) => [...target.querySelectorAll('[role="listitem"] > button')].map(b => b.getAttribute('title'));

it('shows the sidebar\'s playlists and folders, in its order or A to Z (saved)', () => {
  const target = open();
  expect(cards(target)).toEqual(['Zebra', 'Bands', 'apple']);
  expect(target.querySelector('[data-library-folder="f1"]')!.textContent).toContain('Folder · 1 playlist');
  target.querySelector<HTMLButtonElement>('[data-library-sort="alpha"]')!.click(); flushSync();
  expect(cards(target)).toEqual(['apple', 'Bands', 'Zebra']);
  expect(get(settingsStore)).toMatchObject({ librarySort: 'alpha' });
  expect(updateSettings).toHaveBeenCalledWith({ librarySort: 'alpha' });
  settingsStore.update(s => ({ ...s, librarySort: 'custom' }));
});

it('opens playlists, a folder\'s popup, and creates playlists and folders from the header', () => {
  const target = open();
  target.querySelector<HTMLButtonElement>('[data-library-playlist="p1"]')!.click();
  expect(openPage).toHaveBeenCalledWith({ view: 'playlist', entity: expect.objectContaining({ browseId: 'p1' }) });
  target.querySelector<HTMLButtonElement>('[data-library-folder="f1"]')!.click(); flushSync();
  const popup = document.querySelector<HTMLElement>('[data-library-folder-popup]')!;
  expect(popup.getAttribute('aria-label')).toBe('Bands');
  popup.querySelector<HTMLButtonElement>('[data-library-playlist="p3"]')!.click(); flushSync();
  expect(openPage).toHaveBeenLastCalledWith({ view: 'playlist', entity: expect.objectContaining({ browseId: 'p3' }) });
  target.querySelector<HTMLButtonElement>('[data-library-new-folder]')!.click();
  target.querySelector<HTMLButtonElement>('[data-library-new-playlist]')!.click();
  expect(openFolderDialog).toHaveBeenCalledWith(null);
  expect(openPlaylistPicker).toHaveBeenCalledOnce();
});

it('has labelled create buttons at the sort switch\'s height', () => {
  const target = open();
  for (const [selector, name] of [['[data-library-new-folder]', 'New folder'], ['[data-library-new-playlist]', 'New playlist']]) {
    const button = target.querySelector<HTMLButtonElement>(selector)!;
    expect(button.textContent!.trim()).toBe(name);
    expect(button.classList.contains('!h-10')).toBe(true);
  }
});

it('centres the folder popup on the page area, not the window', () => {
  const target = open();
  const library = target.querySelector<HTMLElement>('[data-library]')!;
  library.style.setProperty('--cherry-player-height', '88px');
  vi.spyOn(library, 'getBoundingClientRect').mockReturnValue({ left: 300, right: 1000, top: 60, bottom: 900, width: 700, height: 840 } as DOMRect);
  window.innerHeight = 800;
  target.querySelector<HTMLButtonElement>('[data-library-folder="f1"]')!.click(); flushSync();
  const area = document.querySelector<HTMLElement>('[data-library-popup-area]')!;
  expect([area.style.left, area.style.width, area.style.top, area.style.height]).toEqual(['300px', '700px', '48px', `${800 - 88 - 48}px`]);
  expect(area.querySelector('[data-library-folder-popup]')).not.toBeNull();
});
