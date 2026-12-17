import { expect, it } from 'vitest';
import { retimeLyrics, videoTimings } from './videoTiming';

const renderer = (videoId: string, type?: string) => ({ videoId, title: { runs: [{ text: videoId }] }, lengthText: { runs: [{ text: '3:20' }] },
  ...(type ? { navigationEndpoint: { watchEndpoint: { watchEndpointMusicSupportedConfigs: { watchEndpointMusicConfig: { musicVideoType: type } } } } } : {}) });
const wrapper = (primary: object, other: object, segment: object[]) => ({ playlistPanelVideoWrapperRenderer: {
  primaryRenderer: { playlistPanelVideoRenderer: primary },
  counterpart: [{ counterpartRenderer: { playlistPanelVideoRenderer: other }, segmentMap: { segment } }] } });

it('reads song/video segment maps from either side of the wrapper', () => {
  const segment = [{ primaryVideoStartTimeMilliseconds: '0', counterpartVideoStartTimeMilliseconds: '15000', durationMilliseconds: '200000' }];
  const page = { contents: [wrapper(renderer('song'), renderer('video', 'MUSIC_VIDEO_TYPE_OMV'), segment),
    wrapper(renderer('video2', 'MUSIC_VIDEO_TYPE_OMV'), renderer('song2'), segment),
    wrapper(renderer('song3'), renderer('video3', 'MUSIC_VIDEO_TYPE_OMV'), [{ durationMilliseconds: 'x' }])] };
  const found = videoTimings(page);
  expect(found).toHaveLength(2);
  expect(found.find(t => t.videoId === 'video')).toMatchObject({ song: { videoId: 'song', durationSeconds: 200 }, segments: [{ songStartMs: 0, videoStartMs: 15000, durationMs: 200000 }] });
  // Seen from the video's side, the map's fields are swapped.
  expect(found.find(t => t.videoId === 'video2')).toMatchObject({ song: { videoId: 'song2' }, segments: [{ songStartMs: 15000, videoStartMs: 0 }] });
});

it('moves each line by the stretch it falls in and drops lines past the video', () => {
  const lyrics = { synced: true, source: 'LRCLIB', lines: [
    { text: 'Intro', startSeconds: 2, endSeconds: 10 },
    { text: 'Verse', startSeconds: 10, endSeconds: 60 },
    { text: 'Cut', startSeconds: 60, endSeconds: 90 },
    { text: 'Chorus', startSeconds: 90, endSeconds: 120 },
    { text: 'Outro', startSeconds: 190 }] };
  // Video: 20s intro, song 5s–60s, a skit, then song 90s–200s.
  const segments = [{ songStartMs: 5000, videoStartMs: 20000, durationMs: 55000 }, { songStartMs: 90000, videoStartMs: 100000, durationMs: 110000 }];
  expect(retimeLyrics(lyrics, segments, 205)).toEqual({ synced: true, source: 'LRCLIB', lines: [
    { text: 'Intro', startSeconds: 17, endSeconds: 25 },
    { text: 'Verse', startSeconds: 25, endSeconds: 75 },
    { text: 'Cut', startSeconds: 75, endSeconds: 100 },
    { text: 'Chorus', startSeconds: 100, endSeconds: 130 },
    { text: 'Outro', startSeconds: 200 }] });
  expect(retimeLyrics(lyrics, segments, 150)?.lines.map(line => line.text)).toEqual(['Intro', 'Verse', 'Cut', 'Chorus']);
  expect(retimeLyrics({ ...lyrics, synced: false }, segments)).toBeNull();
  expect(retimeLyrics(lyrics, [])).toBeNull();
});

it('keeps lines in order when a cut pulls a later line in front of an earlier end', () => {
  const lyrics = { synced: true, lines: [{ text: 'A', startSeconds: 10, endSeconds: 40 }, { text: 'B', startSeconds: 40, endSeconds: 50 }] };
  const segments = [{ songStartMs: 0, videoStartMs: 0, durationMs: 30000 }, { songStartMs: 40000, videoStartMs: 30000, durationMs: 60000 }];
  expect(retimeLyrics(lyrics, segments)?.lines).toEqual([{ text: 'A', startSeconds: 10, endSeconds: 30 }, { text: 'B', startSeconds: 30, endSeconds: 40 }]);
});

it('moves word timing with its line', () => {
  const lyrics = { synced: true, lines: [{ text: 'A b', startSeconds: 1, endSeconds: 3,
    words: [{ text: 'A ', startSeconds: 1, endSeconds: 2 }, { text: 'b', startSeconds: 2, endSeconds: 3, background: true }] }] };
  expect(retimeLyrics(lyrics, [{ songStartMs: 0, videoStartMs: 10000, durationMs: 60000 }])?.lines).toEqual([{ text: 'A b', startSeconds: 11, endSeconds: 13,
    words: [{ text: 'A ', startSeconds: 11, endSeconds: 12 }, { text: 'b', startSeconds: 12, endSeconds: 13, background: true }] }]);
});
