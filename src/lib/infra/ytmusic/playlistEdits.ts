// Playlist editing: addable playlists, create/add/remove/rename, thumbnails,
// library save/remove and deletion.

import { TTL, deepFind, getActiveChannel, getInnertube, loadYt, sessionKey } from './innertube';
import { libraryRequestMessage } from './library';
import { scanAddablePlaylists } from './rawLibrary';
import { CherryError } from '$lib/core/errors';
import { isLikedPlaylist, type AuthSession, type Playlist } from '$lib/core/models';
import { cached } from '$lib/infra/storage/cache';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyNode = any;

/**
 * Playlists the signed-in user can add songs to.
 *
 * The Music library also lists playlists the user merely *saved*, which cannot
 * be edited; this menu returns only the ones that can. Cached per channel.
 * Browse ids are `VL…`; the menu returns `PL…`, normalised on the way out.
 */
export async function getAddablePlaylists(
  session?: AuthSession | null,
  videoIds: string[] = [],
): Promise<Playlist[]> {
  // Never cache an empty/failed result: an empty menu is either a failed read
  // or a brand-new account, neither of which should stick for 30 minutes.
  return cached(
    `addable:${getActiveChannel()}:all-v2:${sessionKey(session)}`,
    TTL.playlist,
    async () => {
      const client = await getInnertube(session, { retrievePlayer: false });
      const responses = await Promise.allSettled(['YTMUSIC', 'WEB'].map(clientName =>
        client.actions.execute('playlist/get_add_to_playlist', { videoIds, excludeWatchLater: true, client: clientName })));
      const playlists = new Map<string, Playlist>();
      let succeeded = false;
      for (const response of responses) {
        if (response.status !== 'fulfilled') continue;
        succeeded = true;
        for (const playlist of scanAddablePlaylists(response.value?.data)) playlists.set(playlist.browseId, playlist);
      }
      if (!succeeded) throw (responses[0] as PromiseRejectedResult).reason;
      return [...playlists.values()];
    },
    { shouldCache: (value) => value.length > 0 },
  );
}

// ── Playlist editing (authenticated writes) ────────────────────────
// The only mutating Innertube calls in the app. youtubei.js throws if the
// session is not logged in; failures propagate so the UI can explain them
// (e.g. "This playlist cannot be edited.").

/** A created playlist id may come back as `PL…`; browse ids are `VL…`. */
function normalizePlaylistId(id: string): string {
  return id.startsWith('PL') ? `VL${id}` : id;
}

/**
 * Playlist **mutations** (`browse/edit_playlist`) take the id *without* the `VL`
 * prefix, while browse endpoints take it *with*. Sending the browse form is why
 * "add to playlist" came back as HTTP 400. Removal still browses internally
 * (which re-adds `VL`), but the edit it sends uses the stripped id.
 */
function editPlaylistId(browseId: string): string {
  return browseId.startsWith('VL') ? browseId.slice(2) : browseId;
}

export async function createPlaylist(
  title: string,
  videoIds: string[] = [],
  session?: AuthSession | null,
): Promise<string> {
  const client = await getInnertube(session, { retrievePlayer: false });
  const result = await client.playlist.create(title, videoIds);
  if (!result.success || !result.playlist_id) {
    throw new CherryError('internal', 'YouTube Music could not create the playlist.');
  }
  return normalizePlaylistId(String(result.playlist_id));
}

export async function addTracksToPlaylist(
  playlistId: string,
  videoIds: string[],
  session?: AuthSession | null,
): Promise<void> {
  if (videoIds.length === 0) return;
  const client = await getInnertube(session, { retrievePlayer: false });
  if (isLikedPlaylist(playlistId)) {
    // Liked collections are populated by ratings, not playlist/edit actions.
    for (const videoId of new Set(videoIds.filter(Boolean))) {
      const result = await client.actions.execute('like/like', { target: { videoId }, client: 'YTMUSIC' });
      assertPlaylistMutation(result, 'like the song');
    }
    return;
  }
  await client.playlist.addVideos(editPlaylistId(playlistId), videoIds);
}

