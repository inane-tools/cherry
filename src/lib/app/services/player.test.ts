import { beforeEach, describe, expect, it, vi } from 'vitest';
import { get } from 'svelte/store';
import type { AuthSession, Track } from '$lib/core/models';
import { CherryError } from '$lib/core/errors';

// Stream resolution is controlled per test: each call returns a deferred the
// test resolves when it wants, so overlapping loads can be ordered exactly.
interface Pending {
  videoId: string;
  refresh: boolean;
  resolve: (url: string, dashManifest?: string) => void;
  reject: (e: unknown) => void;
}
const pending: Pending[] = [];

vi.mock('$lib/infra/ytmusic/InnertubeClient', () => ({
  setActiveChannel: vi.fn(),
  getMusicVideo: vi.fn(async () => ({ videoId: 'official', title: 'Official video', artists: [], thumbnails: [], isMusicVideo: true })),
  getInnertube: vi.fn(() => Promise.resolve({})),
  prefetchAudioStream: vi.fn(() => Promise.resolve()),
  getAudioStream: vi.fn(
    (videoId: string, _session: unknown, options: { refresh?: boolean } = {}) =>
      new Promise((resolve, reject) => {
        pending.push({
          videoId,
          refresh: Boolean(options.refresh),
          resolve: (url, dashManifest) =>
            resolve({ track: { durationSeconds: 200 }, stream: { url, mimeType: 'audio/mp4', ...(dashManifest ? { dashManifest } : {}) } }),
          reject,
        });
      }),
  ),
}));
vi.mock('./theme', () => ({
  applyArtworkTheme: vi.fn(() => Promise.resolve()),
  resetArtworkTheme: vi.fn(),
}));
vi.mock('./adaptiveVideo', () => ({
  attachAdaptiveVideo: vi.fn(async () => ({ destroy: vi.fn(), ready: Promise.resolve() })),
}));

const { authStore } = await import('./auth');
const { playerExpanded } = await import('./layout');
const player = await import('./player');
const { clearQueue, setShuffle, setRepeat, queueStore } = await import('./queue');

function track(id: string): Track {
  return { videoId: id, title: id, artists: [{ name: 'artist' }], thumbnails: [] };
}

/** Let queued microtasks (awaits inside loadCurrent) run. */
async function flush(): Promise<void> {
  for (let i = 0; i < 10; i++) await Promise.resolve();
}

let playImpl: (el: HTMLMediaElement) => Promise<void>;

beforeEach(() => {
  delete window.cherryDesktop;
  playImpl = () => Promise.resolve();
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(function (this: HTMLMediaElement) {
    return playImpl(this);
  });
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => undefined);
  pending.length = 0;
  clearQueue();
  player.videoMode.set(false);
  player.videoPreferred.set(false);
  // Video plays only in the big player; the video tests run with it open.
  playerExpanded.set(true);
  setShuffle(false);
  authStore.set({ kind: 'cookie', cookie: 'SID=x', savedAt: 0 } satisfies AuthSession);
});

describe('region restrictions', () => {
  it('skips a restricted song even with repeat-one enabled', async () => {
    setRepeat('one');
    try {
      const started = player.playTracks([track('blocked'), track('available')]);
      await flush();
      pending[0].reject(new CherryError('region-restricted', 'Unavailable in your country'));
      await flush();
      expect(pending[1]).toMatchObject({ videoId: 'available', refresh: false });
      pending[1].resolve('https://media/available');
      await started;
      (vi.mocked(HTMLMediaElement.prototype.play).mock.contexts.at(-1) as HTMLMediaElement).dispatchEvent(new Event('play'));
      expect(get(player.playerStore)).toMatchObject({ status: 'playing', track: { videoId: 'available' } });
    } finally { setRepeat('off'); await player.stopPlayback(); }
  });

  it('stops an entirely restricted repeating queue without retrying duplicates forever', async () => {
    setRepeat('all');
    try {
      const started = player.playTracks([track('blocked-a'), track('blocked-a'), track('blocked-b')]);
      await flush();
      pending[0].reject(new CherryError('region-restricted', 'Unavailable in your country'));
      await flush();
      expect(pending[1].videoId).toBe('blocked-b');
      pending[1].reject(new CherryError('region-restricted', 'Unavailable in your country'));
      await started;
      expect(pending).toHaveLength(2);
      expect(get(player.playerStore).status).toBe('idle');
    } finally { setRepeat('off'); await player.stopPlayback(); }
  });

  it('retries network errors without skipping the song', async () => {
    const started = player.playTracks([track('network'), track('next')]);
    await flush();
    pending[0].reject(new Error('Network fetch failed'));
    await flush();
    expect(pending[1]).toMatchObject({ videoId: 'network', refresh: true });
    pending[1].reject(new Error('Network fetch failed'));
    await started;
    expect(pending).toHaveLength(2);
    expect(get(player.playerStore)).toMatchObject({ status: 'error', track: { videoId: 'network' } });
    await player.stopPlayback();
  });

  it('uses original audio when only the music video counterpart is restricted', async () => {
    player.videoPreferred.set(true);
    const started = player.playTracks([track('original')]);
    await flush();
    expect(pending[0].videoId).toBe('official');
    pending[0].reject(new CherryError('region-restricted', 'Unavailable in your country'));
    await flush();
    expect(pending[1].videoId).toBe('original');
    pending[1].resolve('https://media/original');
    await started;
    (vi.mocked(HTMLMediaElement.prototype.play).mock.contexts.at(-1) as HTMLMediaElement).dispatchEvent(new Event('play'));
    expect(get(player.videoMode)).toBe(false);
    expect(get(player.videoPreferred)).toBe(true);
    expect(get(player.playerStore).status).toBe('playing');
    await player.stopPlayback();
  });

  it('ignores a late restriction after the user has skipped to another song', async () => {
    const started = player.playTracks([track('old'), track('current'), track('next')]);
    await flush();
    const advanced = player.next();
    await flush();
    pending[0].reject(new CherryError('region-restricted', 'Unavailable in your country'));
    await started;
    expect(pending).toHaveLength(2);
    expect(pending[1].videoId).toBe('current');
    pending[1].resolve('https://media/current');
    await advanced;
    expect(get(player.playerStore).track?.videoId).toBe('current');
    await player.stopPlayback();
  });
});

