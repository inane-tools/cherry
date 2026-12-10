// Developer log: a small in-memory record of playback and stream failures,
// shown from the account menu's Developer submenu. It exists only while
// "Developer tools" (Settings → Experimental) is on: nothing is recorded while
// the switch is off, and turning it off empties the log, so ordinary users
// never carry the details of their listening around in memory.

import { get, writable, type Readable } from 'svelte/store';
import { settingsStore } from './settings';
import { playerStore } from './playerState';

export type DevLogKind = 'player' | 'stream' | 'media' | 'warn' | 'error';

export interface DevLogEntry {
  /** Epoch milliseconds. */
  time: number;
  kind: DevLogKind;
  message: string;
  /** The track it concerns, as "title (videoId)", when known. */
  track?: string;
}

/** Oldest entries fall off once the log holds this many. */
export const DEV_LOG_LIMIT = 200;

const entries = writable<DevLogEntry[]>([]);
export const devLogStore: Readable<DevLogEntry[]> = { subscribe: entries.subscribe };

const unseen = writable(0);
/** Entries logged since the log was last opened (the avatar's red counter). */
export const devLogUnseen: Readable<number> = { subscribe: unseen.subscribe };

/** The log was opened: its entries count as seen. */
export function markDevLogSeen(): void {
  unseen.set(0);
}

function enabled(): boolean {
  return get(settingsStore).devToolsEnabled === true;
}

/** Record one failure. A no-op while developer tools are off. */
export function logDev(kind: DevLogKind, message: string, track?: string): void {
  if (!enabled()) return;
  const entry: DevLogEntry = { time: Date.now(), kind, message, ...(track ? { track } : {}) };
  entries.update(list => (list.length >= DEV_LOG_LIMIT ? [...list.slice(list.length - DEV_LOG_LIMIT + 1), entry] : [...list, entry]));
  unseen.update(count => Math.min(count + 1, DEV_LOG_LIMIT));
}

export function clearDevLog(): void {
  entries.set([]);
  unseen.set(0);
}

/** The current track as the log names it. */
export function currentTrackLabel(): string | undefined {
  const track = get(playerStore).track;
  if (!track) return undefined;
  return track.title ? `${track.title} (${track.videoId})` : track.videoId;
}

/** The log as plain text, one line per entry, oldest first (the Copy button). */
export function devLogText(list: DevLogEntry[] = get(entries)): string {
  return list
    .map(entry => `${new Date(entry.time).toISOString()} [${entry.kind}] ${entry.message}${entry.track ? ` — ${entry.track}` : ''}`)
    .join('\n');
}

function describe(value: unknown): string {
  if (value instanceof Error) return value.message;
  if (typeof value === 'string') return value;
  try { return JSON.stringify(value) ?? String(value); } catch { return String(value); }
}

/**
 * Start collecting: the player's `error` status (which every playback failure
 * ends in) and the app's own `console.warn/error('[cherry] …')` failure
 * points, including those in the stream resolver, which sits below the app
 * layer and so cannot import this service. Returns a stop function.
 */
export function startDevLog(): () => void {
  const stopSettings = settingsStore.subscribe(settings => {
    if (!settings.devToolsEnabled) clearDevLog();
  });

  let lastError = '';
  const stopPlayer = playerStore.subscribe(state => {
    if (state.status !== 'error') { lastError = ''; return; }
    const key = `${state.track?.videoId ?? ''}:${state.error ?? ''}`;
    if (key === lastError) return; // The same failure re-published by an unrelated update.
    lastError = key;
    logDev('player', state.error || 'Playback failed.', currentTrackLabel());
  });

  const originalWarn = console.warn;
  const originalError = console.error;
  const tap = (kind: 'warn' | 'error', original: (...args: unknown[]) => void) =>
    (...args: unknown[]) => {
      original.apply(console, args);
      if (typeof args[0] === 'string' && args[0].startsWith('[cherry]') && enabled()) {
        logDev(kind, args.map(describe).join(' ').replace(/^\[cherry\]\s*/, ''));
      }
    };
  console.warn = tap('warn', originalWarn);
  console.error = tap('error', originalError);

  return () => {
    stopSettings();
    stopPlayer();
    console.warn = originalWarn;
    console.error = originalError;
  };
}
