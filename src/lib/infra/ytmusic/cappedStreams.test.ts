import { afterEach, beforeEach, expect, it, vi } from 'vitest';
const getInfo = vi.hoisted(() => vi.fn());
vi.mock('youtubei.js', () => ({ Platform: { shim: {} }, Innertube: { create: async () => ({ getBasicInfo: getInfo, session: { player: {} } }) } }));
vi.mock('./evaluator', () => ({ installEvaluator: () => {} }));
import { getAudioStream, clearStreamCache, resetInnertubeClient } from './InnertubeClient';

// Modeled on /player for a capped song (probed 2026-12-08). WEB is SABR-only (no
// URLs), YTMUSIC signs its formats but its audio-only URLs are capped: ranges
// past ~1 MB, including the media element's `bytes=0-`, get 403. TV is
// UNPLAYABLE. ANDROID has a direct progressive itag 18 that serves the whole file.
const cdn = (client: string, itag: number) => `https://rr5---sn-test.googlevideo.com/videoplayback?itag=${itag}&c=${client}`;
const adaptive = (client: string, itag: number, mime_type: string, bitrate: number, content_length: number, direct = false) => ({
  itag, mime_type, bitrate, content_length, has_audio: true, has_video: false,
  ...(direct ? { url: cdn(client, itag) } : { signature_cipher: `s=x&sp=sig&url=${encodeURIComponent(cdn(client, itag))}` }),
  decipher: async () => cdn(client, itag),
});
const sabrOnly = (itag: number, mime_type: string) => ({ itag, mime_type, bitrate: 131124, content_length: 1659703, decipher: async () => '' });
const ytmusicAudio = () => [
  adaptive('WEB_REMIX', 140, 'audio/mp4; codecs="mp4a.40.2"', 131124, 1659703),
  adaptive('WEB_REMIX', 251, 'audio/webm; codecs="opus"', 142165, 1657728),
  adaptive('WEB_REMIX', 249, 'audio/webm; codecs="opus"', 56612, 650000),
];
const responses: Record<string, unknown> = {
  WEB: { playability_status: { status: 'OK' }, basic_info: { duration: 102 }, streaming_data: { server_abr_streaming_url: 'https://sabr.test', formats: [], adaptive_formats: [sabrOnly(140, 'audio/mp4'), sabrOnly(251, 'audio/webm')] } },
  YTMUSIC: { playability_status: { status: 'OK' }, basic_info: { duration: 102 }, streaming_data: { formats: [], adaptive_formats: ytmusicAudio() } },
  TV: { playability_status: { status: 'UNPLAYABLE', reason: 'The page needs to be reloaded.' } },
  ANDROID: { playability_status: { status: 'OK' }, basic_info: { duration: 102 }, streaming_data: {
    formats: [{ itag: 18, mime_type: 'video/mp4; codecs="avc1.42001E, mp4a.40.2"', bitrate: 224142, height: 360, url: cdn('ANDROID', 18), decipher: async () => cdn('ANDROID', 18) }],
    adaptive_formats: [] } },
};

const ranges: string[] = [];
beforeEach(() => {
  resetInnertubeClient(); clearStreamCache(); getInfo.mockReset(); ranges.length = 0;
  // Fresh YTMUSIC formats per call: the decipher functions are per format.
  getInfo.mockImplementation(async (_id: string, options?: { client?: string }) => {
    const client = options?.client ?? 'WEB';
    return client === 'YTMUSIC' ? { ...(responses.YTMUSIC as object), streaming_data: { formats: [], adaptive_formats: ytmusicAudio() } } : responses[client];
  });
  // The CDN: capped URLs refuse any byte past the first ~1 MB.
  vi.stubGlobal('fetch', vi.fn(async (input: string, init?: RequestInit) => {
    const range = new Headers(init?.headers).get('range') ?? '';
    ranges.push(`${new URL(input).searchParams.get('c')} ${range}`);
    // An open-ended range (`bytes=0-`, the media element's) reaches the end.
    const end = range.endsWith('-') ? Infinity : Number(range.split('-')[1]);
    const capped = new URL(input).searchParams.get('c') === 'WEB_REMIX' && !(end < 1_070_000);
    return new Response(capped ? '' : 'x', { status: capped ? 403 : 206 });
  }));
});
afterEach(() => vi.unstubAllGlobals());

