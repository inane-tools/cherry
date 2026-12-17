import { get, writable } from 'svelte/store';
import type { Lyrics, Track } from '$lib/core/models';
import { getActiveChannel, getTrackLyrics, getVideoTiming, retimeLyrics } from '$lib/infra/ytmusic/InnertubeClient';
import { lookupLyrics } from '$lib/infra/ytmusic/lyricsTiming';
import { currentItem } from './queue';
import { playerStore, videoMode } from './player';
import { authStore } from './auth';
import { activeChannelStore } from './account';
import { settingsStore, updateSettings } from './settings';
import { playerExpanded, expandedPlayerPanel } from './layout';
import { queuePanelTab, queueSidebarVisible } from './queueSidebar';

export const lyricsStore = writable<{ status: 'idle' | 'loading' | 'ready' | 'missing' | 'error'; data: Lyrics | null }>({ status: 'idle', data: null });
export function activeLyricAt(lyrics: Lyrics | null, seconds: number): number {
  if (!lyrics?.synced) return -1;
  for (let i = lyrics.lines.length - 1; i >= 0; i--) {
    const line = lyrics.lines[i];
    if (line.startSeconds !== undefined && seconds >= line.startSeconds) {
      return line.endSeconds === undefined || seconds < line.endSeconds ? i : -1;
    }
  }
  return -1;
}
let toggleWrites = Promise.resolve();
export function toggleLyrics(): void {
  // Read after the prior save completes, so quick clicks don't both save the
  // same stale value. Visibility changes no longer restart the lyrics lookup.
  toggleWrites = toggleWrites.then(async () => {
    await updateSettings({ lyricsEnabled: !get(settingsStore).lyricsEnabled });
  }).catch(() => {});
}
let retry = () => {};
export function retryLyrics(): void { retry(); }
/** The same lines with their timing dropped (it belongs to another cut). */
function withoutTiming(lyrics: Lyrics): Lyrics {
  return { ...lyrics, synced: false, lines: lyrics.lines.map(line => ({ text: line.text })) };
}

