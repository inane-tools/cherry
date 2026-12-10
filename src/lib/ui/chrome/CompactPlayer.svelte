<script lang="ts">
  // The floating compact player bar (the collapsed state of PlayerBar).
  import { openContextMenu } from '$lib/app/services/contextMenu';
  import { trackMenu } from '$lib/app/services/menus';
  import { playerStore, toggle, next, prev, seekTo, toggleShuffle, playbackBuffering } from '$lib/app/services/player';
  import { openPlaylistPicker } from '$lib/app/services/playlistPicker';
  import { shuffleMode } from '$lib/app/services/queue';
  import { trackDisplayArtists, type thumbnailSources } from '$lib/core/models';
  import { formatPlaybackTime as fmt } from '$lib/core/playbackTime';
  import { playerExpanded, compactPlayerHeight, closeSidebarDrawer, COMPACT_PLAYER_INSET } from '$lib/app/services/layout';
  import { queueSidebarVisible } from '$lib/app/services/queueSidebar';
  import { settingsStore } from '$lib/app/services/settings';
  import { lyricsStore } from '$lib/app/services/lyrics';
  import { pageStore } from '$lib/app/services/navigation';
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
  $: showQueueButton = !$queueSidebarVisible && $settingsStore.playerShowQueue;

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

  // Optional "More options": the same track menu as right-clicking the song,
  // opened under the button.
  function openMore(event: MouseEvent) {
    if (!st.track) return;
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    openContextMenu(new MouseEvent('contextmenu', { clientX: rect.left, clientY: rect.top }), trackMenu(st.track));
  }

  function expand() {
    closeSidebarDrawer();
    upNextOpen = false;
    playerExpanded.set(true);
  }

  function compactFly(node: Element) {
    return fly(node, { y: node.getBoundingClientRect().height + COMPACT_PLAYER_INSET + 8, opacity: 1, duration: 280 });
  }
  $: lyricsHiddenOnPage = $pageStore.view === 'settings' || $pageStore.view === 'about';
</script>

<!-- Flush and full width along the window bottom, like the title bar along
     the top: square, with a hairline on its top edge (app.css). The inline
     sidebar and the pinned queue end above it (--cherry-player-height). -->
<footer
  transition:compactFly
  use:measureCompactPlayer
  data-design={$settingsStore.playerBarRedesign ? 'redesign' : 'current'}
  class="compact-player-shell cherry-playerbar pointer-events-auto absolute inset-x-0 z-30"
  style:bottom={`${COMPACT_PLAYER_INSET}px`}
>
  <!-- With the pinned queue the lyrics live in its Lyrics tab instead. They
       also stay out of Settings and About, where they would cover the page's
       own content (the About footer sits right behind the player). -->
  {#if !$queueSidebarVisible && !lyricsHiddenOnPage && $settingsStore.lyricsEnabled && st.track && $lyricsStore.status === 'ready' && $lyricsStore.data && ($lyricsStore.data.synced || untimedPromptVisible)}
    <div transition:fly={{ y: 8, duration: 180 }} class="absolute bottom-full left-1/2 mb-2 w-max max-w-[min(36rem,calc(100%-1rem))] -translate-x-1/2 overflow-hidden rounded-xl cherry-glass shadow-lg"><LyricsView /></div>
  {/if}
  <div class="compact-player-content">
    <div
      class="compact-player-info relative flex min-w-0 items-center gap-3 rounded-xl px-2"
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
      <!-- The cover also opens the big player (a shortcut: the labelled
           button is after the time, where it is easier to spot). -->
      <button
        class="relative z-20 h-9 w-9 shrink-0 overflow-hidden rounded-lg bg-white/5"
        tabindex="-1" aria-hidden="true" data-cover-expand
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
      <span class="pointer-events-none relative z-20 shrink-0 text-[10px] leading-none tabular-nums text-zinc-400">
        {#if st.isLive}LIVE{:else}{fmt(st.positionSeconds)} / {fmt(st.durationSeconds)}{/if}
      </span>
      <button
        class="relative z-20 -ml-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-lg text-zinc-300 transition-colors hover:bg-white/10 hover:text-white"
        title="Expand player" aria-label="Expand player" data-expand-player
        onclick={expand}
      ><i class="ph ph-caret-up" aria-hidden="true"></i></button>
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
        {#if $settingsStore.playerShowNext}
          <button
            class="flex h-9 w-9 items-center justify-center rounded-full text-lg text-zinc-200 hover:text-white"
            onclick={() => next()}
            title="Next"
            aria-label="Next"
          >
            <i class="ph-fill ph-skip-forward"></i>
          </button>
        {/if}
        {#if $settingsStore.playerShowRepeat}<RepeatButton size="lg" />{/if}
      </div>
    </div>

    <div class="compact-player-extras compact-player-buttons flex items-center justify-end">
      {#if $settingsStore.playerShowAddToPlaylist}
        <button class="flex h-9 w-9 items-center justify-center rounded-full text-xl text-zinc-400 hover:text-white disabled:cursor-default disabled:opacity-40"
          disabled={!st.track} title="Add to playlist" aria-label="Add to playlist" onclick={() => st.track && openPlaylistPicker([st.track])}>
          <i class="ph ph-plus-circle"></i>
        </button>
      {/if}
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

      {#if $settingsStore.playerShowVolume}<VolumeControl placement="right" />{/if}
      {#if $settingsStore.playerShowMore}
        <button class="flex h-9 w-9 items-center justify-center rounded-full text-xl text-zinc-400 hover:text-white disabled:cursor-default disabled:opacity-40"
          disabled={!st.track} title="More options" aria-label="More options" aria-haspopup="menu" onclick={openMore}>
          <i class="ph ph-dots-three"></i>
        </button>
      {/if}
    </div>
    {#if st.error}
      <p class="compact-player-error truncate text-center text-[10px] text-red-400" title={st.error}>{st.error}</p>
    {/if}
  </div>
</footer>

<style>
  /* Secondary text and idle icons one step brighter than elsewhere (darker in
     the light theme, whose zinc scale is inverted): the bar sits on the
     accent-tinted glass and the progress fill, where zinc-400 artist and time
     text and the zinc-600 album name read too faint. Scoped to the bar, so
     the repeat, sleep timer and volume buttons inside it follow. */
  .compact-player-shell :global(.text-zinc-400), .compact-player-shell :global(.text-zinc-500) { color: var(--color-zinc-300); }
  .compact-player-shell :global(.text-zinc-600) { color: var(--color-zinc-400); }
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
  /* The seek track's unplayed part: the bar's own colour (--chrome-behind),
     a little lighter, with an inner top shadow so it reads as a groove
     pressed into the bar. Lightening greys the colour out, so a slight accent
     tint goes back in, like the bar's; none without gradients (app.css). */
  .compact-player-info {
    grid-area: info; height: 52px;
    background: color-mix(in srgb, var(--color-accent) var(--seek-track-tint, 8%), color-mix(in srgb, var(--chrome-behind, var(--color-surface)) 93%, var(--color-white) 7%));
    box-shadow: inset 0 1px 3px color-mix(in srgb, var(--color-black) 35%, transparent), inset 0 0 0 1px color-mix(in srgb, var(--color-white) 6%, transparent);
  }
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
