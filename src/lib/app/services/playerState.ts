// Player stores. Kept free of behaviour so the OS integration (osStatus.ts)
// and the player core (player.ts) can share them without importing each other.
import { writable } from 'svelte/store';
import type { PlaybackState } from '$lib/core/models';

export const playerStore = writable<PlaybackState>({
  status: 'idle',
  track: null,
  positionSeconds: 0,
  durationSeconds: 0,
  volume: 0.8,
  muted: false,
});

export const videoMode = writable(false);
/** User preference survives tracks that temporarily have no music video. */
export const videoPreferred = writable(false);
export const videoReady = writable(false);
/** Waiting for media bytes, independently of whether playback was requested. */
export const playbackBuffering = writable(false);
export const videoResolution = writable<number | null>(null);

/**
 * "Stop after this track" (the sleep timer's end-of-track mode). Checked when a
 * track ends: the queue still advances, but the next track is only cued, not
 * played.
 */
export const stopAfterTrack = writable(false);
