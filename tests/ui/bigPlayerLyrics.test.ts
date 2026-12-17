import { afterEach, expect, it, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import { get } from 'svelte/store';
vi.mock('$lib/app/services/settings', async () => {
  const { writable } = await import('svelte/store');
  const { DEFAULT_SETTINGS } = await import('$lib/infra/storage/settingsRepo');
  return { settingsStore: writable({ ...DEFAULT_SETTINGS }), updateSettings: vi.fn() };
});
import { settingsStore } from '$lib/app/services/settings';
import { DEFAULT_SETTINGS } from '$lib/infra/storage/settingsRepo';
import { playerExpanded, expandedPlayerPanel } from '$lib/app/services/layout';
import { playerStore, videoMode, videoPreferred } from '$lib/app/services/player';
import { lyricsStore } from '$lib/app/services/lyrics';
import { choosePlayerPanel } from '$lib/app/services/playerPanel';
import type { Track } from '$lib/core/models';
import PlayerBar from '../../src/lib/ui/chrome/PlayerBar.svelte';

const lines = { synced: true, lines: [{ text: 'First line', startSeconds: 1, endSeconds: 4 }] };
function track(videoId: string): Track {
  return { videoId, title: `Song ${videoId}`, artists: [], thumbnails: [{ url: `https://lh3.googleusercontent.com/${videoId}=w120-h120`, width: 120, height: 120 }] } as unknown as Track;
}

let component: ReturnType<typeof mount> | undefined;
const innerWidth = window.innerWidth;
afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  playerExpanded.set(false); expandedPlayerPanel.set('art');
  videoMode.set(false); videoPreferred.set(false);
  lyricsStore.set({ status: 'idle', data: null });
  playerStore.update(p => ({ ...p, status: 'idle', track: null }));
  window.innerWidth = innerWidth;
  document.body.innerHTML = '';
});

function open(settings: Partial<typeof DEFAULT_SETTINGS> = {}) {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  settingsStore.set({ ...DEFAULT_SETTINGS, ...settings });
  const shell = document.createElement('div'); document.body.append(shell);
  component = mount(PlayerBar, { target: shell });
  playerExpanded.set(true); flushSync();
  return shell;
}
function play(videoId: string, status: 'loading' | 'playing' = 'playing') {
  playerStore.update(p => ({ ...p, status, track: track(videoId) })); flushSync();
}

it('opens the Lyrics view when video is on but the song has no video', () => {
  open();
  videoPreferred.set(true);
  lyricsStore.set({ status: 'ready', data: lines });
  // Still looking for the video: no decision yet.
  play('a', 'loading');
  expect(get(expandedPlayerPanel)).toBe('art');
  // Plays as audio (no video found): Lyrics instead of the bare art.
  play('a');
  expect(get(expandedPlayerPanel)).toBe('lyrics');
  // The next song has a video: back to the Video view, as before.
  play('b', 'loading'); videoMode.set(true); flushSync();
  play('b');
  expect(get(expandedPlayerPanel)).toBe('art');
  // And the one after has none again.
  play('c', 'loading'); videoMode.set(false); flushSync();
  play('c');
  expect(get(expandedPlayerPanel)).toBe('lyrics');
});

it('opens it once per song, so switching back to Art stays', () => {
  open();
  videoPreferred.set(true);
  lyricsStore.set({ status: 'ready', data: lines });
  play('a');
  expect(get(expandedPlayerPanel)).toBe('lyrics');
  expandedPlayerPanel.set('art'); flushSync();
  playerStore.update(p => ({ ...p, status: 'paused' })); flushSync();
  expect(get(expandedPlayerPanel)).toBe('art');
});

it('keeps the art when lyrics are off, video is off, or the song has no lyrics', () => {
  open({ videoLyrics: false });
  videoPreferred.set(true);
  lyricsStore.set({ status: 'ready', data: lines });
  play('a');
  expect(get(expandedPlayerPanel)).toBe('art');
  settingsStore.update(s => ({ ...s, videoLyrics: true }));
  videoPreferred.set(false);
  play('b');
  expect(get(expandedPlayerPanel)).toBe('art');
  // Opened for the user, then no lyrics found: back to the art.
  videoPreferred.set(true);
  lyricsStore.set({ status: 'loading', data: null });
  play('c');
  expect(get(expandedPlayerPanel)).toBe('lyrics');
  lyricsStore.set({ status: 'missing', data: null }); flushSync();
  expect(get(expandedPlayerPanel)).toBe('art');
});

// The view the user picks with the tabs is theirs: the automatic Lyrics view
// above never moves them off it, even when it was already on screen.
it('keeps Lyrics picked over the automatic Lyrics view', () => {
  open();
  videoPreferred.set(true);
  lyricsStore.set({ status: 'ready', data: lines });
  play('a');
  expect(get(expandedPlayerPanel)).toBe('lyrics');
  choosePlayerPanel('lyrics'); flushSync();
  // A song with a video no longer returns to the Video view.
  play('b', 'loading'); videoMode.set(true); flushSync();
  play('b');
  expect(get(expandedPlayerPanel)).toBe('lyrics');
  // And a song without lyrics keeps the picked view.
  videoMode.set(false); lyricsStore.set({ status: 'loading', data: null });
  play('c');
  lyricsStore.set({ status: 'missing', data: null }); flushSync();
  expect(get(expandedPlayerPanel)).toBe('lyrics');
});

it('keeps Lyrics picked while the automatic view waits for lyrics', () => {
  open();
  videoPreferred.set(true);
  lyricsStore.set({ status: 'loading', data: null });
  play('a');
  expect(get(expandedPlayerPanel)).toBe('lyrics');
  choosePlayerPanel('lyrics'); flushSync();
  lyricsStore.set({ status: 'missing', data: null }); flushSync();
  expect(get(expandedPlayerPanel)).toBe('lyrics');
});

