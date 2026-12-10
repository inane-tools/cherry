import { beforeEach, expect, it, vi } from 'vitest';
import { get } from 'svelte/store';
import { DEFAULT_SETTINGS } from '$lib/infra/storage/settingsRepo';
vi.mock('./settings', async () => ({ settingsStore: (await import('svelte/store')).writable({}), updateSettings: vi.fn(async () => {}) }));
import { settingsStore, updateSettings } from './settings';
import { layoutWidth, startLayoutTracking } from './layout';
import { clampQueueWidth, queuePanelTab, queueResizeWidth, queueSidebarFits, queueSidebarVisible, queueSidebarWidth, queueWidthLimit } from './queueSidebar';

beforeEach(() => {
  settingsStore.set({ ...DEFAULT_SETTINGS });
  layoutWidth.set(1400);
});

it('shows the queue sidebar by default whenever both rails fit', () => {
  expect(DEFAULT_SETTINGS).not.toHaveProperty('queueSidebar');
  expect(DEFAULT_SETTINGS.queueCollapsed).toBe(false);
  expect(get(queueSidebarVisible)).toBe(true);
  layoutWidth.set(1099);
  expect(get(queueSidebarVisible)).toBe(false);
  layoutWidth.set(1100);
  expect(get(queueSidebarVisible)).toBe(true);
  settingsStore.update((s) => ({ ...s, sidebarWidth: 440 }));
  expect(get(queueSidebarVisible)).toBe(false);
  layoutWidth.set(1300);
  expect(get(queueSidebarVisible)).toBe(true);
});

it('makes use of the compact rail while reserving space for the page', () => {
  settingsStore.update((s) => ({ ...s, compactSidebar: true }));
  // 56px compact rail + 320px queue + 540px page.
  layoutWidth.set(916);
  expect(get(queueSidebarVisible)).toBe(true);
  layoutWidth.set(915);
  expect(get(queueSidebarVisible)).toBe(false);
});

it('keeps the resizable queue width within its limits and the page room', () => {
  expect(clampQueueWidth(undefined)).toBe(320);
  expect(clampQueueWidth(100)).toBe(260);
  expect(clampQueueWidth(900)).toBe(480);
  // 1200 - 240 sidebar - 540 page = 420.
  expect(queueWidthLimit(1200, { ...DEFAULT_SETTINGS })).toBe(420);
  expect(queueWidthLimit(700, { ...DEFAULT_SETTINGS })).toBe(260);
  // A drag shows live; otherwise the saved width.
  settingsStore.update((s) => ({ ...s, queueWidth: 400 }));
  expect(get(queueSidebarWidth)).toBe(400);
  queueResizeWidth.set(300);
  expect(get(queueSidebarWidth)).toBe(300);
  queueResizeWidth.set(null);
  // The saved width decides whether the queue fits: 240 + 400 + 540.
  layoutWidth.set(1179);
  expect(get(queueSidebarVisible)).toBe(false);
  layoutWidth.set(1180);
  expect(get(queueSidebarVisible)).toBe(true);
});

it('hides a collapsed queue while it still counts as fitting', () => {
  settingsStore.update((s) => ({ ...s, queueCollapsed: true }));
  expect(get(queueSidebarFits)).toBe(true);
  expect(get(queueSidebarVisible)).toBe(false);
  settingsStore.update((s) => ({ ...s, queueCollapsed: false }));
  expect(get(queueSidebarVisible)).toBe(true);
});

it('responds to viewport changes and cleans up the resize listener', () => {
  const width = vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(1400);
  const stop = startLayoutTracking();
  expect(get(queueSidebarVisible)).toBe(true);
  width.mockReturnValue(900);
  window.dispatchEvent(new Event('resize'));
  expect(get(queueSidebarVisible)).toBe(false);
  stop();
  width.mockReturnValue(1400);
  window.dispatchEvent(new Event('resize'));
  expect(get(queueSidebarVisible)).toBe(false);
});

it('opens the queue sidebar on Song and remembers the tab picked', () => {
  expect(get(queuePanelTab)).toBe('song');
  queuePanelTab.set('lyrics');
  expect(get(queuePanelTab)).toBe('lyrics');
  expect(updateSettings).toHaveBeenLastCalledWith({ queueTab: 'lyrics' });
  // A restart restores the saved tab; anything unknown falls back to Song.
  settingsStore.set({ ...DEFAULT_SETTINGS, queueTab: 'queue' });
  expect(get(queuePanelTab)).toBe('queue');
  settingsStore.set({ ...DEFAULT_SETTINGS, queueTab: 'nope' as never });
  expect(get(queuePanelTab)).toBe('song');
});
