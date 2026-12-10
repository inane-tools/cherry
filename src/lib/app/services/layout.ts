// Window layout state: narrow mode (sidebar collapses into a drawer), the
// drawer itself, and whether the player bar is expanded.

import { writable } from 'svelte/store';

/** The sidebar is 15rem + content; below this the rail becomes a drawer. */
const NARROW_MAX_WIDTH = 820;

/** True when the window is too narrow for the inline playlist rail. */
export const narrowLayout = writable(false);
/** Available width in CSS pixels, accounting for the app's zoom. */
export const layoutWidth = writable(0);
/** Whether the drawer rail is open in narrow mode. */
export const sidebarDrawerOpen = writable(false);
/** Whether the player bar is expanded into the bottom card. */
export const playerExpanded = writable(false);
/** Measured compact player height, shared by both floating rails. */
export const compactPlayerHeight = writable(88);
/** Gap (px) between the compact player and the window's bottom edge: none,
 *  it is a flush full-width bar like the title bar. */
export const COMPACT_PLAYER_INSET = 0;
export type PlayerPanel = 'art' | 'lyrics' | 'queue';
/** The big player's current view. The user's own pick is also saved
 *  (playerPanel.ts); automatic switches only change this. */
export const expandedPlayerPanel = writable<PlayerPanel>('art');
/** The big player's view tabs sit in a row under the title bar, because the
 *  bar is too narrow for them (Titlebar measures, `playerTabsFit.ts`); the
 *  player then starts below that row. */
export const playerTabsBelow = writable(false);

export function closeSidebarDrawer(): void {
  sidebarDrawerOpen.set(false);
}
export function toggleSidebarDrawer(): void {
  sidebarDrawerOpen.update((v) => !v);
}

/** Begin tracking the window width. Returns a cleanup function. */
export function startLayoutTracking(): () => void {
  const update = () => {
    layoutWidth.set(window.innerWidth);
    const narrow = window.innerWidth < NARROW_MAX_WIDTH;
    narrowLayout.set(narrow);
    // Leaving narrow mode should never leave the drawer "open" behind the rail.
    if (!narrow) sidebarDrawerOpen.set(false);
  };
  update();
  window.addEventListener('resize', update);
  return () => window.removeEventListener('resize', update);
}
