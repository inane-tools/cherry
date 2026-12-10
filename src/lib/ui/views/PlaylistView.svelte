<script lang="ts">
  import { fade } from '$lib/ui/transitions';
  import { trackDisplayArtists } from '$lib/core/models';
  import EntityHeader from '$lib/ui/components/EntityHeader.svelte';
  import CollectionHeading from '$lib/ui/components/CollectionHeading.svelte';
  import {
    loadOpenPlaylist,
    openPlaylistDescription,
    openPlaylistError,
    openPlaylistLoading,
    openPlaylistHeaderLoading,
    openPlaylistTracks,
    playlistStore,
  } from '$lib/app/services/playlists';
  import { pageStore } from '$lib/app/services/navigation';
  import { playTracks, playTracksShuffled } from '$lib/app/services/player';
  import { currentItem, shuffleMode } from '$lib/app/services/queue';
  import { playingTrackIndex } from '$lib/core/playingTrackIndex';
  import { authStore } from '$lib/app/services/auth';
  import { openPlaylistEditor } from '$lib/app/services/playlistEditor';
  import { addablePlaylistsStore } from '$lib/app/services/addablePlaylists';
  import { savePlaylist, unsavePlaylist } from '$lib/app/services/playlistLibrary';
  import { requestPlaylistDeletion } from '$lib/app/services/playlistDelete';
  import { playlistMenu } from '$lib/app/services/menus';
  import { queueCollection } from '$lib/app/services/queueActions';
  import { openContextMenu } from '$lib/app/services/contextMenu';
  import { openBrowseCard } from '$lib/app/services/browse';
  import TrackList from '$lib/ui/components/TrackList.svelte';
  import { publishPageActions } from '$lib/ui/actions/publishPageActions';
  import TrackListSkeleton from '$lib/ui/components/TrackListSkeleton.svelte';

  $: page = $pageStore;
  $: playlist = page.view === 'playlist' ? page.entity : null;
  $: tracks = $openPlaylistTracks;
  $: source = playlist ? { kind: 'playlist' as const, title: playlist.title, browseId: playlist.browseId, thumbnails: playlist.thumbnails } : null;
  $: currentTrackIndex = playingTrackIndex(tracks, $currentItem);
  $: artworkPlaylist = $playlistStore.find((p) => p.browseId === playlist?.browseId) ?? playlist;
  $: totalSeconds = tracks.reduce((sum, t) => sum + (t.durationSeconds ?? 0), 0);
  $: totalLabel = fmtTotal(totalSeconds);
  // Reference the stores so these recompute when the library/editable sets land.
  $: editableIds = $addablePlaylistsStore;
  $: libraryIds = $playlistStore;
  $: owned = !!playlist && editableIds.some((p) => p.browseId === playlist.browseId);
  $: saved = !!playlist && libraryIds.some((p) => p.browseId === playlist.browseId);
  // Until the editable set loads we cannot tell owned from saved, so offer
  // neither action (never a destructive one).
  $: ownershipLoaded = editableIds.length > 0;

  // Load once per playlist (Back restores the entity without a reload).
  let loadedId: string | null = null;
  $: if (playlist && playlist.browseId !== loadedId) {
    loadedId = playlist.browseId;
    void loadOpenPlaylist(playlist);
  }

  function fmtTotal(seconds: number): string {
    if (seconds <= 0) return '';
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.round((seconds % 3600) / 60);
    return hours > 0 ? `${hours} hr ${minutes} min` : `${minutes} min`;
  }

  /** The creator's page: profile for a user channel, artist page otherwise
   *  (openBrowseCard picks by page type). */
  function openCreator(): void {
    const target = playlist?.authorTarget;
    if (!target || !playlist) return;
    openBrowseCard(target.browseId, playlist.author ?? '', playlist.authorAvatar ? [{ url: playlist.authorAvatar, width: 0, height: 0 }] : [],
      undefined, target.params, target.pageType);
  }

  function openPlaylistActions(event: MouseEvent): void {
    if (!playlist || !owned || !$authStore) return;
    const selected = playlist;
    const bounds = (event.currentTarget as HTMLElement).getBoundingClientRect();
    event.stopPropagation();
    openContextMenu(new MouseEvent('click', { clientX: bounds.left, clientY: bounds.bottom + 4 }), [
      { label: 'Add to queue', icon: 'ph ph-list-plus', action: () => queueCollection(selected) },
      { label: 'Edit playlist…', icon: 'ph ph-pencil-simple', action: () => openPlaylistEditor(selected) },
      { label: 'Delete playlist…', icon: 'ph ph-trash', destructive: true, action: () => requestPlaylistDeletion(selected) },
    ]);
  }
</script>

