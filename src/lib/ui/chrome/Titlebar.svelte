<script lang="ts">
  import { getCurrentWindow } from '$lib/desktop/window';
  import { onMount } from 'svelte';
  import { desktopPlatform, isDesktop, isMacDesktop, isLinuxDesktop } from '$lib/app/services/platform';
  import { nativeTitlebar, trackTitlebarOffset } from '$lib/app/services/nativeTitlebar';
  import { settingsStore, updateSettings } from '$lib/app/services/settings';
  import { queueSidebarFits, queueSidebarVisible } from '$lib/app/services/queueSidebar';
  import { activeChannelStore } from '$lib/app/services/account';
  import { back, canGoBack, go, pageStore, type Page } from '$lib/app/services/navigation';
  import AccountButton from '$lib/ui/components/AccountButton.svelte';
  import DevLogPill from '$lib/ui/components/DevLogPill.svelte';
  import { thumbnailSources, type Thumbnail } from '$lib/core/models';
  import { artwork } from '$lib/ui/actions/artwork';
  import PlayerViewTabs from '$lib/ui/components/PlayerViewTabs.svelte';
  import VideoControls from '$lib/ui/components/VideoControls.svelte';
  import { pageActions } from '$lib/app/services/pageActions';
  import logoUrl from '$lib/assets/logo.png';
  import { playerExpanded, playerTabsBelow, sidebarDrawerOpen } from '$lib/app/services/layout';
  import { watchPlayerTabs } from './playerTabsFit';
  import { settingsOpen, searchOpen } from '$lib/app/services/overlays';
  import { homeSectionsStore } from '$lib/app/services/playlists';
  import { repeatListening } from '$lib/core/profileSections';
  import { repeatListeningStore } from '$lib/app/services/profilePersonalization';

  import { homeGreeting as makeHomeGreeting } from '$lib/core/homeGreeting';

  let hour = new Date().getHours();
  let greetingSeed = { personal: 1, line: Math.random() };
  let previousGreeting = '';
  let visitedHome = false;
  onMount(() => {
    let previousView: Page['view'] | undefined;
    // Includes Back navigation, but not pressing Home while already there.
    // Exclude the previous line so each visit actually changes the greeting.
    const stop = pageStore.subscribe(page => {
      const enteringHome = page.view === 'home' && previousView !== 'home';
      previousView = page.view;
      if (!enteringHome) return;
      previousGreeting = homeGreeting;
      greetingSeed = { personal: visitedHome ? Math.random() : 1, line: Math.random() };
      visitedHome = true;
      hour = new Date().getHours();
    });
    const timer = setInterval(() => { hour = new Date().getHours(); }, 60_000);
    return () => { clearInterval(timer); stop(); };
  });
  $: firstName = ($activeChannelStore?.name ?? '').trim().split(/\s+/)[0] ?? '';
  $: homeListening = repeatListening($homeSectionsStore);
  $: listening = {
    artists: [...new Set([...homeListening.artists, ...$repeatListeningStore.artists])],
    songs: [...new Set([...homeListening.songs, ...$repeatListeningStore.songs])],
    playlists: [...new Set([...homeListening.playlists, ...$repeatListeningStore.playlists])],
  };
  $: homeGreeting = makeHomeGreeting(hour, firstName, listening, greetingSeed, previousGreeting);

  function describePage(page: Page, homeGreeting: string): { title: string; detail: string; icon: string; thumbnails: Thumbnail[] } {
    switch (page.view) {
      case 'home': return { title: homeGreeting, detail: 'Home', icon: 'ph-fill ph-house', thumbnails: [] };
      case 'explore': return { title: 'Discover new music', detail: 'Explore', icon: 'ph-fill ph-compass', thumbnails: [] };
      case 'library': return { title: 'Library', detail: 'Your playlists and folders', icon: 'ph-fill ph-squares-four', thumbnails: [] };
      case 'playlist': return { title: page.entity.title, detail: ['Playlist', page.entity.author].filter(Boolean).join(' · '), icon: 'ph-fill ph-playlist', thumbnails: page.entity.thumbnails };
      case 'album': return { title: page.entity.title, detail: ['Album', page.entity.artists.map(artist => artist.name).join(', '), page.entity.year].filter(Boolean).join(' · '), icon: 'ph-fill ph-vinyl-record', thumbnails: page.entity.thumbnails };
      case 'artist': return { title: page.entity.name, detail: 'Artist', icon: 'ph-fill ph-user', thumbnails: page.entity.thumbnails ?? [] };
      case 'browse': return { title: page.entity.title, detail: page.entity.kind === 'profile' ? 'Profile' : page.entity.kind === 'mix' ? 'Mix' : 'Explore', icon: page.entity.kind === 'profile' ? 'ph-fill ph-user' : page.entity.kind === 'mix' ? 'ph-fill ph-play-circle' : 'ph-fill ph-compass', thumbnails: page.entity.thumbnails ?? [] };
      case 'search': return { title: 'Search', detail: 'Find music', icon: 'ph-fill ph-magnifying-glass', thumbnails: [] };
      case 'settings': return { title: 'Settings', detail: 'Cherry preferences', icon: 'ph-fill ph-gear-six', thumbnails: [] };
      case 'about': return { title: 'About Cherry', detail: 'Version and credits', icon: 'ph-fill ph-info', thumbnails: [] };
    }
  }
  $: heading = describePage($pageStore, homeGreeting);
  $: headingArtwork = thumbnailSources(heading.thumbnails, 64);

  /**
   * Signed-out / welcome view: keep only the native window controls (and the
   * draggable bar), hiding the menu button, which has nothing to act on without
   * a session.
   */
  export let minimal = false;
  /** Narrow layout: show the hamburger that opens the sidebar drawer. */
  export let narrow = false;

  // Below this width the page's play/shuffle/options buttons leave the bar:
  // they would squeeze the title, and the page header has the same buttons.
  // Measured on the whole bar (not the space left beside them), so hiding
  // them cannot make them fit again and flicker back.
  const PAGE_ACTIONS_MIN_WIDTH = 640;
  let barWidth = 0;
  function trackBarWidth(node: HTMLElement) {
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => { barWidth = entry.contentRect.width; });
    observer.observe(node);
    return { destroy: () => observer.disconnect() };
  }
  // 0 = not measured yet: show them rather than flash them in.
  $: pageActionsFit = barWidth === 0 || barWidth >= PAGE_ACTIONS_MIN_WIDTH;
  export let drawerVisible = false;
  export let onMenu: () => void = () => {};

  let windows = typeof navigator !== 'undefined' && /Windows/.test(navigator.userAgent);
  let macos = isMacDesktop();
  let linux = isLinuxDesktop();
  type CaptionButton = 'minimize' | 'maximize' | 'close';
  /** The big player runs under the bar and keeps its top controls here: the
   *  bar goes see-through and sits above the player (which otherwise covers
   *  its z-20 buttons). */
  $: overPlayer = !minimal && $playerExpanded;
  $: navButtons = [
    { view: 'search', label: 'Search', icon: 'ph-magnifying-glass', active: $searchOpen },
    { view: 'home', label: 'Home', icon: 'ph-house', active: $pageStore.view === 'home' },
    { view: 'explore', label: 'Explore', icon: 'ph-compass', active: $pageStore.view === 'explore' },
  ] as const;
  $: pillTitle = $pageStore.view === 'explore' ? 'Explore' : heading.title;
  /** The expanded player covers the page, so navigating closes it. */
  function navigate(view: 'search' | 'home' | 'explore') {
    if ($playerExpanded) playerExpanded.set(false);
    go(view);
  }
  $: hasLeftControls = $settingsStore.windowControls && (macos || (linux && $nativeTitlebar.left > 0));
  let maximized = false;
  onMount(() => {
    let disposed = false;
    let stop = () => {};
    void (async () => {
      if (!isDesktop() || disposed) return;
      const platform = await window.cherryDesktop?.invoke<string>('desktop_platform');
      windows = platform === 'windows';
      macos = platform === 'macos';
      linux = platform === 'linux';
      desktopPlatform.set(windows ? 'windows' : macos ? 'macos' : linux ? 'linux' : 'other');
      const win = getCurrentWindow();
      maximized = await win.isMaximized();
      const unlisten = await win.onResized(() => { void win.isMaximized().then(value => { if (!disposed) maximized = value; }); });
      if (disposed) unlisten(); else stop = unlisten;
    })().catch(console.error);
    return () => { disposed = true; stop(); };
  });

  if (isDesktop()) {
    void getCurrentWindow()
      .isMaximized()
      .then((value) => (maximized = value))
      .catch(() => undefined);
  }

  async function minimize() {
    if (isDesktop()) await getCurrentWindow().minimize();
  }
  async function toggleMaximize() {
    if (!isDesktop()) return;
    await getCurrentWindow().toggleMaximize();
    maximized = await getCurrentWindow().isMaximized().catch(() => maximized);
  }
  async function close() {
    if (isDesktop()) await getCurrentWindow().close();
  }

