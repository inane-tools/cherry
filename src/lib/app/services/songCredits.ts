// Song credits: dialog state plus the fetch that backs it.
//
// Credits are only available for some songs and require a second request, so
// the look-up is deferred until the user actually opens the dialog.

import { get, writable } from 'svelte/store';
import type { Track } from '$lib/core/models';
import { getSongCredits, type CreditSection } from '$lib/infra/ytmusic/InnertubeClient';
import { authStore } from './auth';

export interface CreditsState {
  open: boolean;
  track: Track | null;
  loading: boolean;
  sections: CreditSection[];
  /** Loaded, but the song has no credits. */
  empty: boolean;
  error: string;
}

const CLOSED: CreditsState = {
  open: false,
  track: null,
  loading: false,
  sections: [],
  empty: false,
  error: '',
};

export const songCreditsStore = writable<CreditsState>(CLOSED);

export async function openSongCredits(track: Track): Promise<void> {
  songCreditsStore.set({ ...CLOSED, open: true, track, loading: true });
  try {
    const sections = await getSongCredits(track.videoId, track.creditsBrowseId, get(authStore));
    songCreditsStore.update((s) =>
      s.track?.videoId !== track.videoId
        ? s
        : {
            ...s,
            loading: false,
            sections: sections ?? [],
            empty: !sections || sections.length === 0,
          },
    );
  } catch (e) {
    songCreditsStore.update((s) => ({
      ...s,
      loading: false,
      error: e instanceof Error ? e.message : String(e),
    }));
  }
}

export function closeSongCredits(): void {
  songCreditsStore.update((s) => ({ ...s, open: false }));
}

// ── Credits for the pinned queue's Song tab ─────────────────────────
// Loaded only while that tab shows the song, cached per video so switching
// tabs or tracks back and forth does not refetch.

export interface TrackCredits {
  videoId: string;
  loading: boolean;
  sections: CreditSection[];
  error: boolean;
}
export const trackCreditsStore = writable<TrackCredits | null>(null);
const creditsCache = new Map<string, CreditSection[]>();

export async function loadTrackCredits(track: Track): Promise<void> {
  if (get(trackCreditsStore)?.videoId === track.videoId) return;
  const cached = creditsCache.get(track.videoId);
  if (cached) { trackCreditsStore.set({ videoId: track.videoId, loading: false, sections: cached, error: false }); return; }
  trackCreditsStore.set({ videoId: track.videoId, loading: true, sections: [], error: false });
  try {
    const sections = (await getSongCredits(track.videoId, track.creditsBrowseId, get(authStore))) ?? [];
    creditsCache.set(track.videoId, sections);
    if (creditsCache.size > 32) creditsCache.delete(creditsCache.keys().next().value!);
    trackCreditsStore.update(state => state?.videoId === track.videoId ? { ...state, loading: false, sections } : state);
  } catch {
    trackCreditsStore.update(state => state?.videoId === track.videoId ? { ...state, loading: false, error: true } : state);
  }
}