it('skips audio-only URLs the CDN caps and plays the next client\'s whole file', async () => {
  const { stream, client } = await getAudioStream('capped-song');
  expect(stream.url).toBe(cdn('ANDROID', 18));
  expect(client).toBe('ANDROID');
  // One check per candidate, each the media element's own first request.
  expect(ranges).toEqual(['WEB_REMIX bytes=0-', 'ANDROID bytes=0-']);
});

it('skips a progressive file the CDN refuses from the first byte', async () => {
  // YTMUSIC also offers an itag 18 that is refused outright, as ANDROID_VR's was
  // on the songs probed; ANDROID's serves the whole file.
  getInfo.mockImplementation(async (_id: string, options?: { client?: string }) => {
    const client = options?.client ?? 'WEB';
    if (client !== 'YTMUSIC') return responses[client];
    return { ...(responses.YTMUSIC as object), streaming_data: { adaptive_formats: ytmusicAudio(), formats: [
      { itag: 18, mime_type: 'video/mp4; codecs="avc1.42001E, mp4a.40.2"', bitrate: 300000, height: 360, content_length: 12970748,
        signature_cipher: `s=x&sp=sig&url=${encodeURIComponent(cdn('WEB_REMIX', 18))}`, decipher: async () => cdn('WEB_REMIX', 18) },
    ] } };
  });
  const fetchMock = vi.mocked(fetch);
  const cappedCdn = fetchMock.getMockImplementation()!;
  fetchMock.mockImplementation(async (input, init) =>
    new URL(String(input)).searchParams.get('itag') === '18' && new URL(String(input)).searchParams.get('c') === 'WEB_REMIX'
      ? new Response('', { status: 403 })
      : cappedCdn(input, init));
  const { stream, client } = await getAudioStream('refused-progressive');
  expect(stream.url).toBe(cdn('ANDROID', 18));
  expect(client).toBe('ANDROID');
});

it('says why when every client only offers capped audio', async () => {
  getInfo.mockImplementation(async (_id: string, options?: { client?: string }) =>
    options?.client === 'YTMUSIC' ? { ...(responses.YTMUSIC as object), streaming_data: { formats: [], adaptive_formats: ytmusicAudio() } }
      : options?.client ? { playability_status: { status: 'UNPLAYABLE' } } : responses.WEB);
  await expect(getAudioStream('capped-song')).rejects.toMatchObject({
    code: 'stream-unavailable',
    message: expect.stringContaining('only allowed the first part'),
  });
});

it('keeps an audio-only URL whose end is served, or when the check cannot reach the CDN', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response('x', { status: 206 })));
  expect((await getAudioStream('uncapped')).stream.url).toBe(cdn('WEB_REMIX', 251));
  clearStreamCache();
  vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));
  expect((await getAudioStream('offline-check')).stream.url).toBe(cdn('WEB_REMIX', 251));
});

it('checks the request the media element makes, not just a bounded range', async () => {
  // A whole-length progressive file whose last KB is served but whose
  // open-ended request is refused: the tail check passed it, and playback then
  // failed with "no supported source".
  getInfo.mockImplementation(async (_id: string, options?: { client?: string }) => {
    const client = options?.client ?? 'WEB';
    if (client !== 'YTMUSIC') return responses[client];
    return { ...(responses.YTMUSIC as object), streaming_data: { adaptive_formats: [], formats: [
      { itag: 18, mime_type: 'video/mp4; codecs="avc1.42001E, mp4a.40.2"', bitrate: 300000, height: 360, content_length: 12970748,
        signature_cipher: `s=x&sp=sig&url=${encodeURIComponent(cdn('WEB_REMIX', 18))}`, decipher: async () => cdn('WEB_REMIX', 18) },
    ] } };
  });
  vi.stubGlobal('fetch', vi.fn(async (input: string, init?: RequestInit) => {
    const openEnded = (new Headers(init?.headers).get('range') ?? '').endsWith('-');
    return new Response('x', { status: new URL(input).searchParams.get('c') === 'WEB_REMIX' && openEnded ? 403 : 206 });
  }));
  expect((await getAudioStream('open-range-refused')).stream.url).toBe(cdn('ANDROID', 18));
});
