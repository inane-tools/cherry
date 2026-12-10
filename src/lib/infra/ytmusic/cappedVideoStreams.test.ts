import { afterEach, beforeEach, expect, it, vi } from 'vitest';
const getInfo = vi.hoisted(() => vi.fn());
vi.mock('youtubei.js', () => ({ Platform: { shim: {} }, Innertube: { create: async () => ({ getBasicInfo: getInfo, session: { player: {} } }) } }));
vi.mock('./evaluator', () => ({ installEvaluator: () => {} }));
import { getAudioStream, clearStreamCache, resetInnertubeClient } from './InnertubeClient';

// Video mode, modeled on /player for a capped song (probed 2026-12-08). Video
// tries YTMUSIC, then ANDROID_VR. VR's adaptive URLs serve only the first ~1 MB and its
// progressive itag 18 is refused from the first byte. WEB is SABR-only, TV is
// UNPLAYABLE, ANDROID offered no URLs on that probe. YTMUSIC's adaptive URLs are
// capped on this song too, but its itag 18 serves the whole file. Another
// song probed was not capped on YTMUSIC (`ytmusicCapped = false`).
const cdn = (client: string, itag: number) => `https://rr5---sn-test.googlevideo.com/videoplayback?itag=${itag}&c=${client}`;
const fmt = (client: string, itag: number, mime_type: string, height: number, content_length?: number) => ({
  itag, mime_type, height, bitrate: height ? height * 1000 : 131124, content_length,
  has_video: height > 0, has_audio: height === 0 || itag === 18,
  init_range: { start: 0, end: 700 }, index_range: { start: 701, end: 1000 },
  signature_cipher: `s=x&sp=sig&url=${encodeURIComponent(cdn(client, itag))}`,
  decipher: async () => cdn(client, itag),
});
const formats = (client: string) => ({
  formats: [fmt(client, 18, 'video/mp4; codecs="avc1.42001E, mp4a.40.2"', 360)],
  adaptive_formats: [
    fmt(client, 137, 'video/mp4; codecs="avc1.640020"', 1080, 5376464),
    fmt(client, 136, 'video/mp4; codecs="avc1.64001F"', 720, 2900000),
    fmt(client, 140, 'audio/mp4; codecs="mp4a.40.2"', 0, 1659703),
  ],
});
const toDash = vi.fn(async () => '<MPD/>');
const playable = (client: string) => ({ playability_status: { status: 'OK' }, basic_info: { duration: 102 }, streaming_data: formats(client), toDash });

let ytmusicCapped = true;
const ranges: string[] = [];
beforeEach(() => {
  resetInnertubeClient(); clearStreamCache(); getInfo.mockReset(); toDash.mockClear(); ranges.length = 0; ytmusicCapped = true;
  vi.stubGlobal('MediaSource', { isTypeSupported: () => true });
  getInfo.mockImplementation(async (_id: string, options?: { client?: string }) => {
    switch (options?.client) {
      case 'ANDROID_VR': return playable('ANDROID_VR');
      case 'YTMUSIC': return playable('WEB_REMIX');
      case 'TV': return { playability_status: { status: 'UNPLAYABLE', reason: 'The page needs to be reloaded.' } };
      case 'ANDROID': return { playability_status: { status: 'OK' }, streaming_data: { formats: [], adaptive_formats: [] } };
      default: return { playability_status: { status: 'OK' }, streaming_data: { server_abr_streaming_url: 'https://sabr.test', formats: [], adaptive_formats: [] } };
    }
  });
  vi.stubGlobal('fetch', vi.fn(async (input: string, init?: RequestInit) => {
    const url = new URL(input);
    const client = url.searchParams.get('c');
    const range = new Headers(init?.headers).get('range') ?? '';
    ranges.push(`${client} ${url.searchParams.get('itag')} ${range}`);
    // An open-ended range (`bytes=0-`, the media element's) reaches the end.
    const end = range.endsWith('-') ? Infinity : Number(range.split('-')[1]);
    const refused = client === 'ANDROID_VR'
      ? url.searchParams.get('itag') === '18' || !(end < 1_070_000)
      : client === 'WEB_REMIX' && ytmusicCapped && url.searchParams.get('itag') !== '18' && !(end < 1_070_000);
    return new Response(refused ? '' : 'x', { status: refused ? 403 : 206 });
  }));
});
afterEach(() => vi.unstubAllGlobals());

it('builds no manifest from capped adaptive URLs and skips a refused progressive file', async () => {
  const { stream, client } = await getAudioStream('capped-song', null, { video: true });
  expect(stream.url).toBe(cdn('WEB_REMIX', 18));
  expect(stream.dashManifest).toBeUndefined();
  expect(client).toBe('YTMUSIC');
  expect(toDash).not.toHaveBeenCalled();
  // One tail check per client on the largest adaptive file, then the first KB
  // of each progressive candidate. The 360p file does not end the HD search,
  // so ANDROID_VR is still checked after YTMUSIC.
  expect(ranges).toEqual([
    'WEB_REMIX 137 bytes=5375440-5376463',
    'WEB_REMIX 18 bytes=0-',
    'ANDROID_VR 137 bytes=5375440-5376463',
    'ANDROID_VR 18 bytes=0-',
  ]);
});

it('uses HD from the first client whose adaptive URLs are served whole', async () => {
  ytmusicCapped = false;
  const { stream, client } = await getAudioStream('uncapped-song', null, { video: true });
  expect(stream).toMatchObject({ url: cdn('WEB_REMIX', 18), dashManifest: '<MPD/>' });
  expect(client).toBe('YTMUSIC');
  expect(toDash).toHaveBeenCalledOnce();
  // YTMUSIC leads the video order, so ANDROID_VR is never asked.
  expect(getInfo.mock.calls.map(call => call[1]?.client)).toEqual(['YTMUSIC']);
  expect(ranges.some(range => range.startsWith('ANDROID_VR'))).toBe(false);
});
