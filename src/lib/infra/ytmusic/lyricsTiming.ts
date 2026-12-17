import type { LyricWord, Lyrics, Track } from '$lib/core/models';
import { baseTitle, lyricsMatch } from './lyricsMatch';

const WORD_TAG = /<(\d+):(\d{2})(?:[.:](\d{1,3}))?>/g;
const clock = (minutes: string, seconds: string, fraction: string | undefined, offset: number) =>
  Math.max(0, Number(minutes) * 60 + Number(seconds) + Number(`0.${fraction ?? '0'}`) + offset);

/**
 * Word timing from an enhanced LRC line ("<00:12.10>Hello <00:12.60>world
 * <00:13.20>"): each word runs to the next tag; a closing tag with no word
 * after it ends the last one. Undefined unless the line starts with a tag.
 */
function enhancedWords(body: string, offset: number): LyricWord[] | undefined {
  const tags = [...body.matchAll(WORD_TAG)].filter(tag => Number(tag[2]) < 60);
  if (!tags.length || body.slice(0, tags[0].index).trim()) return undefined;
  const words: LyricWord[] = [];
  tags.forEach((tag, index) => {
    const next = tags[index + 1];
    const text = body.slice(tag.index! + tag[0].length, next?.index ?? body.length).replace(/\s+/g, ' ').trimStart();
    const startSeconds = clock(tag[1], tag[2], tag[3], offset);
    const previous = words[words.length - 1];
    if (previous && !Number.isFinite(previous.endSeconds)) previous.endSeconds = startSeconds;
    if (text.trim()) words.push({ text, startSeconds, endSeconds: Infinity });
  });
  if (!words.length) return undefined;
  words[words.length - 1].text = words[words.length - 1].text.trimEnd();
  return words;
}

export function parseLrc(lrc: string): Lyrics | null {
  let offset = 0;
  const offsetMatch = lrc.match(/\[offset:([+-]?\d+)\]/i);
  if (offsetMatch) offset = Number(offsetMatch[1]) / 1000;
  const lines: { text: string; startSeconds: number; endSeconds?: number; words?: LyricWord[] }[] = [];
  for (const row of lrc.split(/\r?\n/)) {
    const tags = [...row.matchAll(/\[(\d+):(\d{2})(?:[.:](\d{1,3}))?\]/g)].filter(tag => Number(tag[2]) < 60);
    const body = row.replace(/\[[^\]]*\]/g, '');
    const text = body.replace(WORD_TAG, '').replace(/\s+/g, ' ').trim();
    // Word tags carry absolute times, so they only fit a line sung once.
    const words = tags.length === 1 ? enhancedWords(body, offset) : undefined;
    for (const tag of tags) {
      lines.push({ text, startSeconds: clock(tag[1], tag[2], tag[3], offset), ...(words ? { words } : {}) });
    }
  }
  lines.sort((a, b) => a.startSeconds - b.startSeconds);
  lines.forEach((line, index) => {
    const next = lines[index + 1];
    if (next) line.endSeconds = next.startSeconds;
    const last = line.words?.[line.words.length - 1];
    if (last && !Number.isFinite(last.endSeconds)) last.endSeconds = Math.max(last.startSeconds, line.endSeconds ?? last.startSeconds + 1);
  });
  return lines.some(line => line.text) ? { lines, synced: true, source: 'LRCLIB' } : null;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Entry = any;
const normalize = (value: string) => value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/** Synced lyrics if the entry has valid timing, else its plain lyrics. */
function entryLyrics(data: Entry): Lyrics | null {
  const synced = typeof data.syncedLyrics === 'string' ? parseLrc(data.syncedLyrics) : null;
  if (synced) return synced;
  if (typeof data.plainLyrics === 'string' && data.plainLyrics.trim()) {
    return { synced: false, source: 'LRCLIB', lines: data.plainLyrics.trim().split(/\r?\n/).map((text: string) => ({ text })) };
  }
  return null;
}

/** Same artist and length; another edit, live version or music-video intro would not keep time. */
function sameRecording(data: Entry, artist: string, duration: number): boolean {
  return typeof data?.artistName === 'string' && normalize(data.artistName).includes(normalize(artist))
    && Number.isFinite(data.duration) && Math.abs(data.duration - duration) <= 2;
}

function sameTitle(found: string, title: string): boolean {
  return normalize(found) === normalize(title) || normalize(baseTitle(found)) === normalize(baseTitle(title));
}

export interface LookupOptions {
  /**
   * YouTube Music's own lyrics for the song, loaded only if needed. A search
   * result whose title differs is accepted when its words match these, and
   * one whose words do not match is refused even if its title fits.
   */
  reference?: () => Promise<Lyrics | null>;
}

/** A bounded, exact metadata lookup; no session cookies are sent to LRCLIB. */
export async function lookupLyrics(track: Track, duration: number, options: LookupOptions = {}): Promise<Lyrics | null> {
  const artist = track.artists?.[0]?.name;
  if (!track.title || !artist || !Number.isFinite(duration) || duration <= 0) return null;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  const request = async (path: string, query: URLSearchParams): Promise<Entry> => {
    const response = await fetch(`https://lrclib.net/api/${path}?${query}`, { signal: controller.signal, credentials: 'omit' });
    return response.ok ? response.json() : null;
  };
  try {
    const query = new URLSearchParams({ track_name: track.title, artist_name: artist, duration: String(Math.round(duration)) });
    if (track.album?.name) query.set('album_name', track.album.name);
    const data = await request('get', query).catch(() => null);
    if (data && typeof data.trackName === 'string' && sameTitle(data.trackName, track.title) && sameRecording(data, artist, duration)) {
      const exact = entryLyrics(data);
      if (exact) return exact;
    }
    // The exact lookup misses titles that YouTube Music decorates ("Song
    // (feat. X)", "Song - Remastered 2011"). Search for the plain title and
    // keep only entries of the same artist and length, synced ones first.
    const found = await request('search', new URLSearchParams({ track_name: baseTitle(track.title), artist_name: artist })).catch(() => null);
    const candidates = (Array.isArray(found) ? found : [])
      .filter((entry: Entry) => entry && typeof entry.trackName === 'string' && sameRecording(entry, artist, duration))
      .flatMap((entry: Entry) => { const lyrics = entryLyrics(entry); return lyrics ? [{ entry, lyrics }] : []; })
      .sort((a: { lyrics: Lyrics }, b: { lyrics: Lyrics }) => Number(b.lyrics.synced) - Number(a.lyrics.synced))
      .slice(0, 5);
    if (!candidates.length) return null;
    const reference = await options.reference?.().catch(() => null) ?? null;
    for (const { entry, lyrics } of candidates) {
      if (reference ? lyricsMatch(lyrics, reference) : sameTitle(entry.trackName, track.title)) return lyrics;
    }
    return null;
  } catch { return null; }
  finally { clearTimeout(timeout); }
}