/**
 * Remove one entry from a playlist. Resolves to the playlist entry id
 * (`setVideoId`) that was removed, so callers can track the removal even when
 * the track they hold had no entry id; liked songs have none and resolve to
 * `undefined`.
 */
export async function removeTrackFromPlaylist(
  playlistId: string,
  videoId: string,
  session?: AuthSession | null,
  entry: { playlistEntryId?: string; occurrence?: number } = {},
): Promise<string | undefined> {
  const client = await getInnertube(session, { retrievePlayer: false });
  if (isLikedPlaylist(playlistId)) {
    const result = await client.actions.execute('like/removelike', { target: { videoId }, client: 'YTMUSIC' });
    assertPlaylistMutation(result, 'remove the song from liked songs');
    return undefined;
  }
  let setVideoId = entry.playlistEntryId;
  if (!setVideoId) {
    // Older disk caches may not contain entry IDs. Resolve exactly one occurrence
    // from raw Music rows; the library's video-ID removal can remove every copy.
    let occurrence = Math.max(0, entry.occurrence ?? 0);
    let continuation: string | undefined;
    const seen = new Set<string>();
    for (let page = 0; page < 200; page++) {
      const response: AnyNode = await client.actions.execute('/browse', {
        ...(continuation ? { continuation } : { browseId: playlistId.startsWith('VL') ? playlistId : `VL${playlistId}` }),
        client: 'YTMUSIC',
      });
      const scope = deepFind(response.data, 'musicPlaylistShelfRenderer')
        ?? deepFind(response.data, 'musicPlaylistShelfContinuation')
        ?? deepFind(response.data, 'appendContinuationItemsAction') ?? response.data;
      const rows = scope?.contents ?? scope?.continuationItems ?? [];
      for (const row of rows) {
        const data = row.musicResponsiveListItemRenderer?.playlistItemData;
        if (data?.videoId === videoId && occurrence-- === 0) {
          setVideoId = data.playlistSetVideoId;
          break;
        }
      }
      if (setVideoId) break;
      continuation = deepFind(scope, 'nextContinuationData')?.continuation
        ?? deepFind(scope, 'continuationCommand')?.token;
      if (!continuation || seen.has(continuation)) break;
      seen.add(continuation);
    }
  }
  if (!setVideoId) throw new CherryError('internal', 'This playlist entry could not be found. Reopen the playlist and try again.');
  const result = await client.actions.execute('browse/edit_playlist', {
    playlistId: editPlaylistId(playlistId),
    actions: [{ action: 'ACTION_REMOVE_VIDEO', setVideoId }], client: 'YTMUSIC',
  });
  assertPlaylistMutation(result, 'remove the song from the playlist');
  return setVideoId;
}

export async function renamePlaylist(
  playlistId: string,
  name: string,
  session?: AuthSession | null,
): Promise<void> {
  const client = await getInnertube(session, { retrievePlayer: false });
  // The SDK's setName currently passes playlist_id where its endpoint expects
  // playlistId, dropping the target from the request entirely.
  const result = await client.actions.execute('browse/edit_playlist', {
    playlistId: editPlaylistId(playlistId),
    actions: [{ action: 'ACTION_SET_PLAYLIST_NAME', playlistName: name }], client: 'YTMUSIC',
  });
  assertPlaylistMutation(result, 'rename the playlist');
}

export async function setPlaylistDescription(
  playlistId: string,
  description: string,
  session?: AuthSession | null,
): Promise<void> {
  const client = await getInnertube(session, { retrievePlayer: false });
  const result = await client.actions.execute('browse/edit_playlist', {
    playlistId: editPlaylistId(playlistId),
    actions: [{ action: 'ACTION_SET_PLAYLIST_DESCRIPTION', playlistDescription: description }], client: 'YTMUSIC',
  });
  assertPlaylistMutation(result, 'update the playlist description');
}

