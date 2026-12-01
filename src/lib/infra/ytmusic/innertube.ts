// Innertube client core: lazy youtubei.js load, per-session/channel client
// pool, active brand channel and helpers shared by the other ytmusic modules.

import { accountIndex, authIdentity, signingCookieHeader } from './authContext';
import { innertubeFetch } from './desktopFetch';
import { installEvaluator } from './evaluator';
import { CherryError } from '$lib/core/errors';
import type { AuthSession } from '$lib/core/models';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyInnertube = any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyNode = any;

/**
 * `youtubei.js` is a large dependency. Load it on first use (the first API call)
 * rather than at module load, so the initial bundle the app shell parses stays
 * small and the window paints sooner. The promise is memoised, so concurrent
 * callers share one load.
 */
type YtModule = typeof import('youtubei.js');
let ytModule: Promise<YtModule> | null = null;
export function loadYt(): Promise<YtModule> {
  return (ytModule ??= import('youtubei.js'));
}

/** Cache lifetimes (ms). Playlists change rarely; feeds and search don't. */
export const TTL = {
  playlist: 30 * 60_000,
  home: 3 * 60_000,
  search: 2 * 60_000,
  channels: 60 * 60_000,
} as const;

/**
 * Persistent youtubei.js cache (IndexedDB in the renderer).
 *
 * The multi-megabyte player JS is reused across restarts. Session config is
 * intentionally refreshed: youtubei.js can retain a previous brand identity
 * when restoring its shared session entry for a personal-account request.
 */
let ytCache: unknown | null = null;
let ytCacheResolved = false;

function getYtCache(Platform: YtModule['Platform']): unknown | undefined {
  if (ytCacheResolved) return ytCache ?? undefined;
  ytCacheResolved = true;
  try {
    const ctor = (Platform.shim as unknown as {
      Cache?: new (persistent?: boolean, dir?: string) => unknown;
    }).Cache;
    if (ctor) ytCache = new ctor(true, 'cherry-youtubei');
  } catch {
    ytCache = null;
  }
  return ytCache ?? undefined;
}

// Clients keyed by (cookie, channel, player) so a browse-only client and a
// player-capable client coexist instead of evicting each other.
const CLIENTS = new Map<string, Promise<AnyInnertube>>();
const CLIENT_MAX = 3;

/**
 * Brand-channel ("page id") the session should act as.
 *
 * A single Google login can own several channels, and the YouTube Music
 * library, home feed and recommendations are **per channel**. Without this the
 * API answers for the personal account, which can look completely empty even
 * when the user has many playlists. Discovered live: switching this id took
 * the playlist count from 2 to 26 on a real account.
 */
let activeChannelPageId = '';

export function setActiveChannel(pageId: string | null | undefined): void {
  const next = pageId ?? '';
  if (next === activeChannelPageId) return;
  activeChannelPageId = next;
  // Clients are channel-specific; cached *responses* are keyed by channel too,
  // so they are left alone (and are still valid if the user switches back).
  resetInnertubeClient();
}

export function getActiveChannel(): string {
  return activeChannelPageId;
}

export interface InnertubeOptions {
  /** Fetch the player JS so streams can be deciphered. Skip it for listing
   *  endpoints: it is by far the slowest part of session creation. */
  retrievePlayer?: boolean;
  /** Use a channel other than the active one for this client only, without
   *  disturbing global state (used to enumerate channels). */
  channel?: string;
}

function cacheKey(
  session: AuthSession | null | undefined,
  retrievePlayer: boolean,
  channel: string,
): string {
  return `${authIdentity(session)}::${channel}::${retrievePlayer ? 'p' : 'np'}`;
}

// Caches elsewhere in this folder (stream URLs, playback contexts) hold data
// fetched by a particular client/channel. They register here, so dropping the
// clients drops them too without this core module importing its users.
const resetHooks = new Set<() => void>();
export function onInnertubeReset(hook: () => void): void {
  resetHooks.add(hook);
}

