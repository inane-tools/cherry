<script lang="ts">
  // The queue contents: "Now playing" + the upcoming list, with drag-to-reorder
  // and remove. Shared by the floating queue popup (bar mode) and the inline
  // queue in the full-screen player.
  import {
    currentItem,
    queueItems,
    queueSource,
    upNextQueue,
    reorderQueueTo,
    removeFromQueue,
  } from '$lib/app/services/queue';
  import { playerStore, playQueueItem } from '$lib/app/services/player';
  import { thumbnailSources } from '$lib/core/models';
  import { artwork } from '$lib/ui/actions/artwork';
  import { tick } from 'svelte';
  import { virtualRows, rowIndexes } from '$lib/ui/actions/virtualRows';
  import ArtistsLine from '$lib/ui/components/ArtistsLine.svelte';
  import { openQueueSource } from '$lib/app/services/queueSourceNavigation';

  /** Called after a row is chosen (the popup uses it to close itself). */
  export let onNavigate: () => void = () => {};

  $: items = $queueItems;
  $: upcoming = $upNextQueue;
  const rowHeight = 50;
  let listNode: HTMLDivElement;
  let start = 0;
  let end = 18;
  function onRange(nextStart: number, nextEnd: number) {
    if (start !== nextStart) start = nextStart;
    if (end !== nextEnd) end = nextEnd;
  }

  // Clicking a row plays it *and* drops everything before it (queue.ts).
  function pick(queueId: string) {
    void playQueueItem(queueId);
    onNavigate();
  }

  // ── Drag to reorder ─────────────────────────────────────────────
  let dragId: string | null = null;
  let dropIndex: number | null = null;
  $: dragIndex = dragId ? upcoming.findIndex((item) => item.queueId === dragId) : -1;
  $: visibleRows = rowIndexes(upcoming.length, start, end, dragIndex).map(index => ({ item: upcoming[index], index }));
  // One line per gap: hide it when the target is the dragged row's own gap.
  $: showDropLine = dropIndex !== null && dropIndex !== dragIndex && dropIndex !== dragIndex + 1;

  function onDragStart(event: DragEvent, queueId: string): void {
    dragId = queueId;
    dropIndex = null;
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', queueId);
    }
  }

  function onDragOver(event: DragEvent, index: number): void {
    if (!dragId) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    // Top half → the gap before this row; bottom half → the gap after it. Both
    // "after row i" and "before row i+1" resolve to the same index, so there is
    // a single drop slot per gap.
    dropIndex = event.clientY > rect.top + rect.height / 2 ? index + 1 : index;
  }

  function onDrop(event: DragEvent): void {
    event.preventDefault();
    if (dragId && dropIndex !== null) reorderQueueTo(dragId, dropIndex);
    onDragEnd();
  }

  function onDragEnd(): void {
    dragId = null;
    dropIndex = null;
  }

  // Rows are divs (so the artist names can be buttons); keys only play the row
  // when the row itself has focus.
  async function onRowKey(event: KeyboardEvent, queueId: string, index: number): Promise<void> {
    if (event.target !== event.currentTarget) return;
    const target = ({ ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: upcoming.length - 1 } as Record<string, number>)[event.key];
    if (target !== undefined) {
      event.preventDefault();
      const next = Math.max(0, Math.min(upcoming.length - 1, target));
      onRange(Math.max(0, next - 6), Math.min(upcoming.length, next + 14));
      await tick();
      listNode.querySelector<HTMLElement>(`[data-queue-index="${next}"]`)?.focus();
      return;
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      pick(queueId);
    }
  }

  function remove(event: MouseEvent, queueId: string): void {
    event.stopPropagation();
    removeFromQueue(queueId);
  }
</script>

