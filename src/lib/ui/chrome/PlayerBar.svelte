<script lang="ts">
  import { onDestroy, onMount, tick } from 'svelte';
  import { coordinateArtworkPresentation } from '$lib/app/services/theme';
  import { artwork } from '$lib/ui/actions/artwork';
  import { preloadArtwork } from '$lib/ui/actions/preloadArtwork';
  import { playerStore, toggle, next, prev, seekTo, toggleShuffle } from '$lib/app/services/player';
  import { currentItem, shuffleMode, upNext } from '$lib/app/services/queue';
  import { bestThumbnail, hiResThumbnail, thumbnailSources, expandedArtworkSources, trackDisplayArtists, type Track } from '$lib/core/models';
  import { openContextMenu } from '$lib/app/services/contextMenu';
  import { trackMenu } from '$lib/app/services/menus';
  import { playerExpanded, expandedPlayerPanel } from '$lib/app/services/layout';
  import { searchOpen, settingsOpen } from '$lib/app/services/overlays';
  import { queueSidebarVisible } from '$lib/app/services/queueSidebar';
  import { settingsStore } from '$lib/app/services/settings';
  import { fly, fade } from '$lib/ui/transitions';
  import ArtistsLine from '$lib/ui/components/ArtistsLine.svelte';
  import { overlayScrollbar } from '$lib/ui/actions/overlayScrollbar';
  import { frameOpacity } from '$lib/ui/actions/frameOpacity';
  import { videoControls } from '$lib/ui/actions/videoControls';
  import UpNextPanel from './UpNextPanel.svelte';
  import QueueList from './QueueList.svelte';
  import QueueHeader from './QueueHeader.svelte';
  import RepeatButton from '$lib/ui/components/RepeatButton.svelte';
  import { lyricsStore } from '$lib/app/services/lyrics';
  import { createLyricsPrompt } from '$lib/app/services/lyricsPrompt';
  import LyricsView from '$lib/ui/components/LyricsView.svelte';
  import VideoControls from '$lib/ui/components/VideoControls.svelte';
  import { videoMode, videoSurface, videoReady, playbackBuffering } from '$lib/app/services/player';
  import PlaybackIcon from '$lib/ui/components/PlaybackIcon.svelte';
  import SleepTimerButton from '$lib/ui/components/SleepTimerButton.svelte';

  import { compactPlayerHeight, COMPACT_PLAYER_INSET } from '$lib/app/services/layout';
  import { formatPlaybackTime as fmt } from '$lib/core/playbackTime';
  import CompactPlayer from './CompactPlayer.svelte';
  import VolumeControl from './VolumeControl.svelte';

  let upNextOpen = false;
  const lyricsPrompt = createLyricsPrompt();
  const untimedPromptVisible = lyricsPrompt.visible;
  $: lyricsPrompt.update($currentItem?.queueId ?? st.track?.videoId ?? '',
    !$playerExpanded && !$videoMode && $settingsStore.lyricsEnabled
    && $lyricsStore.status === 'ready' && !!$lyricsStore.data && !$lyricsStore.data.synced);
  onDestroy(() => lyricsPrompt.destroy());
  let presentationHost: HTMLDivElement;
  let playerFullscreen = false;
  let fullscreenError = '';
  async function togglePlayerFullscreen() {
    fullscreenError = '';
    try {
      if (document.fullscreenElement === presentationHost) await document.exitFullscreen();
      else await presentationHost.requestFullscreen();
    } catch { fullscreenError = 'Could not change fullscreen. Try again.'; }
  }
  function exitPlayerFullscreen() {
    if (document.fullscreenElement === presentationHost) void document.exitFullscreen().catch(() => {});
  }
  onMount(() => {
    const changed = () => { playerFullscreen = document.fullscreenElement === presentationHost; };
    document.addEventListener('fullscreenchange', changed);
    return () => { document.removeEventListener('fullscreenchange', changed); exitPlayerFullscreen(); };
  });
  $: if (playerFullscreen && (!$playerExpanded || $searchOpen || $settingsOpen)) exitPlayerFullscreen();
  $: if ($queueSidebarVisible) upNextOpen = false;
  $: if ($queueSidebarVisible && $expandedPlayerPanel === 'queue') expandedPlayerPanel.set('art');
  $: if ($videoMode && $expandedPlayerPanel === 'lyrics') expandedPlayerPanel.set('art');

  $: st = $playerStore;
  $: pct = st.durationSeconds > 0 ? (st.positionSeconds / st.durationSeconds) * 100 : 0;
  // Position/volume ticks reuse the same metadata. Do not rebuild thumbnail
  // candidates or preload requests unless the actual track object changes.
  let artworkTrack: Track | null = null;
  $: if (artworkTrack !== st.track) artworkTrack = st.track;
  $: cover = artworkTrack ? bestThumbnail(artworkTrack.thumbnails, 512) : '';
  // A larger source for the full-screen background (falls back to `cover`).
  $: bgCover = cover ? hiResThumbnail(cover, 1080) : '';
  // The square art is shown large enough that the mid-res cover looks soft, so
  // upscale to a hi-res source, with the supplied sizes as fallbacks.
  $: squareCover = cover ? hiResThumbnail(cover, 720) : '';
  $: coverSources = thumbnailSources(artworkTrack?.thumbnails ?? [], 512);
  let preloadKey = '';
  let clearPreload = () => {};
  $: {
    const groups = [1080, 720].map(size => expandedArtworkSources(artworkTrack?.thumbnails ?? [], size));
    const key = JSON.stringify(groups);
    if (key !== preloadKey) {
      preloadKey = key;
      clearPreload();
      const requestedBackground = bgCover;
      const requestedSquare = squareCover;
      clearPreload = preloadArtwork(groups, (urls, image) => {
        if (urls[0] === requestedBackground) onPendingLoad(image, requestedBackground);
        if (urls[0] === requestedSquare) onSquareLoad(image, requestedSquare);
      });
    }
  }
  onDestroy(() => clearPreload());
  // First track in the play order after the current one (for the "Next up" chip).
  $: nextItem = $upNext[0] ?? null;
  $: nextArt = nextItem ? bestThumbnail(nextItem.track.thumbnails, 96) : '';
  let videoFrame: HTMLDivElement;
  // Keep the persistent video on exactly the same animation clock as the card.
  function playerFly(node: Element, options: { y: number; duration: number }) {
    const config = fly(node, options);
    return { ...config, tick(t: number, u: number) {
      config.tick?.(t, u);
      if (videoFrame) {
        videoFrame.style.transform = `translateY(${options.y * u}px)`;
        videoFrame.style.opacity = String(t);
      }
    } };
  }

  // ── Background-art crossfade ────────────────────────────────────────────
  // Two layers: `baseArt` is the last cover that actually loaded and stays on
  // screen; `pendingArt` fades in on top once it loads. Keeping the previous
  // cover underneath is what stops the dark card flashing between tracks — and
  // on first open, where the cached mid-res cover shows immediately.
  let baseArt = '';
  let pendingArt = '';
  let pendingLoaded = false;
  let artTrackId: string | null | undefined = undefined;
  // Promotes the pending cover to the base only *after* its crossfade finishes;
  // promoting on load swapped the base instantly and defeated the fade (the
  // "pops in" symptom).
  let promoteTimer: ReturnType<typeof setTimeout> | null = null;
  // Square art fades in when it has decoded, not on mount (otherwise a slow
  // image pops in after the transition has already run). Reset per URL, so two
  // tracks that share the same cover don't blink.
  let squareLoaded = false;
  let squareArtUrl = '';
  let squareBaseArt = '';
  let squarePromoteTimer: ReturnType<typeof setTimeout> | null = null;
  let backgroundDecoded = false;
  let squareDecoded = false;
  let decodedBackground = '';
  let decodedSquare = '';
  let releaseTheme: (() => void) | null = null;
  let presentationFallback: ReturnType<typeof setTimeout> | null = null;
  let presentationStarted = false;
  let preparedThemeUrl = '';
  function beginPresentation(force = false) {
    if (presentationStarted) { releaseTheme?.(); releaseTheme = null; return; }
    const expandedAudio = $playerExpanded && !$videoMode;
    const artVisible = expandedAudio && $expandedPlayerPanel === 'art';
    if (!force && (!backgroundDecoded || (artVisible && !squareDecoded))) return;
    if (!force && expandedAudio && $settingsStore.accentSource === 'song' && !releaseTheme
      && preparedThemeUrl !== bestThumbnail(st.track?.thumbnails ?? [], 256)) return;
    presentationStarted = true;
    if (presentationFallback) clearTimeout(presentationFallback);
    presentationFallback = null;
    pendingLoaded = backgroundDecoded;
    squareLoaded = squareDecoded;
    if (backgroundDecoded) {
      const url = pendingArt;
      const loaded = decodedBackground;
      if (promoteTimer) clearTimeout(promoteTimer);
      promoteTimer = setTimeout(() => { if (url === pendingArt) baseArt = loaded; promoteTimer = null; }, 320);
    }
    if (squareDecoded) {
      const url = squareArtUrl;
      const loaded = decodedSquare;
      if (squarePromoteTimer) clearTimeout(squarePromoteTimer);
      squarePromoteTimer = setTimeout(() => { if (url === squareArtUrl) squareBaseArt = loaded; squarePromoteTimer = null; }, 320);
    }
    releaseTheme?.(); releaseTheme = null;
  }
  onMount(() => coordinateArtworkPresentation(async url => {
    await tick();
    if (url !== bestThumbnail(st.track?.thumbnails ?? [], 256)) return;
    preparedThemeUrl = url;
    if (!$playerExpanded || $videoMode) return;
    await new Promise<void>(resolve => {
      releaseTheme?.();
      releaseTheme = resolve;
      beginPresentation();
    });
  }));
  $: if (!$playerExpanded || $videoMode || $settingsStore.accentSource !== 'song') beginPresentation(true);
  $: if ($playerExpanded && !$videoMode && $expandedPlayerPanel !== 'art') beginPresentation();

  $: {
    const id = st.track ? `${st.track.videoId}:${bgCover}` : null;
    if (id !== artTrackId) {
      artTrackId = id;
      pendingLoaded = false;
      backgroundDecoded = false;
      squareDecoded = squareCover === squareArtUrl && squareLoaded;
      presentationStarted = false;
      releaseTheme?.(); releaseTheme = null;
      if (presentationFallback) clearTimeout(presentationFallback);
      presentationFallback = setTimeout(() => beginPresentation(true), 5000);
      if (promoteTimer) {
        clearTimeout(promoteTimer);
        promoteTimer = null;
      }
      if (cover) {
        pendingArt = bgCover;
        if (!baseArt) baseArt = cover;
      } else {
        pendingArt = '';
        baseArt = '';
      }
    }
  }

  $: if (squareCover !== squareArtUrl) {
    squareArtUrl = squareCover;
    squareLoaded = false;
    if (squarePromoteTimer) clearTimeout(squarePromoteTimer);
    squarePromoteTimer = null;
  }
  $: if (!st.track || (!cover && st.status !== 'loading')) squareBaseArt = '';

  function onSquareLoad(image: HTMLImageElement, requested: string): void {
    if (requested !== squareArtUrl) return;
    squareDecoded = true;
    const loadedUrl = image.currentSrc || image.src;
    decodedSquare = loadedUrl;
    if (!presentationStarted) { beginPresentation(); return; }
    squareLoaded = true;
    if (squarePromoteTimer) clearTimeout(squarePromoteTimer);
    squarePromoteTimer = setTimeout(() => {
      squarePromoteTimer = null;
      if (requested === squareArtUrl) squareBaseArt = loadedUrl;
    }, 320);
  }

  function onPendingLoad(image: HTMLImageElement, requested: string): void {
    if (requested !== pendingArt) return;
    backgroundDecoded = true;
    const url = pendingArt;
    const loadedUrl = image.currentSrc || image.src;
    decodedBackground = loadedUrl;
    if (!presentationStarted) { beginPresentation(); return; }
    pendingLoaded = true;
    if (promoteTimer) clearTimeout(promoteTimer);
    promoteTimer = setTimeout(() => {
      promoteTimer = null;
      if (pendingArt === url) baseArt = loadedUrl;
    }, 320);
  }

  onDestroy(() => {
    if (promoteTimer) clearTimeout(promoteTimer);
    if (squarePromoteTimer) clearTimeout(squarePromoteTimer);
    if (presentationFallback) clearTimeout(presentationFallback);
    releaseTheme?.();
  });

  function onSeek(e: Event) {
    seekTo(Number((e.target as HTMLInputElement).value));
  }

  // Right-click the currently playing track for the same menu as track rows.
  function onTrackContext(event: MouseEvent) {
    if (!st.track) return;
    openContextMenu(event, trackMenu(st.track));
  }