export function resetInnertubeClient(): void {
  CLIENTS.clear();
  for (const hook of resetHooks) hook();
}

export async function getInnertube(
  session?: AuthSession | null,
  options: InnertubeOptions = {},
): Promise<AnyInnertube> {
  const retrievePlayer = options.retrievePlayer === true;
  const channel = options.channel ?? activeChannelPageId;
  const key = cacheKey(session, retrievePlayer, channel);
  const existing = CLIENTS.get(key);
  if (existing) {
    // Refresh LRU position.
    CLIENTS.delete(key);
    CLIENTS.set(key, existing);
    return existing;
  }

  // Declared first so the failure handler can compare against it.
  let promise: Promise<AnyInnertube> | undefined;
  promise = (async () => {
    try {
      const { Innertube, Platform } = await loadYt();
      installEvaluator(Platform);
      // `cookie` authenticates every request (incl. SAPISIDHASH). Empty =
      // anonymous. `on_behalf_of_user` selects the brand channel to act as.
      const client = (await Innertube.create({
        lang: 'en',
        location: 'GB',
        cookie: session?.cookie ? signingCookieHeader(session.cookie) : undefined,
        account_index: accountIndex(session),
        retrieve_player: retrievePlayer,
        ...(channel ? { on_behalf_of_user: channel } : {}),
        // In Electron, direct fetch() to Google is CORS-blocked in the renderer;
        // relay through the Electron main process. No-op outside Electron.
        fetch: innertubeFetch(),
        cache: getYtCache(Platform),
        // Keep the player cache, but never restore another channel's session.
        enable_session_cache: false,
      } as never)) as AnyInnertube;
      return client;
    } catch (e) {
      // Only drop *this* attempt: if it was evicted and a newer client was
      // created under the same key meanwhile, that one must survive.
      if (CLIENTS.get(key) === promise) CLIENTS.delete(key);
      if (e instanceof CherryError) throw e;
      const msg = e instanceof Error ? e.message : String(e);
      // eslint-disable-next-line no-console
      console.error('[cherry] innertube session failed:', e);
      if (/\b(?:authentication|unauthenticated|revoked|login|401|403)\b|\bsign[ -]?in\b|\b(?:access|refresh)[ _-]?token\b/i.test(msg)) {
        throw new CherryError('auth-invalid', 'Session expired. Please sign in again.', e);
      }
      const cause = msg.length > 300 ? `${msg.slice(0, 300)}…` : msg;
      throw new CherryError(
        'network',
        `Could not reach YouTube Music. Check your connection. (${cause})`,
        e,
      );
    }
  })();

  CLIENTS.set(key, promise);
  while (CLIENTS.size > CLIENT_MAX) {
    const oldest = CLIENTS.keys().next().value;
    if (oldest === undefined) break;
    CLIENTS.delete(oldest);
  }
  return promise;
}

/** Non-reversible key for a session, so caches don't store the cookie itself. */
export function sessionKey(session?: AuthSession | null): string {
  const cookie = authIdentity(session);
  let hash = 5381;
  for (let i = 0; i < cookie.length; i++) {
    hash = ((hash << 5) + hash + cookie.charCodeAt(i)) | 0;
  }
  return `${cookie.length.toString(36)}-${(hash >>> 0).toString(36)}`;
}

/** Depth-first search for the first value under `key`. */
export function deepFind(node: AnyNode, key: string, depth = 0): AnyNode {
  if (!node || typeof node !== 'object' || depth > 14) return null;
  if (Array.isArray(node)) {
    for (const item of node) {
      const found = deepFind(item, key, depth + 1);
      if (found) return found;
    }
    return null;
  }
  if (node[key]) return node[key];
  for (const value of Object.values(node)) {
    const found = deepFind(value, key, depth + 1);
    if (found) return found;
  }
  return null;
}