<div class="mx-auto max-w-[80rem] py-6">
  {#if !playlist}
    <p class="text-[13px] text-zinc-500">No playlist selected.</p>
  {:else}
    <EntityHeader thumbnails={artworkPlaylist?.thumbnails ?? []} loading={$openPlaylistHeaderLoading}
      onContextMenu={(event) => openContextMenu(event, playlistMenu(playlist))}>
      <CollectionHeading kind="Playlist" title={playlist.title} creator={playlist.author ?? ''} creatorAvatar={playlist.authorAvatar ?? ''}
        onCreator={playlist.authorTarget ? openCreator : undefined} description={$openPlaylistDescription ?? ''}
        metaLoading={$openPlaylistLoading && tracks.length === 0}
        meta={[...($openPlaylistLoading && tracks.length === 0 ? [] : [`${tracks.length} songs`]), ...(totalLabel ? [totalLabel] : [])]}>
        <div class="contents" use:publishPageActions={{
          play: () => playTracks(tracks, 0, source),
          shuffle: () => playTracksShuffled(tracks, source),
          shuffleActive: $shuffleMode,
          disabled: tracks.length === 0,
          extra: !$authStore ? null : owned
            ? { label: 'Playlist actions', icon: 'ph ph-dots-three', onclick: openPlaylistActions }
            : ownershipLoaded
              ? { label: saved ? 'Remove from library' : 'Save to library', icon: saved ? 'ph-fill ph-bookmark-simple' : 'ph ph-bookmark-simple', active: saved,
                  onclick: () => (saved ? unsavePlaylist(playlist) : savePlaylist(playlist)) }
              : null,
        }}>
          <button
            class="cherry-btn-scrim flex h-10 shrink-0 items-center justify-center gap-2 rounded-full bg-[var(--color-accent)] pl-4 pr-5 text-[13px] font-semibold text-white transition-[filter] hover:brightness-110 disabled:cursor-default disabled:opacity-40 disabled:hover:brightness-100"
            disabled={tracks.length === 0}
            onclick={() => playTracks(tracks, 0, source)}
          >
            <i class="ph-fill ph-play text-lg leading-none" aria-hidden="true"></i>
            Play
          </button>
          <button
            class="cherry-nav-button flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-lg transition-colors disabled:cursor-default disabled:opacity-40 {$shuffleMode
              ? 'text-[var(--color-accent2)]'
              : 'text-zinc-200'}"
            disabled={tracks.length === 0}
            title="Shuffle play"
            aria-label="Shuffle play"
            onclick={() => playTracksShuffled(tracks, source)}
          >
            <i class="ph ph-shuffle leading-none" aria-hidden="true"></i>
          </button>
          {#if $authStore}
            {#if owned}
              <button
                class="cherry-nav-button flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-lg text-zinc-200 transition-colors"
                title="Playlist actions"
                aria-label="Playlist actions"
                aria-haspopup="menu"
                onclick={openPlaylistActions}
              >
                <i class="ph ph-dots-three leading-none" aria-hidden="true"></i>
              </button>
            {:else if ownershipLoaded}
              <button
                class="cherry-nav-button flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-lg transition-colors {saved
                  ? 'text-[var(--color-accent2)]'
                  : 'text-zinc-200'}"
                title={saved ? 'Remove from library' : 'Save to library'}
                aria-label={saved ? 'Remove from library' : 'Save to library'}
                onclick={() => (saved ? unsavePlaylist(playlist) : savePlaylist(playlist))}
              >
                <i class="{saved ? 'ph-fill ph-bookmark-simple' : 'ph ph-bookmark-simple'} leading-none" aria-hidden="true"></i>
              </button>
            {/if}
          {/if}
        </div>
      </CollectionHeading>
    </EntityHeader>

    {#if $openPlaylistLoading}
      <TrackListSkeleton rows={9} />
    {:else if $openPlaylistError}
      <p class="text-[12px] text-rose-300">{$openPlaylistError}</p>
    {:else if tracks.length === 0}
      <p class="text-[12px] text-zinc-500">Nothing playable in this playlist.</p>
    {:else}
      <div in:fade={{ duration: 160 }}>
      <div class="flex items-center gap-3 border-b border-[var(--chrome-edge)] px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-zinc-500" data-track-list-header>
        <span class="w-6 text-center tabular-nums">#</span>
        <span class="w-10 shrink-0" aria-hidden="true"></span>
        <span class="flex-1">Title</span>
        <span class="w-12 shrink-0 text-right" title="Duration"><i class="ph ph-clock text-[13px] leading-none" aria-hidden="true"></i><span class="sr-only">Duration</span></span>
      </div>
      <TrackList {tracks} {playlist} {source} currentIndex={currentTrackIndex} onPlay={(_t, i) => playTracks(tracks, i, source)} />
      <p class="mt-4 px-3 text-[11px] text-zinc-600">
        {trackDisplayArtists(tracks[0])} and more — {tracks.length} songs.
      </p>
      </div>
    {/if}
  {/if}
</div>
