<script lang="ts">
  import { fade } from '$lib/ui/transitions';
  import EntityHeader from '$lib/ui/components/EntityHeader.svelte';
  import CollectionHeading from '$lib/ui/components/CollectionHeading.svelte';
  import {
    albumError,
    albumLoading,
    albumPageStore,
    loadAlbumPage,
    openArtist,
  } from '$lib/app/services/catalog';
  import { pageStore } from '$lib/app/services/navigation';
  import { playlistAccountRevision } from '$lib/app/services/playlistAccount';
  import { playTracks, playTracksShuffled } from '$lib/app/services/player';
  import { shuffleMode } from '$lib/app/services/queue';
  import TrackList from '$lib/ui/components/TrackList.svelte';
  import { publishPageActions } from '$lib/ui/actions/publishPageActions';
  import TrackListSkeleton from '$lib/ui/components/TrackListSkeleton.svelte';
  import { openContextMenu } from '$lib/app/services/contextMenu';
  import { albumMenu } from '$lib/app/services/menus';

  $: page = $pageStore;
  $: album = page.view === 'album' ? page.entity : null;
  $: data = $albumPageStore;
  $: title = data?.title || album?.title || '';
  $: source = album ? { kind: 'album' as const, title, browseId: album.browseId, thumbnails: album.thumbnails } : null;
  $: thumbnails = data?.thumbnails?.length ? data.thumbnails : (album?.thumbnails ?? []);

  // Artist/year come from the detail header (the raw subtitle is just
  // "Single • 2026", which would otherwise be mistaken for the artist).
  $: artists = data?.artists?.length ? data.artists : (album?.artists ?? []);
  $: artistLabel = artists.map((a) => a.name).join(', ');
  $: year = data?.year ?? album?.year ?? '';

  // Individual album tracks carry no artists: show the album artist.
  $: tracks = (data?.tracks ?? []).map((track) =>
    track.artists.length === 0 && artists.length > 0 ? { ...track, artists } : track,
  );
  $: totalSeconds = tracks.reduce((sum, t) => sum + (t.durationSeconds ?? 0), 0);
  $: totalLabel = fmtTotal(totalSeconds);

  // Load once per album (Back restores the entity without a reload).
  let loadedId: string | null = null;
  let loadedAccount = -1;
  $: if (album && (album.browseId !== loadedId || $playlistAccountRevision !== loadedAccount)) {
    loadedId = album.browseId;
    loadedAccount = $playlistAccountRevision;
    void loadAlbumPage(album);
  }

  function fmtTotal(seconds: number): string {
    if (seconds <= 0) return '';
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.round((seconds % 3600) / 60);
    return hours > 0 ? `${hours} hr ${minutes} min` : `${minutes} min`;
  }

  function openFirstArtist(): void {
    const artist = artists.find((a) => a.browseId);
    if (artist) openArtist(artist);
  }
</script>

<div class="mx-auto max-w-[80rem] py-6">
  {#if !album}
    <p class="text-[13px] text-zinc-500">No album selected.</p>
  {:else}
    <EntityHeader {thumbnails} loading={$albumLoading} fallbackIcon="ph-duotone ph-vinyl-record"
      onContextMenu={(event) => openContextMenu(event, albumMenu(album))}>
      <CollectionHeading kind="Album" {title} creator={artistLabel} creatorAvatar={data?.artistAvatar ?? ''}
        onCreator={artists.some((a) => a.browseId) ? openFirstArtist : undefined}
        metaLoading={$albumLoading && tracks.length === 0}
        meta={[...(year ? [String(year)] : []), ...($albumLoading && tracks.length === 0 ? [] : [`${tracks.length} songs`]), ...(totalLabel ? [totalLabel] : [])]}>
        <div class="contents" use:publishPageActions={{
          play: () => playTracks(tracks, 0, source),
          shuffle: () => playTracksShuffled(tracks, source),
          shuffleActive: $shuffleMode,
          disabled: tracks.length === 0,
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
        </div>
      </CollectionHeading>
    </EntityHeader>

    {#if $albumLoading && tracks.length === 0}
      <TrackListSkeleton rows={8} />
    {:else if $albumError && tracks.length === 0}
      <p class="text-[12px] text-rose-300">{$albumError}</p>
    {:else if tracks.length === 0}
      <p class="text-[12px] text-zinc-500">Nothing playable in this album.</p>
    {:else}
      <div in:fade={{ duration: 160 }}>
      <div class="flex items-center gap-3 border-b border-[var(--chrome-edge)] px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-zinc-500" data-track-list-header>
        <span class="w-6 text-center tabular-nums">#</span>
        <span class="w-10 shrink-0" aria-hidden="true"></span>
        <span class="flex-1">Title</span>
        <span class="w-16 shrink-0 text-center" title="Relative YouTube plays within this album">Popularity</span>
        <span class="w-12 shrink-0 text-right" title="Duration"><i class="ph ph-clock text-[13px] leading-none" aria-hidden="true"></i><span class="sr-only">Duration</span></span>
      </div>
      <TrackList {tracks} {source} showPopularity onPlay={(_t, i) => playTracks(tracks, i, source)} />
      </div>
    {/if}
  {/if}
</div>
