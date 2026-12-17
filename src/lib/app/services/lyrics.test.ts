import { beforeEach, expect, it, vi } from 'vitest';
import { get, writable } from 'svelte/store';
const mocks = vi.hoisted(() => ({ fetch: vi.fn(), timing: vi.fn(), videoTiming: vi.fn() }));
vi.mock('$lib/infra/ytmusic/lyricsTiming', () => ({ lookupLyrics: mocks.timing }));
vi.mock('$lib/infra/ytmusic/InnertubeClient', async () => ({ getTrackLyrics: mocks.fetch, getActiveChannel: () => 'channel',
  getVideoTiming: mocks.videoTiming, retimeLyrics: (await import('$lib/infra/ytmusic/videoTiming')).retimeLyrics }));
vi.mock('./queue', () => ({ currentItem: writable(null) }));
vi.mock('./player', () => ({ playerStore: writable({ track: { videoId: 'a' } }), videoMode: writable(false) }));
vi.mock('./auth', () => ({ authStore: writable<unknown>({ cookie: 'one' }) }));
vi.mock('./account', () => ({ activeChannelStore: writable(null) }));
vi.mock('./settings', () => ({ settingsStore: writable({ lyricsEnabled: true }), updateSettings: vi.fn() }));
import { playerStore, videoMode } from './player';
import { currentItem as queuedItem } from './queue';
import type { Writable } from 'svelte/store';
const currentItem = queuedItem as unknown as Writable<unknown>;
import { authStore } from './auth';
import { settingsStore, updateSettings } from './settings';
import { activeLyricAt, lyricsStore, startLyrics, toggleLyrics } from './lyrics';
const data = { synced: true, lines: [{ text: 'First', startSeconds: 1, endSeconds: 3 }, { text: 'Second', startSeconds: 5, endSeconds: 7 }] };
it('shows nothing when neither lyrics source has a result', async () => {
  authStore.set({ kind: 'cookie', cookie: 'missing', savedAt: 0 });
  settingsStore.update(s => ({ ...s }));
  mocks.fetch.mockResolvedValue(null);
  const stop = startLyrics();
  try {
    await vi.waitFor(() => expect(get(lyricsStore)).toEqual({ status: 'missing', data: null }));
    expect(mocks.timing).toHaveBeenCalledOnce();
    expect(mocks.fetch).toHaveBeenCalledOnce();
  } finally { stop(); }
});
beforeEach(() => {
  mocks.fetch.mockReset(); mocks.timing.mockReset().mockResolvedValue(null);
  mocks.videoTiming.mockReset().mockResolvedValue(null);
});
it('finds LRCLIB lyrics before the strip is enabled and does not reload when toggled', async () => {
  authStore.set({ kind: 'cookie', cookie: 'lookup-off-test', savedAt: 0 });
  settingsStore.update(s => ({ ...s, lyricsEnabled: false }));
  mocks.fetch.mockResolvedValue(null);
  mocks.timing.mockResolvedValue(data);
  const stop = startLyrics();
  try {
    await vi.waitFor(() => expect(get(lyricsStore)).toEqual({ status: 'ready', data }));
    settingsStore.update(s => ({ ...s, lyricsEnabled: true }));
    expect(get(lyricsStore).status).toBe('ready');
    expect(mocks.fetch).not.toHaveBeenCalled();
    expect(mocks.timing).toHaveBeenCalledOnce();
  } finally { stop(); }
});
it('serializes quick lyrics toggles instead of saving the same stale value twice', async () => {
  settingsStore.update(s => ({ ...s, lyricsEnabled: false }));
  vi.mocked(updateSettings).mockImplementation(async patch => { settingsStore.update(s => ({ ...s, ...patch })); });
  vi.mocked(updateSettings).mockClear();
  toggleLyrics(); toggleLyrics();
  await vi.waitFor(() => expect(updateSettings).toHaveBeenCalledTimes(2));
  expect(updateSettings).toHaveBeenNthCalledWith(1, { lyricsEnabled: true });
  expect(updateSettings).toHaveBeenNthCalledWith(2, { lyricsEnabled: false });
  expect(get(settingsStore).lyricsEnabled).toBe(false);
});
it('does not publish untimed lyrics as ready while synchronized lyrics are still loading', async () => {
  authStore.set({ kind: 'cookie', cookie: 'timing-test', savedAt: 0 });
  settingsStore.update(s => ({ ...s, lyricsEnabled: true }));
  const plain = { synced: false, lines: [{ text: 'First' }] };
  mocks.fetch.mockResolvedValue(plain);
  let resolve!: (value: typeof data | null) => void;
  mocks.timing.mockImplementation(() => new Promise(done => { resolve = done; }));
  const stop = startLyrics();
  try {
    await vi.waitFor(() => expect(mocks.timing).toHaveBeenCalledOnce());
    expect(get(lyricsStore)).toEqual({ status: 'loading', data: null });
    expect(mocks.fetch).not.toHaveBeenCalled();
    resolve(data);
    await vi.waitFor(() => expect(get(lyricsStore)).toEqual({ status: 'ready', data }));
  } finally { stop(); }
});
it('only publishes the untimed result after timing lookup confirms there is none', async () => {
  authStore.set({ kind: 'cookie', cookie: 'plain-test', savedAt: 0 });
  settingsStore.update(s => ({ ...s, lyricsEnabled: true }));
  const plain = { synced: false, lines: [{ text: 'First' }] };
  mocks.fetch.mockResolvedValue(plain);
  let resolve!: (value: null) => void;
  mocks.timing.mockImplementation(() => new Promise(done => { resolve = done; }));
  const stop = startLyrics();
  try {
    await vi.waitFor(() => expect(mocks.timing).toHaveBeenCalledOnce());
    expect(get(lyricsStore).status).toBe('loading');
    resolve(null);
    await vi.waitFor(() => expect(get(lyricsStore)).toEqual({ status: 'ready', data: plain }));
  } finally { stop(); }
});
it('keeps synced lyrics in video mode only when they are timed to the video', async () => {
  authStore.set({ kind: 'cookie', cookie: 'video-mode', savedAt: 0 });
  settingsStore.update(s => ({ ...s }));
  const pending: ((value: typeof data) => void)[] = [];
  mocks.fetch.mockImplementation(() => new Promise(resolve => pending.push(resolve)));
  const stop = startLyrics();
  try {
    await vi.waitFor(() => expect(mocks.fetch).toHaveBeenCalledOnce());
    // The music video plays: the song's lyrics (YouTube's, timed to the
    // album track) are dropped; LRCLIB is asked with the video's length.
    mocks.timing.mockResolvedValue(data);
    playerStore.set({ track: { videoId: 'v', title: 'T', artists: [{ name: 'A' }] }, durationSeconds: 245 } as never);
    videoMode.set(true);
    pending[0](data);
    await vi.waitFor(() => expect(get(lyricsStore)).toEqual({ status: 'ready', data }));
    expect(mocks.timing).toHaveBeenLastCalledWith(expect.objectContaining({ videoId: 'v' }), 245, expect.anything());
    expect(mocks.fetch).toHaveBeenCalledOnce(); // never YouTube's for the video
  } finally { stop(); videoMode.set(false); playerStore.set({ track: { videoId: 'a' } } as never); }
});
it('in video mode, passes the song\'s lyrics on untimed when none are timed to the video', async () => {
  authStore.set({ kind: 'cookie', cookie: 'video-untimed', savedAt: 0 });
  mocks.fetch.mockResolvedValue(data);
  videoMode.set(true);
  const stop = startLyrics();
  try {
    // No LRCLIB match for the video's length: YouTube's lyrics (timed to the
    // album track) come through with their timing dropped, for the Lyrics
    // view rather than captions.
    await vi.waitFor(() => expect(get(lyricsStore)).toEqual({ status: 'ready', data: {
      synced: false, lines: [{ text: 'First' }, { text: 'Second' }] } }));
    stop();
    // LRCLIB's plain lyrics are used as they are, without asking YouTube.
    mocks.fetch.mockClear();
    mocks.timing.mockResolvedValue({ synced: false, lines: [{ text: 'Plain' }] });
    authStore.set({ kind: 'cookie', cookie: 'video-untimed-2', savedAt: 0 });
    const again = startLyrics();
    await vi.waitFor(() => expect(get(lyricsStore)).toEqual({ status: 'ready', data: { synced: false, lines: [{ text: 'Plain' }] } }));
    again();
    expect(mocks.fetch).not.toHaveBeenCalled();
    // Nothing anywhere: no lyrics.
    mocks.timing.mockResolvedValue(null); mocks.fetch.mockResolvedValue(null);
    authStore.set({ kind: 'cookie', cookie: 'video-untimed-3', savedAt: 0 });
    const third = startLyrics();
    await vi.waitFor(() => expect(get(lyricsStore)).toEqual({ status: 'missing', data: null }));
    third();
  } finally { stop(); videoMode.set(false); }
});
it('respects instrumental gaps and seeking backwards', () => {
  expect(activeLyricAt(data, 0)).toBe(-1); expect(activeLyricAt(data, 2)).toBe(0);
  expect(activeLyricAt(data, 4)).toBe(-1); expect(activeLyricAt(data, 6)).toBe(1);
  expect(activeLyricAt(data, 2)).toBe(0);
});
it('ignores old-track responses and does not refetch on position updates', async () => {
  const pending: ((value: typeof data) => void)[] = [];
  mocks.fetch.mockImplementation(() => new Promise(resolve => pending.push(resolve)));
  const stop = startLyrics();
  try {
    // LRCLIB is asked first (no match here), so YouTube's request follows a tick later.
    await vi.waitFor(() => expect(pending).toHaveLength(1));
    playerStore.update(s => ({ ...s, track: { ...s.track!, videoId: 'b' } }));
    await vi.waitFor(() => expect(pending).toHaveLength(2));
    pending[0](data); await Promise.resolve();
    expect(get(lyricsStore).status).toBe('loading');
    pending[1](data);
    await vi.waitFor(() => expect(get(lyricsStore).status).toBe('ready'));
    playerStore.update(s => ({ ...s, positionSeconds: 3 }));
    expect(mocks.fetch).toHaveBeenCalledTimes(2);
  } finally { stop(); }
});
it('clears stale lyrics when disabled or signed out while a request is pending', async () => {
  let resolve!: (value: typeof data) => void;
  mocks.fetch.mockImplementation(() => new Promise(done => { resolve = done; }));
  const stop = startLyrics();
  try {
    await vi.waitFor(() => expect(mocks.fetch).toHaveBeenCalled());
    authStore.set(null); resolve(data); await Promise.resolve();
    expect(get(lyricsStore)).toEqual({ status: 'idle', data: null });
    settingsStore.update(s => ({ ...s, lyricsEnabled: false }));
    expect(get(lyricsStore).status).toBe('idle');
  } finally { stop(); }
});
it('in video mode, moves the album track\'s synced lyrics onto the video with its segment map', async () => {
  authStore.set({ kind: 'cookie', cookie: 'video-segments', savedAt: 0 });
  const song = { videoId: 'song', title: 'T', artists: [{ name: 'A' }], thumbnails: [], durationSeconds: 200 };
  currentItem.set({ queueId: 'q', track: song } as never);
  playerStore.set({ track: { videoId: 'vid', title: 'T (Official Video)', artists: [{ name: 'A' }] }, durationSeconds: 230 } as never);
  // The video starts with a 20s intro, then plays the song from its start.
  mocks.videoTiming.mockResolvedValue({ song, videoId: 'vid', segments: [{ songStartMs: 0, videoStartMs: 20000, durationMs: 200000 }] });
  // Nothing is timed to the video's own length; LRCLIB has the song.
  mocks.timing.mockImplementation(async (track: { videoId: string }) => track.videoId === 'song' ? data : null);
  videoMode.set(true);
  const stop = startLyrics();
  try {
    await vi.waitFor(() => expect(get(lyricsStore)).toEqual({ status: 'ready', data: { synced: true, lines: [
      { text: 'First', startSeconds: 21, endSeconds: 23 }, { text: 'Second', startSeconds: 25, endSeconds: 27 }] } }));
    expect(mocks.videoTiming).toHaveBeenCalledWith('vid', 'song', expect.anything());
    expect(mocks.timing).toHaveBeenCalledWith(song, 200, expect.anything());
  } finally { stop(); videoMode.set(false); currentItem.set(null); playerStore.set({ track: { videoId: 'a' } } as never); }
});
it('in video mode without a segment map, keeps the song\'s lyrics untimed', async () => {
  authStore.set({ kind: 'cookie', cookie: 'video-no-map', savedAt: 0 });
  mocks.fetch.mockResolvedValue(data);
  videoMode.set(true);
  const stop = startLyrics();
  try {
    await vi.waitFor(() => expect(get(lyricsStore).status).toBe('ready'));
    expect(get(lyricsStore).data?.synced).toBe(false);
    expect(mocks.videoTiming).toHaveBeenCalled();
  } finally { stop(); videoMode.set(false); }
});
it('prefers any synced lyrics over plain ones, then LRCLIB\'s plain text over YouTube\'s', async () => {
  const plain = { synced: false, source: 'LRCLIB', lines: [{ text: 'First' }, { text: 'Second' }] };
  const run = async (cookie: string, expected: unknown) => {
    authStore.set({ kind: 'cookie', cookie, savedAt: 0 });
    const stop = startLyrics();
    try { await vi.waitFor(() => expect(get(lyricsStore)).toEqual(expected)); } finally { stop(); }
  };
  playerStore.set({ track: { videoId: 'p', title: 'T', artists: [{ name: 'A' }] }, durationSeconds: 200 } as never);
  try {
    // LRCLIB only has plain text; YouTube Music has timing: YouTube's wins.
    mocks.timing.mockResolvedValue(plain);
    mocks.fetch.mockResolvedValue(data);
    await run('synced-youtube', { status: 'ready', data });
    // Both plain: LRCLIB's, as before.
    mocks.fetch.mockResolvedValue({ synced: false, lines: [{ text: 'YouTube' }] });
    await run('both-plain', { status: 'ready', data: plain });
    // YouTube fails: LRCLIB's plain text rather than an error.
    mocks.fetch.mockRejectedValue(new Error('offline'));
    await run('youtube-fails', { status: 'ready', data: plain });
  } finally { playerStore.set({ track: { videoId: 'a' } } as never); }
});
it('in video mode, moves YouTube Music\'s synced song lyrics when LRCLIB only has plain text', async () => {
  authStore.set({ kind: 'cookie', cookie: 'video-plain-lrclib', savedAt: 0 });
  const song = { videoId: 'song2', title: 'T', artists: [{ name: 'A' }], thumbnails: [], durationSeconds: 200 };
  currentItem.set({ queueId: 'q', track: song } as never);
  playerStore.set({ track: { videoId: 'vid2', title: 'T', artists: [{ name: 'A' }] }, durationSeconds: 230 } as never);
  mocks.videoTiming.mockResolvedValue({ song, videoId: 'vid2', segments: [{ songStartMs: 0, videoStartMs: 10000, durationMs: 200000 }] });
  mocks.timing.mockImplementation(async (track: { videoId: string }) => track.videoId === 'song2' ? { synced: false, lines: [{ text: 'Plain' }] } : null);
  mocks.fetch.mockImplementation(async (id: string) => id === 'song2' ? data : null);
  videoMode.set(true);
  const stop = startLyrics();
  try {
    await vi.waitFor(() => expect(get(lyricsStore)).toEqual({ status: 'ready', data: { synced: true, lines: [
      { text: 'First', startSeconds: 11, endSeconds: 13 }, { text: 'Second', startSeconds: 15, endSeconds: 17 }] } }));
  } finally { stop(); videoMode.set(false); currentItem.set(null); playerStore.set({ track: { videoId: 'a' } } as never); }
});
