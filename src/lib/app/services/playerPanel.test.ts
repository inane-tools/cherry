import { expect, it, vi } from 'vitest';
import { get, writable } from 'svelte/store';
vi.mock('./settings', () => ({ settingsStore: writable({ playerPanel: 'art' }), updateSettings: vi.fn() }));
import { settingsStore, updateSettings } from './settings';
import { expandedPlayerPanel } from './layout';
import { choosePlayerPanel, savedPlayerPanel } from './playerPanel';

it('shows and saves the view the user picks, and reads back only known views', () => {
  choosePlayerPanel('queue');
  expect(get(expandedPlayerPanel)).toBe('queue');
  expect(savedPlayerPanel()).toBe('queue');
  expect(updateSettings).toHaveBeenCalledWith({ playerPanel: 'queue' });
  settingsStore.set({ playerPanel: 'video' } as never);
  expect(savedPlayerPanel()).toBe('art');
});
