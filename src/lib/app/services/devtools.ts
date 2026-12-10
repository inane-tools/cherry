// Developer tools are controlled through the isolated Electron bridge.

import { invokeSafe, isDesktop } from './platform';
import { get } from 'svelte/store';
import { settingsStore } from './settings';

/** Opens the renderer DevTools. Returns false in a non-desktop (browser) build. */
export async function openDevTools(): Promise<boolean> {
  // The Developer options are always listed; the switch is the gate.
  if (!isDesktop() || !get(settingsStore).devToolsEnabled) return false;
  await invokeSafe('open_devtools');
  return true;
}

/** Reload the frontend (handy while poking at DevTools). */
export function reloadFrontend(): void {
  window.location.reload();
}