</script>

<!-- Phosphor's caret-left in its bold weight (the regular polyline at stroke
     24 instead of 16), inline rather than shipping the whole bold icon font
     for one glyph. Disabled when there is nowhere to go back. -->
{#snippet backButton(style: string)}
  <button
    class="{style} flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white transition-colors disabled:cursor-default disabled:opacity-40"
    title="Back" aria-label="Back" disabled={!$canGoBack && !$playerExpanded}
    onclick={() => { if ($playerExpanded) playerExpanded.set(false); else back(); }}
  >
    <svg viewBox="0 0 256 256" class="h-[18px] w-[18px]" aria-hidden="true" data-back-glyph>
      <polyline points="160 208 80 128 160 48" fill="none" stroke="currentColor" stroke-width="24" stroke-linecap="round" stroke-linejoin="round" />
    </svg>
  </button>
{/snippet}

{#snippet menuButton()}
  <button
    class="cherry-nav-button flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-lg leading-none text-white transition-colors"
    title={$sidebarDrawerOpen ? 'Close menu' : 'Open menu'} aria-label={$sidebarDrawerOpen ? 'Close menu' : 'Open menu'} aria-expanded={$sidebarDrawerOpen} onclick={onMenu}
  >
    <i class="ph ph-list block leading-none" aria-hidden="true"></i>
  </button>
{/snippet}

{#snippet captions(buttons: CaptionButton[])}
  {#if buttons.length}
    <div class="relative z-40 flex h-full shrink-0 items-stretch" class:win-caption={windows} data-desktop-drag-region>
      {#each buttons as button}
        <button class="caption-button flex w-[46px] items-center justify-center text-white {button === 'close' ? 'caption-close hover:bg-[#c42b1c]' : 'hover:bg-white/10'}"
          title={button === 'minimize' ? 'Minimize' : button === 'close' ? 'Close' : maximized ? 'Restore' : 'Maximize'}
          aria-label={button === 'minimize' ? 'Minimize' : button === 'close' ? 'Close' : maximized ? 'Restore' : 'Maximize'}
          onclick={button === 'minimize' ? minimize : button === 'close' ? close : toggleMaximize}>
          {#if windows}<span class="win-glyph" aria-hidden="true">{button === 'minimize' ? '\uE921' : button === 'close' ? '\uE8BB' : maximized ? '\uE923' : '\uE922'}</span>
          {:else}<i class={button === 'minimize' ? 'ph ph-minus text-lg' : button === 'close' ? 'ph ph-x text-xl' : maximized ? 'ph ph-copy text-sm' : 'ph ph-square text-sm'} aria-hidden="true"></i>{/if}
        </button>
      {/each}
    </div>
  {/if}
{/snippet}

<!-- The header is the OS window drag handle: dragging moves the window and a
     double-click maximizes/restores it. -->
<!-- svelte-ignore a11y_no_static_element_interactions : header starts a native window drag -->
<!-- Navigation sits below modal backdrops; account/window controls stay above. -->
<header
  use:trackTitlebarOffset
  use:trackBarWidth
  use:watchPlayerTabs={overPlayer}
  data-desktop-drag-region
  data-titlebar
  class:macos
  class:has-left-controls={hasLeftControls}
  class:linux-native={linux}
  class:over-player={overPlayer}
  data-video-controls={overPlayer ? '' : undefined}
  style:padding-left={hasLeftControls ? macos ? 'var(--mac-titlebar-inset)' : 'calc(var(--native-controls-left, 0px) + 8px)' : undefined}
  class="absolute inset-x-0 top-0 flex h-12 items-center gap-2"
>
  {#if !minimal}
    <!-- Solid, accent-tinted bar; the page scrolls underneath it. -->
    <div class="cherry-topbar-backdrop" aria-hidden="true"></div>
  {/if}
  <!-- Navigation and page identity stay together in both sidebar layouts. -->
  {#if !minimal}
    <div class="cherry-topbar-navigation relative flex min-w-0 flex-1 items-center {narrow && drawerVisible && !$settingsOpen && !$searchOpen ? 'z-40' : 'z-20'}">
      <!-- Menu (narrow), Search, Home and Explore, then Back and the page title together in one 32px pill. -->
      {#if narrow && !$playerExpanded}{@render menuButton()}{/if}
      <!-- Search on its own circle, then Home and Explore in one pill like
           the Back-and-title pill beside them: they share its background and
           only show their own circle on hover. -->
      <!-- Over the big player only Back stays at the left. -->
      {#if !overPlayer}
      <div class="flex shrink-0 items-center gap-1.5" role="group" aria-label="Navigation">
        {#each navButtons as item, index (item.view)}
          {#if index === 0}
            <button
              class="cherry-nav-button flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-base leading-none transition-colors {item.active ? 'text-white' : 'text-zinc-300'}"
              aria-current={item.active ? 'page' : undefined}
              title={item.label} aria-label={item.label} onclick={() => navigate(item.view)}
            >
              <i class="{item.active ? 'ph-fill' : 'ph'} {item.icon} block leading-none" aria-hidden="true"></i>
            </button>
          {/if}
        {/each}
        <div class="cherry-topbar-pill cherry-nav-pill flex h-8 shrink-0 items-center rounded-full" data-nav-pill>
          {#each navButtons.slice(1) as item (item.view)}
            <button
              class="flex h-8 w-9 shrink-0 items-center justify-center rounded-full text-base leading-none transition-colors {item.active ? 'text-white' : 'text-zinc-300 hover:text-white'}"
              aria-current={item.active ? 'page' : undefined}
              title={item.label} aria-label={item.label} onclick={() => navigate(item.view)}
            >
              <i class="{item.active ? 'ph-fill' : 'ph'} {item.icon} block leading-none" aria-hidden="true"></i>
            </button>
          {/each}
        </div>
      </div>
      {/if}
      <div class="cherry-topbar-pill flex h-8 min-w-0 max-w-[28rem] items-center gap-1 rounded-full" data-topbar-pill>
        {@render backButton('cherry-pill-back')}
        {#if $playerExpanded}
          <!-- Over the big player: only Back (it collapses the player). -->
        {:else}
          <!-- Just the title (no detail line); Explore is titled "Explore".
               Hidden when the row gets narrow, leaving Back (see style). -->
          <div class="cherry-topbar-identity flex min-w-0 items-center gap-1.5 pr-3" aria-label="Current page">
            {#if $pageStore.view === 'home' || $pageStore.view === 'settings' || $pageStore.view === 'about' || $pageStore.view === 'explore' || $pageStore.view === 'library' || ($pageStore.view === 'browse' && !$pageStore.entity.kind)}
              <img src={logoUrl} alt="" draggable="false" class="h-5 w-5 shrink-0" />
            {:else if headingArtwork.length}
              <img use:artwork={{ urls: headingArtwork }} alt="" draggable="false" class="h-5 w-5 shrink-0 object-cover {$pageStore.view === 'artist' || ($pageStore.view === 'browse' && $pageStore.entity.kind === 'profile') ? 'rounded-full' : 'rounded'}" />
            {:else}
              <span class="flex h-5 w-5 shrink-0 items-center justify-center text-base leading-none text-white" aria-hidden="true"><i class="{heading.icon} block leading-none"></i></span>
            {/if}
            <span class="min-w-0 truncate text-[12px] font-semibold leading-4 text-white" title={pillTitle}>{pillTitle}</span>
          </div>
        {/if}
      </div>
    </div>
  {/if}

  {#if overPlayer && !$playerTabsBelow}
    <!-- The big player's view tabs, centred (the left and right
         groups both grow from zero, so they balance). -->
    <div class="cherry-topbar-player relative z-20 flex shrink-0 justify-center" data-player-tabs>
      <PlayerViewTabs />
    </div>
  {:else if overPlayer}
    <!-- Too narrow: the right group would run over them, so the tabs get a
         row of their own under the bar (the player starts below it). Inside
         the header, they fade with it over idle video. -->
    <div class="cherry-topbar-player absolute inset-x-0 top-full z-20 flex justify-center" data-player-tabs data-player-tabs-below>
      <PlayerViewTabs />
    </div>
  {/if}

  <!-- Right: the big player's video controls, the page's actions and the
       window controls. -->
  <div class="cherry-topbar-actions relative z-40 ml-auto flex h-full items-center justify-end gap-2 {overPlayer ? 'min-w-0 flex-1 basis-0' : 'shrink-0'} {!macos && (!isDesktop() || !$settingsStore.windowControls || linux) ? 'pr-3' : ''}">
    {#if overPlayer}
      <VideoControls />
    {/if}
    {#if !minimal && !$playerExpanded && $pageActions && pageActionsFit}
      {@const actions = $pageActions}
      <!-- The page's header buttons, at the right of the bar. -->
      <div class="flex shrink-0 items-center gap-1.5" role="group" aria-label="Page actions">
        {#if actions.play}
          <button class="cherry-nav-button flex h-8 w-8 items-center justify-center rounded-full text-base text-white transition-colors disabled:cursor-default disabled:opacity-40"
            title="Play" aria-label="Play" disabled={actions.disabled} onclick={() => actions.play?.()}>
            <i class="ph-fill ph-play leading-none" aria-hidden="true"></i>
          </button>
        {/if}
        {#if actions.shuffle}
          <button class="cherry-nav-button flex h-8 w-8 items-center justify-center rounded-full text-base transition-colors disabled:cursor-default disabled:opacity-40 {actions.shuffleActive ? 'text-[var(--color-accent2)]' : 'text-zinc-200'}"
            title="Shuffle play" aria-label="Shuffle play" disabled={actions.disabled} onclick={() => actions.shuffle?.()}>
            <i class="ph ph-shuffle leading-none" aria-hidden="true"></i>
          </button>
        {/if}
        {#if actions.extra}
          {@const extra = actions.extra}
          <button class="cherry-nav-button flex h-8 w-8 items-center justify-center rounded-full text-base transition-colors {extra.active ? 'text-[var(--color-accent2)]' : 'text-zinc-200'}"
            title={extra.label} aria-label={extra.label} onclick={(event) => extra.onclick(event)}>
            <i class="{extra.icon} leading-none" aria-hidden="true"></i>
          </button>
        {/if}
      </div>
    {/if}
    {#if !minimal && !$playerExpanded}
      <!-- New developer log entries (developer tools on only). -->
      <DevLogPill />
    {/if}
    {#if !minimal && !$playerExpanded && $queueSidebarFits}
      <!-- Shows or hides the queue sidebar; the choice is saved
           (queueCollapsed) and the sidebar shows by default. Only offered
           when the window has room for it. -->
      <button
        class="cherry-nav-button flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-base leading-none transition-colors {$queueSidebarVisible ? 'text-white' : 'text-zinc-300'}"
        title={$queueSidebarVisible ? 'Hide queue' : 'Show queue'} aria-label="Queue sidebar"
        aria-pressed={$queueSidebarVisible} data-queue-toggle
        onclick={() => updateSettings({ queueCollapsed: $queueSidebarVisible })}
      >
        <i class="{$queueSidebarVisible ? 'ph-fill' : 'ph'} ph-sidebar-simple block -scale-x-100 leading-none" aria-hidden="true"></i>
      </button>
    {/if}
    {#if !minimal && !overPlayer}
      <AccountButton shape="round" menuAlign="right" />
    {/if}
    {#if isDesktop() && windows && $settingsStore.windowControls}
      {@render captions(['minimize', 'maximize', 'close'])}
    {/if}
  </div>
</header>

<style>
  /* Player controls hosted here use the title bar's control tone. */
  header { --player-header-background: var(--chrome-control-background); }
  /* The row takes the 8px inset from the window edge (left window controls
     already add it through the header's padding). */
  .cherry-topbar-navigation { padding-left: 8px; gap: 6px; container-type: inline-size; }
  header.has-left-controls .cherry-topbar-navigation { padding-left: 0; }
  /* One control: the pill has the buttons' fill; Back inside it only shows
     the hover fill, so the pill does not look doubled at its left end. */
  .cherry-topbar-pill { background: var(--chrome-control-background); }
  .cherry-nav-pill > button:hover { background: var(--chrome-control-hover-background); }
  /* Too little room for a readable title (menu + 3 buttons + Back take
     about 190px of the row): the pill shrinks to the plain Back button. */
  @container (max-width: 300px) {
    .cherry-topbar-pill .cherry-topbar-identity { display: none; }
  }
  .cherry-topbar-pill :global(.cherry-pill-back:hover:not(:disabled)) { background: var(--chrome-control-hover-background); }
  .caption-close:hover { color: white; }
  .cherry-topbar-backdrop { transition: opacity 300ms cubic-bezier(0.37, 0, 0.63, 1); }
  header.over-player { z-index: 35; transition: opacity 150ms cubic-bezier(0.37, 0, 0.63, 1); }
  /* Idle video in the big player (videoControls): the whole bar,
     the window buttons Cherry draws included, fades with the controls. */
  :global(.cherry-shell[data-video-idle]) header.over-player { opacity: 0; pointer-events: none; }
  /* Hidden, it is no drag region either: Electron sends no pointer events
     over those, so hovering the top of the player would not bring it back. */
  :global(.cherry-shell[data-video-idle]) header.over-player,
  :global(.cherry-shell[data-video-idle]) header.over-player :global(*) { -webkit-app-region: no-drag; }
  header.over-player .cherry-topbar-backdrop { opacity: 0; }
  /* Over the big player's art or video the bar is see-through, so its
     controls take the player's light wash (and text shadow, app.css). */
  header.over-player {
    --chrome-control-background: var(--player-glass);
    --chrome-control-hover-background: var(--player-glass-hover);
    --player-header-background: var(--player-glass);
  }
  @media (prefers-reduced-motion: reduce) { .cherry-topbar-backdrop { transition: none; } }
  header.linux-native { padding-right: var(--native-controls-right, 0px); }

  header.macos {
    padding-right: 16px;
    gap: 16px;
  }
  header.macos .cherry-topbar-identity { gap: 10px; }
  header.macos .cherry-topbar-actions { gap: 12px; }
</style>
