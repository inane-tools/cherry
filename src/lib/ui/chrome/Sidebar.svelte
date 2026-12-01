<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import { fade, flip } from '$lib/ui/transitions';
  import { overlayScrollbar } from '$lib/ui/actions/overlayScrollbar';
  import { authStore } from '$lib/app/services/auth';
  import {
    libraryError,
    libraryLoading,
    refreshLibrary,
    playlistStore,
  } from '$lib/app/services/playlists';
  import { go, pageStore } from '$lib/app/services/navigation';
  import { searchOpen, settingsOpen } from '$lib/app/services/overlays';
  import { buildSidebarItems, sidebarPinPreview } from '$lib/core/sidebarItems';
  import { openPlaylistPicker } from '$lib/app/services/playlistPicker';
  import { loadAddablePlaylists } from '$lib/app/services/addablePlaylists';
  import {
    foldersStore,
    movePlaylist,
    movePlaylistToFolder,
    reorderFolder,
    sidebarOrderStore,
  } from '$lib/app/services/folders';
  import { openFolderDialog } from '$lib/app/services/folderDialog';
  import { pinnedStore, reorderPin } from '$lib/app/services/pins';
  import { settingsStore, updateSettings } from '$lib/app/services/settings';
  import { closeSidebarDrawer } from '$lib/app/services/layout';
  import AppMenu from '$lib/ui/components/AppMenu.svelte';
  import AccountButton from '$lib/ui/components/AccountButton.svelte';
  import SidebarRow, { rowClass } from './SidebarRow.svelte';
  import SidebarFolder from './SidebarFolder.svelte';
  import { dragOverTarget, planDrop, type DragState, type DropState } from './sidebarDrag';

  /**
   * Force the full (named) layout even when compact mode is on. The drawer has
   * the whole screen width, so it always shows names.
   */
  export let forceFull = false;

  $: compact = $settingsStore.compactSidebar && !forceFull;

  onMount(() => {
    void loadAddablePlaylists();
    // Any navigation closes the narrow-mode drawer. Skip the initial emission —
    // otherwise subscribing here immediately closed the drawer we just opened
    // (which is why the hamburger appeared to do nothing).
    let first = true;
    const unsub = pageStore.subscribe(() => {
      if (first) {
        first = false;
        return;
      }
      closeSidebarDrawer();
    });
    return unsub;
  });

  /** The + button opens a small chooser (playlist or folder). */
  let newMenuOpen = false;
  let newMenuAnchor: HTMLElement;
  function openNewMenu(event: MouseEvent): void {
    newMenuAnchor = event.currentTarget as HTMLElement;
    newMenuOpen = !newMenuOpen;
    hideTip();
  }

  // ── Sidebar contents ────────────────────────────────────────────
  // One flat, user-ordered list: playlists and folders coexist. Ids missing
  // from the saved order are appended in the order the library returned them,
  // so a fresh install just shows whatever the API gives us and the user then
  // arranges it however they like.
  $: playlists = $playlistStore;
  $: pinnedOrder = $pinnedStore.map(pin => pin.browseId);
  $: pinnedIds = new Set(pinnedOrder);
  $: topItems = buildSidebarItems($sidebarOrderStore, playlists, $foldersStore, $pinnedStore, $settingsStore.showYoutubePlaylists);

  // ── Drag to reorganise ──────────────────────────────────────────
  // One delegated handler on the scroll container drives everything; the
  // targeting and drop rules live in sidebarDrag.ts. `drag`/`drop` stay here
  // and are passed to the rows, which compare them inline because these
  // components use legacy reactivity.
  let drag: DragState | null = null;
  let drop: DropState | null = null;

  function startPlaylistDrag(
    event: DragEvent,
    id: string,
    topIndex: number,
    folderId: string | null,
    childIndex: number,
  ): void {
    drag = pinnedIds.has(id) ? { kind: 'pin', id, topIndex } : { kind: 'playlist', id, topIndex, folderId, childIndex };
    drop = null;
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData(drag.kind === 'pin' ? 'application/x-cherry-pin' : 'text/plain', id);
    }
  }
  function startFolderDrag(event: DragEvent, id: string, topIndex: number): void {
    drag = { kind: 'folder', id, topIndex };
    drop = null;
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', id);
    }
  }
  function endDrag(): void {
    drag = null;
    drop = null;
  }

  function onDragOver(event: DragEvent): void {
    if (!drag) return;
    drop = dragOverTarget(event, drag, { topItems, pinnedIds, listEl });
  }

  function onDrop(event: DragEvent): void {
    if (!drag) return;
    event.preventDefault();
    const cur = drag;
    const target = drop;
    const order = buildSidebarItems($sidebarOrderStore, $playlistStore, $foldersStore, $pinnedStore).map(item => item.id);
    endDrag();
    const plan = planDrop(cur, target, topItems, pinnedIds);
    if (!plan) return;
    if (plan.kind === 'reorder-pin') void reorderPin(plan.id, plan.beforeId);
    else if (plan.kind === 'into-folder') void movePlaylistToFolder(plan.id, plan.folderId, order);
    else if (plan.kind === 'move-playlist') void movePlaylist(plan.id, plan.folderId, plan.beforeId, order);
    else void reorderFolder(plan.id, plan.beforeId, order);
  }

  // ── Compact-mode hover tooltip ──────────────────────────────────
  let tip = { show: false, x: 0, y: 0, title: '', author: '' };
  function showTip(event: MouseEvent, title: string, author = ''): void {
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    tip = {
      show: true,
      x: rect.right + 8,
      y: rect.top + rect.height / 2,
      title,
      author,
    };
  }
  function hideTip(): void {
    tip = { ...tip, show: false };
  }

  // ── Expanded sidebar width (drag the right edge) ────────────────
  const SIDEBAR_MIN = 176;
  const SIDEBAR_MAX = 440;
  let sidebarWidth = $settingsStore.sidebarWidth || 240;
  $: sidebarWidth = Math.min(SIDEBAR_MAX, Math.max(SIDEBAR_MIN, $settingsStore.sidebarWidth || 240));

  // Held so an in-progress resize can be torn down if the rail unmounts (e.g.
  // sign-out or a layout change) instead of leaking the window listeners.
  let resizeCleanup: (() => void) | null = null;
  onDestroy(() => resizeCleanup?.());
  $: if (($settingsOpen || $searchOpen) && resizeCleanup) resizeCleanup();

  function startResize(event: MouseEvent): void {
    if (event.button !== 0 || $settingsOpen || $searchOpen) return;
    event.preventDefault();
    const startX = event.clientX;
    const startWidth = sidebarWidth;
    const onMove = (e: MouseEvent) => {
      sidebarWidth = Math.min(SIDEBAR_MAX, Math.max(SIDEBAR_MIN, startWidth + e.clientX - startX));
    };
    const cleanup = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      resizeCleanup = null;
    };
    const onUp = () => {
      cleanup();
      void updateSettings({ sidebarWidth });
    };
    resizeCleanup = cleanup;
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }

  // Fades reflect the actual scroll range, including folder animations and
  // streamed library changes. Hidden/short lists start with neither fade.
  let atBottom = true;
  let atTop = true;
  let listEl: HTMLDivElement | undefined;
  function updateScrollEdges(node: HTMLElement) {
    const range = Math.max(0, node.scrollHeight - node.clientHeight);
    const overflow = node.clientHeight > 0 && range > 1;
    atTop = !overflow || node.scrollTop <= 1;
    atBottom = !overflow || node.scrollTop >= range - 1;
  }
  function trackRailWidth(node: HTMLElement) {
    if (forceFull) return;
    const shell = node.closest<HTMLElement>('.cherry-shell');
    const update = () => shell?.style.setProperty('--cherry-sidebar-inset', `${node.clientWidth}px`);
    const observer = new ResizeObserver(update);
    observer.observe(node);
    update();
    return { destroy() { observer.disconnect(); shell?.style.removeProperty('--cherry-sidebar-inset'); } };
  }

  function watchLibrarySize(node: HTMLElement) {
    const observer = new ResizeObserver(() => updateScrollEdges(node));
    observer.observe(node);
    if (node.firstElementChild) observer.observe(node.firstElementChild);
    updateScrollEdges(node);
    return { destroy() { observer.disconnect(); } };
  }
