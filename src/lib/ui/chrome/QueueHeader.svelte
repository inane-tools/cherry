<script lang="ts">
  import { clearQueue, queueItems, upNextQueue } from '$lib/app/services/queue';
  const iconButton = 'flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-lg text-zinc-400 transition-colors hover:bg-white/[0.08] hover:text-white';

  export let onClose: (() => void) | undefined = undefined;
  /** Pinned queue only: the current tab and a way to switch. Without it the
   *  header shows just the "Queue" title. */
  export let tab: 'queue' | 'lyrics' | 'song' = 'queue';
  export let onTab: ((tab: 'queue' | 'lyrics' | 'song') => void) | undefined = undefined;
  /** Lyrics drops out in video mode (QueueSidebar). */
  export let lyricsTab = true;
  /** The popup leads with Queue (what its button opens); the sidebar goes
   *  Song, Lyrics, Queue, from the playing song outwards. */
  export let queueFirst = false;
  $: SIDEBAR_TABS = [
    { value: 'song', label: 'Song' },
    ...(lyricsTab ? [{ value: 'lyrics', label: 'Lyrics' }] : []),
    { value: 'queue', label: 'Queue' },
  ] as { value: 'queue' | 'lyrics' | 'song'; label: string }[];
  $: TABS = queueFirst ? [...SIDEBAR_TABS].reverse() : SIDEBAR_TABS;
</script>

<!-- Compact: the title as a tab with an accent underline, then quiet icon
     buttons. The title bar's queue button shows and hides the sidebar. -->
<header data-queue-header class="flex h-12 shrink-0 items-center gap-1 px-3">
  {#if onTab}
    <h2 class="sr-only">Queue</h2>
    <div class="flex min-w-0 flex-1 gap-3 self-stretch" role="tablist" aria-label="Queue panel">
      {#each TABS as item (item.value)}
        {@const selected = tab === item.value}
        <button role="tab" aria-selected={selected} data-queue-tab={item.value}
          class="relative flex items-center px-1 text-[15px] font-bold leading-none transition-colors {selected ? 'text-white' : 'text-zinc-400 hover:text-white'}"
          title={item.value === 'queue' ? `${$upNextQueue.length} queued` : undefined}
          onclick={() => onTab?.(item.value)}>
          {item.label}
          {#if selected}<span class="absolute inset-x-1 bottom-1.5 h-0.5 rounded-full bg-[var(--color-accent)]" aria-hidden="true"></span>{/if}
        </button>
      {/each}
    </div>
  {:else}
    <h2 class="flex min-w-0 flex-1 self-stretch">
      <span class="relative flex items-center truncate px-1 text-[15px] font-bold leading-none text-white" title={`${$upNextQueue.length} queued`}>
        Queue
        <span class="absolute inset-x-1 bottom-1.5 h-0.5 rounded-full bg-[var(--color-accent)]" aria-hidden="true"></span>
      </span>
    </h2>
  {/if}
  {#if $queueItems.length > 0 && tab === 'queue'}
    <button class={iconButton} aria-label="Clear queue" title="Clear queue" onclick={clearQueue}>
      <i class="ph ph-trash"></i>
    </button>
  {/if}
  {#if onClose}
    <button class={iconButton} aria-label="Close queue" title="Close queue" onclick={onClose}>
      <i class="ph ph-x"></i>
    </button>
  {/if}
</header>
