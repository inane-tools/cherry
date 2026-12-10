import { derived, get, writable } from 'svelte/store';
import type { Album, AppView, ArtistRef, Playlist } from '$lib/core/models';
import { searchQuery, searchRequest } from './searchSession';
export { searchQuery, searchRequest, searchResultsStore } from './searchSession';
import { openSearch } from './overlays';
import { playerExpanded } from './layout';
import { pageVisitStore } from './pageVisit';

/**
 * A navigable page. Entity pages (playlist/artist/album) carry the entity that
 * was clicked, so Back restores exactly what the user was looking at rather
 * than whichever one happened to be opened last.
 */
export type Page =
  | { view: 'home' }
  | { view: 'explore' }
  | { view: 'library' }
  | { view: 'search' }
  | { view: 'settings' }
  | { view: 'about' }
  | { view: 'playlist'; entity: Playlist }
  | { view: 'artist'; entity: ArtistRef }
  | { view: 'album'; entity: Album }
  | { view: 'browse'; entity: { browseId: string; title: string; params?: string; kind?: 'profile' | 'mix'; endpoint?: import('$lib/core/models').RadioEndpoint; thumbnails?: import('$lib/core/models').Thumbnail[] } };

export const pageStore = writable<Page>({ view: 'home' });
export const canGoBack = writable(false);

const MAX_HISTORY = 64;
type HistoryEntry = { page: Page; visit: object };
let history: HistoryEntry[] = [];
let future: HistoryEntry[] = [];

function syncHistoryFlags(): void {
  canGoBack.set(history.length > 0);
}

/** Stable identity for a page, used to avoid pushing duplicates. */
export function pageKey(page: Page): string {
  switch (page.view) {
    case 'playlist':
      return page.entity.browseId;
    case 'album':
      return page.entity.browseId;
    case 'browse':
      return `${page.entity.browseId}:${page.entity.params ?? ''}`;
    case 'artist':
      return page.entity.browseId ?? page.entity.name;
    default:
      return page.view;
  }
}

/** Navigate to a page, remembering where we came from. */
export function openPage(page: Page): void {
  // Explicit navigation reveals the requested page, including Home when it
  // is already current. Floating Search/Settings overlays can stay over the player.
  playerExpanded.set(false);
  const current = get(pageStore);
  // Re-opening the same page should not add history (otherwise Back appears
  // broken: one press just returns to the identical page).
  if (pageKey(page) === pageKey(current)) {
    pageStore.set(page);
    // Re-opening the current page is still a navigation: the forward stack no
    // longer leads anywhere the user would expect (browser semantics).
    future = [];
    syncHistoryFlags();
    return;
  }
  history = [...history, { page: current, visit: get(pageVisitStore).token }].slice(-MAX_HISTORY);
  // A fresh navigation invalidates the forward stack.
  future = [];
  pageVisitStore.set({ token: {}, restore: false });
  pageStore.set(page);
  syncHistoryFlags();
}

/** Simple view navigation (home / explore / library / settings / about pages, overlay search). */
export function go(view: Extract<AppView, 'home' | 'explore' | 'library' | 'search' | 'settings' | 'about'>): void {
  // Search is a floating overlay, not a page.
  if (view === 'search') return openSearch();
  openPage({ view });
}

// Settings is an ordinary page in the content area (Back returns from it).
// overlays.ts re-exports these, so callers that treated it as an overlay
// (shortcuts, tray, the sign-in gate) keep working; the gate shows the same
// page in a floating panel because the content area sits behind it.
export const settingsOpen = derived(pageStore, page => page.view === 'settings');
export function openSettings(): void {
  openPage({ view: 'settings' });
}
/** Leave Settings for the page it was opened from (Home without one). */
export function closeSettings(): void {
  if (get(pageStore).view !== 'settings') return;
  if (history.length) back();
  else openPage({ view: 'home' });
}

/** Go back one page (no-op at the start of the history). */
export function back(): void {
  const previous = history.pop();
  if (!previous) return;
  playerExpanded.set(false);
  future = [{ page: get(pageStore), visit: get(pageVisitStore).token }, ...future].slice(0, MAX_HISTORY);
  pageVisitStore.set({ token: previous.visit, restore: true });
  pageStore.set(previous.page);
  syncHistoryFlags();
}

/** Go forward again after a Back (no-op with nothing to redo). */
export function forward(): void {
  const next = future.shift();
  if (!next) return;
  playerExpanded.set(false);
  history = [...history, { page: get(pageStore), visit: get(pageVisitStore).token }].slice(-MAX_HISTORY);
  pageVisitStore.set({ token: next.visit, restore: true });
  pageStore.set(next.page);
  syncHistoryFlags();
}

/** A deleted playlist must not reappear through Back/Forward. */
export function forgetPlaylistPage(browseId: string): void {
  const keep = (page: Page) => page.view !== 'playlist' || page.entity.browseId !== browseId;
  history = history.filter(entry => keep(entry.page));
  future = future.filter(entry => keep(entry.page));
  if (!keep(get(pageStore))) {
    playerExpanded.set(false);
    pageVisitStore.set({ token: {}, restore: false });
    pageStore.set({ view: 'home' });
  }
  syncHistoryFlags();
}

/**
 * Wire the mouse's Back/Forward (X1/X2) buttons to app navigation.
 *
 * Chromium reports the extra buttons as `button` 3 (back) and 4 (forward).
 * Returns a cleanup function.
 */
export function startMouseNavigation(): () => void {
  const onPress = (event: MouseEvent) => {
    if (event.button === 3) {
      event.preventDefault();
      back();
    } else if (event.button === 4) {
      event.preventDefault();
      forward();
    }
  };
  window.addEventListener('mouseup', onPress);
  return () => window.removeEventListener('mouseup', onPress);
}

// ── Search ──────────────────────────────────────────────────────

let requestId = 0;

/** Commit a search from anywhere (top bar, shortcut) and open the popup. */
export function requestSearch(query: string): void {
  const q = query.trim();
  if (!q) return;
  searchQuery.set(q);
  searchRequest.set({ query: q, id: ++requestId });
  openSearch();
}
