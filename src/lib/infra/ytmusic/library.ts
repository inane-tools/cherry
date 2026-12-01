// Library playlists rail, account profile and brand-channel discovery.

import { TTL, getActiveChannel, getInnertube, sessionKey } from './innertube';
import { scanLibrary } from './rawLibrary';
import { CherryError } from '$lib/core/errors';
import type { AccountProfile, AuthSession, Playlist } from '$lib/core/models';
import { cached } from '$lib/infra/storage/cache';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyNode = any;

/** Load the signed-in user's playlists for the left navigation rail.
 *
 *  Two things matter here:
 *  1. `music.getLibrary()` throws on `ItemSection` nodes (it asserts every
 *     child is Grid|MusicShelf), so we scan the raw browse response instead.
 *  2. `FEmusic_library_landing` is a *landing page* (shelves + shortcuts), not
 *     the playlists list. The actual list lives at `FEmusic_liked_playlists`;
 *     the landing page is kept only as a fallback. */
const LIBRARY_PLAYLIST_BROWSE_IDS = ['FEmusic_liked_playlists', 'FEmusic_library_landing'];

export async function getLibraryPlaylists(session: AuthSession, onPage?: (playlists: Playlist[]) => void): Promise<Playlist[]> {
  // Cached (and persisted) so the playlist rail survives a restart instead of
  // coming back empty until the network answers again. Only non-empty lists
  // are cached: an empty result is either a genuine empty library or a failed
  // read, and caching it would make the rail look permanently broken.
  return cached(
    `library:${getActiveChannel()}:complete-v5:${sessionKey(session)}`,
    TTL.playlist,
    () => runLibraryPlaylists(session, onPage),
    { shouldCache: (value) => value.length > 0 },
  );
}

export function libraryRequestMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  let info = (error as AnyNode)?.info;
  if (typeof info === 'string') {
    try { info = JSON.parse(info); } catch { return message; }
  }
  const detail = info?.error?.message;
  return typeof detail === 'string' && detail ? `${message} — ${detail.slice(0, 240)}` : message;
}

async function runLibraryPlaylists(session: AuthSession, onPage?: (playlists: Playlist[]) => void): Promise<Playlist[]> {
  const client = await getInnertube(session, { retrievePlayer: false });
  const collected = new Map<string, Playlist>();
  const rendererCounts: Record<string, number> = {};
  let errors: string[] = [];

  for (const browseId of LIBRARY_PLAYLIST_BROWSE_IDS) {
    if (collected.size > 0) break;
    let continuation: string | undefined;
    const seen = new Set<string>();
    for (let page = 0; page < 200; page++) {
      let scan;
      try {
        const response: AnyNode = await client.actions.execute('/browse', {
          ...(continuation ? { continuation } : { browseId }),
          client: 'YTMUSIC',
        });
        const raw = response?.data;
        if (!raw) {
          if (continuation) throw new Error('YouTube returned an empty playlist continuation.');
          break;
        }
        scan = scanLibrary(raw);
      } catch (e) {
        // Never persist a partial library as a successful 30-minute cache hit.
        if (collected.size > 0) throw new CherryError('network', `Loaded ${collected.size} playlists, but page ${page + 1} could not be loaded: ${libraryRequestMessage(e)}`, e);
        errors.push(`${browseId}, page ${page + 1}: ${libraryRequestMessage(e)}`);
        break;
      }
      for (const [key, count] of Object.entries(scan.rendererCounts)) {
        rendererCounts[key] = (rendererCounts[key] ?? 0) + count;
      }
      for (const playlist of scan.playlists) {
        if (!collected.has(playlist.browseId)) collected.set(playlist.browseId, { ...playlist, librarySource: 'music' });
      }
      if (collected.size > 0) onPage?.([...collected.values()]);
      if (!scan.continuation) break;
      if (seen.has(scan.continuation)) throw new CherryError('network', 'YouTube repeated a playlist continuation. Refresh the library to try again.');
      if (page === 199) throw new CherryError('network', 'YouTube returned too many playlist pages. Refresh the library to try again.');
      seen.add(scan.continuation);
      continuation = scan.continuation;
    }
  }

  // Distinguish "genuinely empty library" from "the response shape changed":
  // if playlist rows were present but none mapped, surface that instead of
  // silently claiming the account has no playlists.
  if (collected.size === 0) {
    const rowsPresent =
      (rendererCounts.musicTwoRowItemRenderer ?? 0) +
      (rendererCounts.musicResponsiveListItemRenderer ?? 0);
    if (rowsPresent > 0) {
      const seen = Object.keys(rendererCounts).sort().slice(0, 12).join(', ');
      throw new CherryError(
        'not-found',
        `Could not read the playlist list (rows: ${rowsPresent}; renderers: ${seen}).`,
      );
    }
    if (errors.length > 0) {
      throw new CherryError('network', `Playlist request failed — ${errors[0]}`);
    }
  }

  // Music hides empty/video-only playlists, including lists created by the
  // WEB playlist manager. Read the web library too, under the same brand.
  let webContinuation: string | undefined;
  const webTokens = new Set<string>();
  for (let page = 0; page < 200; page++) {
    try {
      const response: AnyNode = await client.actions.execute('/browse', {
        ...(webContinuation ? { continuation: webContinuation } : { browseId: 'FEplaylist_aggregation' }),
        client: 'WEB',
      });
      if (!response?.data && webContinuation) throw new Error('YouTube returned an empty playlist continuation.');
      const scan = scanLibrary(response?.data);
      for (const playlist of scan.playlists) {
        if (!collected.has(playlist.browseId)) collected.set(playlist.browseId, { ...playlist, librarySource: 'youtube' });
      }
      if (collected.size > 0) onPage?.([...collected.values()]);
      if (!scan.continuation) break;
      if (webTokens.has(scan.continuation)) throw new Error('YouTube repeated a playlist continuation.');
      if (page === 199) throw new Error('YouTube returned too many playlist pages.');
      webTokens.add(scan.continuation);
      webContinuation = scan.continuation;
    } catch (error) {
      throw new CherryError('network', `Loaded ${collected.size} playlists, but the YouTube web library (page ${page + 1}) could not be loaded: ${libraryRequestMessage(error)}`, error);
    }
  }
  return [...collected.values()];
}

