import { expect, it, vi } from 'vitest';
import { get } from 'svelte/store';
vi.mock('$lib/infra/ytmusic/InnertubeClient', () => ({ getArtistPage: vi.fn(async () => ({ thumbnails: [{ url: 'https://face' }] })) }));
vi.mock('./auth', async () => ({ authStore: (await import('svelte/store')).writable(null) }));
import { getArtistPage } from '$lib/infra/ytmusic/InnertubeClient';
import { ARTIST_AVATARS_MAX, artistAvatars, loadArtistAvatar } from './artistAvatar';

it('loads an artist picture once from the artist page, or uses one it already has', async () => {
  await loadArtistAvatar({ name: 'A', browseId: 'UCa' });
  await loadArtistAvatar({ name: 'A', browseId: 'UCa' });
  expect(getArtistPage).toHaveBeenCalledTimes(1);
  expect(get(artistAvatars).UCa).toEqual([{ url: 'https://face' }]);
  await loadArtistAvatar({ name: 'B', browseId: 'UCb', thumbnails: [{ url: 'https://own' }] });
  expect(getArtistPage).toHaveBeenCalledTimes(1);
  expect(get(artistAvatars).UCb).toEqual([{ url: 'https://own' }]);
  await loadArtistAvatar({ name: 'No id' });
  expect(getArtistPage).toHaveBeenCalledTimes(1);
});

it('keeps a bounded number of artist pictures, dropping the oldest', async () => {
  for (let i = 0; i <= ARTIST_AVATARS_MAX; i++) await loadArtistAvatar({ name: `N${i}`, browseId: `UCn${i}`, thumbnails: [{ url: `https://n${i}` }] });
  const map = get(artistAvatars);
  expect(Object.keys(map).length).toBeLessThanOrEqual(ARTIST_AVATARS_MAX);
  expect(map[`UCn${ARTIST_AVATARS_MAX}`]).toEqual([{ url: `https://n${ARTIST_AVATARS_MAX}` }]);
  expect(map.UCn0).toBeUndefined();
});