describe('music video playback', () => {
  it('prepares a restored video without autoplaying or losing the remembered position', async () => {
    const { settingsStore } = await import('./settings');
    localStorage.setItem('cherry.queue.v1', JSON.stringify({
      items: [{ queueId: 'restored', track: track('restored') }],
      index: 0, order: [0], shuffle: false, repeat: 'off', position: 42,
    }));
    player.playerStore.update(state => ({ ...state, track: null, status: 'idle' }));
    settingsStore.update(settings => ({ ...settings, videoPreferred: true }));
    try {
      await player.restorePlayback();
      await flush();
      expect(get(player.videoPreferred)).toBe(true);
      expect(pending[0].videoId).toBe('official');
      pending[0].resolve('https://media/restored-video');
      await flush();
      expect(get(player.videoMode)).toBe(true);
      expect(get(player.playerStore).status).toBe('paused');
      expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
    } finally {
      localStorage.removeItem('cherry.queue.v1');
      settingsStore.update(settings => ({ ...settings, videoPreferred: false }));
      await player.stopPlayback();
    }
  });
  it('falls back to audio without starting a paused track when no counterpart exists', async () => {
    const { getMusicVideo } = await import('$lib/infra/ytmusic/InnertubeClient');
    vi.mocked(getMusicVideo).mockResolvedValueOnce(null);
    const start = player.playTracks([track('no-video')]); await flush(); pending[0].resolve('https://media/song'); await start;
    player.playerStore.update(s => ({ ...s, status: 'paused', positionSeconds: 23 }));
    const switched = player.setVideoMode(true); await flush();
    expect(get(player.videoMode)).toBe(false);
    expect(get(player.videoPreferred)).toBe(true);
    expect(pending[1].videoId).toBe('no-video');
    pending[1].resolve('https://media/song'); await switched;
    expect(get(player.playerStore).status).toBe('paused');
    await player.stopPlayback();
  });
  it('returns to video on the next compatible track after an audio-only song', async () => {
    const { getMusicVideo } = await import('$lib/infra/ytmusic/InnertubeClient');
    const start = player.playTracks([track('audio-only'), track('has-video')]);
    await flush(); pending[0].resolve('https://media/song'); await start;
    vi.mocked(getMusicVideo).mockResolvedValueOnce(null);
    const enable = player.setVideoMode(true);
    await flush(); pending[1].resolve('https://media/song'); await enable;
    expect(get(player.videoPreferred)).toBe(true);
    expect(get(player.videoMode)).toBe(false);
    const { prefetchAudioStream } = await import('$lib/infra/ytmusic/InnertubeClient');
    await flush();
    expect(prefetchAudioStream).toHaveBeenCalledWith('official', expect.anything(), { video: true });
    const advance = player.next();
    await flush();
    expect(pending[2].videoId).toBe('official');
    pending[2].resolve('https://media/video'); await advance;
    expect(get(player.videoMode)).toBe(true);
    expect(get(player.videoPreferred)).toBe(true);
    await player.stopPlayback(); await player.setVideoMode(false);
  });
  it('allows turning video preference off while an audio-only track is playing', async () => {
    const { getMusicVideo } = await import('$lib/infra/ytmusic/InnertubeClient');
    const start = player.playTracks([track('audio-only'), track('has-video')]);
    await flush(); pending[0].resolve('https://media/song'); await start;
    vi.mocked(getMusicVideo).mockResolvedValueOnce(null);
    const enable = player.setVideoMode(true);
    await flush(); pending[1].resolve('https://media/song'); await enable;
    const disable = player.setVideoMode(false);
    await flush(); pending[2].resolve('https://media/song'); await disable;
    const advance = player.next();
    await flush();
    expect(pending[3].videoId).toBe('has-video');
    pending[3].resolve('https://media/song2'); await advance;
    expect(get(player.videoPreferred)).toBe(false);
    expect(get(player.videoMode)).toBe(false);
    await player.stopPlayback();
  });
  it('replaces the audio element, preserves position and ignores late old-element events', async () => {
    const start = player.playTracks([track('a')]); await flush();
    pending[0].resolve('https://media/a'); await start;
    const old = vi.mocked(HTMLMediaElement.prototype.play).mock.contexts.at(-1) as HTMLMediaElement;
    player.playerStore.update(s => ({ ...s, status: 'playing', positionSeconds: 42 }));
    const host = document.createElement('div'); const surface = player.videoSurface(host);
    const switchMode = player.setVideoMode(true); await flush();
    expect(pending[1].videoId).toBe('official');
    pending[1].resolve('https://media/video'); await switchMode;
    const video = host.querySelector('video')!;
    expect(video).toBeInstanceOf(HTMLVideoElement);
    Object.defineProperty(video, 'duration', { value: 200, configurable: true });
    video.dispatchEvent(new Event('loadedmetadata'));
    expect(video.currentTime).toBe(42);
    video.dispatchEvent(new Event('play'));
    old.dispatchEvent(new Event('pause'));
    expect(get(player.playerStore).status).toBe('playing');
    await player.stopPlayback(); await player.setVideoMode(false); surface.destroy();
  });
  it('does not start playback when switching a paused song to video', async () => {
    const start = player.playTracks([track('paused')]); await flush(); pending[0].resolve('https://media/paused'); await start;
    player.playerStore.update(s => ({ ...s, status: 'paused', positionSeconds: 20 }));
    const calls = vi.mocked(HTMLMediaElement.prototype.play).mock.calls.length;
    const switched = player.setVideoMode(true); await flush(); pending[1].resolve('https://media/video'); await switched;
    expect(get(player.playerStore).status).toBe('paused');
    expect(vi.mocked(HTMLMediaElement.prototype.play).mock.calls.length).toBe(calls);
    await player.stopPlayback(); await player.setVideoMode(false);
  });
});

