// Search floats above the current page instead of navigating, so it never
// disturbs the page history (the sidebar/top bar stay put underneath).
// Settings is a page now (navigation.ts); its helpers are re-exported here.

import { writable } from 'svelte/store';
import { resetSearchSession } from './searchSession';

export { settingsOpen, openSettings, closeSettings } from './navigation';
export const searchOpen = writable(false);

export function openSearch(): void {
  searchOpen.set(true);
}
export function closeSearch(): void {
  searchOpen.set(false);
  resetSearchSession();
}
