import { afterEach, expect, it } from 'vitest';
import { get } from 'svelte/store';
import { playerTabsFit, watchPlayerTabs } from './playerTabsFit';
import { playerTabsBelow } from '$lib/app/services/layout';

afterEach(() => playerTabsBelow.set(false));

it('fits the tabs only when the wider side group still fits in its half of the bar', () => {
  // Tabs 190, back button 40, video controls + window buttons 280, gaps 8.
  const bar = { left: 40, right: 280, tabs: 190, gap: 8 };
  expect(playerTabsFit({ ...bar, width: 1366 })).toBe(true);
  expect(playerTabsFit({ ...bar, width: 190 + 2 * 280 + 16 })).toBe(true);
  expect(playerTabsFit({ ...bar, width: 190 + 2 * 280 + 15 })).toBe(false);
  // The right side decides even when the left is narrow.
  expect(playerTabsFit({ ...bar, left: 0, width: 700 })).toBe(false);
});

it('clears the below-the-bar placement when the bar leaves the big player', () => {
  const header = document.createElement('header');
  const watcher = watchPlayerTabs(header, false);
  playerTabsBelow.set(true);
  watcher.update(true);
  watcher.update(false);
  expect(get(playerTabsBelow)).toBe(false);
  watcher.destroy();
});
