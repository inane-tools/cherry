<script lang="ts">
  // The floating compact player bar (the collapsed state of PlayerBar).
  import { openContextMenu } from '$lib/app/services/contextMenu';
  import { trackMenu } from '$lib/app/services/menus';
  import { playerStore, toggle, next, prev, seekTo, toggleShuffle, videoMode, playbackBuffering } from '$lib/app/services/player';
  import { shuffleMode } from '$lib/app/services/queue';
  import { trackDisplayArtists, type thumbnailSources } from '$lib/core/models';
  import { formatPlaybackTime as fmt } from '$lib/core/playbackTime';
  import { playerExpanded, compactPlayerHeight, closeSidebarDrawer, COMPACT_PLAYER_INSET } from '$lib/app/services/layout';
  import { queueSidebarVisible } from '$lib/app/services/queueSidebar';
  import { settingsStore } from '$lib/app/services/settings';
  import { lyricsStore } from '$lib/app/services/lyrics';
  import { fly } from '$lib/ui/transitions';
  import { artwork } from '$lib/ui/actions/artwork';
  import ArtistsLine from '$lib/ui/components/ArtistsLine.svelte';
  import RepeatButton from '$lib/ui/components/RepeatButton.svelte';
  import LyricsView from '$lib/ui/components/LyricsView.svelte';
  import PlaybackExtras from '$lib/ui/components/PlaybackExtras.svelte';
  import PlaybackIcon from '$lib/ui/components/PlaybackIcon.svelte';
  import SleepTimerButton from '$lib/ui/components/SleepTimerButton.svelte';
  import VolumeControl from './VolumeControl.svelte';

  /** Current cover; PlayerBar memoises it per track so position ticks don't rebuild it. */
  export let cover = '';
  export let coverSources: ReturnType<typeof thumbnailSources> = [];
  /** PlayerBar owns the untimed-lyrics prompt so it survives expand/collapse. */
  export let untimedPromptVisible = false;
  /** The Up Next popover, shared with PlayerBar (which renders the panel). */
  export let upNextOpen = false;

  $: st = $playerStore;
  $: pct = st.durationSeconds > 0 ? (st.positionSeconds / st.durationSeconds) * 100 : 0;
  $: showQueueButton = !$queueSidebarVisible && ($settingsStore.playerShowQueue || $settingsStore.queueSidebar);

  function measureCompactPlayer(node: HTMLElement) {
    const measure = () => { compactPlayerHeight.set(node.offsetHeight); };
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    measure();
    return { destroy() { observer.disconnect(); } };
  }

  function onSeek(e: Event) {
    seekTo(Number((e.target as HTMLInputElement).value));
  }

  // Right-click the currently playing track for the same menu as track rows.
  function onTrackContext(event: MouseEvent) {
    if (!st.track) return;
    openContextMenu(event, trackMenu(st.track));
  }

  function expand() {
    closeSidebarDrawer();
    upNextOpen = false;
    playerExpanded.set(true);
  }

  function compactFly(node: Element) {
    return fly(node, { y: node.getBoundingClientRect().height + COMPACT_PLAYER_INSET + 8, opacity: 1, duration: 280 });
  }
</script>

<!-- Fade behind the floating bar so content trails off at the bottom. Uses
     the (tinted) surface colour rather than pure black, and stays subtle. -->
<div
  class="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-28 bg-gradient-to-t from-[var(--color-surface)] via-[var(--color-surface)]/60 to-transparent"
></div>

<footer
  transition:compactFly
  use:measureCompactPlayer
  class="compact-player-shell cherry-playerbar pointer-events-auto absolute inset-x-2 z-30 rounded-2xl"
  style:bottom={`${COMPACT_PLAYER_INSET}px`}
