<script lang="ts">
  // The Library page: every playlist and folder from the sidebar as a grid,
  // in the sidebar's order or A to Z (saved). A folder opens a popup with its
  // playlists; the header creates a playlist or a folder.
  import { fade, fly } from '$lib/ui/transitions';
  import { artwork } from '$lib/ui/actions/artwork';
  import { thumbnailSources, type Playlist } from '$lib/core/models';
  import { buildSidebarItems } from '$lib/core/sidebarItems';
  import { libraryItems, type LibraryItem, type LibrarySort } from '$lib/core/libraryItems';
  import { authStore } from '$lib/app/services/auth';
  import { libraryError, libraryLoading, playlistStore, refreshLibrary } from '$lib/app/services/playlists';
  import { foldersStore, sidebarOrderStore } from '$lib/app/services/folders';
  import { pinnedStore } from '$lib/app/services/pins';
  import { settingsStore, updateSettings } from '$lib/app/services/settings';
  import { openPage } from '$lib/app/services/navigation';
  import { openPlaylistPicker } from '$lib/app/services/playlistPicker';
  import { openFolderDialog } from '$lib/app/services/folderDialog';
  import { openContextMenu } from '$lib/app/services/contextMenu';
  import { folderMenu, playlistMenu } from '$lib/app/services/menus';
  import DialogHeader from '$lib/ui/components/DialogHeader.svelte';

  $: sort = ($settingsStore.librarySort === 'alpha' ? 'alpha' : 'custom') as LibrarySort;
  $: items = libraryItems(
    buildSidebarItems($sidebarOrderStore, $playlistStore, $foldersStore, $pinnedStore, $settingsStore.showYoutubePlaylists),
    sort,
  );
  function setSort(next: LibrarySort): void {
    if (next === sort) return;
    settingsStore.update(settings => ({ ...settings, librarySort: next }));
    void updateSettings({ librarySort: next });
  }

  // The open folder is looked up in the live list, so it follows renames and
  // moves, and the popup goes away with a deleted folder.
  let openFolderId: string | null = null;
  $: openFolder = openFolderId ? items.find((item): item is Extract<LibraryItem, { type: 'folder' }> => item.type === 'folder' && item.id === openFolderId) ?? null : null;

  function openPlaylist(playlist: Playlist): void {
    openFolderId = null;
    openPage({ view: 'playlist', entity: playlist });
  }
  // The popup centres on the page, not the window: across the Library's
  // column (the sidebar and pinned queue are beside it) and between the title
  // bar and the player bar.
  const TITLEBAR = 48;
  let libraryEl: HTMLDivElement;
  let area = { left: 0, top: 0, width: 0, height: 0 };
  function measureArea(): void {
    if (!libraryEl) return;
    const rect = libraryEl.getBoundingClientRect();
    const player = Number.parseFloat(getComputedStyle(libraryEl).getPropertyValue('--cherry-player-height')) || 0;
    area = { left: rect.left, top: TITLEBAR, width: rect.width, height: Math.max(0, window.innerHeight - player - TITLEBAR) };
  }
  $: if (openFolderId) measureArea();

  function onKey(event: KeyboardEvent): void {
    if (event.key === 'Escape' && openFolderId) openFolderId = null;
  }
  const count = (n: number) => `${n} playlist${n === 1 ? '' : 's'}`;
  const gridStyle = 'grid-template-columns: repeat(auto-fill, minmax(min(100%, 10rem), 1fr))';
  /** A size smaller in the folder popup, so more fit in the dialog. */
  const popupGridStyle = 'grid-template-columns: repeat(auto-fill, minmax(min(100%, 8rem), 1fr))';
</script>

<svelte:window onkeydown={onKey} onresize={() => openFolderId && measureArea()} />