<!-- Plain sections with bold headings ("Now playing", "Next from: …"), no
     boxes or chips: 40px art, the playing title in the accent colour, rows
     that only light up on hover. Dragging a row reorders it. -->
{#if items.length === 0}
  <p class="px-2 py-6 text-center text-[12px] text-zinc-500">
    Queue is empty. Play something and it will show up here.
  </p>
{:else}
  {#if $currentItem}
    {@const coverSources = thumbnailSources($currentItem.track.thumbnails, 96)}
    <h3 class="mb-1 px-2 text-[14px] font-bold leading-5 text-white">Now playing</h3>
    <div class="mb-4 flex h-12 items-center gap-3 rounded-md px-2" data-queue-now>
      {#if coverSources.length}
        <img use:artwork={{ urls: coverSources }} alt="" class="h-10 w-10 shrink-0 rounded object-cover" />
      {:else}
        <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded bg-white/5 text-zinc-600">
          <i class="ph-duotone ph-music-notes text-lg"></i>
        </span>
      {/if}
      <span class="min-w-0 flex-1">
        <span class="block truncate text-[13px] font-medium leading-[18px] text-[var(--color-accent2)]">{$currentItem.track.title}</span>
        <ArtistsLine artists={$currentItem.track.artists} textClass="block truncate text-[12px] leading-4 text-zinc-400" />
      </span>
      {#if $playerStore.status === 'playing'}
        <i class="ph-fill ph-speaker-high shrink-0 text-[var(--color-accent2)]" aria-hidden="true"></i>
      {/if}
    </div>
  {/if}

  {#if upcoming.length > 0}
    {#if $queueSource}
      {@const source = $queueSource}
      <h3 class="mb-1 flex min-w-0 px-2 text-[14px] font-bold leading-5 text-white">
        <span class="shrink-0">Next from:&nbsp;</span>
        <button class="min-w-0 truncate text-left hover:underline" title={`Open ${source.title}`}
          aria-label={`Open ${source.title}`} onclick={() => { openQueueSource(source); onNavigate(); }}>{source.title}</button>
      </h3>
    {:else}
      <h3 class="mb-1 px-2 text-[14px] font-bold leading-5 text-white">Next up</h3>
    {/if}
    <div bind:this={listNode} data-queue-list class="relative" style:height={`${upcoming.length * rowHeight - 2}px`}
      use:virtualRows={{ count: upcoming.length, rowHeight, onRange }}>
      {#each visibleRows as entry (entry.item.queueId)}
        {@const qi = entry.item}
        {@const coverSources = thumbnailSources(qi.track.thumbnails, 96)}
        {@const i = entry.index}
        <div
          data-queue-row={qi.queueId}
          data-queue-index={i}
          style:top={`${i * rowHeight}px`}
          class="group absolute inset-x-0 flex h-12 cursor-pointer items-center gap-3 rounded-md px-2 text-left transition-colors hover:bg-white/[0.07] {dragId === qi.queueId ? 'opacity-40' : ''}"
          role="button"
          tabindex={0}
          draggable="true"
          ondragstart={(event) => onDragStart(event, qi.queueId)}
          ondragover={(event) => onDragOver(event, i)}
          ondrop={onDrop}
          ondragend={onDragEnd}
          onkeydown={(event) => onRowKey(event, qi.queueId, i)}
          onclick={() => pick(qi.queueId)}
        >
          {#if showDropLine && dropIndex === i}
            <span class="pointer-events-none absolute inset-x-2 -top-1 h-0.5 rounded-full bg-[var(--color-accent)]"></span>
          {/if}
          {#if showDropLine && dropIndex === upcoming.length && i === upcoming.length - 1}
            <span class="pointer-events-none absolute inset-x-2 -bottom-1 h-0.5 rounded-full bg-[var(--color-accent)]"></span>
          {/if}
          {#if coverSources.length}
            <img use:artwork={{ urls: coverSources }} alt="" draggable="false" class="h-10 w-10 shrink-0 rounded object-cover" loading="lazy" />
          {:else}
            <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded bg-white/5 text-zinc-600">
              <i class="ph-duotone ph-music-notes text-lg"></i>
            </span>
          {/if}
          <span class="min-w-0 flex-1">
            <span class="block truncate text-[13px] font-medium leading-[18px] text-zinc-100">{qi.track.title}</span>
            <ArtistsLine artists={qi.track.artists} textClass="block truncate text-[12px] leading-4 text-zinc-400" />
          </span>
          <button
            class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-base text-zinc-400 opacity-0 transition-opacity hover:bg-white/10 hover:text-white group-hover:opacity-100 group-focus-within:opacity-100"
            title="Remove from queue"
            aria-label="Remove from queue"
            onclick={(event) => remove(event, qi.queueId)}
          >
            <i class="ph ph-x"></i>
          </button>
        </div>
      {/each}
    </div>
  {:else}
    <p class="px-2 py-3 text-center text-[11px] text-zinc-600">End of queue.</p>
  {/if}
{/if}