it('reopens on the same view as the first open for the same song', () => {
  open();
  videoPreferred.set(true);
  lyricsStore.set({ status: 'ready', data: lines });
  play('a');
  expect(get(expandedPlayerPanel)).toBe('lyrics');
  playerExpanded.set(false); flushSync(); playerExpanded.set(true); flushSync();
  expect(get(expandedPlayerPanel)).toBe('lyrics');
  // Art picked for this song stays picked when the player opens again.
  choosePlayerPanel('art'); flushSync();
  playerExpanded.set(false); flushSync(); playerExpanded.set(true); flushSync();
  expect(get(expandedPlayerPanel)).toBe('art');
});

it('returns to the picked view when video is turned off under the automatic Lyrics view', () => {
  open();
  videoPreferred.set(true);
  lyricsStore.set({ status: 'ready', data: lines });
  play('a');
  expect(get(expandedPlayerPanel)).toBe('lyrics');
  videoPreferred.set(false); flushSync();
  expect(get(expandedPlayerPanel)).toBe('art');
});

it('leaves the Queue view alone when a song has no video', () => {
  open();
  videoPreferred.set(true);
  expandedPlayerPanel.set('queue');
  play('a');
  expect(get(expandedPlayerPanel)).toBe('queue');
});

it('puts the art beside the lyrics on a wide window, at the Art view’s size', () => {
  window.innerWidth = 1280;
  const shell = open();
  lyricsStore.set({ status: 'ready', data: lines });
  play('a');
  expandedPlayerPanel.set('lyrics'); flushSync();
  const layout = shell.querySelector('[data-lyrics-layout]')!;
  expect(layout.getAttribute('data-lyrics-layout')).toBe('beside-art');
  const frame = layout.querySelector('[data-lyrics-art]')!;
  // The Art view's frame and square, so the same 22rem cap and padding.
  expect(frame.classList.contains('art-frame')).toBe(true);
  expect(frame.querySelector('.player-square-art img')).not.toBeNull();
  expect(layout.querySelector('[role="region"][aria-label="Lyrics"]')).not.toBeNull();
  // The column widens to fit both.
  expect(layout.closest('.max-w-\\[68rem\\]')).not.toBeNull();
});

it('puts the art beside the queue too when the window is wide enough', () => {
  window.innerWidth = 1280;
  const shell = open();
  play('a');
  expandedPlayerPanel.set('queue'); flushSync();
  const layout = shell.querySelector('[data-queue-layout="beside-art"]')!;
  expect(layout.querySelector('[data-queue-art].art-frame .player-square-art img')).not.toBeNull();
  expect(layout.closest('.max-w-\\[68rem\\]')).not.toBeNull();
  // Narrow: the queue alone, as before.
  window.innerWidth = 800; window.dispatchEvent(new Event('resize')); flushSync();
  expect(shell.querySelector('[data-queue-layout]')).toBeNull();
  expect(shell.querySelector('.player-square-art')).toBeNull();
  expect(shell.querySelector('.max-w-2xl')).not.toBeNull();
  window.innerWidth = 1280;
});

it('keeps lyrics alone in one column on a narrow window', () => {
  window.innerWidth = 800;
  const shell = open();
  lyricsStore.set({ status: 'ready', data: lines });
  play('a');
  expandedPlayerPanel.set('lyrics'); flushSync();
  expect(shell.querySelector('[data-lyrics-layout]')!.getAttribute('data-lyrics-layout')).toBe('stacked');
  expect(shell.querySelector('[data-lyrics-art]')).toBeNull();
  expect(shell.querySelector('.player-square-art')).toBeNull();
  expect(shell.querySelector('.max-w-2xl [role="region"][aria-label="Lyrics"]')).not.toBeNull();
  // Widening the window brings the art in.
  window.innerWidth = 1280; window.dispatchEvent(new Event('resize')); flushSync();
  expect(shell.querySelector('[data-lyrics-art] .player-square-art')).not.toBeNull();
});

it('starts timed lyrics at the centre of the view, with room below the last line', () => {
  const shell = open();
  lyricsStore.set({ status: 'ready', data: { synced: true, lines: [{ text: 'First line', startSeconds: 1, endSeconds: 4 }, { text: 'Last line', startSeconds: 4 }] } });
  play('a');
  expandedPlayerPanel.set('lyrics'); flushSync();
  const region = shell.querySelector<HTMLElement>('[role="region"][aria-label="Lyrics"]')!;
  expect(region.classList.contains('centred-lyrics')).toBe(true);
  // Half a view of room before the first line and after the last.
  expect(region.firstElementChild!.hasAttribute('data-lyrics-edge')).toBe(true);
  expect(region.lastElementChild!.hasAttribute('data-lyrics-edge')).toBe(true);
  // Untimed lyrics are read from the top, as before.
  lyricsStore.set({ status: 'ready', data: { synced: false, lines: [{ text: 'Plain line' }] } }); flushSync();
  expect(shell.querySelector('[data-lyrics-edge]')).toBeNull();
});

it('centres the lyrics notes in the Lyrics view', () => {
  const shell = open();
  play('a');
  expandedPlayerPanel.set('lyrics');
  lyricsStore.set({ status: 'missing', data: null }); flushSync();
  const note = shell.querySelector<HTMLElement>('[data-lyrics-note]')!;
  expect(note.textContent).toContain('aren’t available');
  expect(note.classList.contains('my-auto')).toBe(true);
  expect(note.parentElement!.classList.contains('flex-col')).toBe(true);
  lyricsStore.set({ status: 'idle', data: null }); expandedPlayerPanel.set('art'); flushSync();
});
