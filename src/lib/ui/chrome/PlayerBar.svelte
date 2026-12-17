<script lang="ts">
  import { onDestroy, onMount, tick } from 'svelte';
  import { coordinateArtworkPresentation } from '$lib/app/services/theme';
  import { artwork } from '$lib/ui/actions/artwork';
  import { preloadArtwork } from '$lib/ui/actions/preloadArtwork';
  import { playerStore, toggle, next, prev, seekTo, toggleShuffle } from '$lib/app/services/player';
  import { currentItem, shuffleMode } from '$lib/app/services/queue';
  import { bestThumbnail, hiResThumbnail, thumbnailSources, expandedArtworkSources, trackDisplayArtists, type Track } from '$lib/core/models';
  import { openContextMenu } from '$lib/app/services/contextMenu';
  import { trackMenu } from '$lib/app/services/menus';
  import { playerExpanded, expandedPlayerPanel, playerTabsBelow } from '$lib/app/services/layout';
  import { playerPanelOf, savedPlayerPanel } from '$lib/app/services/playerPanel';
  import { searchOpen, settingsOpen } from '$lib/app/services/overlays';
  import { queueSidebarVisible } from '$lib/app/services/queueSidebar';
  import { settingsStore, updateSettings } from '$lib/app/services/settings';
  import { fly, fade } from '$lib/ui/transitions';
  import { overlayScrollbar } from '$lib/ui/actions/overlayScrollbar';
  import { frameOpacity } from '$lib/ui/actions/frameOpacity';
  import { videoControls } from '$lib/ui/actions/videoControls';
  import { isDesktop } from '$lib/app/services/platform';
  import { getCurrentWindow } from '$lib/desktop/window';
  import UpNextPanel from './UpNextPanel.svelte';
  import VideoLyrics from '$lib/ui/components/VideoLyrics.svelte';
  import QueueList from './QueueList.svelte';
  import QueueHeader from './QueueHeader.svelte';
  import RepeatButton from '$lib/ui/components/RepeatButton.svelte';
  import { lyricsStore } from '$lib/app/services/lyrics';
  import { createLyricsPrompt } from '$lib/app/services/lyricsPrompt';
  import LyricsView from '$lib/ui/components/LyricsView.svelte';
  import { videoMode, videoPreferred, videoSurface, videoReady, playbackBuffering } from '$lib/app/services/player';
  /** Window width from which the Lyrics view shows the art beside the lyrics:
   *  the 22rem art and its padding (25rem) plus a lyrics column of ~34rem. */
  const LYRICS_BESIDE_ART_MIN_WIDTH = 960;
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
    !$playerExpanded && !$queueSidebarVisible && $settingsStore.lyricsEnabled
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
  /** Any view but Art (or Video) covers the art or video. */
  $: panelCovers = $expandedPlayerPanel !== 'art';
  $: videoLyricsOn = $settingsStore.videoLyrics !== false;
  // Video on but this entry has no video (it plays as audio, the "No video"
  // pill): with lyrics on, its captions have nowhere to go, so the Lyrics view
  // opens instead of the bare art. Once per entry, and only from Art, so a
  // choice made after (Art or Queue) stays. When the next entry has a video,
  // videoMode turns on and the line above returns to the Video view.
  // Each time the big player opens, it opens on the view last picked
  // (saved, so also after a restart), not wherever an automatic switch left it.
  let wasExpanded = false;
  $: if ($playerExpanded !== wasExpanded) {
    wasExpanded = $playerExpanded;
    if (wasExpanded) playerOpened();
  }
  // In a function so the flags it resets are not dependencies of the block
  // above (they are set by the blocks below, which would make a cycle).
  function playerOpened() {
    // The automatic Lyrics view was on screen when the player closed: decide
    // it again for this song, so it opens as it did the first time. A view
    // the user picked over it has already cleared the flag, and stays.
    if (lyricsOpenedForAudio) lyricsFallbackFor = '';
    lyricsOpenedForAudio = false;
    autoLyricsFor = '';
    expandedPlayerPanel.set(savedPlayerPanel());
  }
  /** The view the user last picked (saved). Any other view on screen was an
   *  automatic switch; the picked one never is, even if a switch opened it
   *  first and the user then clicked its tab. */
  $: pickedPanel = playerPanelOf($settingsStore);
  $: lyricsEntry = $currentItem?.queueId ?? st.track?.videoId ?? '';
  $: playingWithoutVideo = $playerExpanded && $videoPreferred && !$videoMode && !!st.track && st.status !== 'loading';
  let lyricsFallbackFor = '';
  let autoLyricsFor = '';
  /** The Lyrics view on screen was opened by the fallback above, not the
   *  user: a later entry with a video returns to the Video view. */
  let lyricsOpenedForAudio = false;
  $: if ($expandedPlayerPanel !== 'lyrics' || $expandedPlayerPanel === pickedPanel) lyricsOpenedForAudio = false;
  // Its reason gone (the song has a video, or video was turned off): back to
  // the picked view.
  $: if (($videoMode || !$videoPreferred) && lyricsOpenedForAudio) { lyricsOpenedForAudio = false; expandedPlayerPanel.set(pickedPanel); }
  $: if (playingWithoutVideo && lyricsEntry && lyricsEntry !== lyricsFallbackFor) {
    lyricsFallbackFor = lyricsEntry;
    if (videoLyricsOn && $expandedPlayerPanel === 'art' && !['missing', 'error'].includes($lyricsStore.status)) {
      autoLyricsFor = lyricsEntry;
      expandedPlayerPanel.set('lyrics');
      lyricsOpenedForAudio = true;
    }
  }
  // Opened for the user, then found to have no lyrics: back to the art rather
  // than a "not available" note. A Lyrics view the user opened stays.
  $: if (autoLyricsFor && (autoLyricsFor !== lyricsEntry || $expandedPlayerPanel !== 'lyrics' || $expandedPlayerPanel === pickedPanel)) autoLyricsFor = '';
  $: if (autoLyricsFor && ['missing', 'error'].includes($lyricsStore.status)) { autoLyricsFor = ''; expandedPlayerPanel.set('art'); }
  // Wide windows put the art beside the lyrics, at the Art view's size.
  let windowWidth = typeof window === 'undefined' ? 0 : window.innerWidth;
  $: lyricsBesideArt = windowWidth >= LYRICS_BESIDE_ART_MIN_WIDTH;
  let bigBarHeight = 0;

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