/** Browser client headers used by the separate resumable image uploader. */
export async function getPlaylistImageContext(session: AuthSession): Promise<{ clientVersion: string; visitorData: string }> {
  const [client, { Constants }] = await Promise.all([getInnertube(session, { retrievePlayer: false }), loadYt()]);
  return { clientVersion: Constants.CLIENTS.YTMUSIC.VERSION, visitorData: client.session?.context?.client?.visitorData ?? '' };
}

/**
 * Attach a previously uploaded custom thumbnail (the encrypted blob id from
 * `upload_playlist_thumbnail`) to a playlist.
 */
export async function setPlaylistCustomThumbnail(
  browseId: string,
  encryptedBlobId: string,
  session?: AuthSession | null,
): Promise<void> {
  const client = await getInnertube(session, { retrievePlayer: false });
  let result: AnyNode;
  try {
    result = await client.actions.execute('browse/edit_playlist', {
      playlistId: editPlaylistId(browseId),
      actions: [
        {
          action: 'ACTION_SET_CUSTOM_THUMBNAIL',
          addedCustomThumbnail: {
            imageKey: {
              type: 'PLAYLIST_IMAGE_TYPE_CUSTOM_THUMBNAIL',
              name: 'studio_square_thumbnail',
            },
            playlistScottyEncryptedBlobId: encryptedBlobId,
          },
        },
      ],
      client: 'YTMUSIC',
    });
  } catch (error) {
    const detail = libraryRequestMessage(error);
    if (/status code 403|HTTP 403/.test(detail)) {
      throw new CherryError('internal', 'The image uploaded, but YouTube denied applying it to this playlist (HTTP 403). Check custom-thumbnail access for the selected channel in YouTube Studio. The existing cover was kept.', error);
    }
    throw new CherryError('internal', `Could not apply the uploaded playlist image: ${detail}`, error);
  }
  // Surface a rejection instead of silently leaving the old artwork.
  if (!result?.success || result?.data?.status === 'STATUS_FAILED' || (typeof result?.status_code === 'number' && result.status_code >= 400)) {
    throw new CherryError('internal', `YouTube Music rejected the image (HTTP ${result?.status_code ?? '?'}).`);
  }
  const error = result?.data?.error;
  if (error) {
    const message = typeof error === 'string' ? error : (error.message ?? JSON.stringify(error));
    throw new CherryError('internal', `YouTube Music rejected the image: ${message}`);
  }
}

/** Add a playlist you do not own to your library (the "save" action). */
export async function addPlaylistToLibrary(
  browseId: string,
  session?: AuthSession | null,
): Promise<void> {
  const client = await getInnertube(session, { retrievePlayer: false });
  const result = await client.actions.execute('like/like', {
    target: { playlistId: editPlaylistId(browseId) }, client: 'YTMUSIC',
  });
  assertPlaylistMutation(result, 'save the playlist');
}

/** Remove a saved playlist from your library. */
export async function removePlaylistFromLibrary(
  browseId: string,
  session?: AuthSession | null,
): Promise<void> {
  const client = await getInnertube(session, { retrievePlayer: false });
  const result = await client.actions.execute('like/removelike', {
    target: { playlistId: editPlaylistId(browseId) }, client: 'YTMUSIC',
  });
  assertPlaylistMutation(result, 'remove the playlist from your library');
}

function assertPlaylistMutation(result: AnyNode, action: string): void {
  if (!result?.success || result?.status_code >= 400 || result?.data?.error || result?.data?.status === 'STATUS_FAILED') {
    throw new CherryError('internal', `YouTube Music could not ${action}${result?.data?.error?.message ? `: ${result.data.error.message}` : '.'}`);
  }
}

export async function deleteOwnedPlaylist(browseId: string, session: AuthSession): Promise<void> {
  const client = await getInnertube(session, { retrievePlayer: false });
  const result = await client.actions.execute('playlist/delete', {
    playlistId: editPlaylistId(browseId), client: 'YTMUSIC',
  });
  assertPlaylistMutation(result, 'delete the playlist');
}
