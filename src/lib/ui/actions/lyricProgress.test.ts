import { afterEach, expect, it, vi } from 'vitest';
import { lyricProgress } from './lyricProgress';

afterEach(() => { vi.useRealTimers(); });

it('fills the line with playback time, from its start to its end', () => {
  vi.useFakeTimers();
  let now = 10;
  const node = document.createElement('span');
  const action = lyricProgress(node, { start: 10, end: 14, time: () => now, running: true });
  expect(node.style.getPropertyValue('--progress')).toBe('0%');
  now = 11; vi.advanceTimersByTime(50);
  expect(node.style.getPropertyValue('--progress')).toBe('25%');
  now = 20; vi.advanceTimersByTime(50);
  expect(node.style.getPropertyValue('--progress')).toBe('100%');
  // A new line starts over.
  action.update({ start: 20, end: 22, time: () => now, running: true });
  now = 21; vi.advanceTimersByTime(50);
  expect(node.style.getPropertyValue('--progress')).toBe('50%');
  action.destroy();
  now = 22; vi.advanceTimersByTime(50);
  expect(node.style.getPropertyValue('--progress')).toBe('50%');
});

it('runs no frame loop for a line that is not being sung', () => {
  vi.useFakeTimers();
  let now = 5;
  const node = document.createElement('span');
  // The next line (or a paused track): painted once, no frames scheduled.
  const action = lyricProgress(node, { start: 10, end: 14, time: () => now, running: false });
  expect(node.style.getPropertyValue('--progress')).toBe('0%');
  expect(vi.getTimerCount()).toBe(0);
  // It becomes the current line: the loop starts.
  now = 12;
  action.update({ start: 10, end: 14, time: () => now, running: true });
  expect(node.style.getPropertyValue('--progress')).toBe('50%');
  expect(vi.getTimerCount()).toBe(1);
  // Paused or past: the loop stops after one last paint.
  action.update({ start: 10, end: 14, time: () => now, running: false });
  vi.advanceTimersByTime(50);
  expect(vi.getTimerCount()).toBe(0);
  action.destroy();
});