<svelte:window bind:innerWidth={windowWidth} />

<!-- Keep the media node connected when the expanded presentation is removed. -->
<div bind:this={presentationHost} class="player-presentation">
<div bind:this={videoFrame} style:opacity="0" class="video-frame pointer-events-none absolute inset-x-0 bottom-0 {$playerExpanded ? 'top-0' : 'top-12'} z-[25] overflow-hidden">
  <div class="absolute inset-0 bg-black {$videoMode ? '' : 'invisible'}">
    <div use:videoSurface use:frameOpacity={{ visible: $videoMode && $videoReady, duration: 220 }}
      class:letterboxed={$settingsStore.videoLetterboxing}
      class="absolute inset-0 overflow-hidden transition-opacity duration-200 motion-reduce:transition-none {$videoMode && $videoReady ? 'opacity-100' : 'opacity-0'}"></div>
  </div>
</div>

{#if $playerExpanded}
  <!-- The expanded player fills the window edge to edge and runs under the
       see-through title bar (pt-12 = its h-12), which Titlebar raises over it.
       No window scrim: the player
       covers everything else, so it would only darken the title bar. -->
  <div
    style:background={$videoMode ? ($videoReady ? 'transparent' : '#000') : undefined}
    use:videoControls={{ enabled: $settingsStore.bigPlayerAutoHide !== false && $videoMode && $videoReady && st.status === 'playing' && !panelCovers && !$playbackBuffering && !fullscreenError,
      idleMs: 1500, hideOnLeave: true, shell: true, cursorInside: isDesktop() ? () => getCurrentWindow().cursorInside() : undefined }}
    class:video-mode={$videoMode}
    class="expanded-player cherry-playerbar absolute inset-x-0 bottom-0 z-30 flex flex-col overflow-hidden top-0 {$playerTabsBelow ? 'pt-[88px]' : 'pt-12'}"
    oncontextmenu={onTrackContext}
    role="presentation"
    in:playerFly={{ y: 36, duration: 280 }}
    out:playerFly={{ y: 36, duration: 200 }}
  >
    <!-- Album art as a full-bleed, dimmed background. Two layers so the
         previous cover stays visible until the next one has loaded. -->
    {#if !$videoMode}
      <!-- The title bar is see-through here: a light shade keeps its buttons
           readable over bright art or video. -->
      <div class="video-control-chrome pointer-events-none absolute inset-x-0 top-0 -z-5 h-24 bg-gradient-to-b from-black/50 to-transparent" aria-hidden="true" data-topbar-scrim></div>
    {/if}
    {#if $videoMode}
      <!-- A light shade over the lower part of the video; the compact
           controls need little behind them. -->
      <div class="video-control-chrome pointer-events-none absolute inset-x-0 bottom-0 -z-10 bg-gradient-to-t to-transparent top-[55%] from-black/85 via-black/40" data-video-shade></div>
      <!-- The same shade at the top, behind the see-through title bar (it
           also stands in for the bar's own light shade here). -->
      <div class="video-control-chrome pointer-events-none absolute inset-x-0 top-0 -z-10 h-[30%] bg-gradient-to-b from-black/85 via-black/40 to-transparent" data-video-top-shade></div>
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

    <div use:frameOpacity={{ visible: panelCovers, duration: 240 }} data-panel-dim
      class="pointer-events-none absolute inset-0 -z-10 bg-black/55 transition-opacity duration-[240ms] motion-reduce:transition-none {panelCovers ? 'opacity-100' : 'opacity-0'}"></div>

    <!-- The view tabs and video controls live in the title bar (its Back
         collapses the player), so there is no header row: a small gap. -->
    <div class="h-3 shrink-0" aria-hidden="true"></div>

    {#snippet squareArt()}
      {#if squareCover || squareBaseArt}
        <div class="player-square-art relative overflow-hidden rounded-2xl">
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
    {/snippet}
    {#if !$videoMode || $expandedPlayerPanel !== 'art'}
      <!-- Over a video, Queue and Lyrics cover it (dimmed); the art beside the
           lyrics or the queue is for audio only. -->
      {@const besideArt = lyricsBesideArt && !$videoMode && ($expandedPlayerPanel === 'lyrics' || $expandedPlayerPanel === 'queue')}
      <!-- Lyrics or the queue beside the art need a wider column than the
           single-column views (art 25rem with its padding, then the list). -->
      <div class="mx-auto mb-6 flex min-h-0 w-full {besideArt ? 'max-w-[68rem]' : 'max-w-2xl'} flex-1 flex-col overflow-hidden sm:mb-8">
        {#key $expandedPlayerPanel}
          <div in:fade={{ duration: 160 }} class="flex min-h-0 flex-1 flex-col">
            {#if $expandedPlayerPanel === 'art'}
              <div class="art-frame flex min-h-0 flex-1 items-center justify-center px-6 py-4">
                {@render squareArt()}
              </div>
            {:else if $expandedPlayerPanel === 'queue' && besideArt}
              <!-- Same frame as the lyrics' art, so switching between the two keeps it in place. -->
              <div class="flex min-h-0 flex-1 items-stretch gap-6" data-queue-layout="beside-art">
                <div class="art-frame lyrics-art-frame flex min-h-0 shrink-0 items-center justify-center px-6 py-4" data-queue-art>
                  {@render squareArt()}
                </div>
                <div class="flex min-h-0 min-w-0 flex-1 flex-col">
                  <QueueHeader />
                  <div use:overlayScrollbar class="cherry-overlay-scroll min-h-0 flex-1 px-3 pb-3"><QueueList /></div>
                </div>
              </div>
            {:else if $expandedPlayerPanel === 'queue'}
              <QueueHeader />
              <div use:overlayScrollbar class="cherry-overlay-scroll min-h-0 flex-1 px-3 pb-3"><QueueList /></div>
            {:else if besideArt}
              <div class="flex min-h-0 flex-1 items-stretch gap-6" data-lyrics-layout="beside-art">
                <!-- Same padding and 22rem cap as the Art view's frame, so the
                     art keeps its size when switching between the two. -->
                <div class="art-frame lyrics-art-frame flex min-h-0 shrink-0 items-center justify-center px-6 py-4" data-lyrics-art>
                  {@render squareArt()}
                </div>
                <div class="flex min-h-0 min-w-0 flex-1 flex-col"><LyricsView expanded transparent /></div>
              </div>
            {:else}
              <div class="flex min-h-0 flex-1 flex-col" data-lyrics-layout="stacked"><LyricsView expanded transparent /></div>
            {/if}
          </div>
        {/key}
      </div>
    {:else if videoLyricsOn}
      <!-- Drops toward the bottom as the controls hide (see style). -->
      <div class="video-lyrics-host flex min-h-0 flex-1 flex-col" style:--captions-drop={`${bigBarHeight}px`}><VideoLyrics /></div>
    {:else}
      <div class="min-h-0 flex-1"></div>
    {/if}

    <!-- One compact row laid out like the small player
         (transport, then the title pill that is also the seek bar, then the
         extras), stacking the same way when the window is narrow. -->
    <div data-video-controls data-big-bar bind:clientHeight={bigBarHeight} class="video-control-chrome video-control-bottom relative w-full shrink-0 px-4 pb-4">
      <div class="big-bar mx-auto max-w-4xl">
        <div class="big-bar-transport flex items-center gap-1">
          {#if $settingsStore.playerShowShuffle}
            <button class="flex h-9 w-9 items-center justify-center rounded-full text-xl {$shuffleMode ? 'text-[var(--color-accent2)]' : 'text-zinc-400 hover:text-white'}"
              onclick={toggleShuffle} title="Shuffle" aria-label="Shuffle" aria-pressed={$shuffleMode}>
              <i class="{$shuffleMode ? 'ph-fill' : 'ph'} ph-shuffle"></i>
            </button>
          {/if}
          {#if $settingsStore.playerShowPrev}
            <button class="flex h-9 w-9 items-center justify-center rounded-full text-lg text-zinc-200 hover:text-white" onclick={prev} title="Previous" aria-label="Previous">
              <i class="ph-fill ph-skip-back"></i>
            </button>
          {/if}
          <button
            class="player-accent-gradient cherry-btn-scrim flex h-11 w-11 items-center justify-center rounded-full bg-[var(--color-accent)] text-xl text-white"
            onclick={toggle}
            title={st.status === 'playing' ? 'Pause' : 'Play'}
            aria-label={st.status === 'loading' ? 'Cancel loading' : st.status === 'playing' ? 'Pause' : 'Play'}
            aria-busy={st.status === 'loading' || $playbackBuffering}
          >
            <PlaybackIcon loading={st.status === 'loading' || $playbackBuffering} playing={st.status === 'playing'} />
          </button>
          <button class="flex h-9 w-9 items-center justify-center rounded-full text-lg text-zinc-200 hover:text-white" onclick={() => next()} title="Next" aria-label="Next">
            <i class="ph-fill ph-skip-forward"></i>
          </button>
          {#if $settingsStore.playerShowRepeat}<RepeatButton size="lg" />{/if}
        </div>

        <div class="big-bar-info relative flex min-w-0 items-center gap-3 rounded-xl px-4" oncontextmenu={onTrackContext} role="presentation">
          <div class="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]" aria-hidden="true">
            <div class="player-accent-gradient absolute inset-0 origin-left opacity-20" style:transform={`scaleX(${pct / 100})`}></div>
          </div>
          <input
            type="range" min="0" max={Math.max(1, st.durationSeconds, st.positionSeconds)} step="0.5"
            value={st.positionSeconds} disabled={st.isLive} oninput={onSeek}
            class="big-bar-seek absolute inset-0 z-10 m-0 h-full w-full cursor-ew-resize opacity-0 disabled:cursor-default"
            title={`Full length ${st.isLive ? 'LIVE' : fmt(st.durationSeconds)}`} aria-label="Seek"
          />
          <!-- Labels only: clicks and drags anywhere on the bar scrub (the
               artists are plain text here, not links). -->
          <div class="pointer-events-none relative z-20 min-w-0 flex-1" data-big-bar-labels>
            {#if st.track}
              <div class="truncate text-[15px] font-bold leading-tight text-white" title={st.track.title}>{st.track.title}</div>
              <div class="mt-0.5 truncate text-[12px] leading-tight text-zinc-400" title={trackDisplayArtists(st.track)}>
                {trackDisplayArtists(st.track)}{#if st.track.album?.name}<span class="text-zinc-600">{' · '}{st.track.album.name}</span>{/if}
              </div>
            {/if}
          </div>
          <span class="pointer-events-none relative z-20 shrink-0 text-[11px] leading-none tabular-nums text-zinc-300">
            {#if st.isLive}LIVE{:else}{fmt(st.positionSeconds)} / {fmt(st.durationSeconds)}{/if}
          </span>
        </div>

        <div class="big-bar-extras flex items-center justify-end gap-1">
          {#if $videoMode}
            <button class="flex h-9 w-9 items-center justify-center rounded-full text-xl transition-colors {videoLyricsOn ? 'text-[var(--color-accent2)]' : 'text-zinc-400 hover:text-white'}"
              title={videoLyricsOn ? 'Hide lyrics' : 'Show lyrics'} aria-label="Lyrics over video" aria-pressed={videoLyricsOn}
              data-video-lyrics-toggle onclick={() => updateSettings({ videoLyrics: !videoLyricsOn })}>
              <i class="{videoLyricsOn ? 'ph-fill' : 'ph'} ph-microphone-stage" aria-hidden="true"></i>
            </button>
          {/if}
          {#if $settingsStore.playerShowSleepTimer}<SleepTimerButton size="lg" />{/if}
          <VolumeControl buttonClass="transition-colors" placement="right" />
          <button
            class="flex h-9 w-9 items-center justify-center rounded-full text-xl text-zinc-400 hover:text-white transition-colors"
            title={playerFullscreen ? 'Exit fullscreen (Esc)' : 'Fullscreen'}
            aria-label={playerFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
            aria-pressed={playerFullscreen}
            onclick={togglePlayerFullscreen}
          >
            <i class="ph {playerFullscreen ? 'ph-corners-in' : 'ph-corners-out'}" aria-hidden="true"></i>
          </button>
        </div>

        {#if st.error || fullscreenError}
          <p class="big-bar-error text-center text-[11px] text-red-400" title={st.error || fullscreenError}>{st.error || fullscreenError}</p>
        {/if}
      </div>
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
  /* No title bar in fullscreen, so no room kept for it. */
  .player-presentation:fullscreen .expanded-player { padding-top: 0; }
  .video-control-chrome { transition: opacity 240ms cubic-bezier(0.37, 0, 0.63, 1); }
  /* Quick, like YouTube's player. */
  .expanded-player .video-control-chrome { transition-duration: 150ms, 200ms; }
  .video-control-bottom { transform: translateY(0); transition: opacity 240ms cubic-bezier(0.37, 0, 0.63, 1), transform 320ms cubic-bezier(0.22, 1, 0.36, 1); }
  .expanded-player { container-type: inline-size; }
  .expanded-player:global([data-video-idle]) { cursor: none; }
  .expanded-player:global([data-video-idle]) .video-control-chrome { opacity: 0; pointer-events: none; }
  .expanded-player:global([data-video-idle]) .video-control-bottom { transform: translateY(calc(100% + 12px)); }
  /* Captions follow the controls down, into the room the hidden row leaves. */
  .video-lyrics-host { transform: translateY(0); transition: transform 320ms cubic-bezier(0.22, 1, 0.36, 1); }
  .expanded-player:global([data-video-idle]) .video-lyrics-host { transform: translateY(var(--captions-drop, 0px)); }
  @media (prefers-reduced-motion: reduce) { .video-lyrics-host { transition: none; } }
  @media (prefers-reduced-motion: reduce) { .video-control-chrome { transition: none; } }
  .expanded-player :global(.transition-colors) { transition-duration: 300ms; }
  .expanded-player :global(.text-zinc-400), .expanded-player :global(.text-zinc-500) { color: var(--color-zinc-200); }
  .expanded-player :global(.text-zinc-600) { color: var(--color-zinc-400); }
  /* The small player's row (CompactPlayer), a size up. */
  .big-bar {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    grid-template-areas: 'info info' 'transport extras';
    align-items: center;
    gap: 12px;
  }
  .big-bar-transport { grid-area: transport; }
  .big-bar-info {
    grid-area: info; height: 60px;
    /* Over art or video: the player controls' light wash (no blur). */
    background: var(--player-glass);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--color-white) 6%, transparent);
  }
  .big-bar-info:has(.big-bar-seek:focus-visible) { outline: 2px solid var(--color-accent); outline-offset: 2px; }
  .big-bar-seek { appearance: none; -webkit-appearance: none; background: transparent; }
  .big-bar-seek::-webkit-slider-runnable-track { height: 100%; }
  .big-bar-seek::-webkit-slider-thumb { appearance: none; -webkit-appearance: none; width: 0; height: 100%; }
  .big-bar-extras { grid-area: extras; margin-inline-end: -8px; }
  .big-bar-error { grid-column: 1 / -1; }
  @container (min-width: 760px) {
    .big-bar { grid-template-columns: auto minmax(0, 1fr) auto; grid-template-areas: 'transport info extras'; }
  }
  .art-frame { container-type: size; }
  .player-square-art { width: min(100cqw, 100cqh, 22rem); height: min(100cqw, 100cqh, 22rem); aspect-ratio: 1; }
  /* 22rem of art plus the frame's px-6 on each side. */
  .lyrics-art-frame { width: 25rem; }
  .letterboxed { background: black; }
  .letterboxed :global(video) { object-fit: contain; }
</style>
