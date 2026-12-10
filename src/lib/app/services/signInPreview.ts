import { derived, writable } from 'svelte/store';
import { authStore } from './auth';
import { go } from './navigation';

/**
 * Sign-in preview (Experimental → DevTools): shows the signed-out experience
 * (the welcome gate, then Settings with the sign-in buttons) while staying
 * signed in, for working on its design. The session is never touched: the
 * window just treats it as absent, and the sign-in buttons only act out their
 * steps (see AccountSettings). Not saved; ends from the banner, the toggle or
 * by acting out a sign-in to the end.
 */
export const signInPreview = writable(false);

/** The session as the UI should show it: none while previewing sign-in. */
export const shownAuth = derived([authStore, signInPreview], ([session, preview]) => (preview ? null : session));

export function startSignInPreview(): void {
  // Start from the gate, as at launch, rather than inside Settings.
  go('home');
  signInPreview.set(true);
}

export function stopSignInPreview(): void {
  signInPreview.set(false);
}
