import { bestThumbnail, type Thumbnail } from '$lib/core/models';

/**
 * Discord shows the large image at up to 512 px, but a queue item's
 * thumbnails are often only 60-226 px song covers or 120-480 px video stills,
 * so the art came out blurry. Google's artwork server sizes on request; YouTube
 * video stills come in fixed sizes and the big ones are missing for some
 * videos, and Discord shows nothing for a dead link, so those are checked.
 */
export const DISCORD_ART_SIZE = 512;

/** Loads an image; resolves to its natural size, or null if it fails. */
export type ImageProbe = (url: string) => Promise<{ width: number; height: number } | null>;

const PROBE_TIMEOUT_MS = 4000;
const browserProbe: ImageProbe = (url) => new Promise(resolve => {
  const image = new Image();
  const timer = setTimeout(() => { image.src = ''; resolve(null); }, PROBE_TIMEOUT_MS);
  image.onload = () => { clearTimeout(timer); resolve({ width: image.naturalWidth, height: image.naturalHeight }); };
  image.onerror = () => { clearTimeout(timer); resolve(null); };
  image.src = url;
});
let probe: ImageProbe = browserProbe;
/** Tests replace the image loader. */
export function setImageProbe(next: ImageProbe | null): void { probe = next ?? browserProbe; known.clear(); }

// Largest first. maxresdefault and hq720 are 16:9 with no bars (Discord crops
// to a square from the middle); sddefault and hqdefault are 4:3, letterboxed.
const STILLS = ['maxresdefault', 'hq720', 'sddefault'];
const known = new Map<string, string>();

/** The art to send to Discord for a track, as large as it reliably exists. */
export async function discordArtwork(thumbnails: Thumbnail[]): Promise<string> {
  const supplied = bestThumbnail(thumbnails, DISCORD_ART_SIZE);
  // Google artwork server: =w120-h120-l90-rj or =s120 → 512.
  if (/^https:\/\/[^/]+\.(?:googleusercontent|ggpht)\.com\//i.test(supplied)) {
    return supplied.replace(/=w\d+-h\d+/, `=w${DISCORD_ART_SIZE}-h${DISCORD_ART_SIZE}`).replace(/=s\d+(?=-|$)/, `=s${DISCORD_ART_SIZE}`);
  }
  const video = supplied.match(/^https:\/\/i\.ytimg\.com\/(?:vi|vi_webp)\/([\w-]{6,64})\//);
  if (!video) return supplied;
  const id = video[1];
  const cached = known.get(id);
  if (cached) return cached;
  let found = `https://i.ytimg.com/vi/${id}/hqdefault.jpg`; // every video has this one
  for (const name of STILLS) {
    const url = `https://i.ytimg.com/vi/${id}/${name}.jpg`;
    const size = await probe(url);
    // A missing still comes back as a 120x90 grey placeholder, not an error.
    if (size && size.width > 120) { found = url; break; }
  }
  known.set(id, found);
  if (known.size > 32) known.delete(known.keys().next().value!);
  return found;
}
