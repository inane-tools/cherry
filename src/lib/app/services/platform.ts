import { writable } from 'svelte/store';
import { invoke } from '$lib/desktop/core';
import type { DesktopPlatform } from '$lib/core/windowControls';
export function isDesktop(): boolean { return typeof window !== 'undefined' && !!window.cherryDesktop; }
export function isMacDesktop(): boolean { return isDesktop() && /Macintosh|Mac OS X/.test(navigator.userAgent); }
export function isLinuxDesktop(): boolean { return isDesktop() && (window.cherryDesktop?.platform ? window.cherryDesktop.platform === 'linux' : /Linux/.test(navigator.userAgent)); }
/** The desktop shell, guessed from the user agent until the title bar asks
 *  the main process (desktop_platform) and corrects it. */
export const desktopPlatform = writable<DesktopPlatform>(guessPlatform());
function guessPlatform(): DesktopPlatform {
  if (!isDesktop()) return 'other';
  if (isMacDesktop()) return 'macos';
  if (isLinuxDesktop()) return 'linux';
  return /Windows/.test(navigator.userAgent) ? 'windows' : 'other';
}
export async function invokeSafe<T>(command: string, args?: Record<string, unknown>): Promise<T | null> {
  if (!isDesktop()) return null;
  try { return await invoke<T>(command, args); } catch { return null; }
}
export async function invokeStrict<T>(command: string, args?: Record<string, unknown>, desktopOnly = 'Desktop only.'): Promise<T> {
  if (!isDesktop()) throw new Error(desktopOnly);
  return invoke<T>(command, args);
}
export function errorMessage(error: unknown, fallback = 'Something went wrong.'): string {
  if (typeof error === 'string' && error.trim()) return error;
  if (error instanceof Error && error.message) return error.message;
  if (error && typeof error === 'object' && 'message' in error) return String(error.message);
  return fallback;
}
