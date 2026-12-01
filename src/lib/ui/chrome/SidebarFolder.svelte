<script lang="ts">
  // A folder in the sidebar library: its header (a tile in compact mode) and,
  // when open, its playlists. Drag state comes from Sidebar (see sidebarDrag.ts).
  import { artwork } from '$lib/ui/actions/artwork';
  import { thumbnailSources, type Playlist, type PlaylistFolder } from '$lib/core/models';
  import { fade, slide, flip } from '$lib/ui/transitions';
  import { openContextMenu } from '$lib/app/services/contextMenu';
  import { folderMenu } from '$lib/app/services/menus';
  import { collapsedFolders, toggleFolder } from '$lib/app/services/folders';
  import SidebarRow, { rowClass } from './SidebarRow.svelte';
  import type { DragState, DropState } from './sidebarDrag';

  export let folder: PlaylistFolder;
  export let items: Playlist[];
  export let topIndex: number;
  export let compact: boolean;
  export let drag: DragState | null;
  export let drop: DropState | null;
  export let pinnedIds: Set<string>;
  export let startFolderDrag: (event: DragEvent, id: string, topIndex: number) => void;
  export let startPlaylistDrag: (event: DragEvent, id: string, topIndex: number, folderId: string | null, childIndex: number) => void;
  export let endDrag: () => void;
  export let showTip: (event: MouseEvent, title: string, author?: string) => void;
  export let hideTip: () => void;
</script>

