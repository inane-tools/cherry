import { get, writable } from 'svelte/store';
import { invokeStrict, isDesktop, errorMessage } from './platform';
import { playerStore, toggle } from './player';
import { flushQueue } from './queuePersistence';
import { flushSettings } from '$lib/infra/storage/settingsRepo';

type Environment = 'windows' | 'appimage' | 'flatpak' | 'manual' | 'development';
export type Phase = 'idle' | 'checking' | 'current' | 'available' | 'downloading' | 'ready' | 'installing' | 'error';
export interface UpdateState {
  environment: Environment; initialized: boolean; phase: Phase;
  version: string; notes: string; received: number; total: number; error: string;
}
export const updateStore = writable<UpdateState>({ environment: 'development', initialized: false, phase: 'idle', version: '', notes: '', received: 0, total: 0, error: '' });
let initializing: Promise<void> | undefined;
/** The updater's own state, kept aside while a spoofed update is shown. */
function showReal(state: UpdateState): void {
  if (spoofed) realState = state; else updateStore.set(state);
}
let subscribed = false;
export function initializeUpdates(): Promise<void> {
  return initializing ??= (async () => {
    if (!isDesktop()) { updateStore.update(s => ({ ...s, initialized: true })); return; }
    if (!subscribed) {
      // While an update is spoofed, the real state waits aside for when it ends.
      window.cherryDesktop!.subscribe('updater-state', payload => {
        showReal(payload as UpdateState);
      });
      subscribed = true;
    }
    showReal(await invokeStrict<UpdateState>('updater_state'));
  })().catch(error => { initializing = undefined; throw error; });
}
async function run(command: string): Promise<void> {
  try { await initializeUpdates(); if (!isDesktop()) return; showReal(await invokeStrict<UpdateState>(command)); }
  catch (error) { updateStore.update(s => ({ ...s, phase: 'error', error: errorMessage(error) })); }
}
export async function checkUpdates(): Promise<void> { if (spoofed) return spoofCheck(); await run('updater_check'); }
export async function downloadUpdate(): Promise<void> { if (spoofed) return spoofDownload(); await run('updater_download'); }
export async function installUpdate(): Promise<void> {
  if (get(updateStore).phase !== 'ready') return;
  if (spoofed) return spoofInstall();
  try {
    if (get(playerStore).status === 'playing') await toggle();
    flushQueue();
    await flushSettings();
    await run('updater_install');
  } catch (error) { updateStore.update(s => ({ ...s, error: errorMessage(error) })); }
}
export function startUpdateChecks(): () => void {
  const check = () => { void checkUpdates(); };
  const timer = setTimeout(check, 5000);
  const interval = setInterval(check, 4 * 60 * 60 * 1000);
  return () => { clearTimeout(timer); clearInterval(interval); };
}

// --- Spoofed updates (Experimental → DevTools) --------------------------------
//
// Plays an update through the real UI (Settings → Updates, the account menu)
// without a release or the updater: Check, Download and Install advance a fake
// state on timers instead of calling the main process, so nothing is
// downloaded or installed and Cherry never restarts. Ending it puts back the
// real state. Not saved: it lasts until turned off or the window reloads.

export const updateSpoofed = writable(false);
let spoofed = false;
let realState: UpdateState | null = null;
let timers: ReturnType<typeof setTimeout>[] = [];
const SPOOF_TOTAL = 96 * 1024 * 1024;

function nextVersion(version: string): string {
  const [major, minor] = version.split('.').map(n => Number(n) || 0);
  return `${major}.${minor + 1}.0`;
}

function clearTimers(): void { timers.forEach(clearTimeout); timers = []; }
function later(ms: number, step: () => void): void { timers.push(setTimeout(step, ms)); }

/** Jump the spoofed update straight to a stage. */
export function spoofUpdatePhase(phase: Phase): void {
  if (!spoofed) startUpdateSpoof();
  clearTimers();
  const version = nextVersion(__APP_VERSION__);
  const offered = phase !== 'idle' && phase !== 'checking' && phase !== 'current';
  updateStore.set({
    environment: 'windows', initialized: true, phase,
    version: offered ? version : '',
    notes: offered ? `## Cherry ${version}

A spoofed update, for trying the update screens. Nothing is downloaded or installed.

- Release notes show here
- So does download progress` : '',
    received: phase === 'downloading' ? SPOOF_TOTAL * 0.35 : phase === 'ready' || phase === 'installing' ? SPOOF_TOTAL : 0,
    total: offered ? SPOOF_TOTAL : 0,
    error: phase === 'error' ? 'Spoofed: the download could not be verified.' : '',
  });
  if (phase === 'downloading') spoofDownload(SPOOF_TOTAL * 0.35);
}

/** Start spoofing from an update being found, as after a check. */
export function startUpdateSpoof(): void {
  if (spoofed) return;
  realState = get(updateStore);
  spoofed = true;
  updateSpoofed.set(true);
  spoofUpdatePhase('available');
}

/** End the spoof and show the real update state again. */
export function stopUpdateSpoof(): void {
  if (!spoofed) return;
  clearTimers();
  spoofed = false;
  updateSpoofed.set(false);
  if (realState) updateStore.set(realState);
  realState = null;
}

function spoofCheck(): void {
  clearTimers();
  updateStore.update(s => ({ ...s, phase: 'checking', error: '' }));
  later(1200, () => spoofUpdatePhase('available'));
}

function spoofDownload(from = 0): void {
  clearTimers();
  const steps = 20;
  updateStore.update(s => ({ ...s, phase: 'downloading', received: from, total: SPOOF_TOTAL, error: '' }));
  for (let i = 1; i <= steps; i++) {
    later(i * 200, () => updateStore.update(s => ({ ...s, received: from + (SPOOF_TOTAL - from) * i / steps })));
  }
  later(steps * 200 + 100, () => updateStore.update(s => ({ ...s, phase: 'ready', received: SPOOF_TOTAL })));
}

function spoofInstall(): void {
  clearTimers();
  updateStore.update(s => ({ ...s, phase: 'installing' }));
  // A real install restarts Cherry here; the spoof comes back up to date.
  later(2500, () => updateStore.update(s => ({ ...s, phase: 'current', version: '', notes: '', received: 0, total: 0 })));
}
