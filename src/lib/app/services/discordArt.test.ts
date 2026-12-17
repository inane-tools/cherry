import { afterEach, expect, it, vi } from 'vitest';
import { discordArtwork, setImageProbe } from './discordArt';

afterEach(() => setImageProbe(null));

it('asks Google for song art at 512 px instead of the queue\'s small cover', async () => {
  const probe = vi.fn(); setImageProbe(probe);
  await expect(discordArtwork([
    { url: 'https://lh3.googleusercontent.com/abc=w60-h60-l90-rj', width: 60, height: 60 },
    { url: 'https://lh3.googleusercontent.com/abc=w120-h120-l90-rj', width: 120, height: 120 },
  ])).resolves.toBe('https://lh3.googleusercontent.com/abc=w512-h512-l90-rj');
  await expect(discordArtwork([{ url: 'https://yt3.ggpht.com/xyz=s88-c-k', width: 88 }])).resolves.toBe('https://yt3.ggpht.com/xyz=s512-c-k');
  expect(probe).not.toHaveBeenCalled();
});

it('uses the largest video still that exists, and remembers it', async () => {
  // maxresdefault missing (YouTube answers with a 120x90 placeholder), hq720 there.
  const probe = vi.fn(async (url: string) => url.includes('maxresdefault') ? { width: 120, height: 90 } : { width: 1280, height: 720 });
  setImageProbe(probe);
  const stills = [{ url: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/default.jpg', width: 120, height: 90 },
    { url: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/mqdefault.jpg?sqp=abc&rs=sig', width: 320, height: 180 }];
  await expect(discordArtwork(stills)).resolves.toBe('https://i.ytimg.com/vi/dQw4w9WgXcQ/hq720.jpg');
  await expect(discordArtwork(stills)).resolves.toBe('https://i.ytimg.com/vi/dQw4w9WgXcQ/hq720.jpg');
  expect(probe).toHaveBeenCalledTimes(2);
  // Nothing large loads: the still every video has.
  setImageProbe(async () => null);
  await expect(discordArtwork([{ url: 'https://i.ytimg.com/vi/aaaaaaaaaaa/default.jpg', width: 120 }])).resolves.toBe('https://i.ytimg.com/vi/aaaaaaaaaaa/hqdefault.jpg');
});