/** Real account identity + avatar for the top bar (cookie sessions only). */
export async function getAccountProfile(session: AuthSession): Promise<AccountProfile | null> {
  const channels = await getChannels(session);
  const active = channels.find(c => (c.pageId ?? '') === getActiveChannel());
  return active ?? channels[0] ?? null;
}

/**
 * All channels (brand accounts) reachable by this session, each with its own
 * YouTube Music library. The top bar avatar and the playlist rail both depend
 * on picking the *channel* entry — the account-level row has no channel and
 * an empty library.
 */

export async function getChannels(session: AuthSession): Promise<AccountProfile[]> {
  // Never persist (a stale channel list is exactly what made login look like it
  // had silently failed) and never cache an empty result.
  return cached(`channels:${sessionKey(session)}`, TTL.channels, () => runGetChannels(session), {
    persist: false,
    shouldCache: (list) => list.length > 0,
  });
}

async function runGetChannels(session: AuthSession): Promise<AccountProfile[]> {
  // Enumerate with an empty channel context, without touching global state.
  // Errors propagate so the result is not cached (callers retry).
  const client = await getInnertube(session, { retrievePlayer: false, channel: '' });
  const items: AnyNode[] = (await client.account.getInfo(true)) ?? [];
  if (!Array.isArray(items)) return [];
  const profiles: AccountProfile[] = [];
  for (const item of items) {
    const name = item?.account_name?.text ?? item?.account_name ?? null;
    if (!name || item?.is_disabled) continue;
    const handle = item?.channel_handle?.text ?? item?.channel_handle ?? null;
    const photos: AnyNode[] = item?.account_photo ?? [];
    const sorted = [...photos].sort((a, b) => (a?.width ?? 0) - (b?.width ?? 0));
    const avatarUrl = sorted.length > 0 ? String(sorted[sorted.length - 1]?.url ?? '') : '';
    // The page id lives in the identity-switch token.
    const tokens: AnyNode[] = item?.endpoint?.payload?.supportedTokens ?? [];
    const pageId: string | undefined = tokens
      .map((t) => t?.pageIdToken?.pageId)
      .find((id) => typeof id === 'string' && id.length > 0);
    profiles.push({
      name: String(name),
      handle: handle ? String(handle) : undefined,
      avatarUrl: avatarUrl || undefined,
      pageId,
      isChannel: Boolean(item?.has_channel || pageId),
      isSelected: Boolean(item?.is_selected),
    });
  }
  return profiles;
}

/**
 * Pick the channel that actually holds a library.
 *
 * A login can own many channels and YouTube defaults to the personal account,
 * which may be empty even when the user has plenty of playlists. We probe each
 * channel and choose the richest, so the app opens on the user's real library
 * instead of an empty one.
 */
export async function pickPrimaryChannel(session: AuthSession): Promise<AccountProfile | null> {
  const channels = (await getChannels(session)).filter((c) => c.isChannel && c.pageId);
  if (channels.length === 0) return null;

  // Probe each channel with a one-off client rather than mutating the global
  // context, so nothing else sees a half-switched state.
  const scored = await Promise.all(
    channels.map(async (channel) => {
      const pageId = channel.pageId ?? '';
      return cached(
        `probe:${sessionKey(session)}:${pageId}`,
        TTL.playlist,
        async () => {
          try {
            // Listing only: no player JS needed, which keeps probing fast.
            const client = await getInnertube(session, { retrievePlayer: false, channel: pageId });
            const response: AnyNode = await client.actions.execute('/browse', {
              browseId: 'FEmusic_liked_playlists',
              client: 'YTMUSIC',
            });
            const scan = scanLibrary(response?.data);
            return { channel, count: scan.playlists.length };
          } catch {
            return { channel, count: 0 };
          }
        },
        // A zero count can just be a transient failure — don't remember it.
        { persist: false, shouldCache: (result) => result.count > 0 },
      );
    }),
  );

  scored.sort((a, b) => b.count - a.count || Number(!!b.channel.isSelected) - Number(!!a.channel.isSelected));
  return scored[0]?.channel ?? channels[0];
}
