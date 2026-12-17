import type { Lyrics } from '$lib/core/models';

/** Lyrics whose text is at least this similar to YouTube's are the same song. */
export const LYRICS_MATCH_THRESHOLD = 0.5;

/** The words of the lyrics, for comparing two sources (timing and case dropped). */
export function lyricsText(lyrics: Lyrics): string {
  return lyrics.lines.map(line => line.text).join('\n');
}

function bigrams(value: string): Map<string, number> {
  const text = value.normalize('NFKC').toLowerCase().replace(/\s+/gu, ' ').trim();
  const counts = new Map<string, number>();
  for (let i = 0; i < text.length - 1; i++) {
    const pair = text.slice(i, i + 2);
    counts.set(pair, (counts.get(pair) ?? 0) + 1);
  }
  return counts;
}

/** Sørensen–Dice similarity of character pairs, 0 (unrelated) to 1 (same). */
export function textSimilarity(a: string, b: string): number {
  const left = bigrams(a); const right = bigrams(b);
  let total = 0; let shared = 0;
  for (const count of left.values()) total += count;
  for (const count of right.values()) total += count;
  if (!total) return 0;
  for (const [pair, count] of left) shared += Math.min(count, right.get(pair) ?? 0);
  return (2 * shared) / total;
}

export function lyricsMatch(a: Lyrics, b: Lyrics): boolean {
  return textSimilarity(lyricsText(a), lyricsText(b)) >= LYRICS_MATCH_THRESHOLD;
}

/**
 * The title without the parts YouTube Music adds and lyrics sites leave out:
 * "(feat. X)", "[Remastered 2009]", "(Official Video)", " - Radio Edit" and the like.
 */
export function baseTitle(title: string): string {
  return title
    .replace(/\s*[([][^)\]]*\b(feat|ft|with|remaster(ed)?|version|edit|mix|mono|stereo|deluxe|live|bonus|official|video|audio|lyrics?|visuali[sz]er|mv)\b[^)\]]*[)\]]/giu, '')
    .replace(/\s+-\s+.*\b(remaster(ed)?|version|edit|mix|mono|stereo|live)\b.*$/iu, '')
    .trim() || title.trim();
}
