import { afterEach, expect, it, vi } from 'vitest';
import { mount, unmount, tick } from 'svelte';
import type { Writable } from 'svelte/store';
vi.mock('$lib/app/services/queueSidebar', async () => { const { writable } = await import('svelte/store'); return { queueSidebarVisible: writable(false), queuePanelTab: writable('queue') }; });
vi.mock('$lib/app/services/lyrics', async () => ({ lyricsStore: (await import('svelte/store')).writable({ status: 'ready', data: { synced: true, lines: [] } }), toggleLyrics: vi.fn() }));
vi.mock('$lib/app/services/player', async () => ({ videoMode: (await import('svelte/store')).writable(false) }));
vi.mock('$lib/app/services/settings', async () => ({ settingsStore: (await import('svelte/store')).writable({ playerShowLyrics: true, lyricsEnabled: false }) }));
import PlaybackExtras from '../../src/lib/ui/components/PlaybackExtras.svelte';
import { queueSidebarVisible } from '$lib/app/services/queueSidebar';
const visible = queueSidebarVisible as unknown as Writable<boolean>;
import { toggleLyrics } from '$lib/app/services/lyrics';

let component: ReturnType<typeof mount> | undefined;
afterEach(async () => { if (component) await unmount(component); document.body.innerHTML = ''; visible.set(false); });

it('toggles the line above the bar, and is hidden while the queue sidebar shows', async () => {
  const target = document.createElement('div'); document.body.append(target);
  component = mount(PlaybackExtras, { target });
  await tick();
  const button = () => target.querySelector<HTMLButtonElement>('button');
  button()!.click();
  expect(toggleLyrics).toHaveBeenCalledTimes(1);
  // The sidebar's Lyrics tab takes its place.
  visible.set(true); await tick();
  expect(button()).toBeNull();
  visible.set(false); await tick();
  expect(button()).not.toBeNull();
});