</script>

<!-- Keep the media node connected when the expanded presentation is removed. -->
<div bind:this={presentationHost} class="player-presentation">
<div bind:this={videoFrame} style:opacity="0" class="video-frame pointer-events-none absolute inset-x-3 bottom-0 top-14 z-[25] overflow-hidden rounded-t-3xl">
  <div class="absolute inset-0 bg-black {$videoMode ? '' : 'invisible'}">
    <div use:videoSurface use:frameOpacity={{ visible: $videoMode && $videoReady, duration: 220 }}
      class:letterboxed={$settingsStore.videoLetterboxing}
      class="absolute inset-0 overflow-hidden transition-opacity duration-200 motion-reduce:transition-none {$videoMode && $videoReady ? 'opacity-100' : 'opacity-0'}"></div>
  </div>
</div>

{#if $playerExpanded}
  <!-- The expanded card sits below the full-window title bar; its dimming
       reaches the top of the window, under the floating top-bar controls. -->
  <div
    class="absolute inset-0 z-[19] bg-scrim/40 backdrop-blur-sm"
    in:fade={{ duration: 150 }}
    out:fade={{ duration: 150 }}
  ></div>
  <div
    style:background={$videoMode ? ($videoReady ? 'transparent' : '#000') : undefined}
    use:videoControls={{ enabled: $videoMode && $videoReady && st.status === 'playing' && $expandedPlayerPanel === 'art' && !$playbackBuffering && !fullscreenError }}
    class:video-mode={$videoMode}
    class="expanded-player cherry-playerbar absolute inset-x-3 bottom-0 top-14 z-30 flex flex-col overflow-hidden rounded-t-3xl shadow-[0_20px_60px_rgba(0,0,0,0.5)]"
    oncontextmenu={onTrackContext}
    role="presentation"
    in:playerFly={{ y: 36, duration: 280 }}
    out:playerFly={{ y: 36, duration: 200 }}
  >
    <!-- Album art as a full-bleed, dimmed background. Two layers so the
         previous cover stays visible until the next one has loaded. -->
    {#if $videoMode}
      <div class="video-control-chrome pointer-events-none absolute inset-x-0 bottom-0 top-[15%] -z-10 bg-gradient-to-t from-black via-black/60 to-transparent"></div>
    {:else if cover}
      {#if baseArt}
        <img
          use:artwork={{ urls: [baseArt] }}
          alt=""
          class="pointer-events-none absolute inset-0 -z-10 h-full w-full scale-110 object-cover blur-3xl"
        />
      {/if}
      {#if pendingArt}
        {#key artTrackId}
          {@const requestedBackground = pendingArt}
          <img
            use:artwork={{ urls: expandedArtworkSources(st.track?.thumbnails ?? [], 1080) }}
            alt=""
            use:frameOpacity={{ visible: pendingLoaded, duration: 300 }}
            class="pointer-events-none absolute inset-0 -z-10 h-full w-full scale-110 object-cover blur-3xl transition-opacity duration-300 {pendingLoaded ? 'opacity-100' : 'opacity-0'}"
            onload={(event) => onPendingLoad(event.currentTarget as HTMLImageElement, requestedBackground)}
          />
        {/key}
      {/if}
      <div
        class="pointer-events-none absolute inset-x-0 bottom-0 top-[15%] -z-10 bg-gradient-to-t from-[var(--color-surface)] via-[var(--color-surface)]/75 to-transparent"
      ></div>
    {/if}

    <div use:frameOpacity={{ visible: $expandedPlayerPanel !== 'art', duration: 240 }}
      class="pointer-events-none absolute inset-0 -z-10 bg-black/55 transition-opacity duration-[240ms] motion-reduce:transition-none {$expandedPlayerPanel !== 'art' ? 'opacity-100' : 'opacity-0'}"></div>

    <div data-video-controls class="expanded-header video-control-chrome video-control-top grid shrink-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 p-3">
      <div class="expanded-header-next min-w-0">
      {#if nextItem && !upNextOpen}
        <div
          class="flex h-9 w-fit min-w-0 max-w-full items-center gap-3 overflow-hidden rounded-full bg-[var(--player-header-background)] pr-3 backdrop-blur"
          title={`Next up: ${nextItem.track.title}`}
        >
          <span class="h-9 w-9 shrink-0 bg-white/5">
            {#if nextArt}
              <img use:artwork={{ urls: thumbnailSources(nextItem?.track.thumbnails ?? [], 96) }} alt="" class="h-full w-full object-cover" />
            {:else}
              <span class="flex h-full w-full items-center justify-center text-zinc-600">
                <i class="ph-duotone ph-music-notes"></i>
              </span>
            {/if}
          </span>
          <span class="min-w-0">
            <span class="block text-[11px] leading-tight text-zinc-400">Next up</span>
            <span class="block truncate text-[12px] font-medium leading-tight text-zinc-100">{nextItem.track.title}</span>
          </span>
        </div>
      {/if}
      </div>
      <div class="expanded-header-tabs flex justify-center">
          <div class="player-view-switch flex h-9 items-center gap-1 rounded-full p-1 backdrop-blur" role="group" aria-label="Expanded player view">
            <button class="h-7 rounded-full px-3 text-xs font-semibold transition-colors {$expandedPlayerPanel === 'art' ? 'bg-[var(--color-accent)] text-[#fff]' : 'text-zinc-300 hover:text-white'}"
              aria-pressed={$expandedPlayerPanel === 'art'} onclick={() => expandedPlayerPanel.set('art')}>{$videoMode ? 'Video' : 'Art'}</button>
            {#if !$queueSidebarVisible}
            <button class="h-7 rounded-full px-3 text-xs font-semibold transition-colors {$expandedPlayerPanel === 'queue' ? 'bg-[var(--color-accent)] text-[#fff]' : 'text-zinc-300 hover:text-white'}"
              aria-pressed={$expandedPlayerPanel === 'queue'} onclick={() => expandedPlayerPanel.set('queue')}>Queue</button>
            {/if}
            {#if !$videoMode}
            <button class="h-7 rounded-full px-3 text-xs font-semibold transition-colors {$expandedPlayerPanel === 'lyrics' ? 'bg-[var(--color-accent)] text-[#fff]' : 'text-zinc-300 hover:text-white'}"
              aria-pressed={$expandedPlayerPanel === 'lyrics'} onclick={() => expandedPlayerPanel.set('lyrics')}>Lyrics</button>
            {/if}
          </div>
      </div>
      <div class="expanded-header-actions flex shrink-0 items-center justify-self-end gap-2">
      <VideoControls />
      <button
        class="cherry-nav-button flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white backdrop-blur transition-colors"
        title="Collapse player"
        aria-label="Collapse player"
        onclick={() => playerExpanded.set(false)}
      >
        <i class="ph ph-caret-down text-2xl"></i>
      </button>
      </div>
    </div>

    {#if !$videoMode || $expandedPlayerPanel === 'queue'}
      <div class="mx-auto mb-6 flex min-h-0 w-full max-w-2xl flex-1 flex-col overflow-hidden sm:mb-8">
        {#key $expandedPlayerPanel}
          <div in:fade={{ duration: 160 }} class="flex min-h-0 flex-1 flex-col">
            {#if $expandedPlayerPanel === 'art'}
              <div class="art-frame flex min-h-0 flex-1 items-center justify-center px-6 py-4">
                {#if squareCover || squareBaseArt}
                  <div class="player-square-art relative overflow-hidden rounded-2xl shadow-lg">
                    {#if squareBaseArt}
                      <img use:artwork={{ urls: [squareBaseArt] }} alt="" class="absolute inset-0 h-full w-full object-cover" />
                    {/if}
                    {#if squareCover}
                      {#key squareCover}
                        {@const requested = squareCover}
                        <img use:artwork={{ urls: expandedArtworkSources(st.track?.thumbnails ?? [], 720) }} alt={st.track?.title ?? 'Album art'}
                          use:frameOpacity={{ visible: squareLoaded, duration: 300 }}
                          class="absolute inset-0 h-full w-full object-cover transition-opacity duration-300 {squareLoaded ? 'opacity-100' : 'opacity-0'}"
                          onload={(event) => onSquareLoad(event.currentTarget as HTMLImageElement, requested)} />
                      {/key}
                    {/if}
                  </div>
                {:else}
                  <i class="ph-duotone ph-music-notes text-7xl text-zinc-500" aria-label="No album art"></i>
                {/if}
              </div>
            {:else if $expandedPlayerPanel === 'queue'}
              <QueueHeader />
              <div use:overlayScrollbar class="cherry-overlay-scroll min-h-0 flex-1 px-3 pb-3"><QueueList /></div>
            {:else}
              <LyricsView expanded transparent />
            {/if}
          </div>
        {/key}
      </div>
    {:else}
      <div class="min-h-0 flex-1"></div>
    {/if}

    <div data-video-controls class="video-control-chrome video-control-bottom relative w-full shrink-0 px-12 pb-3 sm:px-8">
      <div class="mx-auto max-w-2xl">
        <div class="text-center" oncontextmenu={onTrackContext} role="presentation">
          {#if st.track}
            <div class="truncate text-2xl font-bold text-white" title={st.track.title}>{st.track.title}</div>
            <div class="mt-1.5 truncate text-sm text-zinc-400" title={trackDisplayArtists(st.track)}>
              <ArtistsLine artists={st.track.artists} />{#if st.track.album?.name}<span class="text-zinc-600">{' · '}{st.track.album.name}</span>{/if}
            </div>
          {/if}
        </div>

        <div class="mt-5 flex items-center gap-3">
          <span class="w-10 shrink-0 text-left text-[11px] tabular-nums text-zinc-300"
            >{st.isLive ? 'LIVE' : fmt(st.positionSeconds)}</span
          >
          <input
            type="range"
            min="0"
            max={Math.max(1, st.durationSeconds, st.positionSeconds)}
            step="0.5"
            value={st.positionSeconds}
            disabled={st.isLive}
            oninput={onSeek}
            class="cherry-range min-w-0 flex-1"
            style="--fill: {pct}%"
            title={`Full length ${st.isLive ? 'LIVE' : fmt(st.durationSeconds)}`}
            aria-label="Seek"
          />
          <span class="w-10 shrink-0 text-right text-[11px] tabular-nums text-zinc-300"
            >{st.isLive ? 'LIVE' : fmt(st.durationSeconds)}</span
          >
        </div>

        <!-- Main playback controls. -->
        <div class="mt-5 flex items-center justify-center gap-1 sm:gap-6">
          {#if $settingsStore.playerShowPrev}
            <button
              class="flex h-9 w-9 sm:h-12 sm:w-12 items-center justify-center rounded-full text-xl text-zinc-200 hover:text-white"
              onclick={prev}
              title="Previous"
              aria-label="Previous"
            >
              <i class="ph-fill ph-skip-back"></i>
            </button>
          {/if}
          <button
            class="player-accent-gradient cherry-btn-scrim flex h-16 w-16 items-center justify-center rounded-full bg-[var(--color-accent)] text-xl text-white transition-colors duration-300"
            onclick={toggle}
            title={st.status === 'playing' ? 'Pause' : 'Play'}
            aria-label={st.status === 'loading' ? 'Cancel loading' : st.status === 'playing' ? 'Pause' : 'Play'}
            aria-busy={st.status === 'loading' || $playbackBuffering}
          >
            <PlaybackIcon loading={st.status === 'loading' || $playbackBuffering} playing={st.status === 'playing'} />
          </button>
          <button
            class="flex h-9 w-9 sm:h-12 sm:w-12 items-center justify-center rounded-full text-xl text-zinc-200 hover:text-white"
            onclick={() => next()}
            title="Next"
            aria-label="Next"
          >
            <i class="ph-fill ph-skip-forward"></i>
          </button>
        </div>

        <!-- Secondary controls stay below the transport. -->
        <div class="mt-4 flex flex-wrap items-center justify-center gap-3 sm:gap-5">
          {#if $settingsStore.playerShowShuffle}
            <button
              class="flex h-9 w-9 items-center justify-center rounded-full text-xl {$shuffleMode
                ? 'text-[var(--color-accent2)]'
                : 'text-zinc-400 hover:text-white'}"
              onclick={toggleShuffle}
              title="Shuffle"
              aria-label="Shuffle"
              aria-pressed={$shuffleMode}
            >
              <i class="{$shuffleMode ? 'ph-fill' : 'ph'} ph-shuffle"></i>
            </button>
          {/if}
          {#if $settingsStore.playerShowRepeat}<RepeatButton size="lg" />{/if}
          {#if $settingsStore.playerShowSleepTimer}<SleepTimerButton size="lg" />{/if}
        </div>

        {#if st.error || fullscreenError}
          <p class="mt-3 text-center text-[11px] text-red-400" title={st.error || fullscreenError}>{st.error || fullscreenError}</p>
        {/if}
      </div>
      <button
        class="absolute bottom-3 right-3 flex h-9 w-9 items-center justify-center rounded-full text-xl text-zinc-400 hover:text-white transition-colors"
        title={playerFullscreen ? 'Exit fullscreen (Esc)' : 'Fullscreen'}
        aria-label={playerFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
        aria-pressed={playerFullscreen}
        onclick={togglePlayerFullscreen}
      >
        <i class="ph {playerFullscreen ? 'ph-corners-in' : 'ph-corners-out'}" aria-hidden="true"></i>
      </button>
      <VolumeControl class="absolute bottom-3 left-3 flex items-center" buttonClass="transition-colors" placement="left" />

    </div>
  </div>
{:else}
  <CompactPlayer {cover} {coverSources} untimedPromptVisible={$untimedPromptVisible} bind:upNextOpen />
{/if}

<!-- Queue panel, shared by the bar and the full-screen card. -->
<UpNextPanel open={upNextOpen && !$playerExpanded} bottom={$compactPlayerHeight + COMPACT_PLAYER_INSET + 8} onClose={() => (upNextOpen = false)} />
</div>

<style>
  .player-accent-gradient { background-image: linear-gradient(180deg, var(--color-accent), var(--color-accent2)); }
  .player-presentation { display: contents; }
  .player-presentation:fullscreen { display: block; position: fixed; inset: 0; width: 100%; height: 100%; background: black; }
  .player-presentation:fullscreen .video-frame, .player-presentation:fullscreen .expanded-player { inset: 0; border-radius: 0; }
  .video-control-chrome { transition: opacity 240ms cubic-bezier(0.37, 0, 0.63, 1); }
  .video-control-top, .video-control-bottom { transform: translateY(0); transition: opacity 240ms cubic-bezier(0.37, 0, 0.63, 1), transform 320ms cubic-bezier(0.22, 1, 0.36, 1); }
  .expanded-player { container-type: inline-size; }
  :global(html:not(.light)) .expanded-header {
    --chrome-control-background: color-mix(in srgb, var(--color-surface) 65%, transparent);
    --chrome-control-hover-background: color-mix(in srgb, var(--color-surface) 80%, transparent);
    --player-header-background: var(--chrome-control-background);
  }
  :global(html.light) .expanded-header {
    --chrome-control-background: color-mix(in srgb, var(--color-surface) 85%, transparent);
    --chrome-control-hover-background: color-mix(in srgb, var(--color-surface) 95%, transparent);
    --player-header-background: var(--chrome-control-background);
  }
  @container (max-width: 680px) {
    .expanded-header { grid-template-columns: minmax(0, 1fr) auto; grid-template-areas: 'next actions' 'tabs tabs'; gap: 8px 12px; }
    .expanded-header-next { grid-area: next; }
    .expanded-header-tabs { grid-area: tabs; }
    .expanded-header-actions { grid-area: actions; }
  }
  .expanded-player:global([data-video-idle]) { cursor: none; }
  .expanded-player:global([data-video-idle]) .video-control-chrome { opacity: 0; pointer-events: none; }
  .expanded-player:global([data-video-idle]) .video-control-top { transform: translateY(calc(-100% - 12px)); }
  .expanded-player:global([data-video-idle]) .video-control-bottom { transform: translateY(calc(100% + 12px)); }
  @media (prefers-reduced-motion: reduce) { .video-control-chrome { transition: none; } }
  .expanded-player :global(.transition-colors) { transition-duration: 300ms; }
  .expanded-player :global(.text-zinc-400), .expanded-player :global(.text-zinc-500) { color: var(--color-zinc-200); }
  .expanded-player :global(.text-zinc-600) { color: var(--color-zinc-400); }
  .player-view-switch { background: var(--player-header-background); }
  .art-frame { container-type: size; }
  .player-square-art { width: min(100cqw, 100cqh, 22rem); height: min(100cqw, 100cqh, 22rem); aspect-ratio: 1; }
  .letterboxed { background: black; }
  .letterboxed :global(video) { object-fit: contain; }
</style>
