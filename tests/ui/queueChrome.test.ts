import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { mount, unmount, tick } from 'svelte';
vi.mock('$lib/app/services/player', async () => { const { writable } = await import('svelte/store'); return { playerStore: writable({ status: 'paused', positionSeconds: 0 }), playQueueItem: vi.fn(), videoMode: writable(false), seekTo: vi.fn() }; });
vi.mock('$lib/app/services/queueSourceNavigation', () => ({ openQueueSource: vi.fn() }));
vi.mock('$lib/app/services/catalog', () => ({ openArtist: vi.fn() }));
vi.mock('$lib/app/services/settings', async () => {
  const { writable } = await import('svelte/store');
  const { DEFAULT_SETTINGS } = await import('$lib/infra/storage/settingsRepo');
  return { settingsStore: writable({ ...DEFAULT_SETTINGS }), updateSettings: vi.fn() };
});
import { get } from 'svelte/store';
import { settingsStore, updateSettings } from '$lib/app/services/settings';
import { layoutWidth } from '$lib/app/services/layout';
import QueueSidebar from '../../src/lib/ui/chrome/QueueSidebar.svelte';
import UpNextPanel from '../../src/lib/ui/chrome/UpNextPanel.svelte';

let target: HTMLDivElement;
let component: ReturnType<typeof mount> | undefined;
beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  target = document.createElement('div'); document.body.append(target);
});
afterEach(async () => { if (component) await unmount(component); component = undefined; target.remove(); vi.unstubAllGlobals(); });

it('gives the queue popup the title bar and sidebar chrome rather than glass', async () => {
  component = mount(UpNextPanel, { target, props: { open: true, onClose: vi.fn() } });
  await tick();
  const panel = target.querySelector<HTMLElement>('[data-upnext-panel]')!;
  expect(panel.classList.contains('cherry-upnext-panel')).toBe(true);
  expect(panel.classList.contains('cherry-glass')).toBe(false);
});

it('runs the pinned queue to the window bottom in the sidebar chrome', async () => {
  component = mount(QueueSidebar, { target });
  await tick();
  const rail = target.querySelector<HTMLElement>('aside[aria-label="Playback queue"]')!;
  expect(rail.classList.contains('cherry-queue-rail-full')).toBe(true);
  expect(rail.querySelector('.cherry-sidebar')).not.toBeNull();
});

it('resizes the pinned queue from its page-side edge and saves the width', async () => {
  layoutWidth.set(1400);
  component = mount(QueueSidebar, { target });
  await tick();
  const rail = target.querySelector<HTMLElement>('aside[aria-label="Playback queue"]')!;
  expect(rail.style.width).toBe('320px');
  const handle = rail.querySelector<HTMLElement>('[data-queue-resize]')!;
  handle.dispatchEvent(new MouseEvent('mousedown', { button: 0, clientX: 1000, bubbles: true }));
  // Dragging left widens it, live.
  window.dispatchEvent(new MouseEvent('mousemove', { clientX: 940 }));
  await tick();
  expect(rail.style.width).toBe('380px');
  window.dispatchEvent(new MouseEvent('mouseup', {}));
  await tick();
  expect(updateSettings).toHaveBeenCalledWith({ queueWidth: 380 });
  expect(get(settingsStore).queueWidth).toBe(380);
  expect(rail.style.width).toBe('380px');
  // Never so wide that the page drops under its minimum: 1400 - 240 - 540 = 620, capped at 480.
  handle.dispatchEvent(new MouseEvent('mousedown', { button: 0, clientX: 1000, bubbles: true }));
  window.dispatchEvent(new MouseEvent('mousemove', { clientX: 200 }));
  await tick();
  expect(rail.style.width).toBe('480px');
  window.dispatchEvent(new MouseEvent('mouseup', {}));
});

it('leaves showing and hiding the queue sidebar to the title bar', async () => {
  component = mount(QueueSidebar, { target });
  await tick();
  expect(target.querySelector('aside [data-queue-header] h2')).not.toBeNull();
  expect(target.querySelector('[aria-label="Collapse queue"]')).toBeNull();
  await unmount(component);
  component = mount(UpNextPanel, { target, props: { open: true, onClose: vi.fn() } });
  await tick();
  expect(target.querySelector('[aria-label="Pin queue to the side"]')).toBeNull();
});

it('makes the pinned queue flush like the inline sidebar', async () => {
  component = mount(QueueSidebar, { target });
  await tick();
  const rail = target.querySelector<HTMLElement>('aside[aria-label="Playback queue"]')!;
  // No space around it and square, against the window edge or the sidebar.
  expect(rail.classList.contains('px-2')).toBe(false);
  expect(rail.querySelector('.cherry-sidebar')!.classList.contains('rounded-2xl')).toBe(false);
  // Its header moves the window when the queue runs to the top.
  expect(rail.querySelector('[data-queue-header]')).not.toBeNull();
});

it('shows lyrics in a tab of the pinned queue, which the player bar lyrics button switches to', async () => {
  const { queuePanelTab } = await import('$lib/app/services/queueSidebar');
  queuePanelTab.set('queue');
  component = mount(QueueSidebar, { target });
  await tick();
  const tab = (name: string) => target.querySelector<HTMLButtonElement>(`[role="tab"][data-queue-tab="${name}"]`)!;
  expect(tab('queue').getAttribute('aria-selected')).toBe('true');
  expect(target.querySelector('[data-queue-lyrics]')).toBeNull();
  tab('lyrics').click(); await tick();
  expect(get(queuePanelTab)).toBe('lyrics');
  expect(tab('lyrics').getAttribute('aria-selected')).toBe('true');
  expect(target.querySelector('[data-queue-lyrics]')).not.toBeNull();
  // Queue-only actions leave with the queue.
  expect(target.querySelector('[aria-label="Clear queue"]')).toBeNull();
  // A third tab for the playing song.
  tab('song').click(); await tick();
  expect(target.querySelector('[data-queue-song]')).not.toBeNull();
  expect([...target.querySelectorAll('[role="tab"]')].map(node => node.textContent!.trim())).toEqual(['Song', 'Lyrics', 'Queue']);
  queuePanelTab.set('queue');
});

it('offers the Song tab in the queue popup, back on Queue each time it opens', async () => {
  const onClose = vi.fn();
  component = mount(UpNextPanel, { target, props: { open: true, onClose } });
  await tick();
  const tabs = () => [...target.querySelectorAll<HTMLButtonElement>('[data-upnext-panel] [data-queue-tab]')];
  // Lyrics stay with the line above the player bar here.
  expect(tabs().map(tab => tab.dataset.queueTab)).toEqual(['queue', 'song']);
  expect(tabs()[0].getAttribute('aria-selected')).toBe('true');
  tabs()[1].click(); await tick();
  expect(target.querySelector('[data-upnext-panel] [role="tabpanel"][aria-label="Song"]')).not.toBeNull();
  expect(tabs()[1].getAttribute('aria-selected')).toBe('true');
  await unmount(component);
  component = mount(UpNextPanel, { target, props: { open: true, onClose } });
  await tick();
  expect(target.querySelector('[data-upnext-panel] [role="tabpanel"][aria-label="Song"]')).toBeNull();
});
