// Signing in with YouTube Music through the login window, shared by the
// welcome gate's onboarding and Settings → Account: open the window, poll it
// until an account is found, finish the session and load the account.
//
// During the sign-in preview (Experimental → DevTools) the steps are acted
// out on timers instead: no login window, and the session is not touched.

import { get, writable } from 'svelte/store';
import { beginYtmLogin, cancelYtmLogin, finishYtmLogin, pollYtmStatus } from './auth';
import { playlistStore, reloadAll } from './playlists';
import { refreshActiveProfile } from './account';
import { signInPreview } from './signInPreview';

export type SignInPhase = 'idle' | 'starting' | 'waiting';
export interface SignInState {
  phase: SignInPhase;
  /** The login window's progress ("Waiting for sign-in…"); '' before any. */
  status: string;
  /** Why the last attempt failed; '' otherwise. */
  error: string;
}
/** Told when an attempt succeeds: how many playlists loaded, and whether it was acted out. */
export type SignedIn = (result: { playlists: number; preview: boolean }) => void | Promise<void>;

/**
 * The welcome gate's onboarding is still running: signed in, but the brand
 * account is not picked yet. App keeps the gate up meanwhile, so the window
 * opens normally only once the onboarding is done.
 */
export const gateHeld = writable(false);

const IDLE: SignInState = { phase: 'idle', status: '', error: '' };
export const signInState = writable<SignInState>(IDLE);

// Bumped by every start, cancel and abandon. A poll that resolves after its
// attempt ended (Cancel while it was awaiting) must not write status or
// finish a sign-in the user gave up on.
let attempt = 0;
let timer: ReturnType<typeof setInterval> | null = null;
let polling = false;
let previewTimers: ReturnType<typeof setTimeout>[] = [];

function stopPolling(): void {
  if (timer) clearInterval(timer);
  timer = null;
  for (const t of previewTimers) clearTimeout(t);
  previewTimers = [];
}

/**
 * Open the login window and see the sign-in through. Sets the state to
 * 'starting' synchronously, so a caller can switch its view right after.
 */
export function startSignIn(onSignedIn?: SignedIn): Promise<void> {
  const id = ++attempt;
  stopPolling();
  signInState.set({ phase: 'starting', status: '', error: '' });
  if (get(signInPreview)) {
    // Act the steps out: the window opening, waiting, the account found.
    const step = (ms: number, run: () => void) => previewTimers.push(setTimeout(() => { if (id === attempt) run(); }, ms));
    step(700, () => signInState.set({ phase: 'waiting', status: 'Waiting for sign-in…', error: '' }));
    step(4000, () => signInState.update(s => ({ ...s, status: 'Account found, signing in…' })));
    return new Promise(resolve => step(5500, () => {
      void Promise.resolve(onSignedIn?.({ playlists: get(playlistStore).length, preview: true }))
        .finally(() => { if (id === attempt) signInState.set(IDLE); resolve(); });
    }));
  }
  return (async () => {
    try {
      await beginYtmLogin();
      if (id !== attempt) return;
      signInState.set({ phase: 'waiting', status: '', error: '' });
      const check = () => void poll(id, onSignedIn);
      timer = setInterval(check, 2500);
      check();
    } catch (error) {
      if (id === attempt) signInState.set({ ...IDLE, error: message(error) });
    }
  })();
}

async function poll(id: number, onSignedIn?: SignedIn): Promise<void> {
  // Never overlap polls: reading native cookies while another read (or the
  // window teardown) is in flight is what tripped the wry panic.
  if (polling) return;
  polling = true;
  try {
    const status = await pollYtmStatus();
    if (id !== attempt) return;
    if (!status.open && !status.loggedIn) {
      // The user closed the window: stop polling the browser's cookie store.
      stopPolling();
      signInState.set({ ...IDLE, status: 'Login window closed' });
      return;
    }
    signInState.update(s => ({ ...s, status: status.loggedIn ? 'Account found, signing in…' : 'Waiting for sign-in…' }));
    if (!status.loggedIn) return;
    stopPolling();
    try {
      await finishYtmLogin();
      // Resolve the channel context and the profile straight away, instead
      // of leaving the account blank until a later reload.
      await reloadAll();
      await refreshActiveProfile();
      if (id !== attempt) return;
      await onSignedIn?.({ playlists: get(playlistStore).length, preview: false });
      if (id === attempt) signInState.set(IDLE);
    } catch (error) {
      if (id === attempt) signInState.set({ ...IDLE, error: message(error) });
    }
  } finally {
    polling = false;
  }
}

/** The user gave up: close the login window and forget the attempt. */
export function cancelSignIn(): void {
  attempt++;
  stopPolling();
  if (!get(signInPreview)) cancelYtmLogin();
  signInState.set(IDLE);
}

/** Forget any attempt without touching the window (signing out, leaving). */
export function abandonSignIn(): void {
  attempt++;
  stopPolling();
  signInState.set(IDLE);
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
