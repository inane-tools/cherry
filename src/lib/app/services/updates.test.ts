import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { get } from 'svelte/store';

vi.hoisted(() => { Object.assign(globalThis, { __APP_VERSION__: '2.4.0' }); });
const invokeStrict = vi.hoisted(() => vi.fn());
vi.mock('./platform', () => ({ invokeStrict, isDesktop: () => true, errorMessage: (e: unknown) => String(e) }));
vi.mock('./player', async () => ({ playerStore: (await import('svelte/store')).writable({ status: 'paused' }), toggle: vi.fn() }));
vi.mock('./queuePersistence', () => ({ flushQueue: vi.fn() }));
vi.mock('$lib/infra/storage/settingsRepo', () => ({ flushSettings: vi.fn() }));

import { updateStore, updateSpoofed, startUpdateSpoof, stopUpdateSpoof, spoofUpdatePhase, checkUpdates, downloadUpdate, installUpdate, type UpdateState } from './updates';

const REAL: UpdateState = { environment: 'development', initialized: true, phase: 'current', version: '', notes: '', received: 0, total: 0, error: '' };
let listener: ((payload: unknown) => void) | undefined;

beforeEach(() => {
  vi.useFakeTimers();
  invokeStrict.mockReset();
  invokeStrict.mockResolvedValue(REAL);
  (globalThis as { window?: unknown }).window ??= globalThis;
  (window as unknown as { cherryDesktop: unknown }).cherryDesktop = { subscribe: (_: string, fn: (p: unknown) => void) => { listener = fn; } };
  updateStore.set(REAL);
});
afterEach(() => { stopUpdateSpoof(); vi.useRealTimers(); });

it('spoofs an update through every stage without calling the updater, then restores the real state', async () => {
  startUpdateSpoof();
  expect(get(updateSpoofed)).toBe(true);
  expect(get(updateStore)).toMatchObject({ phase: 'available', version: '2.5.0', environment: 'windows' });

  await downloadUpdate();
  expect(get(updateStore).phase).toBe('downloading');
  vi.advanceTimersByTime(2000);
  expect(get(updateStore).received).toBeGreaterThan(0);
  vi.advanceTimersByTime(2200);
  expect(get(updateStore).phase).toBe('ready');

  await installUpdate();
  expect(get(updateStore).phase).toBe('installing');
  vi.advanceTimersByTime(3000);
  expect(get(updateStore).phase).toBe('current');

  await checkUpdates();
  expect(get(updateStore).phase).toBe('checking');
  vi.advanceTimersByTime(1500);
  expect(get(updateStore).phase).toBe('available');

  expect(invokeStrict).not.toHaveBeenCalledWith('updater_check');
  expect(invokeStrict).not.toHaveBeenCalledWith('updater_download');
  expect(invokeStrict).not.toHaveBeenCalledWith('updater_install');

  stopUpdateSpoof();
  expect(get(updateSpoofed)).toBe(false);
  expect(get(updateStore)).toEqual(REAL);
});

it('jumps straight to a stage, and the error stage keeps the version so Download is offered', () => {
  spoofUpdatePhase('error');
  expect(get(updateStore)).toMatchObject({ phase: 'error', version: '2.5.0' });
  expect(get(updateStore).error).toMatch(/Spoofed/);
  spoofUpdatePhase('current');
  expect(get(updateStore)).toMatchObject({ phase: 'current', version: '' });
});

it('keeps updater events aside while spoofed and shows the latest when the spoof ends', async () => {
  const { initializeUpdates } = await import('./updates');
  await initializeUpdates();
  startUpdateSpoof();
  const later = { ...REAL, phase: 'available' as const, version: '9.9.9' };
  listener?.(later);
  expect(get(updateStore).version).toBe('2.5.0');
  stopUpdateSpoof();
  expect(get(updateStore)).toEqual(later);
});