describe('loadCurrent', () => {
  it('does not start a stream that resolves after Stop', async () => {
    const done = player.playTracks([track('a')]);
    await flush();
    await player.stopPlayback();
    pending[0].resolve('https://media/a');
    await done;
    expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
    expect(get(player.playerStore)).toMatchObject({ status: 'idle', track: null, durationSeconds: 0 });
  });

  it('does not retry a stream failure after Stop', async () => {
    const done = player.playTracks([track('a')]);
    await flush();
    await player.stopPlayback();
    pending[0].reject(new Error('HTTP 403'));
    await done;
    expect(pending).toHaveLength(1);
    expect(get(player.playerStore).status).toBe('idle');
  });

  it('prepares the decipher-capable client before the first play', async () => {
    const { getInnertube } = await import('$lib/infra/ytmusic/InnertubeClient');
    vi.mocked(getInnertube).mockClear();
    player.warmup();
    const session = { kind: 'cookie', cookie: 'SID=warm', savedAt: 0 } satisfies AuthSession;
    authStore.set(session);
    expect(getInnertube).toHaveBeenCalledWith(session, { retrievePlayer: true });
  });

  it('does not start a stream that resolves after sign-out clears the queue', async () => {
    player.warmup();
    const done = player.playTracks([track('a')]);
    await flush();
    clearQueue();
    authStore.set(null);
    pending[0].resolve('https://media/a');
    await done;
    expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
    expect(get(player.playerStore)).toMatchObject({ status: 'idle', track: null });
  });

  it('plays the resolved stream of the current track', async () => {
    const done = player.playTracks([track('a'), track('b')]);
    await flush();
    expect(pending.map((p) => p.videoId)).toEqual(['a']);
    pending[0].resolve('https://media/a');
    await done;
    const st = get(player.playerStore);
    expect(st.track?.videoId).toBe('a');
    expect(st.durationSeconds).toBe(200);
  });

  // Regression: a slow resolve for a track the user already skipped past must
  // not replace the newer track's source.
  it('ignores a stream that resolves after the user skipped', async () => {
    const first = player.playTracks([track('a'), track('b')]);
    await flush();
    const second = player.next();
    await flush();
    const [a, b] = pending;
    b.resolve('https://media/b');
    await second;
    a.resolve('https://media/a');
    await first;
    expect(get(player.playerStore).track?.videoId).toBe('b');
    expect(pending.filter((p) => p.refresh)).toHaveLength(0);
  });

  // Regression: the AbortError from an interrupted play() was treated as an
  // expired URL, so the *old* track was re-resolved and set as the source again.
  it('does not retry the previous track when its play() is aborted by a skip', async () => {
    let abortFirst: (() => void) | null = null;
    playImpl = (el) =>
      el.src.endsWith('/a')
        ? new Promise((_, reject) => {
            abortFirst = () => reject(new DOMException('interrupted', 'AbortError'));
          })
        : Promise.resolve();

    const first = player.playTracks([track('a'), track('b')]);
    await flush();
    pending[0].resolve('https://media/a');
    await flush();
    const second = player.next();
    await flush();
    pending[1].resolve('https://media/b');
    await second;
    abortFirst!();
    await first;

    expect(pending.some((p) => p.videoId === 'a' && p.refresh)).toBe(false);
    expect(get(player.playerStore).track?.videoId).toBe('b');
    expect(get(player.playerStore).status).not.toBe('error');
  });

  it('retries once with a fresh stream after a failure, then reports the error', async () => {
    const done = player.playTracks([track('a')]);
    await flush();
    pending[0].reject(new Error('HTTP 403'));
    await flush();
    expect(pending[1]).toMatchObject({ videoId: 'a', refresh: true });
    pending[1].reject(new Error('HTTP 403'));
    await done;
    expect(get(player.playerStore).status).toBe('error');
  });

  it('a successful retry clears the error path', async () => {
    const done = player.playTracks([track('a')]);
    await flush();
    pending[0].reject(new Error('expired'));
    await flush();
    pending[1].resolve('https://media/a2');
    await done;
    expect(get(player.playerStore).status).not.toBe('error');
  });

  it('leaves the track paused when autoplay is blocked', async () => {
    playImpl = () => Promise.reject(new DOMException('no gesture', 'NotAllowedError'));
    const done = player.playTracks([track('a')]);
    await flush();
    pending[0].resolve('https://media/a');
    await done;
    expect(get(player.playerStore).status).toBe('paused');
    expect(pending).toHaveLength(1);
  });

  it('refuses to play without a session', async () => {
    authStore.set(null);
    await player.playTracks([track('a')]);
    expect(pending).toHaveLength(0);
  });
});