{#snippet cover(playlist: Playlist)}
  {#if playlist.thumbnails.length}
    <img use:artwork={{ urls: thumbnailSources(playlist.thumbnails, 320) }} alt="" draggable="false" loading="lazy"
      class="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]" />
  {:else}
    <span class="flex h-full w-full items-center justify-center text-zinc-600"><i class="ph-duotone ph-music-notes text-3xl"></i></span>
  {/if}
{/snippet}

{#snippet playlistCard(playlist: Playlist)}
  <button class="group w-full min-w-0 rounded-xl p-2 text-left transition-colors hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent2)]"
    data-library-playlist={playlist.browseId} title={playlist.title}
    onclick={() => openPlaylist(playlist)}
    oncontextmenu={(event) => openContextMenu(event, playlistMenu(playlist))}>
    <span class="block aspect-square w-full overflow-hidden rounded-xl bg-white/5">{@render cover(playlist)}</span>
    <span class="mt-2 block truncate text-[13px] font-semibold text-zinc-100">{playlist.title}</span>
    <span class="block truncate text-[11px] text-zinc-500">{playlist.author || 'Playlist'}</span>
  </button>
{/snippet}

<div class="mx-auto max-w-6xl pt-6" data-library bind:this={libraryEl}>
  <header class="mb-5 flex flex-wrap items-center gap-3">
    <h1 class="mr-auto text-[26px] font-extrabold tracking-tight text-white sm:text-[32px]">Library</h1>
    <div class="flex items-center gap-1 rounded-full bg-white/5 p-1" role="group" aria-label="Sort library">
      {#each [{ value: 'custom', label: 'Custom order' }, { value: 'alpha', label: 'A–Z' }] as option}
        <button class="h-8 rounded-full px-3 text-xs font-semibold transition-colors {sort === option.value ? 'bg-white/10 text-white' : 'text-zinc-400 hover:text-white'}"
          aria-pressed={sort === option.value} data-library-sort={option.value}
          onclick={() => setSort(option.value as LibrarySort)}>{option.label}</button>
      {/each}
    </div>
    <!-- The sort switch's 40px height, so the header row lines up. -->
    <button class="cherry-settings-button !h-10 !px-4" data-library-new-folder onclick={() => openFolderDialog(null)}>
      <i class="ph ph-folder-plus text-lg" aria-hidden="true"></i>New folder
    </button>
    <button class="cherry-settings-button !h-10 !px-4" data-tone="accent" data-library-new-playlist onclick={() => openPlaylistPicker()}>
      <i class="ph ph-plus text-lg" aria-hidden="true"></i>New playlist
    </button>
  </header>

  {#if !$authStore}
    <p class="py-10 text-center text-sm text-zinc-500">Sign in with YouTube Music in Settings to see your library.</p>
  {:else if $libraryLoading && items.length === 0}
    <p class="py-10 text-center text-sm text-zinc-500">Loading library…</p>
  {:else if items.length === 0}
    <div class="py-10 text-center text-sm text-zinc-500">
      <p>{$libraryError || 'No playlists yet.'}</p>
      {#if $libraryError}<button class="mt-2 text-[var(--color-accent2)] underline" onclick={() => refreshLibrary()}>Retry</button>{/if}
    </div>
  {:else}
    <div class="-mx-2 grid gap-x-2 gap-y-3" style={gridStyle} role="list" aria-label="Playlists and folders">
      {#each items as item (item.id)}
        <div role="listitem" class="min-w-0">
          {#if item.type === 'folder'}
            <button class="group w-full min-w-0 rounded-xl p-2 text-left transition-colors hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent2)]"
              data-library-folder={item.id} title={item.folder.name} aria-haspopup="dialog"
              onclick={() => (openFolderId = item.id)}
              oncontextmenu={(event) => openContextMenu(event, folderMenu(item.folder))}>
              <!-- Up to four of its playlists' covers, with the folder mark over them. -->
              <span class="relative grid aspect-square w-full grid-cols-2 grid-rows-2 gap-1 overflow-hidden rounded-xl bg-[var(--color-accent)]/25 p-1.5">
                {#each [0, 1, 2, 3] as index}
                  <span class="min-h-0 min-w-0 overflow-hidden rounded-lg bg-[var(--color-art)]">
                    {#if item.items[index]}{@render cover(item.items[index])}{/if}
                  </span>
                {/each}
                <span class="absolute bottom-2.5 right-2.5 flex h-8 w-8 items-center justify-center rounded-full bg-black/70 text-base text-[var(--color-accent2)]" aria-hidden="true">
                  <i class="ph-fill ph-folder"></i>
                </span>
              </span>
              <span class="mt-2 block truncate text-[13px] font-semibold text-zinc-100">{item.folder.name}</span>
              <span class="block truncate text-[11px] text-zinc-500">Folder · {count(item.items.length)}</span>
            </button>
          {:else}
            {@render playlistCard(item.playlist)}
          {/if}
        </div>
      {/each}
    </div>
  {/if}
</div>

{#if openFolder}
  <!-- svelte-ignore a11y_no_static_element_interactions a11y_click_events_have_key_events -->
  <div class="fixed inset-0 z-[70] bg-scrim/60 backdrop-blur-[3px]" role="presentation"
    onclick={() => (openFolderId = null)} in:fade={{ duration: 150 }} out:fade={{ duration: 120 }}></div>
  <!-- Over the page area only; clicks beside the dialog reach the scrim. -->
  <div class="pointer-events-none fixed z-[70] flex items-center justify-center p-4" data-library-popup-area
    style:left={`${area.left}px`} style:top={`${area.top}px`} style:width={`${area.width}px`} style:height={`${area.height}px`}>
    <div class="pointer-events-auto flex max-h-full w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-[var(--color-popover)] shadow-[0_30px_80px_rgba(0,0,0,0.72)]"
      role="dialog" aria-modal="true" aria-label={openFolder.folder.name} tabindex="-1" data-library-folder-popup
      in:fly={{ y: -10, duration: 220 }} out:fade={{ duration: 140 }}>
      <DialogHeader title={openFolder.folder.name} description={count(openFolder.items.length)} onClose={() => (openFolderId = null)} />
      <div class="cherry-overlay-scroll min-h-0 flex-1 overflow-y-auto px-4 pb-5">
        {#if openFolder.items.length}
          <div class="grid gap-x-1 gap-y-2" style={popupGridStyle}>
            {#each openFolder.items as playlist (playlist.browseId)}{@render playlistCard(playlist)}{/each}
          </div>
        {:else}
          <p class="px-2 py-6 text-center text-sm text-zinc-500">This folder is empty. Drag playlists into it in the sidebar.</p>
        {/if}
      </div>
    </div>
  </div>
{/if}
