import { beforeEach, expect, it, vi } from 'vitest';
const execute = vi.hoisted(() => vi.fn());
vi.mock('youtubei.js', () => ({ Platform: { shim: {} }, Innertube: { create: async () => ({ actions: { execute } }) } }));
vi.mock('./evaluator', () => ({ installEvaluator: () => {} }));
import { getTrackLyrics, getMusicVideo, getRadioPage, getVideoTiming, resetInnertubeClient } from './InnertubeClient';
beforeEach(() => { resetInnertubeClient(); execute.mockReset(); });
it('requests timestamped lyrics and falls back to the plain web endpoint', async () => {
  execute.mockResolvedValueOnce({ data: { navigationEndpoint: { browseEndpoint: { browseId: 'MPLYlyrics' } } } })
    .mockRejectedValueOnce(new Error('Mobile lyrics unavailable'))
    .mockResolvedValueOnce({ data: { musicDescriptionShelfRenderer: { description: { simpleText: 'Plain lyrics' } } } });
  expect(await getTrackLyrics('song')).toMatchObject({ synced: false, lines: [{ text: 'Plain lyrics' }] });
  expect(execute).toHaveBeenNthCalledWith(2, '/browse', { browseId: 'MPLYlyrics', client: 'YTMUSIC_ANDROID' });
  expect(execute).toHaveBeenNthCalledWith(3, '/browse', { browseId: 'MPLYlyrics', client: 'YTMUSIC' });
});
it('returns missing lyrics without requesting an unrelated tab', async () => {
  execute.mockResolvedValueOnce({ data: { tabs: [] } });
  expect(await getTrackLyrics('song')).toBeNull(); expect(execute).toHaveBeenCalledOnce();
});

it('shares lyrics/video lookup while retaining a parsed snapshot instead of the raw response', async () => {
  const video = (videoId: string, kind: string) => ({ videoId, title: { simpleText: videoId },
    navigationEndpoint: { watchEndpoint: { watchEndpointMusicSupportedConfigs: { watchEndpointMusicConfig: { musicVideoType: kind } } } } });
  const raw = {
    tabs: [{ navigationEndpoint: { browseEndpoint: { browseId: 'MPLYshared' } } }],
    playlistPanelVideoWrapperRenderer: {
      primaryRenderer: { playlistPanelVideoRenderer: video('song', 'MUSIC_VIDEO_TYPE_ATV') },
      counterpart: [{ counterpartRenderer: { playlistPanelVideoRenderer: video('official', 'MUSIC_VIDEO_TYPE_OMV') } }],
    },
  };
  execute.mockResolvedValueOnce({ data: raw }).mockResolvedValue({ data: { musicDescriptionShelfRenderer: { description: { simpleText: 'Lyrics' } } } });
  const [result, lyrics] = await Promise.all([getMusicVideo('song'), getTrackLyrics('song')]);
  expect(result).toMatchObject({ videoId: 'official', title: 'official' });
  expect(lyrics?.lines[0].text).toBe('Lyrics');
  expect(execute.mock.calls.filter(([path]) => path === '/next')).toHaveLength(1);
  raw.playlistPanelVideoWrapperRenderer.counterpart[0].counterpartRenderer.playlistPanelVideoRenderer.title.simpleText = 'changed raw response';
  expect((await getMusicVideo('song'))?.title).toBe('official');
});
it('follows the server automix endpoint without guessing radio playlist ids', async () => {
  execute.mockResolvedValueOnce({ data: { automixPlaylistVideoRenderer: { navigationEndpoint: { watchPlaylistEndpoint: { playlistId: 'RDactual', params: 'server' } } } } })
    .mockResolvedValueOnce({ data: { playlistPanelRenderer: { playlistId: 'RDactual', contents: [{ playlistPanelVideoRenderer: { videoId: 'song', title: { simpleText: 'Song' } } }] } } });
  const page = await getRadioPage({ videoId: 'seed' });
  expect(page.tracks[0].videoId).toBe('song');
  expect(page.endpoint).toEqual({ playlistId: 'RDactual', params: 'server' });
  expect(execute).toHaveBeenLastCalledWith('/next', expect.objectContaining({ videoId: 'seed', playlistId: 'RDactual', params: 'server' }));
});
it('drops shared playback contexts when the clients reset (channel switch)', async () => {
  const raw = { playlistPanelVideoWrapperRenderer: { primaryRenderer: { playlistPanelVideoRenderer: { videoId: 'song', title: { simpleText: 'song' } } } } };
  execute.mockResolvedValue({ data: raw });
  await getMusicVideo('song');
  await getMusicVideo('song');
  expect(execute.mock.calls.filter(([path]) => path === '/next')).toHaveLength(1);
  resetInnertubeClient();
  await getMusicVideo('song');
  expect(execute.mock.calls.filter(([path]) => path === '/next')).toHaveLength(2);
});
it('finds the segment map of a song and its video from the song\'s shared /next, then the video\'s', async () => {
  const video = (videoId: string, kind: string) => ({ videoId, title: { simpleText: videoId },
    navigationEndpoint: { watchEndpoint: { watchEndpointMusicSupportedConfigs: { watchEndpointMusicConfig: { musicVideoType: kind } } } } });
  const segment = [{ primaryVideoStartTimeMilliseconds: '0', counterpartVideoStartTimeMilliseconds: '12000', durationMilliseconds: '180000' }];
  execute.mockResolvedValueOnce({ data: { playlistPanelVideoWrapperRenderer: {
    primaryRenderer: { playlistPanelVideoRenderer: video('song', 'MUSIC_VIDEO_TYPE_ATV') },
    counterpart: [{ counterpartRenderer: { playlistPanelVideoRenderer: video('official', 'MUSIC_VIDEO_TYPE_OMV') }, segmentMap: { segment } }] } } });
  expect(await getMusicVideo('song')).toMatchObject({ videoId: 'official' });
  expect(await getVideoTiming('official', 'song')).toMatchObject({ song: { videoId: 'song' }, segments: [{ songStartMs: 0, videoStartMs: 12000 }] });
  expect(execute).toHaveBeenCalledOnce(); // the player's lookup is reused
  // A video played on its own: its /next has no pair, so there is no map.
  execute.mockResolvedValueOnce({ data: {} });
  expect(await getVideoTiming('lonely')).toBeNull();
});