</script>

<aside
  use:trackRailWidth
  class="cherry-sidebar-rail relative z-10 flex h-full min-h-0 shrink-0 flex-col gap-2 px-2 {forceFull ? 'pointer-events-auto' : 'pointer-events-none'} {forceFull
    ? 'w-full bg-[var(--color-surface)]/95'
    : compact ? 'w-[72px]' : ''}"
  style={!compact && !forceFull ? `width: ${sidebarWidth}px` : ''}
>
  {#if !compact && !forceFull && !$settingsOpen && !$searchOpen}
    <!-- Drag handle on the right edge resizes the expanded sidebar. -->
    <!-- svelte-ignore a11y_no_static_element_interactions a11y_no_noninteractive_element_interactions -->
    <div
      class="pointer-events-auto absolute inset-y-0 -right-1 z-10 w-2 cursor-col-resize transition-colors hover:bg-[var(--color-accent)]/50"
      role="separator"
      aria-label="Resize sidebar"
      onmousedown={startResize}
    ></div>
  {/if}

  <!-- Compact mode stacks navigation; expanded and drawer layouts share an icon row. -->
  <nav aria-label="Main navigation" class="cherry-sidebar pointer-events-auto relative z-20 shrink-0 rounded-2xl p-2 {compact ? 'flex flex-col items-center gap-2' : 'flex flex-row gap-1'}">
    <button
      class="flex h-10 items-center justify-center rounded-lg bg-white/[0.06] text-xl text-zinc-300 transition-colors hover:bg-white/10 hover:text-white {compact ? 'w-10' : 'min-w-0 flex-1'}"
      aria-label="Search" onclick={() => go('search')}
      onmouseenter={(e) => showTip(e, 'Search')} onmouseleave={hideTip}>
      <i class="{$searchOpen ? 'ph-fill' : 'ph'} ph-magnifying-glass" aria-hidden="true"></i>
    </button>
    <button
      class="flex h-10 items-center justify-center rounded-lg bg-white/[0.06] text-xl text-zinc-300 transition-colors hover:bg-white/10 hover:text-white {compact ? 'w-10' : 'min-w-0 flex-1'}"
      aria-label="Home" onclick={() => go('home')}
      onmouseenter={(e) => showTip(e, 'Home')} onmouseleave={hideTip}>
      <i class="{$pageStore.view === 'home' ? 'ph-fill' : 'ph'} ph-house" aria-hidden="true"></i>
    </button>
    <button
      class="flex h-10 items-center justify-center rounded-lg bg-white/[0.06] text-xl text-zinc-300 transition-colors hover:bg-white/10 hover:text-white {compact ? 'w-10' : 'min-w-0 flex-1'}"
      aria-label="Explore" onclick={() => go('explore')}
      onmouseenter={(e) => showTip(e, 'Explore')} onmouseleave={hideTip}>
      <i class="{$pageStore.view === 'explore' ? 'ph-fill' : 'ph'} ph-compass" aria-hidden="true"></i>
    </button>
  </nav>

  <div class="cherry-sidebar pointer-events-auto relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl">
    <div
      role="region" aria-label="Playlists and folders"
      bind:this={listEl}
      use:overlayScrollbar={{ enabled: !compact }}
      use:watchLibrarySize
      class="cherry-overlay-scroll min-h-0 flex-1"
      onscroll={() => listEl && updateScrollEdges(listEl)}
      ondragover={onDragOver}
      ondrop={onDrop}
      ondragend={endDrag}
    >
      <div class="flex flex-col pb-2 {compact ? '' : 'gap-0.5 pt-1'}">
          <div class="flex shrink-0 flex-col {compact ? 'items-center p-2' : ''}">
        {#if compact}
          <button
            class="flex h-10 w-10 items-center justify-center rounded-lg bg-white/[0.06] text-xl text-zinc-300 transition-colors hover:bg-white/10 hover:text-white"
            aria-label="New playlist or folder"
            aria-haspopup="menu" aria-expanded={newMenuOpen}
            onclick={openNewMenu}
            onmouseenter={(e) => showTip(e, 'New playlist or folder')}
            onmouseleave={hideTip}
          >
            <i class="ph ph-plus text-xl"></i>
          </button>
        {:else}
          <button class="{rowClass}" aria-label="New playlist or folder" aria-haspopup="menu" aria-expanded={newMenuOpen} onclick={openNewMenu}>
            <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-white/5 text-zinc-300"><i class="ph ph-plus text-xl" aria-hidden="true"></i></span>
            <span>New</span>
          </button>
        {/if}
          </div>
        <div role="list" aria-label="Library" class="flex flex-col {compact ? 'items-stretch gap-2' : 'gap-0.5'}">
          {#if !$authStore}
            <p class="mx-2 py-2 text-[11px] leading-relaxed text-zinc-600">
              Sign in with YouTube Music in Settings to load your playlists.
            </p>
          {:else if $libraryLoading && topItems.length === 0}
            <p class="mx-2 py-2 text-[11px] text-zinc-600">Loading library…</p>
          {:else if topItems.length === 0}
            <div class="mx-2 py-2 text-[11px] leading-relaxed text-zinc-600">
              <p>{$libraryLoading ? 'Loading library…' : 'No playlists loaded.'}</p>
              {#if $libraryError}<p class="mt-1 text-rose-300/80">{$libraryError}</p>{/if}
              {#if !$libraryLoading}
                <button
                  class="mt-1 text-[var(--color-accent2)] underline disabled:opacity-40"
                  disabled={$libraryLoading}
                  onclick={() => refreshLibrary()}
                >
                  Retry
                </button>
              {/if}
            </div>
          {:else}
            {#each topItems as item, i (item.id)}
              <div
                class="relative"
                data-top-id={item.id}
                data-top-index={i}
                animate:flip={{ duration: 220 }}
              >
                {#if (drop?.kind === 'top' || drop?.kind === 'pin') && drop?.index === i}
                  <span
                    class="pointer-events-none absolute inset-x-2 -top-0.5 z-10 h-0.5 rounded-full bg-[var(--color-accent)]"
                    transition:fade={{ duration: 120 }}
                  ></span>
                {/if}
                {#if item.type === 'folder'}
                  <SidebarFolder folder={item.folder} items={item.items} topIndex={i} {drop} {startFolderDrag} {compact} {drag} {pinnedIds} {startPlaylistDrag} {endDrag} {showTip} {hideTip} />
                {:else if item.type === 'pin'}
                  <SidebarRow playlist={sidebarPinPreview(item.pin)} topIndex={i} folderId={null} childIndex={-1} pin={item.pin} {compact} {drag} {pinnedIds} {startPlaylistDrag} {endDrag} {showTip} {hideTip} />
                {:else}
                  <SidebarRow playlist={item.playlist} topIndex={i} folderId={null} childIndex={-1} {compact} {drag} {pinnedIds} {startPlaylistDrag} {endDrag} {showTip} {hideTip} />
                {/if}
              </div>
            {/each}
            {#if (drop?.kind === 'top' || drop?.kind === 'pin') && drop?.index === topItems.length}
              <div
                class="mx-2 h-0.5 shrink-0 rounded-full bg-[var(--color-accent)]"
                transition:fade={{ duration: 120 }}
              ></div>
            {/if}
          {/if}
        </div>
      </div>
    </div>
    <!-- Sibling overlays cover every scrolled row, including New and pin badges. -->
    <div aria-hidden="true" data-library-fade="top"
      class="pointer-events-none absolute inset-x-0 top-0 z-20 h-8 bg-gradient-to-b from-[var(--color-popover)] to-transparent transition-opacity duration-200 {atTop ? 'opacity-0' : 'opacity-100'}"
    ></div>
    <div
      aria-hidden="true" data-library-fade="bottom"
      class="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-8 bg-gradient-to-t from-[var(--color-popover)] to-transparent transition-opacity duration-200 {atBottom
        ? 'opacity-0'
        : 'opacity-100'}"
    ></div>
  </div>

  <!-- Account at the bottom of the rail; its menu holds Settings, profile and
       Quit. Compact shows a tile like the navigation buttons; the full layout
       adds the account details. -->
  <div class="cherry-sidebar pointer-events-auto shrink-0 rounded-2xl p-2 {compact ? 'flex justify-center' : ''}" aria-label="Account">
    <AccountButton expanded={!compact} />
  </div>

</aside>

{#if newMenuOpen}
  <AppMenu anchor={newMenuAnchor} align="left" label="Create" onclose={() => newMenuOpen = false}
    items={[
      { label: 'New playlist', icon: 'ph ph-playlist', action: () => openPlaylistPicker() },
      { label: 'New folder', icon: 'ph ph-folder-plus', action: () => openFolderDialog(null) },
    ]} />
{/if}

{#if tip.show}
  <div
    class="pointer-events-none fixed z-[60] -translate-y-1/2 rounded-lg cherry-glass px-3 py-1.5 shadow-[0_12px_34px_rgba(0,0,0,0.55)]"
    style="left: {tip.x}px; top: {tip.y}px;"
  >
    <div class="text-[12px] font-medium text-white">{tip.title}</div>
    {#if tip.author}<div class="text-[10px] text-zinc-500">{tip.author}</div>{/if}
  </div>
{/if}
