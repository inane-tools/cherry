<script module lang="ts">
  /** Shared by playlist rows, folder headers and the New button. */
  export const rowClass =
    'flex min-w-0 flex-1 items-center gap-2 px-2 py-1 text-left text-[12px] text-zinc-400 transition hover:bg-white/5 hover:text-white';
</script>

<script lang="ts">
  // One playlist or pin in the sidebar library (a tile in compact mode).
  // `topIndex >= 0` marks a top-level row; otherwise it lives in `folderId` at
  // `childIndex`. Drag state comes from Sidebar (see sidebarDrag.ts).
  import { artwork } from '$lib/ui/actions/artwork';
  import { thumbnailSources, type Playlist, type SidebarPin } from '$lib/core/models';
  import { openPlaylist, refreshPlaylistArtwork } from '$lib/app/services/playlists';
  import { openContextMenu } from '$lib/app/services/contextMenu';
  import { openSidebarPin } from '$lib/app/services/pinActions';
  import { playlistMenu, albumMenu, artistMenu, trackMenu } from '$lib/app/services/menus';
  import type { DragState } from './sidebarDrag';

  export let playlist: Playlist;
  export let topIndex: number;
  export let folderId: string | null;
  export let childIndex: number;
  export let pin: SidebarPin | undefined = undefined;
  export let compact: boolean;
  export let drag: DragState | null;
  export let pinnedIds: Set<string>;
  export let startPlaylistDrag: (event: DragEvent, id: string, topIndex: number, folderId: string | null, childIndex: number) => void;
  export let endDrag: () => void;
  export let showTip: (event: MouseEvent, title: string, author?: string) => void;
  export let hideTip: () => void;

  function rowMenu(playlist: Playlist, pin?: SidebarPin) {
    if (pin?.kind === 'album') return albumMenu(pin.album);
    if (pin?.kind === 'artist') return artistMenu(pin.artist);
    if (pin?.kind === 'song') return trackMenu(pin.track);
    return playlistMenu(playlist, { pin: true });
  }
</script>

{#if compact}
  <div class="relative flex justify-center">
    <button
      class="relative h-10 w-10 cursor-grab select-none {pin?.kind === 'artist' ? 'rounded-full' : 'overflow-hidden rounded-lg'} bg-white/5 transition active:cursor-grabbing {(drag?.kind === 'playlist' || drag?.kind === 'pin') && drag?.id === playlist.browseId
        ? 'opacity-40'
        : ''}"
      aria-label={playlist.title}
      draggable="true"
      ondragstart={(e) => startPlaylistDrag(e, playlist.browseId, topIndex, folderId, childIndex)}
      ondragend={endDrag}
      onclick={() => pin ? openSidebarPin(pin) : openPlaylist(playlist)}
      oncontextmenu={(e) => openContextMenu(e, rowMenu(playlist, pin))}
      onmouseenter={(e) => showTip(e, playlist.title, playlist.author ?? '')}
      onmouseleave={hideTip}
    >
      {#if playlist.thumbnails[0]}
        <img use:artwork={{ urls: thumbnailSources(playlist.thumbnails, 96), onfailure: pin?.kind && pin.kind !== 'playlist' ? undefined : refreshPlaylistArtwork }} draggable="false" alt="" class="h-full w-full object-cover {pin?.kind === 'artist' ? 'rounded-full' : ''}" loading="lazy" />
      {:else}
        <span class="flex h-full w-full items-center justify-center text-[var(--color-accent2)]">
          <i class={pin?.kind === 'artist' ? 'ph-duotone ph-user' : pin?.kind === 'album' ? 'ph-duotone ph-vinyl-record' : 'ph-duotone ph-music-notes'}></i>
        </span>
      {/if}
      {#if pinnedIds.has(playlist.browseId)}
        <span
          class="pointer-events-none absolute bottom-0.5 right-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[var(--color-accent)] text-[9px] leading-none text-white"
        >
          <i class="ph-fill ph-push-pin translate-y-[0.5px]"></i>
        </span>
      {/if}
    </button>
  </div>
{:else}
  <div class="relative flex items-center">
    <button
      class="{rowClass} {folderId ? 'pl-3' : ''} cursor-grab select-none active:cursor-grabbing {(drag?.kind === 'playlist' || drag?.kind === 'pin') && drag?.id === playlist.browseId
        ? 'opacity-40'
        : ''}"
      title={playlist.title}
      draggable="true"
      ondragstart={(e) => startPlaylistDrag(e, playlist.browseId, topIndex, folderId, childIndex)}
      ondragend={endDrag}
      onclick={() => pin ? openSidebarPin(pin) : openPlaylist(playlist)}
      oncontextmenu={(e) => openContextMenu(e, rowMenu(playlist, pin))}
    >
      <span class="h-8 w-8 shrink-0 overflow-hidden {pin?.kind === 'artist' ? 'rounded-full' : 'rounded-md'} bg-white/5">
        {#if playlist.thumbnails[0]}
          <img use:artwork={{ urls: thumbnailSources(playlist.thumbnails, 96), onfailure: pin?.kind && pin.kind !== 'playlist' ? undefined : refreshPlaylistArtwork }} draggable="false" alt="" class="h-full w-full object-cover {pin?.kind === 'artist' ? 'rounded-full' : ''}" loading="lazy" />
        {:else}
          <span class="flex h-full w-full items-center justify-center text-[11px] text-[var(--color-accent2)]">
            <i class={pin?.kind === 'artist' ? 'ph-duotone ph-user' : pin?.kind === 'album' ? 'ph-duotone ph-vinyl-record' : 'ph-duotone ph-music-notes'}></i>
          </span>
        {/if}
      </span>
      <span class="min-w-0 flex-1">
        <span class="block truncate leading-tight">{playlist.title}</span>
        {#if playlist.author}
          <span class="mt-0.5 block truncate text-[11px] leading-tight text-zinc-500">{playlist.author}</span>
        {/if}
      </span>
      {#if pinnedIds.has(playlist.browseId)}
        <i class="ph-fill ph-push-pin shrink-0 text-[11px] text-[var(--color-accent2)]" title="Pinned"></i>
      {/if}
    </button>
  </div>
{/if}