export function startLyrics(): () => void {
  let key = ''; let generation = 0; let cookie = '';
  const cache = new Map<string, Lyrics | null>();
  const providerCache = new Map<string, Lyrics | null>();
  // Latest store values, kept from the subscriptions below: sync runs on every
  // playback tick, and get() would subscribe and unsubscribe each store (and
  // recompute the derived ones) every time.
  let auth = get(authStore);
  let state = get(playerStore);
  let settings = get(settingsStore);
  let watchingVideo = get(videoMode);
  let expanded = get(playerExpanded);
  let panel = get(expandedPlayerPanel);
  let pinned = get(queueSidebarVisible);
  let tab = get(queuePanelTab);
  let ready = false;
  function sync(force = false) {
    if (!ready) return;
    // Fixed for this call: the load below runs on after later ticks.
    const session = auth;
    const video = watchingVideo;
    if (cookie !== (session?.cookie ?? '')) {
      cache.clear(); providerCache.clear(); cookie = session?.cookie ?? ''; key = ''; generation++;
      lyricsStore.set({ status: 'idle', data: null });
    }
    const track = state.track;
    const videoId = track?.videoId;
    const duration = state.durationSeconds || track?.durationSeconds || 0;
    // LRCLIB first (more timed lyrics; it only gets title, artist and length),
    // then YouTube Music. Live streams have no fixed length to match.
    const lookup = !state.isLive;
    // A music video often runs longer than the album track (intro, skit,
    // outro), so lyrics timed to the song would drift. In video mode only
    // LRCLIB's synced lyrics keep their timing, and lookupLyrics accepts those
    // only when their length is within 2s of the video's (`duration` here).
    // Otherwise the song's lyrics come through untimed: no captions, but they
    // can be read in the Lyrics view over the video.
    const watching = (settings.lyricsEnabled || settings.playerShowLyrics !== false
      || (expanded && (panel === 'lyrics' || (video && settings.videoLyrics !== false)))
      || (pinned && tab === 'lyrics'));
    const next = watching && session && videoId ? `${getActiveChannel()}:${videoId}:${lookup ? Math.round(duration) : 'yt'}${video ? ':video' : ''}` : '';
    if (!force && next === key) return;
    key = next; const id = ++generation;
    if (!next || !session || !videoId) { lyricsStore.set({ status: 'idle', data: null }); return; }
    if (!force && cache.has(next)) {
      const data = cache.get(next)!; lyricsStore.set({ status: data ? 'ready' : 'missing', data }); return;
    }
    lyricsStore.set({ status: 'loading', data: null });
    // The album track behind the video being played (the queue keeps the song
    // the user picked; the player swaps in its video).
    const queued = get(currentItem)?.track;
    const load = async () => {
      if (video) {
        const timed = lookup && track ? await lookupLyrics(track, duration, { reference: () => fromProvider() }).catch(() => null) : null;
        if (id !== generation) return null;
        if (timed?.synced) return timed; // timed to the video itself
        const moved = lookup ? await songLyricsOnVideo() : null;
        if (id !== generation) return null;
        if (moved) return moved;
        if (timed) return timed; // plain
        const song = await fromProvider();
        return song ? withoutTiming(song) : null;
      }
      if (lookup && track) {
        // Any synced lyrics beat plain ones: LRCLIB's first, then YouTube
        // Music's own timing, and only then plain text (LRCLIB's before
        // YouTube's).
        const preferred = await timedSongLyrics(track, duration, videoId);
        if (id !== generation) return null;
        if (preferred?.synced) return preferred;
        let youtube: Lyrics | null;
        try { youtube = await fromProvider(); } catch (error) { if (preferred) return preferred; throw error; }
        if (youtube?.synced) return youtube;
        return preferred ?? youtube;
      }
      return fromProvider();
    };
    /** LRCLIB's lyrics for a song, checked against YouTube Music's words. */
    const timedSongLyrics = (song: Track, length: number, songId: string): Promise<Lyrics | null> =>
      lookupLyrics(song, length, { reference: () => fromProvider(songId).catch(() => null) }).catch(() => null);
    /**
     * Synced lyrics of the video's album track, moved onto the video with the
     * segment map YouTube Music gives for the pair. Null without a map.
     */
    const songLyricsOnVideo = async (): Promise<Lyrics | null> => {
      const songId = queued && queued.videoId !== videoId ? queued.videoId : undefined;
      const timing = await getVideoTiming(videoId, songId, session).catch(() => null);
      if (id !== generation || !timing) return null;
      const song: Track = { ...timing.song, album: timing.song.album ?? (songId ? queued?.album : undefined) };
      const length = song.durationSeconds ?? (songId ? queued?.durationSeconds : undefined) ?? 0;
      // Only synced lyrics can be moved: plain LRCLIB text must not hide
      // YouTube Music's timed lyrics for the song.
      const external = length > 0 ? await timedSongLyrics(song, length, song.videoId) : null;
      if (id !== generation) return null;
      const lyrics = external?.synced ? external : await fromProvider(song.videoId).catch(() => null);
      if (id !== generation || !lyrics) return null;
      return retimeLyrics(lyrics, timing.segments, duration);
    };
    /** YouTube Music's lyrics for an entry (cached per channel and video). */
    const fromProvider = async (lyricsId = videoId): Promise<Lyrics | null> => {
      let data: Lyrics | null = null;
      let failure: unknown;
      const providerKey = `${getActiveChannel()}:${lyricsId}`;
      if (!force && providerCache.has(providerKey)) data = providerCache.get(providerKey)!;
      else {
        try { data = await getTrackLyrics(lyricsId, session); } catch (error) { failure = error; }
        if (id !== generation) return null;
        if (!failure) {
          providerCache.set(providerKey, data);
          if (providerCache.size > 32) providerCache.delete(providerCache.keys().next().value!);
        }
      }
      if (id !== generation) return null;
      if (!data && failure) throw failure;
      return data;
    };
    void load().then(data => {
      if (id !== generation) return;
      cache.set(next, data);
      if (cache.size > 32) cache.delete(cache.keys().next().value!);
      lyricsStore.set({ status: data ? 'ready' : 'missing', data });
    }).catch(() => { if (id === generation) lyricsStore.set({ status: 'error', data: null }); });
  }
  retry = () => sync(true);
  const stops = [
    playerStore.subscribe(value => { state = value; sync(); }),
    authStore.subscribe(value => { auth = value; sync(); }),
    settingsStore.subscribe(value => { settings = value; sync(); }),
    activeChannelStore.subscribe(() => sync()),
    videoMode.subscribe(value => { watchingVideo = value; sync(); }),
    playerExpanded.subscribe(value => { expanded = value; sync(); }),
    expandedPlayerPanel.subscribe(value => { panel = value; sync(); }),
    queueSidebarVisible.subscribe(value => { pinned = value; sync(); }),
    queuePanelTab.subscribe(value => { tab = value; sync(); }),
  ];
  ready = true;
  sync();
  return () => { generation++; stops.forEach(stop => stop()); cache.clear(); providerCache.clear(); retry = () => {}; };
}
