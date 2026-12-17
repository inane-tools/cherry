import { expect, it } from 'vitest';
import { wordProgress, wordsProgress } from './lyricWords';

it('measures progress through a word and through a line by word length', () => {
  const word = { text: 'Hello ', startSeconds: 1, endSeconds: 3 };
  expect([0, 1, 2, 3, 9].map(s => wordProgress(word, s))).toEqual([0, 0, 0.5, 1, 1]);
  const words = [{ text: 'a ', startSeconds: 0, endSeconds: 1 }, { text: 'longer', startSeconds: 5, endSeconds: 6 }];
  // "a " (2 of 8 characters) is sung by 1s, then nothing until 5s.
  expect(wordsProgress(words, 1)).toBe(0.25);
  expect(wordsProgress(words, 4)).toBe(0.25);
  expect(wordsProgress(words, 5.5)).toBe(0.625);
  expect(wordsProgress([], 1)).toBe(0);
});
