import { beforeEach, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '$lib/infra/storage/settingsRepo';

vi.mock('./platform', () => ({ isDesktop: () => true, invokeSafe: vi.fn() }));
vi.mock('./settings', async () => {
  const { writable } = await import('svelte/store');
  const { DEFAULT_SETTINGS } = await import('$lib/infra/storage/settingsRepo');
  return { settingsStore: writable({ ...DEFAULT_SETTINGS }) };
});
import { settingsStore } from './settings';
import { invokeSafe } from './platform';
import { openDevTools } from './devtools';

beforeEach(() => {
  vi.clearAllMocks();
  settingsStore.set({ ...DEFAULT_SETTINGS });
});

it('opens DevTools only once the developer tools switch is on, with no unlock step', async () => {
  // The Developer options are always listed, so the switch is the only gate.
  expect(DEFAULT_SETTINGS).not.toHaveProperty('developerUnlocked');
  expect(await openDevTools()).toBe(false);
  expect(invokeSafe).not.toHaveBeenCalled();
  settingsStore.update(s => ({ ...s, devToolsEnabled: true }));
  expect(await openDevTools()).toBe(true);
  expect(invokeSafe).toHaveBeenCalledWith('open_devtools');
});
