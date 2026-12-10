import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { get } from 'svelte/store';

vi.mock('./settings', async () => {
  const { writable } = await import('svelte/store');
  return { settingsStore: writable({ devToolsEnabled: false }) };
});
import { settingsStore } from './settings';
import { playerStore } from './playerState';
import { DEV_LOG_LIMIT, clearDevLog, devLogUnseen, markDevLogSeen, devLogStore, devLogText, logDev, startDevLog } from './devLog';

const setDevTools = (on: boolean) => (settingsStore as unknown as { set(value: object): void }).set({ devToolsEnabled: on });
const track = { videoId: 'abc123', title: 'Song', artists: [] } as never;
let stop: () => void;

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  setDevTools(false);
  clearDevLog();
  playerStore.update(p => ({ ...p, status: 'idle', track: null, error: undefined }));
  stop = startDevLog();
});
afterEach(() => stop());

function fail(message: string): void {
  playerStore.update(p => ({ ...p, status: 'loading', track }));
  playerStore.update(p => ({ ...p, status: 'error', error: message }));
}

it('collects nothing while developer tools are off', () => {
  fail('Network stream failed.');
  console.warn('[cherry] No usable HD stream was returned; using progressive video.');
  logDev('stream', 'Stream failed');
  expect(get(devLogStore)).toEqual([]);
});

it('collects player errors, [cherry] warnings and direct entries while on, with the track and a timestamp', () => {
  setDevTools(true);
  fail('Network stream failed.');
  // An unrelated update of the same failed state is not a second failure.
  playerStore.update(p => ({ ...p, positionSeconds: 3 }));
  console.warn('[cherry] HD manifest generation failed; trying another player client.');
  console.warn('some library noise');
  console.error('[cherry] account switch failed:', new Error('offline'));
  logDev('media', 'Media element error 2');
  const log = get(devLogStore);
  expect(log.map(entry => [entry.kind, entry.message])).toEqual([
    ['player', 'Network stream failed.'],
    ['warn', 'HD manifest generation failed; trying another player client.'],
    ['error', 'account switch failed: offline'],
    ['media', 'Media element error 2'],
  ]);
  expect(log[0].track).toBe('Song (abc123)');
  expect(log.every(entry => typeof entry.time === 'number' && entry.time > 0)).toBe(true);
});

it('clears the log when developer tools are turned off', () => {
  setDevTools(true);
  logDev('stream', 'Stream failed');
  expect(get(devLogStore)).toHaveLength(1);
  setDevTools(false);
  expect(get(devLogStore)).toEqual([]);
});

it('keeps only the newest entries', () => {
  setDevTools(true);
  for (let i = 0; i < DEV_LOG_LIMIT + 5; i++) logDev('stream', `failure ${i}`);
  const log = get(devLogStore);
  expect(log).toHaveLength(DEV_LOG_LIMIT);
  expect(log[0].message).toBe('failure 5');
  expect(log.at(-1)!.message).toBe(`failure ${DEV_LOG_LIMIT + 4}`);
});

it('formats the log as plain text, one line per entry', () => {
  const text = devLogText([
    { time: Date.UTC(2026, 11, 8, 12, 0, 0), kind: 'player', message: 'Network stream failed.', track: 'Song (abc123)' },
    { time: Date.UTC(2026, 11, 8, 12, 0, 1), kind: 'warn', message: 'HD manifest failed' },
  ]);
  expect(text).toBe('2026-12-08T12:00:00.000Z [player] Network stream failed. — Song (abc123)\n2026-12-08T12:00:01.000Z [warn] HD manifest failed');
});

it('restores the console when stopped', () => {
  const wrapped = console.warn;
  stop();
  expect(console.warn).not.toBe(wrapped);
  stop = startDevLog();
});

it('counts unseen entries until the log is opened or cleared', () => {
  logDev('stream', 'off');
  expect(get(devLogUnseen)).toBe(0);
  setDevTools(true);
  logDev('stream', 'a'); logDev('stream', 'b');
  expect(get(devLogUnseen)).toBe(2);
  markDevLogSeen();
  expect(get(devLogUnseen)).toBe(0);
  logDev('stream', 'c');
  setDevTools(false);
  expect(get(devLogUnseen)).toBe(0);
});