describe('runtime media failures', () => {
  it('refreshes a failing stream once and resumes from the same position', async () => {
    const started = player.playTracks([track('runtime')]); await flush();
    pending[0].resolve('https://media/first'); await started;
    const media = vi.mocked(HTMLMediaElement.prototype.play).mock.contexts.at(-1) as HTMLMediaElement;
    media.currentTime = 37;
    player.playerStore.update(s => ({ ...s, status: 'playing', positionSeconds: 37 }));
    media.dispatchEvent(new Event('error')); await flush();
    expect(pending[1]).toMatchObject({ videoId: 'runtime', refresh: true });
    pending[1].resolve('https://media/refreshed'); await flush();
    await vi.waitFor(() => expect(HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(2));
    const refreshed = vi.mocked(HTMLMediaElement.prototype.play).mock.contexts.at(-1) as HTMLMediaElement;
    expect(refreshed.src).toBe('https://media/refreshed');
    expect(refreshed).not.toBe(media);
    refreshed.dispatchEvent(new Event('play'));
    await flush();
    refreshed.dispatchEvent(new Event('loadedmetadata'));
    expect(refreshed.currentTime).toBe(37);
    refreshed.dispatchEvent(new Event('error')); await flush();
    expect(pending).toHaveLength(2);
    expect(get(player.playerStore).status).toBe('error');
    await player.stopPlayback();
  });
  it('uses the native range relay for Googlevideo progressive playback', async () => {
    Object.defineProperty(window, 'cherryDesktop', { configurable: true, value: { invoke: vi.fn(async () => null) } });
    const started = player.playTracks([track('relay')]);
    await vi.waitFor(() => expect(pending).toHaveLength(1));
    pending[0].resolve('https://rr1.googlevideo.com/video?sig=a%2Bb'); await started;
    const media = vi.mocked(HTMLMediaElement.prototype.play).mock.contexts.at(-1) as HTMLMediaElement;
    const source = new URL(media.src);
    expect(source.protocol).toBe('cherry-media:');
    expect(source.searchParams.get('url')).toBe('https://rr1.googlevideo.com/video?sig=a%2Bb');
    await player.stopPlayback();
    delete window.cherryDesktop;
  });
});

describe('end of track', () => {
  async function playToEnd(ids: string[]): Promise<HTMLAudioElement> {
    const done = player.playTracks(ids.map(track));
    await flush();
    pending[0].resolve('https://media/0');
    await done;
    // The player owns a single <audio>; find it through a spy on play().
    const el = vi.mocked(HTMLMediaElement.prototype.play).mock.contexts.at(-1) as HTMLAudioElement;
    // Mock play() does not emit the real browser's play event.
    el.dispatchEvent(new Event('play'));
    return el;
  }

  it('stop-after-track cues the next song paused instead of playing it', async () => {
    const el = await playToEnd(['a', 'b']);
    player.stopAfterTrack.set(true);
    el.dispatchEvent(new Event('ended'));
    await flush();
    const st = get(player.playerStore);
    expect(st.track?.videoId).toBe('b');
    expect(st.status).toBe('paused');
    expect(pending).toHaveLength(1); // nothing new was resolved
    expect(get(player.stopAfterTrack)).toBe(false);
  });

  it('without the flag the next track plays', async () => {
    const el = await playToEnd(['a', 'b']);
    el.dispatchEvent(new Event('ended'));
    await flush();
    expect(pending.map((p) => p.videoId)).toEqual(['a', 'b']);
  });
});

describe('shuffle / repeat controls', () => {
  it('cycles repeat off → all → one → off', () => {
    setRepeat('off');
    expect(player.cycleRepeat()).toBe('all');
    expect(player.cycleRepeat()).toBe('one');
    expect(player.cycleRepeat()).toBe('off');
    expect(get(queueStore.repeat)).toBe('off');
  });

  it('toggles shuffle', () => {
    player.toggleShuffle();
    expect(get(queueStore.shuffle)).toBe(true);
    player.toggleShuffle();
    expect(get(queueStore.shuffle)).toBe(false);
  });
});


it('keeps the outgoing source attached while the next track is resolving', async () => {
  const first = player.playTracks([track('first')]); await flush();
  pending[0].resolve('https://media/first'); await first;
  const remove = vi.spyOn(HTMLMediaElement.prototype, 'removeAttribute');
  const nextTrack = player.playTracks([track('second')]); await flush();
  expect(remove.mock.calls.filter(([attribute]) => attribute === 'src')).toHaveLength(0);
  expect(get(player.playerStore).status).toBe('loading');
  pending[1].resolve('https://media/second'); await nextTrack;
  remove.mockRestore();
});

it('drops the outgoing source if its replacement fails, so retry cannot play the wrong song', async () => {
  const first = player.playTracks([track('first')]); await flush();
  pending[0].resolve('https://media/first'); await first;
  const remove = vi.spyOn(HTMLMediaElement.prototype, 'removeAttribute');
  const replacement = player.playTracks([track('second')]); await flush();
  pending[1].reject(new Error('offline')); await flush();
  pending[2].reject(new Error('still offline')); await replacement;
  expect(get(player.playerStore).status).toBe('error');
  expect(remove.mock.calls.some(([attribute]) => attribute === 'src')).toBe(true);
  remove.mockRestore();
});


describe('track handoff isolation', () => {
  it('retires the outgoing DASH attachment without losing cleanup of the replacement', async () => {
    const { attachAdaptiveVideo } = await import('./adaptiveVideo');
    player.videoPreferred.set(true);
    const first = player.playTracks([track('first'), track('second')]);
    await flush(); pending[0].resolve('https://media/first', '<MPD/>'); await first;
    const old = vi.mocked(HTMLMediaElement.prototype.play).mock.contexts.at(-1) as HTMLMediaElement;
    const oldAdaptive = await vi.mocked(attachAdaptiveVideo).mock.results.at(-1)!.value;
    old.dispatchEvent(new Event('play'));
    old.dispatchEvent(new Event('playing'));
    const next = player.next(); await flush(); pending[1].resolve('https://media/second', '<MPD/>'); await next;
    const current = vi.mocked(HTMLMediaElement.prototype.play).mock.contexts.at(-1) as HTMLMediaElement;
    const newAdaptive = await vi.mocked(attachAdaptiveVideo).mock.results.at(-1)!.value;
    expect(oldAdaptive.destroy).not.toHaveBeenCalled();
    current.dispatchEvent(new Event('playing'));
    expect(oldAdaptive.destroy).toHaveBeenCalledTimes(1);
    expect(newAdaptive.destroy).not.toHaveBeenCalled();
    await player.stopPlayback();
    expect(newAdaptive.destroy).toHaveBeenCalledTimes(1);
  });

  it.each([false, true])('retains the outgoing source until audio/video actually starts (video=%s)', async (video) => {
    player.videoPreferred.set(video);
    const first = player.playTracks([track('first'), track('second')]);
    await flush(); pending[0].resolve('https://media/first'); await first;
    const old = vi.mocked(HTMLMediaElement.prototype.play).mock.contexts.at(-1) as HTMLMediaElement;
    old.dispatchEvent(new Event('play'));
    old.dispatchEvent(new Event('playing'));
    const next = player.next(); await flush();
    pending[1].resolve('https://media/second'); await next;
    const current = vi.mocked(HTMLMediaElement.prototype.play).mock.contexts.at(-1) as HTMLMediaElement;
    expect(current).not.toBe(old);
    expect(old.getAttribute('src')).toBe('https://media/first');
    // play() alone can precede buffering; only playing establishes the handoff.
    current.dispatchEvent(new Event('play'));
    expect(old.hasAttribute('src')).toBe(true);
    current.dispatchEvent(new Event('playing'));
    expect(old.hasAttribute('src')).toBe(false);
    expect(current.getAttribute('src')).toBe('https://media/second');
    await player.stopPlayback();
  });

  it('keeps the last started source through rapid skips, then releases it on Stop', async () => {
    const first = player.playTracks([track('a'), track('b'), track('c')]);
    await flush(); pending[0].resolve('https://media/a'); await first;
    const old = vi.mocked(HTMLMediaElement.prototype.play).mock.contexts.at(-1) as HTMLMediaElement;
    old.dispatchEvent(new Event('play'));
    old.dispatchEvent(new Event('playing'));
    const second = player.next(); await flush(); pending[1].resolve('https://media/b'); await second;
    const unstarted = vi.mocked(HTMLMediaElement.prototype.play).mock.contexts.at(-1) as HTMLMediaElement;
    const third = player.next(); await flush(); pending[2].resolve('https://media/c'); await third;
    expect(old.hasAttribute('src')).toBe(true);
    expect(unstarted.hasAttribute('src')).toBe(false);
    // Late events from the discarded player cannot retire the active session.
    unstarted.dispatchEvent(new Event('playing'));
    expect(old.hasAttribute('src')).toBe(true);
    await player.stopPlayback();
    expect(old.hasAttribute('src')).toBe(false);
  });

  it('releases the retained source after a failed replacement instead of leaking its buffer', async () => {
    const first = player.playTracks([track('first'), track('second')]);
    await flush(); pending[0].resolve('https://media/first'); await first;
    const old = vi.mocked(HTMLMediaElement.prototype.play).mock.contexts.at(-1) as HTMLMediaElement;
    old.dispatchEvent(new Event('play'));
    old.dispatchEvent(new Event('playing'));
    playImpl = () => Promise.reject(new Error('decode failed'));
    const next = player.next(); await flush(); pending[1].resolve('https://media/second'); await flush();
    expect(old.hasAttribute('src')).toBe(true);
    pending[2].reject(new Error('offline')); await next;
    expect(get(player.playerStore).status).toBe('error');
    expect(old.hasAttribute('src')).toBe(false);
    await player.stopPlayback();
  });

  it('ignores late end/error/metadata events from the outgoing track while the next song loads', async () => {
    const first = player.playTracks([track('handoff-a'), track('handoff-b'), track('handoff-c')]);
    await flush(); pending[0].resolve('https://media/a'); await first;
    const old = vi.mocked(HTMLMediaElement.prototype.play).mock.contexts.at(-1) as HTMLMediaElement;
    old.currentTime = 95;
    const next = player.next(); await flush();
    old.dispatchEvent(new Event('ended'));
    old.dispatchEvent(new Event('play'));
    old.dispatchEvent(new Event('loadedmetadata')); await flush();
    expect(pending.map(p => p.videoId)).toEqual(['handoff-a', 'handoff-b']);
    expect(get(player.playerStore)).toMatchObject({ status: 'loading', positionSeconds: 0, track: { videoId: 'handoff-b' } });
    pending[1].resolve('https://media/b'); await next;
    const current = vi.mocked(HTMLMediaElement.prototype.play).mock.contexts.at(-1) as HTMLMediaElement;
    expect(current).not.toBe(old); expect(current.currentTime).toBe(0);
    old.dispatchEvent(new Event('ended')); await flush();
    expect(get(player.playerStore).track?.videoId).toBe('handoff-b');
  });
  it('does not apply a restored seek to a different queue entry containing the same song', async () => {
    localStorage.setItem('cherry.queue.v1', JSON.stringify({
      items: [{ queueId: 'old-copy', track: track('same-song') }], index: 0,
      order: [0], shuffle: false, repeat: 'off', position: 93,
    }));
    await player.restorePlayback();
    const fresh = player.playTracks([track('same-song')]); await flush();
    pending[0].resolve('https://media/fresh'); await fresh;
    const media = vi.mocked(HTMLMediaElement.prototype.play).mock.contexts.at(-1) as HTMLMediaElement;
    media.dispatchEvent(new Event('loadedmetadata'));
    expect(media.currentTime).toBe(0);
  });
});

it('starts the next video with a fresh zero-based clock instead of the previous video position', async () => {
  await player.setVideoMode(true);
  const first = player.playTracks([{ ...track('video-a'), isMusicVideo: true }, { ...track('video-b'), isMusicVideo: true }]);
  await flush(); pending[0].resolve('https://media/video-a'); await first;
  const old = vi.mocked(HTMLMediaElement.prototype.play).mock.contexts.at(-1) as HTMLVideoElement;
  expect(old).toBeInstanceOf(HTMLVideoElement); old.currentTime = 120;
  old.dispatchEvent(new Event('play'));
  const next = player.next(); await vi.waitFor(() => expect(pending).toHaveLength(2)); pending[1].resolve('https://media/video-b'); await next;
  const current = vi.mocked(HTMLMediaElement.prototype.play).mock.contexts.at(-1) as HTMLVideoElement;
  expect(current).toBeInstanceOf(HTMLVideoElement); expect(current).not.toBe(old); expect(current.currentTime).toBe(0);
  old.dispatchEvent(new Event('ended')); await flush();
  expect(get(player.playerStore).track?.videoId).toBe('video-b');
});


describe('stalled playback recovery', () => {
  it('retries a stream request that never resolves and ignores its late result', async () => {
    vi.useFakeTimers();
    try {
      const done = player.playTracks([track('hung-request')]); await flush();
      await vi.advanceTimersByTimeAsync(30000);
      expect(pending[1]).toMatchObject({ videoId: 'hung-request', refresh: true });
      pending[1].resolve('https://media/retry'); await done;
      pending[0].resolve('https://media/late'); await flush();
      const media = vi.mocked(HTMLMediaElement.prototype.play).mock.contexts.at(-1) as HTMLMediaElement;
      expect(media.src).toBe('https://media/retry');
    } finally { await player.stopPlayback(); vi.useRealTimers(); }
  });

  it('retries an unresolved play request with a fresh media element', async () => {
    vi.useFakeTimers();
    try {
      playImpl = () => new Promise(() => {});
      const done = player.playTracks([track('hung-play')]); await flush();
      pending[0].resolve('https://media/hung'); await flush();
      const old = vi.mocked(HTMLMediaElement.prototype.play).mock.contexts.at(-1) as HTMLMediaElement;
      await vi.advanceTimersByTimeAsync(20000);
      expect(pending[1].refresh).toBe(true);
      expect(old.getAttribute('src')).toBeNull();
      playImpl = () => Promise.resolve();
      pending[1].resolve('https://media/retry'); await done;
      expect(vi.mocked(HTMLMediaElement.prototype.play).mock.contexts.at(-1)).not.toBe(old);
    } finally { await player.stopPlayback(); vi.useRealTimers(); }
  });

  it.each([false, true])('recovers stalled playback without skipping or losing position (video=%s)', async (video) => {
    vi.useFakeTimers();
    try {
      player.videoPreferred.set(video);
      const done = player.playTracks([{ ...track('buffer-stall'), isMusicVideo: video }]); await flush();
      pending[0].resolve('https://media/first'); await done;
      const media = vi.mocked(HTMLMediaElement.prototype.play).mock.contexts.at(-1) as HTMLMediaElement;
      media.currentTime = 43;
      media.dispatchEvent(new Event('play'));
      media.dispatchEvent(new Event('waiting'));
      expect(get(player.playbackBuffering)).toBe(true);
      await vi.advanceTimersByTimeAsync(20000);
      expect(pending[1].refresh).toBe(true);
      pending[1].resolve('https://media/recovered'); await flush();
      const replacement = vi.mocked(HTMLMediaElement.prototype.play).mock.contexts.at(-1) as HTMLMediaElement;
      replacement.dispatchEvent(new Event('loadedmetadata'));
      expect(replacement.currentTime).toBe(43);
      expect(get(player.playerStore).track?.videoId).toBe('buffer-stall');
      expect(get(player.playbackBuffering)).toBe(false);
      await flush();
      replacement.dispatchEvent(new Event('play'));
      replacement.dispatchEvent(new Event('waiting'));
      await vi.advanceTimersByTimeAsync(20000);
      expect(pending).toHaveLength(2);
      expect(get(player.playerStore).status).toBe('error');
    } finally { await player.stopPlayback(); vi.useRealTimers(); }
  });

  it('cancels the buffering watchdog on playing, pause and stop', async () => {
    vi.useFakeTimers();
    try {
      const done = player.playTracks([track('brief-buffer')]); await flush();
      pending[0].resolve('https://media/first'); await done;
      const media = vi.mocked(HTMLMediaElement.prototype.play).mock.contexts.at(-1) as HTMLMediaElement;
      media.dispatchEvent(new Event('play'));
      media.dispatchEvent(new Event('waiting'));
      media.dispatchEvent(new Event('playing'));
      expect(get(player.playbackBuffering)).toBe(false);
      await vi.advanceTimersByTimeAsync(20000);
      media.dispatchEvent(new Event('waiting'));
      media.dispatchEvent(new Event('pause'));
      expect(get(player.playbackBuffering)).toBe(false);
      await vi.advanceTimersByTimeAsync(20000);
      media.dispatchEvent(new Event('play'));
      media.dispatchEvent(new Event('waiting'));
      await player.stopPlayback();
      await vi.advanceTimersByTimeAsync(20000);
      expect(pending).toHaveLength(1);
    } finally { await player.stopPlayback(); vi.useRealTimers(); }
  });
});


it('reports an error after both stream attempts time out instead of staying loading', async () => {
  vi.useFakeTimers();
  try {
    const done = player.playTracks([track('offline')]); await flush();
    await vi.advanceTimersByTimeAsync(60000); await done;
    expect(pending).toHaveLength(2);
    expect(get(player.playerStore)).toMatchObject({ status: 'error', error: 'The stream request took too long.' });
  } finally { await player.stopPlayback(); vi.useRealTimers(); }
});

it('does not let an outgoing buffering watchdog reload or skip the next song', async () => {
  vi.useFakeTimers();
  try {
    const done = player.playTracks([track('outgoing'), track('incoming')]); await flush();
    pending[0].resolve('https://media/outgoing'); await done;
    const old = vi.mocked(HTMLMediaElement.prototype.play).mock.contexts.at(-1) as HTMLMediaElement;
    old.dispatchEvent(new Event('play'));
    old.dispatchEvent(new Event('waiting'));
    const advance = player.next(); await flush();
    pending[1].resolve('https://media/incoming'); await advance;
    old.dispatchEvent(new Event('waiting'));
    await vi.advanceTimersByTimeAsync(20000);
    expect(pending).toHaveLength(2);
    expect(get(player.playerStore).track?.videoId).toBe('incoming');
    expect(get(player.playbackBuffering)).toBe(false);
  } finally { await player.stopPlayback(); vi.useRealTimers(); }
});


it('allows the new track to recover even if an outgoing recovery request is still pending', async () => {
  const done = player.playTracks([track('old-recovery'), track('new-recovery')]); await flush();
  pending[0].resolve('https://media/old'); await done;
  const old = vi.mocked(HTMLMediaElement.prototype.play).mock.contexts.at(-1) as HTMLMediaElement;
  old.dispatchEvent(new Event('play'));
  old.dispatchEvent(new Event('error')); await flush();
  expect(pending[1].refresh).toBe(true);
  const advance = player.next(); await flush();
  pending[2].resolve('https://media/new'); await advance;
  const current = vi.mocked(HTMLMediaElement.prototype.play).mock.contexts.at(-1) as HTMLMediaElement;
  current.dispatchEvent(new Event('play'));
  current.dispatchEvent(new Event('error')); await flush();
  expect(pending[3]).toMatchObject({ videoId: 'new-recovery', refresh: true });
  pending[3].resolve('https://media/new-fresh'); await flush();
  pending[1].resolve('https://media/old-late'); await flush();
  expect(get(player.playerStore).track?.videoId).toBe('new-recovery');
  await player.stopPlayback();
});


it('queues additions without interrupting the current song or resolving another stream', async () => {
  const started = player.playTracks([track('current')]); await flush();
  pending[0].resolve('https://media/current'); await started;
  player.playerStore.update(s => ({ ...s, status: 'playing', positionSeconds: 73 }));
  const before = get(player.playerStore);
  const plays = vi.mocked(HTMLMediaElement.prototype.play).mock.calls.length;
  expect(player.addToQueue([track('added-a'), track('added-b')])).toBe(2);
  expect(get(player.playerStore)).toEqual(before);
  expect(HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(plays);
  expect(pending).toHaveLength(1);
  expect(get(queueStore.items).map(item => item.track.videoId)).toEqual(['current', 'added-a', 'added-b']);
  await player.stopPlayback();
});

it('cues an empty queue without autoplaying or resolving streams', () => {
  expect(player.addToQueue([track('first')])).toBe(1);
  expect(get(player.playerStore)).toMatchObject({ status: 'paused', track: { videoId: 'first' }, positionSeconds: 0 });
  expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
  expect(pending).toHaveLength(0);
});

describe('sleep timer fade', () => {
  it('pauses the current song when a track change happens during the fade', async () => {
    vi.useFakeTimers();
    try {
      player.setVolume(0.8);
      const first = player.playTracks([track('a'), track('b')]);
      await flush(); pending[0].resolve('https://media/a'); await first;
      const old = vi.mocked(HTMLMediaElement.prototype.play).mock.contexts.at(-1) as HTMLMediaElement;
      old.dispatchEvent(new Event('play'));
      old.dispatchEvent(new Event('playing'));
      const fade = player.fadeOutAndPause(1000);
      await vi.advanceTimersByTimeAsync(300);
      // Song a ends mid-fade; b gets a fresh media element.
      old.dispatchEvent(new Event('ended'));
      await flush(); pending[1].resolve('https://media/b'); await flush();
      const current = vi.mocked(HTMLMediaElement.prototype.play).mock.contexts.at(-1) as HTMLMediaElement;
      expect(current).not.toBe(old);
      current.dispatchEvent(new Event('play'));
      vi.mocked(HTMLMediaElement.prototype.pause).mockClear();
      await vi.advanceTimersByTimeAsync(400);
      expect(current.volume).toBeLessThan(0.8);
      await vi.advanceTimersByTimeAsync(400); await fade;
      expect(vi.mocked(HTMLMediaElement.prototype.pause).mock.contexts).toContain(current);
      expect(current.volume).toBeCloseTo(0.8);
    } finally {
      vi.useRealTimers();
      await player.stopPlayback();
    }
  });

  it('cancels a next track that is still loading when the fade ends', async () => {
    vi.useFakeTimers();
    try {
      const first = player.playTracks([track('a'), track('b')]);
      await flush(); pending[0].resolve('https://media/a'); await first;
      const old = vi.mocked(HTMLMediaElement.prototype.play).mock.contexts.at(-1) as HTMLMediaElement;
      old.dispatchEvent(new Event('play'));
      const fade = player.fadeOutAndPause(500);
      old.dispatchEvent(new Event('ended'));
      await flush();
      expect(get(player.playerStore).status).toBe('loading');
      await vi.advanceTimersByTimeAsync(600); await fade;
      expect(get(player.playerStore).status).toBe('paused');
      const plays = vi.mocked(HTMLMediaElement.prototype.play).mock.calls.length;
      pending[1].resolve('https://media/b'); await flush();
      expect(vi.mocked(HTMLMediaElement.prototype.play).mock.calls.length).toBe(plays);
    } finally {
      vi.useRealTimers();
      await player.stopPlayback();
    }
  });
});

describe('previous track', () => {
  it('restarts a restored track at a later position instead of skipping back', async () => {
    const first = player.playTracks([track('a'), track('b')]);
    await flush(); pending[0].resolve('https://media/a'); await first;
    const next = player.next(); await flush(); pending[1].resolve('https://media/b'); await next;
    // Simulate the restored/unloaded state: no source, UI at 2:00.
    const el = vi.mocked(HTMLMediaElement.prototype.play).mock.contexts.at(-1) as HTMLMediaElement;
    el.removeAttribute('src');
    player.playerStore.update(p => ({ ...p, status: 'paused', positionSeconds: 120 }));
    await player.prev();
    const st = get(player.playerStore);
    expect(st.track?.videoId).toBe('b');
    expect(st.positionSeconds).toBe(0);
    expect(pending).toHaveLength(2);
    await player.stopPlayback();
  });
});

describe('video surfaces', () => {
  it('lends the same video element to a newer surface and returns it when that surface goes away', async () => {
    const { getMusicVideo } = await import('$lib/infra/ytmusic/InnertubeClient');
    const frame = document.createElement('div');
    const backdrop = document.createElement('div');
    document.body.append(frame, backdrop);
    const frameSurface = player.videoSurface(frame);
    try {
      const start = player.playTracks([track('audio-only'), track('has-video')]);
      await flush(); pending[0].resolve('https://media/song'); await start;
      vi.mocked(getMusicVideo).mockResolvedValueOnce(null);
      const enable = player.setVideoMode(true);
      await flush(); pending[1].resolve('https://media/song'); await enable;
      const advance = player.next();
      await flush(); pending[2].resolve('https://media/video'); await advance;
      const video = frame.querySelector('video');
      expect(video).not.toBeNull();
      // The window backdrop borrows the element (no second clock) ...
      const backdropSurface = player.videoSurface(backdrop);
      expect(backdrop.querySelector('video')).toBe(video);
      expect(frame.querySelector('video')).toBeNull();
      // ... and expanding the player (backdrop unmounts) hands it back.
      backdropSurface.destroy();
      expect(frame.querySelector('video')).toBe(video);
    } finally {
      frameSurface.destroy();
      frame.remove(); backdrop.remove();
      await player.stopPlayback(); await player.setVideoMode(false);
    }
  });
});

describe('video only in the big player', () => {
  it('plays audio while the player is collapsed, keeping the video choice', async () => {
    playerExpanded.set(false);
    player.videoPreferred.set(true);
    const start = player.playTracks([track('song')]); await flush();
    expect(pending[0].videoId).toBe('song');
    pending[0].resolve('https://media/song'); await start;
    expect(get(player.videoMode)).toBe(false);
    expect(get(player.videoPreferred)).toBe(true);
    await player.stopPlayback();
  });

  it('switches to the video on expanding and back to audio on collapsing, from the same position', async () => {
    playerExpanded.set(false);
    player.videoPreferred.set(true);
    const host = document.createElement('div'); const surface = player.videoSurface(host);
    const start = player.playTracks([track('song')]); await flush();
    pending[0].resolve('https://media/song'); await start;
    player.playerStore.update(s => ({ ...s, status: 'playing', positionSeconds: 30 }));
    playerExpanded.set(true); await flush();
    expect(pending[1].videoId).toBe('official');
    pending[1].resolve('https://media/video'); await flush();
    const video = host.querySelector('video')!;
    Object.defineProperty(video, 'duration', { value: 200, configurable: true });
    video.dispatchEvent(new Event('loadedmetadata'));
    expect(video.currentTime).toBe(30);
    expect(get(player.videoMode)).toBe(true);
    player.playerStore.update(s => ({ ...s, status: 'playing', positionSeconds: 50 }));
    playerExpanded.set(false); await flush();
    expect(pending[2].videoId).toBe('song');
    pending[2].resolve('https://media/song-again'); await flush();
    expect(get(player.videoMode)).toBe(false);
    expect(get(player.videoPreferred)).toBe(true);
    await player.stopPlayback(); surface.destroy();
  });

  it('only remembers the choice when it changes with the player collapsed', async () => {
    const start = player.playTracks([track('song')]); await flush();
    pending[0].resolve('https://media/song'); await start;
    playerExpanded.set(false);
    await player.setVideoMode(true); await flush();
    expect(pending).toHaveLength(1);
    expect(get(player.videoPreferred)).toBe(true);
    await player.stopPlayback();
  });

  it('does not reload a song without a video when the player opens or closes', async () => {
    const { getMusicVideo } = await import('$lib/infra/ytmusic/InnertubeClient');
    player.videoPreferred.set(true);
    vi.mocked(getMusicVideo).mockResolvedValueOnce(null);
    const start = player.playTracks([track('audio-only')]); await flush();
    pending[0].resolve('https://media/audio-only'); await start;
    playerExpanded.set(false); await flush();
    playerExpanded.set(true); await flush();
    expect(pending).toHaveLength(1);
    await player.stopPlayback();
  });
});

describe('developer log', () => {
  it('records what the CDN answers for a source that failed, without the URL', async () => {
    const { settingsStore } = await import('./settings');
    const { devLogStore, clearDevLog } = await import('./devLog');
    settingsStore.update(settings => ({ ...settings, devToolsEnabled: true }));
    const cdn = vi.fn(async () => new Response('', { status: 403, headers: { 'content-type': 'text/plain' } }));
    vi.stubGlobal('fetch', cdn);
    try {
      clearDevLog();
      const started = player.playTracks([track('refused')]);
      await flush();
      pending[0].resolve('https://rr1.googlevideo.com/videoplayback?itag=18&c=WEB_REMIX&sig=secret');
      await started;
      const el = vi.mocked(HTMLMediaElement.prototype.play).mock.contexts.at(-1) as HTMLMediaElement;
      el.dispatchEvent(new Event('error'));
      await flush();
      expect(new Headers((cdn.mock.calls[0] as unknown as [string, RequestInit])[1].headers).get('range')).toBe('bytes=0-');
      const messages = get(devLogStore).map(entry => entry.message);
      expect(messages).toContain('Source check (itag 18, client WEB_REMIX): HTTP 403, text/plain, no length');
      expect(messages.join(' ')).not.toContain('secret');
    } finally {
      vi.unstubAllGlobals();
      settingsStore.update(settings => ({ ...settings, devToolsEnabled: false }));
      await player.stopPlayback();
    }
  });
});
