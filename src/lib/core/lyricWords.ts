import type { LyricWord } from './models';

/** How far through a word the singing is, 0 to 1. */
export function wordProgress(word: LyricWord, seconds: number): number {
  if (seconds >= word.endSeconds) return 1;
  if (seconds <= word.startSeconds) return 0;
  return (seconds - word.startSeconds) / Math.max(0.001, word.endSeconds - word.startSeconds);
}

/**
 * How far through the line's text the singing is, 0 to 1, weighted by each
 * word's length: one fill across the whole line (the video captions) that
 * keeps pace with the words rather than with the clock.
 */
export function wordsProgress(words: LyricWord[], seconds: number): number {
  let total = 0; let sung = 0;
  for (const word of words) {
    const size = Math.max(1, word.text.length);
    total += size;
    sung += size * wordProgress(word, seconds);
  }
  return total ? sung / total : 0;
}
