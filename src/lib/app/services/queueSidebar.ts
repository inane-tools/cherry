import { derived, writable } from 'svelte/store';
import { layoutWidth } from './layout';
import { settingsStore, updateSettings } from './settings';
import type { CherrySettings as Settings } from '$lib/infra/storage/settingsRepo';

/** Default width of the pinned queue; the user can drag it between the limits. */
export const QUEUE_SIDEBAR_WIDTH = 320;
export const QUEUE_SIDEBAR_MIN = 260;
export const QUEUE_SIDEBAR_MAX = 480;
/** The page keeps at least this much room beside both rails. */
const PAGE_MIN = 540;

export function clampQueueWidth(width: number | undefined): number {
  return Math.min(QUEUE_SIDEBAR_MAX, Math.max(QUEUE_SIDEBAR_MIN, width || QUEUE_SIDEBAR_WIDTH));
}

function leftRailWidth(settings: Settings): number {
  // Compact: 56px, a 40px tile with 8px on each side (Sidebar's w-14).
  return settings.compactSidebar ? 56 : Math.min(440, Math.max(176, settings.sidebarWidth || 240));
}

/** The widest the queue may be dragged in this window: it never squeezes the
 *  page below PAGE_MIN, which would hide the queue again once saved. */
export function queueWidthLimit(windowWidth: number, settings: Settings): number {
  return Math.max(QUEUE_SIDEBAR_MIN, Math.min(QUEUE_SIDEBAR_MAX, windowWidth - leftRailWidth(settings) - PAGE_MIN));
}

/** The pinned queue's tab. While the pinned queue shows, lyrics live in its
 *  Lyrics tab instead of the line above the player bar (CompactPlayer), and
 *  the player bar's lyrics button switches to that tab (PlaybackExtras). */
export type QueuePanelTab = 'song' | 'lyrics' | 'queue';
const PANEL_TABS: readonly QueuePanelTab[] = ['song', 'lyrics', 'queue'];
const savedTab = derived(settingsStore, ($settings): QueuePanelTab =>
  PANEL_TABS.includes($settings.queueTab) ? $settings.queueTab : 'song');
export const queuePanelTab = {
  subscribe: savedTab.subscribe,
  /** Shows the tab at once, then saves it so it opens there next time. */
  set(tab: QueuePanelTab): void {
    settingsStore.update(settings => ({ ...settings, queueTab: tab }));
    void updateSettings({ queueTab: tab });
  },
};

/** Width while the user drags the queue's edge; null otherwise. */
export const queueResizeWidth = writable<number | null>(null);

/** The pinned queue's current width: the live drag, else the saved width. */
export const queueSidebarWidth = derived(
  [settingsStore, queueResizeWidth],
  ([$settings, $resize]) => $resize ?? clampQueueWidth($settings.queueWidth),
);

// Reserve enough space for the page and player beside both rails. Uses the
// saved width, so the queue does not blink out mid-drag.
/** "Always show queue" is on and the queue has room, collapsed or not. */
export const queueSidebarFits = derived(
  [layoutWidth, settingsStore],
  ([$width, $settings]) => $width >= Math.max(820, leftRailWidth($settings) + clampQueueWidth($settings.queueWidth) + PAGE_MIN),
);
/** The pinned queue is on screen: it fits and was not collapsed from its header. */
export const queueSidebarVisible = derived(
  [queueSidebarFits, settingsStore],
  ([$fits, $settings]) => $fits && !$settings.queueCollapsed,
);
