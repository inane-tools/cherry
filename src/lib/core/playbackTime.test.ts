import { expect, it } from 'vitest';
import { formatPlaybackTime } from './playbackTime';

it('formats minutes and zero-padded seconds', () => {
  expect(formatPlaybackTime(0)).toBe('0:00');
  expect(formatPlaybackTime(9.9)).toBe('0:09');
  expect(formatPlaybackTime(61)).toBe('1:01');
  expect(formatPlaybackTime(3725)).toBe('62:05');
});

it('shows 0:00 for unknown or invalid times', () => {
  expect(formatPlaybackTime(NaN)).toBe('0:00');
  expect(formatPlaybackTime(Infinity)).toBe('0:00');
  expect(formatPlaybackTime(-3)).toBe('0:00');
});