>
  {#if !$videoMode && $settingsStore.lyricsEnabled && st.track && $lyricsStore.status === 'ready' && $lyricsStore.data && ($lyricsStore.data.synced || untimedPromptVisible)}
    <div transition:fly={{ y: 8, duration: 180 }} class="absolute bottom-full left-1/2 mb-2 w-max max-w-[min(36rem,calc(100%-1rem))] -translate-x-1/2 overflow-hidden rounded-xl cherry-glass shadow-lg"><LyricsView /></div>
  {/if}
  <div class="compact-player-content">
    <div
      class="compact-player-info relative flex min-w-0 items-center gap-3 rounded-xl px-2"
      style:background={$settingsStore.tintedBackground ? 'color-mix(in srgb, var(--color-surface) 92%, var(--color-white) 8%)' : undefined}
    >
      <div class="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]" aria-hidden="true">
        <div class="player-accent-gradient absolute inset-0 origin-left opacity-20" style:transform={`scaleX(${pct / 100})`}></div>
      </div>
      <input
        type="range" min="0" max={Math.max(1, st.durationSeconds, st.positionSeconds)} step="0.5"
        value={st.positionSeconds} disabled={st.isLive} oninput={onSeek} oncontextmenu={onTrackContext}
        class="compact-info-seek absolute inset-0 z-10 m-0 h-full w-full cursor-ew-resize opacity-0 disabled:cursor-default"
        title={`Full length ${st.isLive ? 'LIVE' : fmt(st.durationSeconds)}`} aria-label="Seek"
      />
      <button
        class="group relative z-20 h-9 w-9 shrink-0 overflow-hidden rounded-lg bg-white/5"
        title="Expand player"
        aria-label="Expand player"
        onclick={expand}
        oncontextmenu={onTrackContext}
      >
        {#if cover}
          <img use:artwork={{ urls: coverSources }} alt="" class="h-full w-full object-cover" />
        {:else}
          <div class="flex h-full w-full items-center justify-center text-zinc-600">
            <i class="ph-duotone ph-music-notes text-2xl"></i>
          </div>
        {/if}
        <span
          class="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/50 opacity-0 transition-opacity group-hover:opacity-100"
        >
          <i class="ph ph-caret-up text-2xl text-white"></i>
        </span>
      </button>
      <div class="pointer-events-none relative z-20 min-w-0 flex-1 text-left" oncontextmenu={onTrackContext} role="presentation">
        {#if st.track}
          <div class="min-w-0">
            <div class="truncate text-[13px] font-semibold leading-tight text-zinc-100" title={st.track.title}>
              {st.track.title}
            </div>
            <div class="mt-0.5 truncate text-[11px] leading-tight text-zinc-400" title={trackDisplayArtists(st.track)}>
              <ArtistsLine artists={st.track.artists} textClass="pointer-events-auto" />{#if st.track.album?.name}<span class="text-zinc-600">{' · '}{st.track.album.name}</span>{/if}
            </div>
          </div>
        {/if}
      </div>
      <span class="pointer-events-none relative z-20 shrink-0 pr-2 text-[10px] leading-none tabular-nums text-zinc-400">
        {#if st.isLive}LIVE{:else}{fmt(st.positionSeconds)} / {fmt(st.durationSeconds)}{/if}
      </span>
    </div>

    <div class="compact-player-transport">
      <div class="compact-player-controls compact-player-buttons flex items-center justify-start">
        {#if $settingsStore.playerShowShuffle}
          <button
            class="flex h-9 w-9 items-center justify-center rounded-full text-xl {$shuffleMode ? 'text-[var(--color-accent2)]' : 'text-zinc-400 hover:text-white'}"
            onclick={toggleShuffle}
            title="Shuffle"
            aria-label="Shuffle"
            aria-pressed={$shuffleMode}
          >
            <i class="{$shuffleMode ? 'ph-fill' : 'ph'} ph-shuffle"></i>
          </button>
        {/if}
        {#if $settingsStore.playerShowPrev}
          <button
            class="flex h-9 w-9 items-center justify-center rounded-full text-lg text-zinc-200 hover:text-white"
            onclick={prev}
            title="Previous"
            aria-label="Previous"
          >
            <i class="ph-fill ph-skip-back"></i>
          </button>
        {/if}
        <button
          class="player-accent-gradient cherry-btn-scrim flex h-9 w-9 items-center justify-center rounded-full bg-[var(--color-accent)] text-xl text-white"
          onclick={toggle}
          title={st.status === 'playing' ? 'Pause' : 'Play'}
          aria-label={st.status === 'loading' ? 'Cancel loading' : st.status === 'playing' ? 'Pause' : 'Play'}
          aria-busy={st.status === 'loading' || $playbackBuffering}
        >
          <PlaybackIcon loading={st.status === 'loading' || $playbackBuffering} playing={st.status === 'playing'} />
        </button>
        <button
          class="flex h-9 w-9 items-center justify-center rounded-full text-lg text-zinc-200 hover:text-white"
          onclick={() => next()}
          title="Next"
          aria-label="Next"
        >
          <i class="ph-fill ph-skip-forward"></i>
        </button>
        {#if $settingsStore.playerShowRepeat}<RepeatButton size="lg" />{/if}
      </div>
    </div>

    <div class="compact-player-extras compact-player-buttons flex items-center justify-end">
      {#if $settingsStore.playerShowSleepTimer}<SleepTimerButton size="lg" compact />{/if}
      <PlaybackExtras />
      {#if showQueueButton}
        <button
          data-upnext-toggle
          class="flex h-9 w-9 items-center justify-center rounded-full text-xl {upNextOpen ? 'text-[var(--color-accent2)]' : 'text-zinc-400 hover:text-white'}"
          title="Queue"
          aria-label="Queue"
          aria-pressed={upNextOpen}
          onclick={() => (upNextOpen = !upNextOpen)}
        >
          <i class="ph ph-queue"></i>
        </button>
      {/if}

      <VolumeControl placement="right" />
    </div>
    {#if st.error}
      <p class="compact-player-error truncate text-center text-[10px] text-red-400" title={st.error}>{st.error}</p>
    {/if}
  </div>
</footer>

<style>
  .compact-player-shell { container-type: inline-size; --compact-player-button-gap: 4px; }
  .compact-player-buttons { gap: var(--compact-player-button-gap); }
  .compact-player-content {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    grid-template-areas: 'info info' 'transport extras';
    align-items: center;
    gap: 12px;
    padding: 10px 16px;
  }
  /* A darker inset than the glass bar around it, so the scrubber track stands out. */
  .compact-player-info { grid-area: info; height: 52px; background: color-mix(in srgb, var(--color-surface) 62%, transparent); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--color-white) 6%, transparent); }
  .player-accent-gradient { background-image: linear-gradient(180deg, var(--color-accent), var(--color-accent2)); }
  .compact-player-info:has(.compact-info-seek:focus-visible) { outline: 2px solid var(--color-accent); outline-offset: 2px; }
  .compact-info-seek { appearance: none; -webkit-appearance: none; background: transparent; }
  .compact-info-seek::-webkit-slider-runnable-track { height: 100%; }
  .compact-info-seek::-webkit-slider-thumb { appearance: none; -webkit-appearance: none; width: 0; height: 100%; }
  .compact-player-transport { display: contents; }
  .compact-player-controls { grid-area: transport; justify-self: start; }
  .compact-player-extras {
    grid-area: extras;
    align-self: center;
    justify-self: end;
    min-height: 36px;
    /* Match the visible volume glyph to the artwork edge, while retaining
       the full 36px target and the same gaps between adjacent buttons. */
    margin-inline-end: -8px;
  }
  .compact-player-error { grid-column: 1 / -1; }
  @container (min-width: 720px) {
    .compact-player-content {
      grid-template-columns: auto minmax(0, 1fr) auto;
      grid-template-areas: 'transport info extras';
      grid-template-rows: 52px;
    }
  }
</style>
