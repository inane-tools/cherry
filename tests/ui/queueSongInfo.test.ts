import { afterEach, expect, it, vi } from 'vitest';
import { mount, unmount, tick } from 'svelte';
vi.mock('$lib/app/services/player', async () => ({ playerStore: (await import('svelte/store')).writable({ track: {
  videoId: 'v1', title: 'chaos.exe', thumbnails: [{ url: 'https://lh3.googleusercontent.com/art=w226-h226-l90-rj', width: 226, height: 226 }], album: { name: 'Album' },
  artists: [{ name: 'Sān-Z', browseId: 'UC1' }, { name: 'HOYO-MiX', browseId: 'UC2' }],
} }) }));
vi.mock('$lib/app/services/catalog', () => ({ openArtist: vi.fn(), openTrackAlbum: vi.fn() }));
vi.mock('$lib/app/services/artistAvatar', async () => ({
  loadArtistAvatar: vi.fn(),
  artistAvatars: (await import('svelte/store')).writable({ UC1: [{ url: 'https://lh3.googleusercontent.com/face=w120-h120', width: 120, height: 120 }] }),
}));
vi.mock('$lib/app/services/songCredits', async () => ({
  loadTrackCredits: vi.fn(),
  openSongCredits: vi.fn(),
  trackCreditsStore: (await import('svelte/store')).writable({ videoId: 'v1', loading: false, error: false, sections: [
    { title: 'Performed by', entries: ['Sān-Z'] },
    { title: 'Written by', entries: ['han.irl'] },
  ] }),
}));
import QueueSongInfo from '../../src/lib/ui/chrome/QueueSongInfo.svelte';
import { loadTrackCredits, openSongCredits } from '$lib/app/services/songCredits';
import { openArtist, openTrackAlbum } from '$lib/app/services/catalog';
import { loadArtistAvatar } from '$lib/app/services/artistAvatar';

let component: ReturnType<typeof mount> | undefined;
afterEach(async () => { if (component) await unmount(component); document.body.innerHTML = ''; });

it('shows the playing song large, without its source, and a credits card of people and roles', async () => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  const target = document.createElement('div'); document.body.append(target);
  component = mount(QueueSongInfo, { target });
  await tick();
  expect(loadTrackCredits).toHaveBeenCalledWith(expect.objectContaining({ videoId: 'v1' }));
  expect(target.querySelector('h3')!.textContent).toBe('chaos.exe');
  // No playlist name above the cover; the cover asks for the large variant.
  expect(target.querySelector('[data-queue-song]')!.firstElementChild!.tagName).toBe('DIV');
  expect(target.querySelector('img')!.getAttribute('src')).toContain('=w960-h960');
  const rows = [...target.querySelectorAll('section li')].map(row => row.textContent!.replace(/\s+/g, ' ').trim());
  expect(rows).toEqual(['Sān-Z Main artist • Performer', 'HOYO-MiX Main artist', 'han.irl Writer']);
  [...target.querySelectorAll<HTMLButtonElement>('section li button')].find(button => button.textContent === 'HOYO-MiX')!.click();
  expect(openArtist).toHaveBeenCalledWith({ name: 'HOYO-MiX', browseId: 'UC2' });
  // More from the lead artist, and the album.
  const links = [...target.querySelectorAll<HTMLButtonElement>('[data-queue-song-links] button')];
  // Just the names, each with its own art: the artist's picture, the album cover.
  expect(links.map(button => button.textContent!.trim())).toEqual(['Sān-Z', 'Album']);
  expect(loadArtistAvatar).toHaveBeenCalledWith({ name: 'Sān-Z', browseId: 'UC1' });
  expect(links[0].querySelector('img')!.getAttribute('src')).toContain('face');
  expect(links[1].querySelector('img')!.getAttribute('src')).toContain('/art=');
  for (const link of links) expect(link.querySelector('img')!.parentElement!.classList.contains('rounded-full')).toBe(true);
  links[0].click();
  expect(openArtist).toHaveBeenLastCalledWith({ name: 'Sān-Z', browseId: 'UC1' });
  links[1].click();
  expect(openTrackAlbum).toHaveBeenCalledWith(expect.objectContaining({ videoId: 'v1' }));
  [...target.querySelectorAll('button')].find(button => button.textContent === 'Show all')!.click();
  expect(openSongCredits).toHaveBeenCalled();
  vi.unstubAllGlobals();
});
