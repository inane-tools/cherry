// The YouTube Music home feed for the active channel: first page, "load more"
// continuations and the mood/genre filter chips. playlists.ts re-exports all of
// this and calls resetHomeFeed when the account or channel changes.
import { get, writable } from 'svelte/store';
import type { AccountProfile } from '$lib/core/models';
import { withHomeProfile } from '$lib/core/listenAgain';
import { authIdentity } from '$lib/infra/ytmusic/authContext';
import { getActiveChannel, getHomePage } from '$lib/infra/ytmusic/InnertubeClient';
import type { HomeSection, HomeFilter } from '$lib/infra/ytmusic/rawHome';
import { cacheClear } from '$lib/infra/storage/cache';
import { authStore } from './auth';
import { initChannel } from './account';

export const homeSectionsStore = writable<HomeSection[]>([]);
export const homeLoading = writable(false);
export const homeContinuationStore = writable<string | null>(null);
export const homeMoreLoading = writable(false);
export const homeMoreError = writable('');
export const homeFiltersStore = writable<HomeFilter[]>([]);
export const homeFilterStore = writable<HomeFilter | null>(null);

let homeInflight: Promise<void> | null = null;
let moreInflight: Promise<void> | null = null;
let homeGeneration = 0;
let homeProfile: AccountProfile | null = null;
const homeTokens = new Set<string>();

/**
 * Drop every home request in flight and the feed's paging state. Called by
 * playlists.ts whenever it invalidates loads (sign-in, account or channel
 * switch), so a response from the old context can never land.
 */
export function resetHomeFeed(): void {
  homeInflight = null;
  moreInflight = null;
  homeGeneration++;
  homeProfile = null;
  homeFilterStore.set(null);
  homeFiltersStore.set([]);
  homeTokens.clear();
  homeContinuationStore.set(null);
  homeMoreLoading.set(false);
  homeMoreError.set('');
  homeLoading.set(false);
}

/** Loads the real YouTube Music home feed for the active channel. */
export function loadHome(): Promise<void> {
  const session = get(authStore);
  if (!session) {
    homeSectionsStore.set([]);
    return Promise.resolve();
  }
  if (homeInflight) return homeInflight;
  const homeId = ++homeGeneration;
  let channel: string | undefined;
  const stale = () => homeId !== homeGeneration || authIdentity(get(authStore)) !== authIdentity(session)
    || (channel !== undefined && channel !== getActiveChannel());
  homeInflight = (async () => {
    homeLoading.set(true);
    try {
      const profile = await initChannel();
      if (stale()) return;
      channel = getActiveChannel();
      const page = await getHomePage(session, undefined, get(homeFilterStore));
      if (stale()) return;
      homeProfile = profile;
      homeSectionsStore.set(withHomeProfile(page.sections, profile));
      homeTokens.clear();
      homeContinuationStore.set(page.continuation);
      homeMoreError.set('');
      if (page.filters?.length) homeFiltersStore.set(page.filters);
    } catch (e) {
      if (stale()) return;
      // eslint-disable-next-line no-console
      console.error('[cherry] home feed failed:', e);
      homeSectionsStore.set([]);
    } finally {
      if (homeId === homeGeneration) {
        homeLoading.set(false);
        homeInflight = null;
      }
    }
  })();
  return homeInflight;
}

/** Load another feed page on demand; discard responses from an old account. */
export function loadMoreHome(): Promise<void> {
  const session = get(authStore);
  const token = get(homeContinuationStore);
  if (!session || !token || homeTokens.has(token)) return Promise.resolve();
  if (moreInflight) return moreInflight;
  const homeId = homeGeneration;
  const channel = getActiveChannel();
  const stale = () => homeId !== homeGeneration || authIdentity(get(authStore)) !== authIdentity(session) || getActiveChannel() !== channel;
  homeMoreLoading.set(true);
  homeMoreError.set('');
  let run: Promise<void> | undefined;
  run = (async () => {
    try {
      const page = await getHomePage(session, token, get(homeFilterStore));
      if (stale()) return;
      homeTokens.add(token);
      const key = (section: HomeSection) => JSON.stringify([section.title, section.cards.map((c) => c.browseId), section.songs.map((s) => s.videoId)]);
      homeSectionsStore.update((sections) => {
        const seen = new Set(sections.map(key));
        return withHomeProfile([...sections, ...page.sections.filter((section) => { const identity = key(section); if (seen.has(identity)) return false; seen.add(identity); return true; })], homeProfile);
      });
      homeContinuationStore.set(page.continuation && !homeTokens.has(page.continuation) && homeTokens.size < 20 ? page.continuation : null);
    } catch { if (!stale()) homeMoreError.set('Could not load more recommendations. Try again.'); }
    finally { if (!stale()) homeMoreLoading.set(false); if (moreInflight === run) moreInflight = null; }
  })();
  moreInflight = run;
  return run;
}

export function refreshHome(): Promise<void> {
  cacheClear(`home:${getActiveChannel()}:`);
  return loadHome();
}

export function selectHomeFilter(filter: HomeFilter | null): Promise<void> {
  homeGeneration++;
  homeInflight = null;
  moreInflight = null;
  homeTokens.clear();
  homeContinuationStore.set(null);
  homeMoreLoading.set(false);
  homeMoreError.set('');
  homeFilterStore.set(filter);
  homeSectionsStore.set([]);
  return loadHome();
}
