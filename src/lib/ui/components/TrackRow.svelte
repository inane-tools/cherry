<script lang="ts">
  import type { QueueSource, Track } from '$lib/core/models';
  import { thumbnailSources } from '$lib/core/models';
  import { artwork } from '$lib/ui/actions/artwork';
  import { playerStore } from '$lib/app/services/player';
  import { openContextMenu } from '$lib/app/services/contextMenu';
  import { trackMenu } from '$lib/app/services/menus';
  import ArtistsLine from './ArtistsLine.svelte';
  import TrackPopularity from './TrackPopularity.svelte';

  export let track: Track;
  export let index: number;
  export let onPlay: (t: Track, i: number) => void;
  /** The list this row belongs to, so "Play" starts the whole list here. */
  export let list: Track[] | undefined = undefined;
  /** Set on a playlist page so the menu can offer "Remove from this playlist". */
  export let playlist: import('$lib/core/models').Playlist | undefined = undefined;
  /** A collection can identify the playing occurrence when videos repeat. */
  export let current: boolean | undefined = undefined;
  export let showPopularity = false;
  export let maxPlayCount = 0;
  export let minPlayCount = 0;
  export let source: QueueSource | null = null;

  $: isCurrent = !!$playerStore.track && (current ?? ($playerStore.track.videoId === track.videoId));
  $: playing = isCurrent && $playerStore.status === 'playing';
  $: coverSources = thumbnailSources(track.thumbnails, 96);

  function fmt(s?: number): string {
    if (s == null || !Number.isFinite(s)) return '';
    return `${Math.floor(s / 60)}:${Math.floor(s % 60).toString().padStart(2, '0')}`;
  }

  function onContext(event: MouseEvent): void {
    openContextMenu(event, source ? trackMenu(track, list, index, playlist, source) : trackMenu(track, list, index, playlist));
  }

  // The row is a div (not a button) so the artist names inside it can be their
  // own buttons. Keys only play the row when the row itself has focus.
  function onRowKey(event: KeyboardEvent): void {
    if (event.target !== event.currentTarget) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onPlay(track, index);
    }
  }
</script>

<!-- Columns line up with the list header on playlist and album pages: index
     (w-6), cover (w-10), title, popularity (w-16), duration (w-12). -->
<div
  class="group flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-1.5 text-left transition-colors {isCurrent
    ? 'bg-[var(--color-accent)]/10 hover:bg-[var(--color-accent)]/15'
    : 'hover:bg-[var(--chrome-control-background)]'}"
  role="button"
  tabindex={0}
  onkeydown={onRowKey}
  onclick={() => onPlay(track, index)}
  oncontextmenu={onContext}
>
  {#if playing}
    <span class="flex w-6 items-center justify-center text-[var(--color-accent2)] group-hover:hidden" data-now-playing>
      <i class="ph-fill ph-speaker-high text-[15px] leading-none" aria-hidden="true"></i><span class="sr-only">Playing</span>
    </span>
  {:else}
    <span class="w-6 text-center text-[12px] tabular-nums {isCurrent ? 'text-[var(--color-accent2)]' : 'text-zinc-500'} group-hover:hidden">{index + 1}</span>
  {/if}
  <span class="hidden w-6 items-center justify-center group-hover:flex">
    <i class={playing ? 'ph-fill ph-pause text-[var(--color-accent2)]' : 'ph-fill ph-play text-zinc-200'}></i>
  </span>
  {#if coverSources.length}
    <img use:artwork={{ urls: coverSources }} alt="" class="h-10 w-10 shrink-0 rounded-lg object-cover" loading="lazy" decoding="async" />
  {:else}
    <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--color-art)] text-zinc-600">
      <i class="ph-duotone ph-music-notes text-lg"></i>
    </div>
  {/if}
  <span class="min-w-0 flex-1">
    <span class="block truncate text-[13px] font-medium {isCurrent ? 'text-[var(--color-accent2)]' : 'text-zinc-100'}">{track.title}</span>
    <ArtistsLine artists={track.artists} textClass="mt-0.5 block truncate text-[12px] text-zinc-500" />
  </span>
  {#if showPopularity}<TrackPopularity count={track.playCount} countText={track.playCountText} maximum={maxPlayCount} minimum={minPlayCount} />{/if}
  <span class="w-12 shrink-0 text-right text-[12px] tabular-nums text-zinc-500">{fmt(track.durationSeconds)}</span>
</div>
