import { afterEach, expect, it, vi } from 'vitest';
import { parseLrc, lookupLyrics } from './lyricsTiming';
afterEach(() => vi.unstubAllGlobals());
it('reads LRC timestamps, repeats, offsets and instrumental blank lines', () => {
  const lyrics = parseLrc('[offset:100]\n[00:01.20][00:05.00]Repeated\n[00:03.00]\n[00:99.0]Invalid');
  expect(lyrics).toMatchObject({ synced: true, source: 'LRCLIB', lines: [
    { text: 'Repeated', startSeconds: 1.3, endSeconds: 3.1 },
    { text: '', startSeconds: 3.1, endSeconds: 5.1 },
    { text: 'Repeated', startSeconds: 5.1 },
  ] });
  expect(parseLrc('Plain lyrics')).toBeNull();
});
it('rejects other song versions and sends only public metadata, without cookies', async () => {
  const fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ trackName: 'Song', artistName: 'Artist', duration: 203, syncedLyrics: '[00:01]First' }) });
  vi.stubGlobal('fetch', fetch);
  const track = { videoId: 'id', title: 'Song', artists: [{ name: 'Artist' }], thumbnails: [] };
  expect(await lookupLyrics(track, 200)).toBeNull();
  expect(await lookupLyrics(track, 203)).toMatchObject({ synced: true, source: 'LRCLIB' });
  expect(fetch).toHaveBeenLastCalledWith(expect.stringContaining('track_name=Song'), expect.objectContaining({ credentials: 'omit' }));
});
it('uses LRCLIB plain lyrics when that source has no valid timing', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ trackName: 'Song', artistName: 'Artist', duration: 200, syncedLyrics: null, plainLyrics: 'First\nSecond' }) }));
  expect(await lookupLyrics({ videoId: 'id', title: 'Song', artists: [{ name: 'Artist' }], thumbnails: [] }, 200))
    .toEqual({ synced: false, source: 'LRCLIB', lines: [{ text: 'First' }, { text: 'Second' }] });
});
it('searches for the plain title when the exact lookup misses, checking the words against YouTube\'s', async () => {
  const entry = (trackName: string, duration: number, syncedLyrics: string | null, plainLyrics = '') => ({ trackName, artistName: 'Artist', duration, syncedLyrics, plainLyrics });
  const fetch = vi.fn(async (url: string) => url.includes('/api/get?')
    ? { ok: false, json: async () => ({}) }
    : { ok: true, json: async () => [entry('Song', 260, '[00:01]Other words entirely'), entry('Song', 201, null, 'Hello there'), entry('Song (Remix)', 200, '[00:01]Hello there\n[00:03]General')] });
  vi.stubGlobal('fetch', fetch);
  const track = { videoId: 'id', title: 'Song (feat. Guest)', artists: [{ name: 'Artist' }], thumbnails: [] };
  const reference = vi.fn().mockResolvedValue({ synced: false, lines: [{ text: 'Hello there' }, { text: 'General' }] });
  // The remix entry has the same words and length: synced, it wins.
  expect(await lookupLyrics(track, 200, { reference })).toMatchObject({ synced: true, lines: [{ text: 'Hello there' }, { text: 'General' }] });
  expect(new URL(fetch.mock.calls[1][0]).searchParams.get('track_name')).toBe('Song');
  // Without YouTube's words, only a matching plain title is trusted.
  expect(await lookupLyrics(track, 200)).toEqual({ synced: false, source: 'LRCLIB', lines: [{ text: 'Hello there' }] });
  // Words that do not match YouTube's are refused.
  expect(await lookupLyrics(track, 200, { reference: async () => ({ synced: false, lines: [{ text: 'Never heard of it' }] }) })).toBeNull();
});
it('reads enhanced LRC word timing, ending the last word at its closing tag or the next line', () => {
  const lyrics = parseLrc('[00:10.00]<00:10.00>Hello <00:10.50>big <00:11.00>world <00:12.00>\n[00:13.00]<00:13.00>Again <00:13.50>now\n[00:15.00]Plain [00:20.00]');
  expect(lyrics?.lines).toEqual([
    { text: 'Hello big world', startSeconds: 10, endSeconds: 13, words: [
      { text: 'Hello ', startSeconds: 10, endSeconds: 10.5 }, { text: 'big ', startSeconds: 10.5, endSeconds: 11 }, { text: 'world', startSeconds: 11, endSeconds: 12 }] },
    { text: 'Again now', startSeconds: 13, endSeconds: 15, words: [
      { text: 'Again ', startSeconds: 13, endSeconds: 13.5 }, { text: 'now', startSeconds: 13.5, endSeconds: 15 }] },
    { text: 'Plain', startSeconds: 15, endSeconds: 20 },
    { text: 'Plain', startSeconds: 20 }]);
});