{#snippet folderChildren(folder: PlaylistFolder, items: Playlist[])}
  {#each items as playlist, j (playlist.browseId)}
    <div
      class="relative"
      data-child-id={playlist.browseId}
      data-child-index={j}
      data-folder={folder.id}
      animate:flip={{ duration: 220 }}
    >
      {#if drop?.kind === 'in-folder' && drop?.folderId === folder.id && drop?.index === j}
        <span
          class="pointer-events-none absolute inset-x-2 -top-0.5 z-10 h-0.5 rounded-full bg-[var(--color-accent)]"
          transition:fade={{ duration: 120 }}
        ></span>
      {/if}
      <SidebarRow {playlist} topIndex={-1} folderId={folder.id} childIndex={j} {compact} {drag} {pinnedIds} {startPlaylistDrag} {endDrag} {showTip} {hideTip} />
    </div>
  {/each}
  {#if drop?.kind === 'in-folder' && drop?.folderId === folder.id && drop?.index === items.length}
    <div
      class="mx-2 h-0.5 shrink-0 rounded-full bg-[var(--color-accent)]"
      transition:fade={{ duration: 120 }}
    ></div>
  {/if}
{/snippet}

{#snippet folderArtwork(items: Playlist[])}
  {#if items.length > 0}
    <span class="pointer-events-none relative grid h-full w-full grid-cols-2 grid-rows-2 gap-[2px] overflow-hidden rounded-[inherit] bg-[var(--color-accent)]/40 p-[3px]" aria-hidden="true">
      {#each [0, 1, 2, 3] as index}
        <span class="relative min-h-0 min-w-0 overflow-hidden rounded-[5px] bg-[var(--color-art)]">
          {#if items[index]?.thumbnails?.length}
            <img use:artwork={{ urls: thumbnailSources(items[index].thumbnails, 96) }} src={thumbnailSources(items[index].thumbnails, 96)[0]} alt="" draggable="false" class="h-full w-full object-cover" />
          {:else if items[index]}
            <i class="ph-duotone ph-music-notes flex h-full items-center justify-center text-[10px] text-zinc-500"></i>
          {/if}
        </span>
      {/each}
      <span class="absolute inset-0 flex items-center justify-center bg-scrim/50 text-[var(--color-accent2)]">
        <i class="ph-fill ph-folder"></i>
      </span>
    </span>
  {:else}
    <i class="ph-fill ph-folder" aria-hidden="true"></i>
  {/if}
{/snippet}

{#if compact}
  <!-- Compact: the icon and its members share one outlined block. -->
  <div
    class="mx-auto flex w-fit flex-col items-center gap-1 rounded-xl {!$collapsedFolders.has(
      folder.id,
    ) && items.length > 0
      ? 'border border-[var(--color-accent)]/30 bg-[var(--color-accent)]/[0.18] p-1'
      : ''}"
  >
    <div class="relative flex justify-center">
      <button
        class="flex h-10 w-10 cursor-grab items-center justify-center rounded-lg text-xl transition active:cursor-grabbing {drop?.kind ===
        'folder' && drop?.folderId === folder.id
          ? 'bg-[var(--color-accent)]/35 text-white ring-2 ring-[var(--color-accent)]/50'
          : 'bg-white/5 text-[var(--color-accent2)]'} {drag?.kind === 'folder' &&
        drag?.id === folder.id
          ? 'opacity-40'
          : ''}"
        aria-label={folder.name}
        draggable="true"
        data-folder-header={folder.id}
        ondragstart={(e) => startFolderDrag(e, folder.id, topIndex)}
        ondragend={endDrag}
        onclick={() => toggleFolder(folder.id)}
        oncontextmenu={(e) => openContextMenu(e, folderMenu(folder))}
        onmouseenter={(e) => showTip(e, folder.name, `${items.length} playlists`)}
        onmouseleave={hideTip}
      >
        {@render folderArtwork(items)}
      </button>
    </div>
    {#if !$collapsedFolders.has(folder.id) && items.length > 0}
      <div
        class="flex flex-col items-stretch gap-2"
        data-child-zone={folder.id}
        data-child-count={items.length}
        transition:slide={{ duration: 200 }}
      >
        {@render folderChildren(folder, items)}
      </div>
    {/if}
  </div>
{:else}
  <div class={$collapsedFolders.has(folder.id) ? '' : 'border-y border-[var(--color-accent)]/30 bg-[var(--color-accent)]/[0.12]'}>
  <div class="relative flex items-center">
    <button
      class="{rowClass} cursor-grab text-zinc-300 active:cursor-grabbing {drop?.kind === 'folder' && drop?.folderId === folder.id
        ? 'bg-[var(--color-accent)]/10 ring-2 ring-[var(--color-accent)]/60'
        : ''} {drag?.kind === 'folder' && drag?.id === folder.id ? 'opacity-40' : ''}"
      title={folder.name}
      draggable="true"
      data-folder-header={folder.id}
      ondragstart={(e) => startFolderDrag(e, folder.id, topIndex)}
      ondragend={endDrag}
      onclick={() => toggleFolder(folder.id)}
      oncontextmenu={(e) => openContextMenu(e, folderMenu(folder))}
    >
      <span
        class="flex h-8 w-8 shrink-0 items-center justify-center rounded-md {drop?.kind === 'folder' &&
        drop?.folderId === folder.id
          ? 'bg-[var(--color-accent)]/25 text-[var(--color-accent2)]'
          : 'bg-white/5 text-[var(--color-accent2)]'}"
      >
        {@render folderArtwork(items)}
      </span>
      <span class="min-w-0 flex-1">
        <span class="block truncate font-medium">{folder.name}</span>
        <span class="mt-0.5 block text-[10px] text-zinc-600">
          {drop?.kind === 'folder' && drop?.folderId === folder.id ? 'Drop to add' : `${items.length} playlists`}
        </span>
      </span>
      <i
        class="{$collapsedFolders.has(folder.id)
          ? 'ph ph-caret-right'
          : 'ph ph-caret-down'} shrink-0 text-base text-zinc-500"
      ></i>
    </button>
  </div>

  {#if !$collapsedFolders.has(folder.id)}
    {#if items.length > 0}
      <div
        data-child-zone={folder.id}
        data-child-count={items.length}
        transition:slide={{ duration: 200 }}
      >
        {@render folderChildren(folder, items)}
      </div>
    {:else}
      <p class="mx-2 ml-12 py-1 text-[11px] text-zinc-600">Empty — drag a playlist here.</p>
    {/if}
  {/if}
  </div>
{/if}
