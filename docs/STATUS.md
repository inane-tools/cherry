# Status

Last updated 2026-12-17. Current release: **2.4.1 Wakkanai** (tag `v2.4.1`,
pushed 2026-12-12); **2.4.2** prepared (version, CHANGELOG, metainfo and
docs/releases/2.4.2.md done; not committed or tagged).
Test baseline (2026-12-17, Windows): typecheck clean; 683 unit + 194 UI + 112
node tests passing, with 1 platform-only node test skipped (the Windows-only
test on Linux, the KDE MPRIS test on Windows); `npm run test:smoke` last
passed 2026-12-12 (not re-run for the 2.4.2 lyrics work).

## Done

- 2.4.2 polish (2026-12-17):
  - Licenses: `public/licenses/ipadic.txt` (NAIST/ICOT text from MeCab's
    repository); build writes `licenses/third-party-notices.txt` (see
    DECISIONS), `build/notices/@bufbuild__protobuf.txt` for the one bundled
    package with no license file. About credits mpris-service, kuromoji.js,
    IPADIC (NAIST-2003), WanaKana, and points to the licenses folder.
  - Romaji only on screen: LyricsView and VideoLyrics call
    `watchLyricsReading()`; only Japanese lines go to the worker; idle 30 s.
  - Memory: caches checked, all bounded (lyrics/credits/streams/contexts 32,
    theme 40, cache.ts 48); object URLs released. Nothing else changed.
  - Discord art: `services/discordArt.ts` sizes Google art to 512 and picks
    maxresdefault, hq720 or sddefault after checking it loads (else
    hqdefault), cached per video; osStatus finds the art before reading state.
  - Settings default playlist art: `addablePlaylists.ts` fills empty art
    when `playlistStore` changes (the list was enriched only once, on load).
  - Big player Queue: art beside the queue at >= 960 px wide, audio only
    (`data-queue-layout="beside-art"`), same frame as the lyrics'.
  - Logs: `logs/242-*.txt`, `logs/notices-build.txt`.
- 2.4.2 lyrics (2026-12-17, unreleased; see DECISIONS):
  - `videoTiming.ts`: reads the song/video `segmentMap` from /next wrappers
    (`playlistPanelVideoWrapperRenderer.counterpart[0].segmentMap.segment`,
    either orientation) and `retimeLyrics` moves whole lines (and their word
    timing) onto the video. `getVideoTiming` (tracks.ts) reuses the player's
    cached /next of the song. lyrics.ts in video mode: synced lyrics timed to
    the video, else the album track's synced lyrics (song from `currentItem`;
    LRCLIB synced, else YouTube's) retimed, else as before.
  - Order (lyrics.ts): synced first. LRCLIB (`lyricsTiming.ts`: exact
    `/api/get`, then `/api/search` by `baseTitle` with the same artist and
    length within 2s, accepted by words vs YouTube's via `lyricsMatch`, Dice
    bigrams >= 0.5, or by plain title when YouTube has none), then YouTube's
    timed lyrics, then LRCLIB plain, then YouTube plain. A failed YouTube
    request falls back to LRCLIB's plain text instead of an error.
  - Word timing: `parseLrc` reads enhanced LRC word tags (`<mm:ss.xx>`, only
    on a line with one line tag) into `LyricLine.words`. LyricsView fills
    the active line's `[data-word]` spans (`actions/wordFill.ts`, one frame
    loop per line; words `aria-hidden`, line text in `.sr-only`);
    VideoLyrics' caption fill follows `wordsProgress`. Setting
    `lyricsWordTiming` (default on).
  - Romaji: `core/romaji.ts` (`readLine`: kuromoji tokens grouped into words
    with their inflections, copula and helper verbs apart, は/へ/を as
    wa/e/o, ー doubled; `hasJapanese` = some kana), worker
    `infra/romaji/romajiWorker.ts` (@patdx/kuromoji, fetches `kuromoji/*.dat.gz`
    from `document.baseURI`, gunzips with DecompressionStream), client
    `infra/romaji/romaji.ts` (one worker, ended after 30 s idle),
    service `services/lyricsRomaji.ts` (`lyricsReading` store keyed to the
    Lyrics object, WeakMap cache, only with `lyricsRomanized` on). Vite
    plugin `kuromojiDictionary` in vite.config.ts serves the dictionary in
    dev and emits it to `dist/kuromoji/`. LyricsView shows `<ruby>` under
    each word; with the word fill on a word-timed line, a romaji line below.
    Checked in the browser pane against the dev server (dictionary load and
    reading in ~0.3 s) and in a production build (12 files, 17 MB; worker
    32 KB). Not checked in the packaged app (`cherry://app/kuromoji/`).
  - Credits: LRCLIB, YouTube Music and a Romaji note in Lyrics providers;
    kuromoji.js, IPADIC and WanaKana in the open source list;
    `public/licenses/kuromoji.txt`.
  - Logs: `logs/romaji-*.txt`, `logs/lyrics-*.txt`.
- 2.4.1 Wakkanai (2026-12-12): the big player's view memory. The automatic
  Lyrics view (video on, song without a video) kept its "automatic" flags when
  the user clicked the Lyrics tab over it, so the next song with a video, or
  missing lyrics, switched away from the user's pick. Reopening the player on
  the same song skipped the fallback (once per song) and showed the art, and
  turning video off left the automatic Lyrics up. PlayerBar now treats the
  view equal to the saved pick (`playerPanelOf($settingsStore)`) as never
  automatic, re-decides the fallback on open only if it was on screen when
  the player closed, and returns to the pick when video turns off. Tests in
  `tests/ui/bigPlayerLyrics.test.ts` (4 new, failing on 2.4.0). Restart,
  collapse/re-expand and the narrow/wide tab rows were checked and already
  restored the saved view; the queue sidebar's tabs are separate
  (`queueTab`) and do not touch it.
- 2.3.1 Nayoro (2026-11-11): released the fixes for known bugs 1–5 (notes in
  `docs/releases/2.3.1.md`). Typecheck and the full suite were re-run on
  Windows before tagging. The tag build (Actions run 42958530843) passed all
  jobs and published the release with NSIS, AppImage, Flatpak, both DMGs and
  the updater YAMLs. The fixes:
  - Scrobble time is accrued from wall-clock deltas on each tick and each
    player state change (gaps over 90 s are ignored as sleep/clock jumps), and
    the previous track is checked before a track change. The offline-queue
    flush is time-based (every 60 s) instead of every 60th tick.
  - Tray click, tray "Show Cherry" and MPRIS raise use
    `electron/raise-window.mjs` (`restore()` before `show()`).
  - `setQueueState` keeps a saved `order` only if it is a permutation of the
    item indices.
  - `SettingsView` login polls carry a `loginAttempt` token; a poll that
    resolves after Cancel, a new attempt or sign-out is dropped.
  - `removeTrackFromPlaylist` returns the `setVideoId` it removed and
    `recordPlaylistRemoval(playlist, track, entryId)` records it in
    `confirmedRemovals`.
- 2.3.0 Nayoro (2026-11-10): one-page Settings with section chips (Account,
  Appearance, Player, Integrations, Data, Shortcuts, About, reordered in 2.4;
  Integrations/Shortcuts collapsed), glass surfaces, account panel in the
  sidebar, experimental visualizer and video background. The first tag build
  failed because the macOS-only branch of the smoke test in `electron/main.mjs`
  clicks Settings UI. The tag was moved to the fix.
- 2.2.1 (2026-11-10, 3fac0b6), from `cherry-fixes.patch` and the second review:
  - Sleep timer fade now follows the current media element, fades from the
    stored volume and cancels a pending load.
  - `prev()` on a restored/unloaded track restarts it (uses
    `playerStore.positionSeconds`, goes through `seekTo(0)`).
  - Last.fm timestamp of restored tracks is set when playback starts.
  - Removed a duplicate `'updater-state'` entry in `electron/preload.cjs`.
  - Truncated playlists/albums are no longer cached (`loadAllRows` reports
    `complete`; truncated results go to `truncatedResults`).
  - Removed tracks no longer reappear on reload (`confirmedRemovals` in
    `playlists.ts`).
- First Claude review covered `electron/` (main, preload, policy, network),
  `player.ts`, `sleepTimer.ts`, `scrobble.ts` and a codebase-wide smell scan.
  The security posture (IPC sender checks, host allowlist, redirect
  revalidation, sandboxed renderer, CSP) looked solid.

## In progress

- 2.4.0 Wakkanai (started 2026-12-01). Release docs written 2026-12-10:
  CHANGELOG `[2.4.0] — 2026-12-10` (the Unreleased notes folded into one
  section describing the final state; superseded intermediate entries
  dropped), `docs/releases/2.4.0.md`, metainfo `<release 2.4.0>`. Version
  already 2.4.0 in package.json/lock. Committed, pushed to main and tagged
  `v2.4.0` on 2026-12-10 after typecheck, the full suite and the smoke test
  passed on Windows. Website (inane.tools /cherry) goes out after the tag
  build publishes. `cherry-youtubei/` (youtubei.js dev cache) is gitignored.
  - Done: Settings layout tweaks. Order is now Account, Integrations,
    Appearance, Player, Experimental, Data, Shortcuts, About (chips match).
    The visualizer and video background moved out of Player into a new
    collapsed `ExperimentalSettings.svelte` (`settings-experimental`). The
    brand account list is collapsed and opens from the account header (name/
    avatar); `SettingsSection` gained `onToggle`/`expanded` for a header that
    toggles part of the body, and header buttons (refresh, sign out) no longer
    bubble into a header toggle. Smoke selectors unaffected (Integrations `h2`
    and its collapse toggle are unchanged). Not checked visually: the web
    preview needs the first-run disclaimer accepted.
  - Done: sidebar runs to the window bottom (`.cherry-sidebar-rail-full`,
    8px bottom padding; the narrow drawer keeps the player clearance). The
    compact player and its fade start at `--cherry-sidebar-inset` (min 8px).
    The account button is now the first tile in the Main navigation card
    (before Search), a `rounded-lg` square filled by the avatar; the old
    bottom Account card and the name/handle row are gone (name is in the
    tooltip). `AccountButton`'s `expanded` prop became `wide` (shares the
    icon row in the full layout). Not checked visually.
  - Done: solid chrome. The top bar backdrop (always shown except on the
    signed-out gate, 1px bottom edge), the left sidebar cards
    (`.cherry-sidebar-rail .cherry-sidebar`, drawer included, library fades
    too, inset 1px edge) and the compact player bar (`.compact-player-shell`
    `::before`, no gradient or blur, inset 1px edge; the expanded player and
    queue rail stay glass) use `--chrome-behind` on the shell: by default
    `--chrome-base` = accent at `--shell-wash-strength` into the surface (plain
    surface with no-gradients or `has-page-banner`). On banner pages
    `entityBackdrop` (options `colourUrl`, `opacity` from EntityHeader) reads
    the banner's average top-quarter colour through the relay
    (`services/bannerColour.ts`, cached, desktop only; `meanColour` in
    themeColor.ts) and sets `--topbar-banner`/`-opacity`/`-weight` and
    `data-topbar-banner` on the shell, which mixes them into `--chrome-behind`;
    the weight follows the banner's mask behind the top bar as it scrolls, and
    the sidebar takes the same colour. One owner at a time across page swaps. `Titlebar`'s
    `scrolled`/`showBackdrop` and App's `pageScrolled` were removed. None of
    this was checked visually. The banner part (`entityBackdrop`,
    `data-topbar-banner`, `has-page-banner`) was removed later; see the
    artist/profile header entry.
  - Done: the expanded player and its video frame are edge to edge below the
    title bar (`inset-x-0 top-12 bottom-0`, no `rounded-t-3xl` or shadow;
    the square art lost its `shadow-lg` too, and the full-window
    `bg-scrim/40` dimming layer was removed, since it only darkened the title
    bar). "Next up" moved from the expanded header to the title bar:
    `components/NextUpHeading.svelte` (from `upNext`; same art + two-line
    look as the page identity, detail "Next up · artists") replaces the page
    identity while `$playerExpanded`; the header keeps an empty left cell so
    the view tabs stay centred. `tests/ui/nextUpHeading.test.ts` covers it.
  - Done: title bar back-button spacing, 8px everywhere. `.cherry-topbar-
    navigation` gap 8px (was 24px in compact). The back slot ends at the
    button: 40px (8px window inset) in every sidebar layout (the compact
    override that centred it over the icon column and lined the title up with
    the content edge is gone), 32px after left window controls, whose header
    padding is controls + 8px (Linux, unchanged; `--mac-titlebar-inset`, was
    +16px; the macOS smoke check needs only >= the 78px control width).
    The back button draws an inline SVG of Phosphor's bold caret-left
    (polyline, stroke 24) rather than adding the bold font, which
    `scripts/icons.test.mjs` keeps out; it is always shown, disabled with
    nowhere to go back. `tests/ui/titlebarBack.test.ts`.
  - Done: sidebar side setting `sidebarSide: 'left' | 'right'` (Appearance,
    "Sidebar side" radiogroup; the layout previews mirror). The shell gets
    `data-sidebar-side`; app.css derives `--cherry-inset-left/right` from the
    measured `--cherry-sidebar-inset`. The rail row is `flex-row-reverse` on
    the right (DOM order kept); the content column, main padding, queue rail
    (`right: --cherry-inset-right`), compact player + fade, Up next panel and
    carousel bleed/paging fallbacks use the side insets. Sidebar: resize
    handle on the inner edge with the drag mirrored, tooltips (anchored by
    `right` on the right side, so they keep their width) and the New /
    account menus open towards the content; the narrow drawer slides in from
    the sidebar's side. Not checked visually.
  - Done: experimental settings `bigPlayerRedesign` and `playerBarRedesign`
    (default off, Experimental section). No redesign exists yet: they only set
    `data-design="redesign"` (else `current`) on `.expanded-player` and
    `.compact-player-shell` as the hook for the new designs. First piece of
    the big player redesign: with it on, the expanded header (view tabs,
    `VideoControls`, collapse) is not rendered; the title bar shows the tabs
    centred (`.cherry-topbar-player`; nav and actions both `flex-1 basis-0`)
    and `VideoControls` before the window controls, with Next up on the left
    and the back button as collapse. Tabs are now
    `components/PlayerViewTabs.svelte`, shared by both. In video mode the
    title bar controls do not auto-hide like the old header did.
  - Done: the inline sidebar is flush (`cherry-sidebar-rail-full`: no
    `px-2`/`gap-2`, square cards, 48px top so it meets the title bar, 0
    bottom; `--chrome-edge` hairline on the content side and between nav and
    library). The narrow-mode drawer keeps rounded, spaced cards. The
    compact player keeps an 8px gap: left `inset-left + 8px`, right
    `max(inset-right + 8px, inset-right + queue rail)`. The compact rail is
    56px (`w-14`, was 72): 40px tiles with 8px on every side, matching the
    cards' `p-2`; `queueSidebar.ts` reserves 56. Tests: `sidebarPins.test.ts`,
    `queueSidebar.test.ts`.
  - Done: full-height sidebar. `core/windowControls.ts`
    (`windowControlsOnSide`: macOS left, Windows right, Linux from the
    overlay insets, none with `windowControls` off or on the web) and a
    `desktopPlatform` store in `platform.ts` (UA guess, corrected by the
    Titlebar's `desktop_platform` call). App sets
    `data-sidebar-full-height` (inline sidebar, player not expanded, no
    controls on that side); app.css drops the rail's 48px top and moves the
    `[data-titlebar]` header to `left/right: var(--cherry-inset-*)`. The nav
    card is a drag region in its gaps; with the extended title bar (no nav
    card) the sidebar top has no drag area. Not checked visually. Tests:
    `windowControls.test.ts`, `ui/sidebarFullHeight.test.ts`.
  - Done: flush pinned queue. `QueueSidebar` drops `px-2`/`rounded-2xl`;
    `.cherry-queue-rail-full` shares the sidebar's 48px top/0 bottom and
    gets an inset left hairline. App sets `data-queue-full-height` (queue
    visible, player not expanded, no controls on the right per
    `windowControlsOnSide`): rail top 0, title bar `right: inset-right +
    queue-rail`, and the queue header (`data-queue-header`) is a drag
    region. CompactPlayer right is `inset-right + queue-rail + 8px`. Tests:
    `ui/queueChrome.test.ts`, `ui/sidebarFullHeight.test.ts`.
  - Done: resizable pinned queue. Setting `queueWidth` (default 320);
    `queueSidebar.ts` has `clampQueueWidth` (260–480), `queueWidthLimit`
    (window − left rail − 540 page), `queueResizeWidth` (live drag) and
    `queueSidebarWidth` (drag ?? saved), which App uses for the queue rail,
    inset and scrollbar. Visibility uses the saved width only, so the queue
    cannot vanish mid-drag. Handle on the left edge like the sidebar's.
    Tighter: header `pt-3 pb-2`, 17px title, 28px buttons/chip; list `px-2
    pb-2`, `mb-2` sections (rows unchanged at 50px; the virtual list tests
    rely on it). Tests: `queueSidebar.test.ts`, `ui/queueChrome.test.ts`.
  - Done: in the extended title bar Search is its own 32px circle and
    Home/Explore share one 32px pill (`cherry-topbar-pill cherry-nav-pill`,
    `data-nav-pill`; 36×32 transparent buttons,
    a hover circle in `--chrome-control-hover-background`,
    `aria-current="page"` on the current view). A Material-style connected
    group (spaced pieces, full-circle morph) was tried and dropped. Test:
    `ui/titlebarBack.test.ts`.
  - Done: full-width player bar. CompactPlayer is `absolute inset-x-0`,
    square, `bottom: COMPACT_PLAYER_INSET` (now 0), with a top hairline
    (`inset 0 1px 0 --chrome-edge`) instead of the ring. App sets
    `--cherry-player-height` (measured height, 0 while expanded); the flush
    sidebar and queue rails pad their bottom by it. The drawer and the page
    still use `--cherry-player-clearance`. Test: `ui/compactPlayerBar.test.ts`.
  - Done: compact queue restyle (QueueHeader, QueueList; shared by the
    pinned queue, popup and big player). Header 48px: title as a tab with an
    accent underline, 32px transparent icon buttons, the "N queued" chip
    dropped (count is the title's tooltip). List: bold 14px `h3` headings
    "Now playing" and "Next from: <source>" (source is a link; "Next up"
    without one, and only when something is upcoming), 40px art,
    `rounded-md` rows, playing title in `--color-accent2`, no tinted
    now-playing box, no drag-handle icon (rows still drag). Rows stay 50px
    for the virtual list. Tests: `ui/queue.test.ts`.
  - Done: Lyrics tab in the pinned queue. `queuePanelTab` store
    (queueSidebar.ts). QueueHeader takes `tab`/`onTab` and shows a Queue |
    Lyrics tablist (clear button only on Queue; sr-only "Queue" h2 keeps the
    collapse-before-title order). QueueSidebar renders `LyricsView expanded
    transparent compact` (same `lyricHighlight` and eased auto-scroll, 17px
    lines) on the Lyrics tab, which falls back to Queue in video mode.
    While the queue is pinned: CompactPlayer hides the lyric line,
    PlayerBar skips the untimed-lyrics prompt, PlaybackExtras' button
    toggles the tab (pressed = Lyrics tab), and lyrics.ts loads lyrics for
    the open tab. Tests: `ui/queueChrome.test.ts`, `ui/lyricsButton.test.ts`.
  - Done: Song tab in the pinned queue (`QueueSongInfo.svelte`; tabs are
    Queue | Lyrics | Song, Lyrics hidden in video mode). Cover asks for
    `hiResThumbnail(…, 960)` first (falls back to the supplied sizes; no
    source name above it), title, ArtistsLine, an artist button (name only,
    round picture from `artistAvatar.ts`: the artist page's thumbnails via
    the cached `getArtistPage`, once per browseId; `openArtist`) and album
    button (name, song-art cover; both arts are circles) (`openTrackAlbum`, which looks the album up
    when only its name is known), then a Credits card: `core/credits.ts`
    `creditPeople` turns role sections into people with roles (track
    artists first as "Main artist"; "Performed by" → Performer etc.; splits
    "A, B; C" but keeps "Label, Inc."; drops Source), first 4 shown, "Show
    all" opens SongCreditsDialog. `loadTrackCredits`/`trackCreditsStore` in
    songCredits.ts fetch per video (cached 32). No Follow buttons (no
    subscribe API). Tests: `core/credits.test.ts`, `ui/queueSongInfo.test.ts`,
    `ui/queueChrome.test.ts`.
  - Done: Appearance regrouped (Theme; Colour = accent source + Colour
    intensity; Layout = sidebar, "Pin the queue to the side", "Show window
    buttons"; Zoom with Reset). Colour intensity maps onto the stored
    switches: Neutral = gradients off/tint off, Subtle = on/off (default),
    Rich = on/on; tint-without-gradients reads as Rich. Previews use fixed
    theme neutrals so Neutral never looks tinted. Player regrouped: Lyrics
    (line toggle; "Lyrics source" radio for `lyricsLookupEnabled`, always
    available because the button and big player use it too), Video ("Video
    fit" radio for `videoLetterboxing`), Player bar buttons (preview +
    labelled chips). New settings `playerShowNext`/`playerShowVolume`
    (default on) and `playerShowVideo`/`playerShowAddToPlaylist`/
    `playerShowMore` (default off) gate CompactPlayer buttons; More options
    opens the track menu at the button. Tests: `ui/settingsAppearance.test.ts`,
    `ui/compactPlayerBar.test.ts`.
  - Done: Settings is a page (`{ view: 'settings' }` in history). In
    navigation.ts: `settingsOpen` (derived from `pageStore`),
    `openSettings` (`openPage`), `closeSettings` (Back, else Home);
    overlays.ts re-exports them, so shortcuts/tray/gate callers are
    unchanged. App renders `SettingsView` in `<main>` when signed in;
    `SettingsOverlay` only while signed out (over the gate, `dialog` prop:
    old wash and chip offsets). As a page the chips stick at `top-0`:
    sticky offsets count from inside the scroller padding, and `<main>`
    pads 48px for the title bar (`top-12` pinned them 48px too low, so the
    "pinned" check never matched and they had no fill). `pinnedTop()` reads
    the padding for the fill check and `jumpTo`. Sidebar resizing is no longer blocked on Settings (only Search).
    smoke.mjs still opens Settings from the gate (the overlay path); not
    re-run. Tests: `navigation.test.ts`, `ui/settingsPage.test.ts`,
    `ui/sidebarPins.test.ts`.
  - Done: collapse button before the pinned queue's title (`onCollapse`,
    `ph-arrow-line-right`). It sets the new `queueCollapsed` setting rather
    than turning off `queueSidebar`, so CompactPlayer keeps the queue
    button. `queueSidebarFits` (on + room) and `queueSidebarVisible` (fits
    and not collapsed). The popup (UpNextPanel) shows "Pin queue to the
    side" (`onPin`, `ph-arrow-line-left`, also before the title) when it fits and is collapsed;
    the Appearance toggle clears `queueCollapsed`. Tests:
    `queueSidebar.test.ts`, `ui/queueChrome.test.ts`.
  - Done: profile personal mix card (BrowseView aside). 80px (`h-20`, 64px
    art) so, bottom-aligned with the 144px cover, it clears the banner the
    row overlaps by 56px (the old ~104px card ran into it). Art is the mix
    shelf's only; without it an accent tile with a shuffle icon (was the
    profile picture again). Arrow-up overlay and 10px "Private" replaced by
    a lock + "Made for you" and a caret. Aside `w-60` (was 64). Tests:
    `ui/profilePage.test.ts`.
  - Done: `.cherry-glass` (toasts, compact-player lyrics, AppMenu,
    ContextMenu, Dropdown, sidebar tooltip, volume and sleep popovers,
    dialogs, AuthGate, search panel) is the sidebar chrome: `--chrome-behind`
    fill, `--chrome-edge` as an inset outline (they keep their drop shadows),
    no blur, eased with the chrome. The chrome variables are defined on
    `:root` too for surfaces outside the shell. Untouched: dialog scrims
    (`backdrop-blur` behind modals), the expanded player's glass layer and
    its blurred control buttons. Test: `src/lib/ui/glassSurface.test.ts`.
  - Done: queue chrome. The pinned queue card (`.cherry-queue-rail
    .cherry-sidebar`) and the player bar's queue popup (`.cherry-upnext-panel`)
    share the sidebar's `--chrome-behind` fill, edge and colour transition.
    The pinned rail is `cherry-queue-rail-full` (8px bottom); App sets
    `--cherry-queue-rail` on the shell and CompactPlayer's right edge and fade
    add it. Test: `tests/ui/queueChrome.test.ts`. The surface-colour fade
    behind the compact player (CompactPlayer) was removed afterwards.
  - Done: the player bar's seek track (`.compact-player-info`, its unplayed
    part) is `--chrome-behind` mixed with 7% white and 8% accent
    (`--seek-track-tint`, 0% under `no-gradients`) plus an inner top shadow,
    so it reads as sunken into the bar; it eases with the chrome colour. The
    inline `tintedBackground` override is gone (`--chrome-behind` already
    follows tinting).
  - Done: without a backdrop, EntityHeader is a compact header
    (`data-entity-compact`: `pt-2 mb-8`, 144px `rounded-xl` cover beside the
    heading, stretched to its height). CollectionHeading (no eyebrow): 28px
    title below a row of bold chips: kind (`data-collection-kind`), counts
    (`data-collection-meta-chip`, the one that truncates) and
    `CreatorLabel.svelte` (24px chip, 20px avatar or initial; a button when
    it links: album artist → artist page, playlist creator →
    `openBrowseCard` with the header's `authorTarget`, profile or artist),
    one-line description at the top; buttons at the bottom
    (`justify-between`). List header labels uppercase again. The avatar comes
    from the page header (`authorAvatar`: facepile face, else strapline
    thumbnail; `authorTarget`: the facepile's browse command, else a UC run)
    via `getPlaylistMeta` → `Playlist.authorAvatar/authorTarget` and
    `AlbumPage.artistAvatar` (cache keys `creator-v5`, `plays-v3`).
    A boxed `.cherry-chrome-card` version was tried and dropped.
  - Done: collection page restyle. `components/CollectionHeading.svelte`
    (accent eyebrow, title, dot-separated meta with a byline slot, description,
    actions slot) replaces the chips in Playlist, Album and Mix. Play is an
    accent `h-10` pill, the rest 40px `cherry-nav-button` circles (Save too).
    EntityHeader without a backdrop: `pt-2 sm:pt-6`, `mb-8`, `gap-6`,
    `rounded-xl` cover, text aligned to the cover bottom. TrackRow (also
    Search): `rounded-xl px-3`, chrome-control hover, 13px medium title,
    tabular index and `w-12` duration, speaker icon while playing; the list
    header is sentence case with a cover spacer and clock icon. Row height
    stays 52px (TrackList's virtual rows). Tests: `collectionHeading.test.ts`,
    `trackList.test.ts`.
  - Done: artist and profile headers use the compact EntityHeader with
    CollectionHeading (kind + subtitle chips; centred against the art when
    there are no buttons; profile actions as h-10 pills, the first playback
    one in the accent; personal-mix aside kept, `self-end`). A banner is a
    `rounded-2xl` card (`data-entity-banner`, h-44/sm:h-56) above the row,
    the round avatar overlapping it by 56px with a surface ring and the text
    starting below the card. No page washes the window now: `pageBanner.ts`
    is removed and the shell always has its accent wash. The old backdrop is
    deleted too: EntityHeader's backdrop branch and its `backdrop` and
    `condensed` props, `actions/entityBackdrop.ts` (+ test), the
    `data-topbar-banner` / `has-page-banner` / `chrome-instant` CSS.
    `bannerColour.ts` stays (the big player's title bar colour). Tests:
    `entityHeader.test.ts`, `collectionHeading.test.ts`.
  - Done: playlist, album and mix pages drop the blurred-cover backdrop
    (`EntityHeader backdrop={false}`) and are no longer banner pages
    (`services/pageBanner.ts`, used by App; since removed), so they keep the shell's accent
    wash and the chrome follows the song accent. Artist and profile keep
    their banner. Tests: `pageBanner.test.ts`, `entityHeader.test.ts`.
  - Done: the extended title bar (`titlebarPageActions`) also puts Search,
    Home and Explore (32px round, `role=group "Navigation"`) first, then
    Back and the page title (no detail; "Explore" on Explore; 20px art,
    4px after Back, 6px gaps, 12px right padding; hidden by a container
    query under 300px of row, leaving Back) in one 32px pill (`data-topbar-pill`;
    "Next up" over the current big player, Back alone over the redesign; no
    back slot, the row takes the 8px inset), and `AccountButton
    shape="round"` in the right-hand actions,
    always shown (navigating collapses the expanded player). Sidebar drops
    its whole nav card then. With `bigPlayerRedesign` there is no "Next up"
    at all (NextUpChip removed 2026-12-08) and the title bar's identity spot
    is empty while expanded. Tests:
    `titlebarBack.test.ts`, `sidebarPins.test.ts`, `nextUpHeading.test.ts`.
  - Done: experimental `titlebarPageActions` (default off). Playlist, Album
    and Mix views put `use:publishPageActions` (actions/publishPageActions.ts)
    on their header button row; it writes `services/pageActions.ts` (play,
    shuffle, shuffleActive, disabled, extra = playlist options or save,
    newest page owns it). The title bar shows them as 32px round buttons
    in its right-hand actions area, before the window controls (hidden with
    the expanded player). Setting label: "Extended title bar functionality". Tests:
    `pageActions.test.ts`, `titlebarBack.test.ts`, `mixPage.test.ts`. Not
    checked visually, including macOS/Linux left controls.
    While it is open (not in video mode) `actions/playerTopbar.ts` reads the
    cover's average top colour (`readBannerColour`, 160px variant) and sets
    `data-topbar-player`, `--topbar-player` and `--topbar-player-dim` (55%
    with the lyrics/queue panel) on the shell; app.css mixes them like the
    player's layers (cover, black veil, popover glass at `--glass-tint`).
    The three chrome surfaces ease `background-color` over 300ms (like the
    root token transition) except under `no-accent-transition` or while the
    shell has `chrome-instant`, which entityBackdrop sets during a scroll
    (150ms idle) so the bar tracks the banner (`chrome-instant` since
    removed with the backdrop). Not checked visually.
  - Done: the smoke test moved from `electron/main.mjs` (748 → ~470 lines) to
    `electron/smoke.mjs` (`smokeCommands`, `runSmokeTest`). `main.mjs` imports
    it only with `--smoke-test`. It still ships, because the smoke test runs
    against the packaged build.
  - Done: the tray context menu is rebuilt only when its inputs change
    (playing, hasTrack, shuffle, repeat, first 30 pins). `electron/tray-menu.mjs`
    + `tray-menu.test.mjs`. Track/title updates no longer rebuild it.
  - Done: `InnertubeClient.ts` (1714 lines) split into `innertube.ts` (client
    core, 210), `streams` (230), `search` (200), `library` (230), `pages` (320),
    `playlistEdits` (270), `tracks` (290). `InnertubeClient.ts` is now a barrel
    that re-exports exactly the old public names, so importers and test mocks
    are unchanged. `resetInnertubeClient` clears the stream and playback-context
    caches through `onInnertubeReset` hooks (no circular imports); a new
    `playback.test.ts` case covers it.
  - Done: `SettingsView.svelte` (1399 lines) split into a 102-line view (chips,
    scroll tracking, open state) and `src/lib/ui/views/settings/`: Account
    (362), Appearance (284), Player (86), Integrations (300), Data (106),
    Shortcuts (29), Developer (47), About (155) + `openExternal.ts`. Markup is
    unchanged, so the smoke-test selectors still match. Settings links
    Account→Data (sign-out refreshes the data size) and Data→Account (Clear
    everything clears the message) via `bind:this`; two new UI tests in
    `settingsLogin.test.ts` cover them.
  - Done: `player.ts` (1126 lines) split into `player.ts` (866: media element,
    `loadCurrent`/`loadGeneration`, controls; still the public import and
    re-exports the rest), `playerState.ts` (28, stores), `mediaHandoff.ts` (35,
    previous element kept until the next plays) and `osStatus.ts` (254, OS media
    session, Discord, pause clear, window title). The load/race logic was not
    touched. `osStatus` exposes `setDiscordAwaitingPlayback` and
    `pushOsStateSoon` (seek debounce); a new `discordPresence.test.ts` case
    covers the seek push.
  - Done: `PlayerBar.svelte` (826 lines) split into `PlayerBar.svelte` (555:
    expanded player, shared cover/lyrics prompt/Up Next), `CompactPlayer.svelte`
    (235, the floating bar and its styles) and `VolumeControl.svelte` (61, mute +
    hover slider, used by both). `fmt` became `core/playbackTime.ts` (tested) and
    the compact inset is `COMPACT_PLAYER_INSET` in `layout.ts`. Checked by an
    element-by-element A/B (position, size, colour, opacity) of both views at
    1000 and 600 px against the old file.
  - Done: `Sidebar.svelte` (715 lines) split into `Sidebar.svelte` (375: rail,
    navigation, resize, fades, drag state), `SidebarRow.svelte` (104, playlist or
    pin row; exports `rowClass`), `SidebarFolder.svelte` (167, folder header and
    children) and `sidebarDrag.ts` (127, drop targeting and `planDrop`, with 5
    new tests). Same DOM (classes, text, geometry) in full/compact layouts with
    folders open and closed; drop indicators land in the same places.
  - Done: `playlists.ts` (575 lines) split into `playlists.ts` (467, library,
    open playlist, edits; still the public import) and `homeFeed.ts` (134, the
    home feed, filters and "load more"). `invalidateLoads` calls
    `resetHomeFeed`; a new test covers a pending "load more" being dropped by a
    reload on the same channel.
  - Done: `rawHome.ts` (562 lines) split into `rawHome.ts` (336, home shelves;
    re-exports the rest), `rawPageHeader.ts` (152, `scanPageHeader`) and
    `rawScan.ts` (91, `textOf`/`thumbnailsOf`/`findFirst`/`browseTarget`/
    `isNoiseSegment`). Pure move, covered by the existing scanner tests.
  - Done: the extended title bar is the only title bar. Setting
    `titlebarPageActions` and its Experimental toggle are gone; Titlebar
    drops the old back-slot/two-line-identity branch and `NextUpHeading`
    (deleted with its test), and Sidebar drops its nav card (and its
    drag-region CSS). Old saved settings keep a harmless unused key.
    Tests: `titlebarBack.test.ts`, `sidebarPins.test.ts`.
  - Done: the big player's Queue tab (`PlayerViewTabs`) always shows, also
    with the pinned queue visible; PlayerBar no longer forces the panel
    back to Art then. Test: `titlebarBack.test.ts`.
  - Done: playback start fixes (songs failing to start or starting slowly;
    no logs or failing songs were given, so these come from reading the code).
    `streams.ts`: uses `getBasicInfo` (/player only) instead of `getInfo`,
    which also awaited a WEB /next request nothing reads, so a /next failure
    discarded a playable response for every client. Each client attempt has
    a deadline (`CLIENT_ATTEMPT_MS`, 7 s) so a hung client falls through to
    the next one instead of using up the player's 30 s deadline. A `refresh`
    (the player's one retry after a rejected URL) tries the client that made
    the rejected URL last and drops it as the preferred client; before, the
    retry went to the same client first. `player.ts` `warmup()` also builds
    the player-script client when signed in. Tests in
    `videoStreams.test.ts` and `player.test.ts`. Not checked against live
    YouTube.
  - Done (2026-12-08): capped audio-only URLs. Some songs failed with "no
    supported source". Probed live (signed out, Node + youtubei.js): WEB is
    SABR-only; YTMUSIC's and ANDROID_VR's adaptive URLs serve only the first
    ~1.07 MB, and any range reaching past it, including the media element's
    `bytes=0-`, gets 403 (on two of the three songs probed).
    YTMUSIC/ANDROID itag 18 served the whole file. `streams.ts`
    `refusesFullFile` asks the media proxy for the last 1 KB of an audio-only
    format over `CAPPED_STREAM_BYTES` (1 MB). On 403 it skips that client's
    adaptive URLs. A network error or timeout (4 s) keeps the URL. If every
    client is capped, the error says so. Test: `cappedStreams.test.ts`
    (fails on the old code). Not checked in the app (the preview is behind
    the first-run disclaimer) and not checked signed in, where the formats
    may differ.
  - Done (2026-12-08): the same cap in video mode. Probed: ANDROID_VR (tried
    first for video) was capped on both songs probed and refused its
    itag 18 from the first byte. YTMUSIC was capped on one (its itag
    18 is whole) and uncapped on the other. `streams.ts` now tail-checks the
    largest supported adaptive file before `toDash` (a capped client builds
    no manifest) and checks each progressive video candidate
    (`refusesFullFile(..., checkStart)`: the first KB when the length is
    unknown). So a capped song plays YTMUSIC's 360p and an uncapped one gets
    YTMUSIC HD. Costs one or two small requests per client tried. Test:
    `cappedVideoStreams.test.ts` (fails on the old code). `videoStreams.test.ts`
    stubs `fetch`. Not checked in the app. The video client order is now
    YTMUSIC, ANDROID_VR, WEB, TV, ANDROID (VR used to lead; it was capped on
    every video probed). A 360p file still does not end the HD search, so a
    video where YTMUSIC is capped still asks VR.
  - Checked (2026-12-08): two more songs from a user's dev log failed with
    media error 4 `DEMUXER_ERROR_COULD_NOT_OPEN`, and the cache-bypassing
    retry failed the same way 0.2 s later. Probed signed out: the same cap
    (YTMUSIC/ANDROID_VR adaptive audio 206 at the start, 403 at the tail and
    on `bytes=0-`; WEB has no URLs), and YTMUSIC's itag 18 is served whole,
    which the current resolution order picks. A 403 through the media proxy
    surfaces as that demuxer error. The fast identical retry fits a build
    without the client-demotion and `refusesFullFile` fixes. No code change;
    needs a re-run on a restarted app, signed in.
  - Done (2026-12-08): a third song failed the same way (the recovery load
    and its retry both failed within 0.2 s); unknown whether that build had
    the fixes above.
    Probed: same cap, and ANDROID_VR's itag 18 refused from byte 0. Audio
    mode never checked progressive files, so a client that hands out a
    refused itag 18 (possible signed in) was used unchecked, and retries
    landed on refused URLs again. `streams.ts` now checks every candidate:
    progressive files with `checkStart` (one small request per song), and on
    403 tries the next format. Test: `cappedStreams.test.ts` "skips a
    progressive file the CDN refuses from the first byte" (fails on the old
    code). Open: the retry's client demotion remembers only the last
    rejected client, so a second retry can return to the first one. Not
    checked signed in.
  - Done (2026-12-08): two more songs failed the same way on a dev app
    started after the change above (Vite serves the current source), so
    that change was not the cause. Running the real `streams.ts` resolution
    in Node (signed out, a vitest config in the scratchpad) picks YTMUSIC
    itag 18 for both songs, and that URL answers `bytes=0-` with 206 and an
    MP4 header. So the failing URLs come from the signed-in responses or the
    relay path, neither visible here. Changes: `refusesFullFile` now has
    modes. `whole` (every playback candidate) sends the media element's own
    `bytes=0-` and reads only the headers, instead of the tail or first KB.
    `tail` (the DASH manifest check) is unchanged. Any 4xx counts as refused,
    not just 403. Test: "checks the request the media element makes"
    (fails on the old code); the capped-stream tests' CDN mock now treats an
    open range as reaching the end. Diagnostic: with developer tools on, a
    media `error` logs `Source check (itag, client): HTTP status, type,
    size` (the same `bytes=0-` request; never the URL). Test in
    `player.test.ts`. Next failure log should say whether the URL is
    refused (4xx) or the bytes are unreadable (206).
  - Done (2026-12-09): the real cause. The new dev log line showed
    `Source check (itag 18, client WEB_REMIX): HTTP 502, text/plain`: the
    502 is the `cherry-media` handler's own catch, not the CDN. The media
    relay was `createMediaFetch((url, o) => net.fetch(url, o))`, and
    `fetchAllowed` sends `redirect: 'manual'`. Electron's `net.fetch` throws
    "Redirect was cancelled" in that mode (checked in Electron), and
    googlevideo often 302s a stream to another `rr…googlevideo.com` server.
    So every redirected stream (progressive, and DASH segments: the "HD
    fell back" warnings) failed. The API relay already avoided this with
    `createChromiumFetch` (`net.request`). Fix: `network.mjs`
    `createMediaRelay(net)` builds the media relay on `createChromiumFetch`,
    and `main.mjs` uses it. Checked in Electron against a live signed-out
    URL that redirects: 302 to another googlevideo host, then 206 video/mp4
    with an MP4 header. Test: `network.test.mjs` "the media relay follows
    a googlevideo redirect" (fails with the `net.fetch` relay). Needs a
    restart of `npm run dev` (main-process change). The earlier
    capped-stream and refused-file checks stay: they were probed in Node,
    whose fetch follows redirects, so they hold. Not checked over a long
    playback through `net.request` (pause/resume of the body).
  - Done: queue sidebar toggle in the title bar. Setting `queueSidebar` and
    its Appearance toggle are gone (also from `electron/migration.mjs`), so
    `queueSidebarFits` is just room; `queueCollapsed` (default false, saved)
    is the only switch. Titlebar shows a `data-queue-toggle` button
    (`ph-sidebar-simple`, mirrored; `aria-pressed`) right before
    AccountButton when it fits and the big player is closed. QueueHeader
    drops `onCollapse`/`onPin`; CompactPlayer's queue button follows
    `playerShowQueue` only. Tests: `queueSidebar.test.ts`,
    `ui/titlebarBack.test.ts`, `ui/queueChrome.test.ts`,
    `ui/settingsAppearance.test.ts`.
  - Done: account menu brand-account switcher. `AppMenuAction` gains
    `submenu` (shown in place of the menu with a `data-app-submenu-back`
    row; ArrowRight opens, ArrowLeft/Escape go back) and `checked`
    (`menuitemradio`). AccountButton adds "Switch account" when signed in
    with more than one channel (same filter as Settings → Account) and
    switches with `selectChannel` + `reloadAll`. Test:
    `ui/accountButton.test.ts`.
  - Done: PlaybackExtras hides the lyrics button while the queue sidebar is
    visible (it used to switch the sidebar's Lyrics tab). The expanded
    player has nothing else gated on the sidebar (the Queue tab was fixed
    earlier; CompactPlayer is not rendered while expanded). Test:
    `ui/lyricsButton.test.ts`.
  - Done: the queue popup (UpNextPanel) has Queue | Song tabs (local state,
    back to Queue on close); QueueSongInfo and ArtistsLine take
    `onNavigate` so links close the popup. Test: `ui/queueChrome.test.ts`.
  - Done: queue tabs ordered Song, Lyrics, Queue (QueueHeader; the popup
    passes `queueFirst` for Queue, Song and keeps its unsaved tab). The tab is
    saved as setting `queueTab` (default 'song'); `queuePanelTab` is now a
    store over it whose `set` updates the store at once and saves. Video
    mode shows Queue in place of Lyrics without changing the saved tab.
    Tests: `queueSidebar.test.ts`, `ui/queueChrome.test.ts`.
  - Done: theme colour animations in sync. Cause: the chrome (`.cherry-topbar-backdrop`,
    sidebars, queue, popups, `.cherry-glass`, compact player) and every
    `.transition-colors` element ran their own colour transition on values
    derived from the root tokens, which already animate (300ms); each frame
    restarted them, so they finished late. Now: no chrome background
    transitions; theme.ts `markThemeChanging()` sets `html.theme-changing`
    for `THEME_TRANSITION_MS` (300) + 50ms on every committed accent and
    app.css zeroes `.transition-colors` then; accentWash crossfade 240 → 300ms;
    the title bar's big-player colour is one `color-mix` by registered
    `--topbar-player-mix` (plus `--topbar-player`, `--topbar-player-dim`)
    eased on the shell, and playerTopbar holds a new colour until PlayerBar's
    `presentationStarted` (the same moment the art and accent change). AppMenu
    uses `menuReveal` like ContextMenu. Other durations checked and left:
    dialogs 150/220 in, 120/140 out; popovers 160–200; page fades 160. Not
    checked visually. Tests: `theme.test.ts`, `ui/themeTransitions.test.ts`,
    `actions/playerTopbar.test.ts`.
  - Done: Settings uses the logo in the title bar pill (Titlebar identity).
    Redesigned big player (`bigPlayerRedesign`): PlayerBar's bottom controls
    are a `[data-big-bar]` grid like CompactPlayer's (`big-bar-transport`,
    `big-bar-info` 60px pill with the invisible seek range and accent fill,
    `big-bar-extras`: sleep, volume, fullscreen), one row from a 760px
    container, info on top below that. The current design is unchanged.
    Not checked visually. Tests: `ui/bigPlayerRedesign.test.ts`,
    `ui/titlebarBack.test.ts`.
  - Done: redesigned big player under a see-through title bar. PlayerBar
    `overlayTopbar` (redesign && expanded): player and video frame `top-0`
    (player `pt-12`, none in fullscreen) plus a `data-topbar-scrim`;
    Titlebar `header.over-player` (z 35, backdrop opacity 0 over 300ms).
    Video shade `top-[55%] from-black/70 via-black/25` in the redesign.
    `videoControls` takes `idleMs` and `hideOnLeave`; the redesign uses
    1500ms and hides on leave, with 150ms/200ms fades. Not checked visually.
    Tests: `actions/videoControls.test.ts`, `ui/bigPlayerRedesign.test.ts`,
    `ui/titlebarBack.test.ts`.
  - Done: video mode (redesign) top shade `data-video-top-shade` (`top-0`,
    behind the title bar, 30%, same stops as the bottom; the audio-mode
    `data-topbar-scrim` is not shown in video mode), and the title bar hides with the
    controls: `videoControls` `shell: true` uses the `[data-page-content]`
    shell as the area (listeners, controls, menus, focus; `data-video-idle`
    on the shell too); Titlebar marks `header.over-player`
    `data-video-controls` and fades it on `.cherry-shell[data-video-idle]`.
    Windows caption buttons are renderer-drawn, so they go too; macOS
    traffic lights would need a native visibility call (not added); Linux
    native overlay buttons stay (agreed compromise). Hovering the bar:
    Electron sends no pointer events over drag regions, so `videoControls`
    treats a pointer last seen within the bar + 24px (or leaving into it)
    as on the bar and does not hide; the hidden bar is `no-drag` so moving
    to the top shows it again. While held on the bar, `videoControls` polls
    `cursorInside` every 250ms (new `window:cursor-inside` command: main.mjs
    `pointInBounds(screen.getCursorScreenPoint(), window.getBounds())`,
    pure helper in policy.mjs) and hides once the cursor is off the window;
    any pointer event stops the poll. Restart `npm run dev` for it. Tests:
    `electron/policy.test.mjs`, `actions/videoControls.test.ts`,
    `ui/bigPlayerRedesign.test.ts`, `ui/titlebarBack.test.ts`.
  - Done: over the redesigned big player (`playerControls`) Titlebar drops
    the Navigation group and AccountButton; Back (pill), PlayerViewTabs,
    VideoControls and the window buttons stay. Test: `ui/titlebarBack.test.ts`.
  - Fixed: videoControls kept `overControls` from a hovered title-bar
    button after the pointer crossed the drag region and left the window,
    so the poll's hide was refused. The poll now clears it, and a failed
    `cursorInside` falls back to hiding.
  - Done: redesigned big player drops its Next up chip and header row (a
    12px spacer stays). Over it the title bar's controls take the bar's
    own style: `titlebar` on PlayerViewTabs (text pill like the nav pill:
    h-8 label buttons, current view white on the hover fill) and on
    VideoControls (h-8 round button, white when on; Dropdown `compact`).
    They use
    `--player-glass` (app.css: surface 65%, light 85%) with a 16px blur, as
    does the bottom bar's title pill. Tests: `titlebarBack`,
    `bigPlayerRedesign`.
  - Done: lyrics in video mode. `lyrics.ts` looks up in video mode with the
    video's duration and keeps only synced LRCLIB results (no YouTube
    provider, no plain; cache key gets `:video`). The video guards are gone
    from PlaybackExtras, CompactPlayer, QueueSidebar and PlayerViewTabs.
    PlayerBar: `panelCovers` (Queue, or Lyrics outside video mode) drives
    the dim and the video auto-hide; Lyrics in video mode renders
    `components/VideoLyrics.svelte` (caption line + next line). Tests:
    `lyrics.test.ts`, `ui/bigPlayerRedesign.test.ts`.
  - Done: the redesigned big player graduated. `bigPlayerRedesign` is gone
    (settingsRepo, Experimental toggle); PlayerBar keeps only the big-bar
    row, no header row (h-3 spacer), always `overlayTopbar` and the shell
    videoControls options; Titlebar `playerControls = !minimal &&
    $playerExpanded` and no "Next up" in the pill. PlayerViewTabs and
    VideoControls have only the title-bar style. New `bigPlayerAutoHide`
    (default true; Settings → Player → Video "Hide controls while
    watching") gates videoControls `enabled`. Tests: `bigPlayerRedesign`,
    `titlebarBack`, `settingsAppearance`.
  - Done: video captions moved from the Lyrics view to a toggle. Video mode
    has no Lyrics view again (PlayerViewTabs, PlayerBar resets it to art);
    `settings.videoLyrics` (default true) shows `VideoLyrics` on the Video
    view, toggled by `[data-video-lyrics-toggle]` in `.big-bar-extras`
    (video mode only). The line fills via `actions/lyricProgress.ts`
    (`--progress` from the media element's time each frame, inline
    background-clip text so wrapped lines fill in order). The no-lyrics
    note fades after 1s. `.video-lyrics-host` translates by the measured
    big-bar height while `data-video-idle`.
  - Done: caption legibility and swap. VideoLyrics stacks the current and
    next line as one pair in a single grid cell (`.caption-stack`, with a
    radial shade behind it) and swaps pairs with `captionIn`/`captionOut`
    (transitions.ts: rise 22px + scale .94→1 in 340ms; lift 18px + fade in
    240ms). Line 26/34px extrabold; sung part accent2 80% + white; unsung 78%
    white; three drop-shadows.
  - Done: captions animate per line. VideoLyrics renders a keyed window
    (last started line ±1) where each line keeps its element and changes
    role (past / current / next); `roleStyle` sets transform + opacity
    (next = current at scale .5 at the bottom, current lifted by the next
    line's measured height, past lifted and faded) and CSS transitions
    them (420ms). New lines enter with `captionIn` (rise 22px + fade);
    `captionOut` only fades. Test: "grows the next lyric into the current
    one" (`ui/bigPlayerRedesign.test.ts`).
  - Done: optimization pass over the 2.4 work (2026-12-08).
    - `lyricProgress` takes `running`; VideoLyrics passes `current &&
      playing`, so only the sung line of a playing track runs a rAF loop
      (was one loop per shown line, paused too). Others paint once per update.
    - `videoControls` no longer starts the `window:cursor-inside` poll while
      disabled (audio big player, paused, auto-hide off), and stops it when
      it becomes disabled.
    - app.css: the `--topbar-player*` transitions (inherited registered
      properties) moved from `.cherry-shell` to `.cherry-shell
      .cherry-topbar-backdrop` (opacity included, since it replaces the
      Titlebar fade), so easing restyles one element, not the app.
    - theme.ts `applyAccent` skips `theme-changing` and the token writes when
      every token already has its value (`surfaceTint()` returns values, ''
      = remove). Same-album tracks no longer restart the window transition.
    - lyrics.ts `sync` reads store values kept by its subscriptions instead
      of nine `get()` calls per player tick (derived stores recomputed each).
    - `artistAvatars` bounded to `ARTIST_AVATARS_MAX` (64).
    - Removed: write-only `openArtistStore`/`openAlbumStore` (catalog.ts) and
      `canGoForward` (navigation.ts); `overlayTopbar` (PlayerBar, always
      `$playerExpanded`) and `playerControls` (Titlebar, same as
      `overPlayer`); stale "redesign"/"Next up chip" comments; a
      `backdrop-blur` on VideoControls' button that `header.over-player`
      already overrode.
    - Left alone: `playerBarRedesign` (an inert experimental hook, kept on
      purpose); the root `@property` theme tokens (the one 300ms clock, a
      design choice; they restyle the document per frame for 300ms per
      colour change); caption `drop-shadow` x3 (only 2-3 lines); the
      duplicated cubic ease in `lyricHighlight`/LyricsView; stale keys of
      removed settings left in users' settings files.
  - Done: big player controls without backdrop blur (2026-12-08). The big
    bar's info pill, the view tabs and the title bar's pill/buttons/video
    quality dropdown over the player dropped `backdrop-filter` (it re-blurred
    the video under them every frame). `--player-glass`/`-hover` are back to
    a light wash, `--color-white` 12%/20% (was `--color-surface` 65%/80%,
    85%/95% in light mode; the ramp flip handles light now), and
    `--player-text-shadow` (0 1px 3px, `--color-black` 55%) is set on
    `.expanded-player [data-big-bar]` and `header[data-titlebar].over-player`.
    Captions are outside both (text-shadow would paint over their clipped
    fill). Not checked visually. Test: `ui/playerGlass.test.ts`.
  - Done: video only in the big player (2026-12-08). player.ts
    `wantsVideo()` = `videoPreferred && playerExpanded` drives loadCurrent,
    prefetch and the recovery key; `videoPreferred` (saved) is the choice.
    A module-level `playerExpanded` subscription runs `followPlayerView`,
    which reloads the current entry from `positionSeconds` (autoplay if
    playing/loading) when expanding or collapsing changes the media:
    `loadedForVideo` records what the last load looked for, `noVideoFor`
    the queue entry with no counterpart (no reload for it). `setVideoMode`
    while collapsed only saves the choice; startup restore no longer
    preloads video (the player starts collapsed). Removed the compact bar's
    Video button (`playerShowVideo`, its Settings chip and preview icon) and
    the experimental `videoBackground` (App backdrop host, toggle, CSS);
    icons regenerated (`ph-film-strip` dropped). Collapsing a playing video
    reloads the audio stream, so expect a short handoff (mediaHandoff keeps
    the old element until the new one plays). Not checked visually. Tests:
    player.test.ts "video only in the big player" (player tests now open the
    big player in beforeEach), `ui/compactPlayerBar.test.ts`,
    `ui/settingsAppearance.test.ts`.
  - Done: player Dropdown caret uses `text-current` (was zinc-500;
    `ui/dropdown.test.ts`). Caption shade moved from one wide radial on
    `.caption-stack` to a blurred pill per line (`.caption-shaded`, line is
    w-fit; glyph drop-shadows moved to `.caption-fill`). Video shades
    top/bottom from-black/85 via-black/40; audio top scrim from-black/50.
  - Done: Settings buttons are pills (`rounded-full cherry-nav-button`;
    accent and rose ones rounded-full), segmented choices use the chip
    look (`bg-white text-black` when chosen), and Dropdown's default
    variant is a `cherry-nav-button` pill. Preview cards (rounded-xl) and
    text inputs are unchanged. Test: `ui/settingsAppearance.test.ts`.
  - Done: Appearance previews reworked. Theme, Colour intensity and Accent
    colour are `.cherry-segmented` pill switches (app.css; chosen = white,
    text-only colour transition so themeTransitions.test holds) in one
    flex-wrap row, each radio with a split circle (`splitCircle` snippet;
    `themeHalves`, `intensityHalves`; Song art = cropped cover + accent;
    Custom = conic rainbow). The window mock-up snippets and option icons
    are gone. Test: `ui/settingsAppearance.test.ts`.
  - Done: Appearance layout controls reworked (no preview, no Layout
    heading; `[data-appearance-layout]`): two `.cherry-segmented` switches (headings "Playlist bar":
    Full/Compact, "Playlist bar alignment") and "Window buttons" (Show /
    Hide), all `.cherry-segmented` (replaces the Toggle row).
  - Done: Player settings lost the Lyrics group: the `lyricsLookupEnabled`
    setting is gone (lyrics.ts always tries LRCLIB, then YouTube Music;
    migration no longer imports it) and the "Lyric line above the player
    bar" toggle is gone (`lyricsEnabled` stays, set by the lyrics button).
  - Done: Player settings use headed `.cherry-segmented` switches: "Video
    fit" (Fit / Fill → `videoLetterboxing`) and "Controls while watching"
    (Hide / Show → `bigPlayerAutoHide`); "Player bar buttons" heading in the
    same style; no uppercase h3s or helper notes. Test:
    `ui/settingsAppearance.test.ts`.
  - Done: Developer options always visible, moved into the Experimental
    section as a "DevTools" group (description "Developer options, never
    worn... [ also experimental features, things here will be broken ]").
    It was briefly renamed Developer, then back to Experimental
    (`#settings-experimental`, `ExperimentalSettings.svelte`). The
    `developerUnlocked` setting, the five-tap logo unlock and
    `toggleDeveloperOptions` are gone; `devToolsEnabled` alone gates
    `openDevTools` and F12. Tests: `devtools.test.ts`,
    `ui/settingsAppearance.test.ts`.
  - Done: About is ordered Cherry card, Contributors & Open Source,
    Disclaimer. Inside the credits: Contributors (`CommunityCredits.svelte`,
    Jannuary's avatar bundled as `src/lib/assets/jannuary.jpg`), Open source
    software, then Lyrics providers (`LyricsProviders.svelte`). The Bluesky
    button, `src/lib/assets/bluesky.svg` and its credits entry are gone.
    Test: `ui/settingsAppearance.test.ts`.
  - Done: Keyboard shortcuts moved from Settings (section and chip gone,
    `ShortcutsSettings.svelte` deleted) to `ShortcutsDialog.svelte`, opened
    by the account menu's "Keyboard shortcuts" item. Test:
    `ui/accountButton.test.ts`.
  - Done: the Cherry card shows `src/lib/assets/inane-logo.png` (colour,
    not inverted) in place of the `inane.svg` wordmark (AuthGate still uses
    the wordmark); Updates moved out of the card into its own "Updates"
    `SettingsSection` (UpdateSettings lost its inner heading and top margin).
  - Done: About split into its own page: `Page { view: 'about' }`,
    `go('about')`, `views/AboutView.svelte` (wraps `AboutSettings`),
    title bar "About Cherry". Reached from the account menu's "About Cherry"
    item and the `[data-about-link]` card at the end of Settings. Updates
    stays in Settings (`#settings-updates` section and chip, after Data);
    the update menu item opens Settings. The About chip is gone; the signed-out Settings
    panel (`dialog`) keeps `AboutSettings` inline. Tests:
    `ui/aboutPage.test.ts`, `navigation.test.ts`, `ui/accountButton.test.ts`.
  - Done: account menu groups (dividers via new `separated` on
    `AppMenuAction`): Profile, Switch account | Settings, Keyboard shortcuts |
    Developer (only with dev tools on), About Cherry (app icon via new
    `image`), Quit. Settings was kept although the first requested order left
    it out: it has no other menu entry (only Ctrl+,). The menu no longer
    passes a footer (the version/logo strip is gone; `AppMenu` still
    supports `footer`/`branded`).
    Build number: new Vite define `__CHERRY_BUILD_NUMBER__` =
    `GITHUB_RUN_NUMBER` on CI, else git short hash (`release.ts`
    `buildNumber`/`buildLabel`/`versionName`). Settings `[data-about-link]`
    shows the logo, "About Cherry <version> <codename>" and "Build N"
    (smoke selectors unaffected). Tests: `ui/accountButton.test.ts`,
    `ui/appMenu.test.ts`, `ui/settingsAppearance.test.ts`, `release.test.ts`.
  - Done: developer log, `services/devLog.ts` (started in `App.svelte`):
    200-entry ring buffer of player `error` status, first stream failure in
    `loadCurrent` (before the retry), media element errors and any
    `console.warn/error('[cherry] …')` (wrapped, so `streams.ts` needs no
    import). No-op while `devToolsEnabled` is off; turning it off clears it.
    `DevLogDialog.svelte` lists it with Copy (plain text via `copyText`) and
    Clear. `DevLogPill.svelte` in the top bar (before `[data-queue-toggle]`,
    hidden over the big player) shows the unseen count and the latest entry,
    truncated at `max-w-64`, full text in `title`; clicking opens the log.
    Tests: `devLog.test.ts`, `ui/devLogDialog.test.ts`,
    `ui/devLogPill.test.ts`, `ui/titlebarBack.test.ts`,
    `ui/accountButton.test.ts`.
    `icons.css` regenerated for `ph-bug` / `ph-list-magnifying-glass`.
    Not checked visually (first-run disclaimer blocks the preview).
  - Done (2026-12-08): big player lyrics. In `PlayerBar.svelte`, video on
    (`videoPreferred`) with `videoMode` off once the load settles (the "No
    video" state) switches `expandedPlayerPanel` from `art` to `lyrics`
    when `videoLyrics` is on, once per queue entry (`lyricsFallbackFor`),
    never from Queue, and not when `lyricsStore` is missing/error; an
    automatic switch that then finds no lyrics goes back to Art. The
    existing reset (videoMode on → Art) handles the next song with video.
    The Lyrics view at window width >= 960px (`LYRICS_BESIDE_ART_MIN_WIDTH`,
    `svelte:window` innerWidth) puts the square art (shared `squareArt`
    snippet, 25rem `art-frame`, so the same 22rem cap) beside the lyrics in
    a `max-w-[68rem]` column; narrower keeps the single `max-w-2xl` column.
    Tests: `tests/ui/bigPlayerLyrics.test.ts` (5 of 6 fail with the change
    disabled). Not checked visually (first-run disclaimer blocks the
    preview). Logs: `logs/expanded-lyrics-*.txt`.
    Then: `LyricsView` (expanded, not `compact`, synced only) starts at the
    centre: `centred-lyrics` (`container-type: size`) with a `lyrics-edge`
    spacer (`50cqh - 2rem`) before the first line and after the last; active
    -1 (new song or intro) scrolls back to the top. Untimed lyrics and the
    queue rail's Lyrics tab are unchanged.
  - Done: UI font is Onest (`@fontsource-variable/onest`, Latin/Cyrillic)
    then M PLUS 2 (`@fontsource-variable/m-plus-2`, Japanese), Pretendard
    (`pretendard`, dynamic-subset CSS, Korean) and Noto Sans SC in
    `--font-sans` (`src/app.css`), imported in `src/main.ts`; Gabarito
    package removed. Order matters: Pretendard has kana, so M PLUS 2 goes
    first. Chinese titles use M PLUS 2's Japanese forms for shared Han and
    Noto Sans SC for the rest (about a third of common Simplified
    characters), so they can mix two designs. All are unicode-range sliced
    WOFF2 bundled by Vite into `dist/assets` (about 11 MB, 312 files; CJK
    slices load on demand). Credits in `AboutSettings.svelte` (Onest, M PLUS
    2, Pretendard, Noto Sans SC, Fontsource). Test:
    `src/lib/ui/fontStack.test.ts` (fails on the old Gabarito setup). Not
    checked visually (first-run disclaimer blocks the preview). Possible
    follow-up: mark Han-without-kana text `lang="zh"` so it uses Noto Sans SC
    throughout. Logs: `logs/font-*.txt`.
  - Done (2026-12-09): About page redesign. `AboutView` is a column with
    min-height = the window less `<main>`'s padding (`100vh - 72px -
    --cherry-player-clearance`), so it fits without scrolling until the
    credits are opened (checked at 1366×768 in a preview mock of `<main>`).
    `AboutSettings hero` renders `[data-about-top]` (`flex-1`, centres the
    plain `<header data-about-hero>`: icon 112px, 128px from 900px tall,
    name, version, Releases, stacked at every width) and
    `[data-about-sections]` along the bottom: Disclaimer (`SettingsSection
    tone="tint"`, replaces `warn`: accent mixed 14% into `--color-card`,
    opaque, `--color-accent2` title), Contributors & Open Source, and the
    `[data-about-footer]` card (website flower mark `inane-mark.webp`, bold
    quoted tagline, `InaneLinks.svelte` flat links named by account). The
    signed-out Settings panel keeps the compact card, with the disclaimer
    now above the credits there too. City wash: `canvas[data-city-wash]` in
    `AboutView` (absolute, `-top-12`, full `<main>` width, `min(480px,
    70vh)`, faded down) drawn by `src/lib/ui/actions/halftone.ts` (inverted:
    dark = big dots; contrast-stretched; redrawn on resize/accent change
    only) from `cityPhotos.ts` (`import.meta.glob` of
    `src/lib/assets/cities/*.webp`, slug from codename, credit + `focusY`).
    All 24 codenames from Wakkanai (2.4) to Ōita are bundled (480px
    greyscale WebP, 648 KB in all, emitted as separate assets and loaded
    only by About), each a Wikimedia Commons photo (CC BY/BY-SA/CC0/PD)
    credited in the open source list for the current version. Picked from
    Commons search contact sheets; where no skyline existed, a landmark
    (Noboribetsu Oyunuma, Hirosaki Castle, Chitose airport, Muroran port) or
    roadside view (Kitami, Hokuto, Ebetsu, Obihiro: weakest, worth
    replacing). A test
    checks every codename from 2.4 has a credited photo. `CompactPlayer` hides its floating lyrics on Settings
    and About (`lyricsHiddenOnPage`). The earlier animated "lumen" backdrop
    was removed. AuthGate (welcome screen) still uses `inane.svg`: the user
    will change it later. Tests: `tests/ui/aboutPage.test.ts`,
    `aboutCityWash.test.ts`, `halftone.test.ts`, `compactPlayerBar.test.ts`.
  - Done (2026-12-09): Developer options in Experimental → DevTools.
    "Spoof an update" (`updates.ts`: `startUpdateSpoof`/`spoofUpdatePhase`/
    `stopUpdateSpoof`, `updateSpoofed`) drives `updateStore` on timers;
    Check/Download/Install go to the spoof instead of IPC, real updater state
    is kept aside (`showReal`) and restored on stop. UpdateSettings shows an
    amber "Spoofed update" line. "Sign-in flow → Preview"
    (`signInPreview.ts`: `signInPreview`, `shownAuth`) makes App treat the
    window as signed out (gate, SettingsOverlay, exit banner at the top) and
    AccountSettings read `$shownAuth`; its sign-in and paste buttons act out
    the steps and end the preview, never touching the session. Neither is
    saved. The About link in Settings is now "About Cherry" over
    "v{version} · {codename} · {build date}". Tests: `updates.test.ts`,
    `signInPreview.test.ts`, `settingsAppearance.test.ts`,
    `updateNotes.test.ts`.
  - Done (2026-12-09): Expanded player top bar. `chrome/playerTabsFit.ts`
    (`watchPlayerTabs` on Titlebar's header while over the player) measures
    the bar, both side groups' content and the tabs (`[data-player-tabs]`)
    and sets `layout.playerTabsBelow` when the tabs + 2 × the wider side +
    gaps exceed the bar; Titlebar then renders them in an absolute row at
    `top-full` (still inside the header, so they fade with it over idle
    video) and PlayerBar's top padding grows from 48 to 88px. Checked in the
    preview: it switches within a frame both ways (with the pane hidden,
    ResizeObserver is throttled to ~1s). Removed the player-coloured title
    bar (`actions/playerTopbar.ts`, `services/bannerColour.ts`, their tests,
    the `--topbar-player*` CSS): the bar keeps the window colour and only
    fades out over the player. Older entries that mention them are history.
    Tests: `playerTabsFit.test.ts`, `titlebarBack.test.ts`,
    `themeTransitions.test.ts`.
  - Done (2026-12-09): Text contrast. CompactPlayer maps zinc-400/500 to
    zinc-300 and zinc-600 to zinc-400 inside `.compact-player-shell` (as the
    expanded player already did), which also reaches the repeat, sleep timer
    and volume buttons. In the light theme, app.css darkens zinc-500 → 400
    and zinc-600 → 500 inside `[data-settings-content]` (SettingsView root,
    page and dialog) and `[data-about-page]`. Computed colours checked in
    the preview. Tests: `compactPlayerBar.test.ts`.
  - Done (2026-12-09): Settings buttons. `.cherry-settings-button` (app.css):
    32px opaque pill (`--color-white` 10% into `--color-card`), 12px bold;
    `data-tone="accent"|"danger"`, `aria-pressed="true"` = accent,
    `data-size="sm"`, `data-icon-only`. Used by every action button in
    `views/settings/*`, UpdateSettings (its `.update-button` CSS removed),
    the player bar button chips and Dropdown's default variant (the player
    variant keeps `cherry-nav-button`). Section chips and the segmented
    switches are unchanged. "Controls while watching" → "Controls in video
    mode" with "Auto hide" / "Always Show". Light mode checked in the
    preview. Test: `settingsAppearance.test.ts`.
  - Done (2026-12-09): Account card. Refresh is a labelled button
    (`data-refresh-playlists`, "Refreshing…" while loading); avatar 44px;
    the two rows (`data-account-rows`) are plain labels with no icons, gap-3.
    Dropdown options take optional `images` (artwork URLs, `use:artwork`) or
    `icon`, drawn in a 20px slot in the menu and on the trigger;
    "Always ask" uses `ph-question` (icon CSS regenerated). Dropdown's
    wrapper is `min-w-0` so a long title truncates instead of pushing the
    trigger off a narrow window (it is a flex item that would not shrink
    below its label); the picker is capped at 18rem. Checked at 400px in the
    preview with a mounted Dropdown; the account card itself was not seen
    (the preview is signed out). Test: `settingsAppearance.test.ts`.
  - Done (2026-12-09): About links. InaneLinks shows text only for X; the
    website and GitHub links are 28px icon buttons with aria-labels, and
    GitHub opens github.com/inane-tools. AboutSettings' `releases()` snippet
    adds a Source button (`data-repo-link`, github.com/inane-tools/cherry)
    after Releases, in the hero and the compact card. Seen in the preview.
    Test: `aboutPage.test.ts`.
  - Done (2026-12-10): Lyrics view in video mode. PlayerViewTabs always
    lists Lyrics; PlayerBar no longer forces it back to art, and renders
    Queue/Lyrics over the video (dimmed, stacked, no art beside). lyrics.ts
    video mode: LRCLIB timed to the video, else LRCLIB plain, else YouTube
    Music's with timing dropped (`withoutTiming`, it is the album cut's).
    VideoLyrics shows nothing for untimed lyrics (the tab is the way in).
    The audio-fallback Lyrics view still returns to Video when the next
    entry has one (`lyricsOpenedForAudio`). The user's pick of tab is saved
    (`playerPanel.ts`, setting `playerPanel`; PlayerViewTabs and LyricsView's
    expand button use `choosePlayerPanel`); PlayerBar restores it each time
    the player opens, so automatic switches are not saved. Tests:
    `lyrics.test.ts`, `playerPanel.test.ts`, `bigPlayerRedesign.test.ts`.
    LyricsView's notes (`data-lyrics-note`: loading, error, missing) are
    `my-auto` in their flex column, so centred in the big player and the
    pinned queue's Lyrics tab. Test: `bigPlayerLyrics.test.ts`.
  - Done (2026-12-10): Big player seek pill scrubs everywhere: artists are
    plain text (`trackDisplayArtists`), not ArtistsLine links, and every
    label is pointer-events-none (`bigPlayerRedesign.test.ts`).
  - Done (2026-12-10): Top bar page actions (play/shuffle/options) hide when
    the bar is under 640px (`PAGE_ACTIONS_MIN_WIDTH` in Titlebar, measured
    on the whole header so hiding can't flicker). Test in
    `titlebarBack.test.ts`. Not checked in the preview (signed out there).
  - Done (2026-12-10): Sign-in onboarding. The login-window flow moved out
    of AccountSettings into `services/signIn.ts` (`startSignIn`,
    `cancelSignIn`, `abandonSignIn`, `signInState`; same attempt guard and
    no-overlap polling; the sign-in preview acts it out on timers), shared
    by Settings and AuthGate. AuthGate steps (`data-onboarding-step`):
    disclaimer (the card is the disclaimer: text, accept, Next) → signin
    (Sign in, Back, Migrate from 1.x link; no Settings button) → waiting
    (ring spinner + status, Cancel; back to signin on cancel/close/error;
    smoke waits for `[data-auth-gate]`, not the old welcome text) →
    account, only with more
    than one `isChannel` channel (radio list, the auto-picked one selected,
    Next applies `selectChannel` + `reloadAll`) → done ("Done." for 2.2s,
    then the card leaves in 350ms and App's gate fades out), then the app opens.
    Steps cross-slide in one grid cell (direction follows forward/back) and
    `.step-frame` eases to the newest pane's measured height; card rises in.
    `gateHeld` keeps App's gate up from the start of the attempt until done,
    so the window cannot open before the account is chosen. Gate shows the
    About city halftone, `inane-mark.webp` (old `inane.svg` wordmark and its
    CSS unused now) and "v{versionName} · {build date}". Smoke test opens
    Settings with Ctrl/Cmd + , instead of the gate's button. Preview: steps
    walked with sign-in preview. Tests: `onboarding.test.ts`,
    `migration.test.ts`, `settingsLogin.test.ts`.
  - Done (2026-12-10): Settings tidy. Chip bar removed (SettingsView: no
    SECTIONS/scroll tracking/jumpTo; `.cherry-chip-bar` CSS gone); section
    ids stay (the Updates links scroll to them). Every section has a
    subtitle (Appearance, Updates added). Paddings: cards `p-5` (were
    16/20px; the About link too), Appearance groups 24px (were 28) like
    Player, DevTools label 8px above its rows; header gap 16px everywhere.
    UpdateSettings is a release row: logo (amber arrow while an update is
    on its way), "Cherry {version} {codename}" (codename bold in
    `--color-accent2`, the new version once found), status line, Download /
    Install as the accent button, release notes behind a caret. Preview
    checked with a spoofed update. Tests: `settingsAppearance.test.ts`,
    `updateNotes.test.ts`, `themeTransitions.test.ts`.
    The About link's second line is "v2.4.0 Wakkanai · {build date}"
    (`versionName`), no dot between version and codename.
  - Done (2026-12-10): Mix cards open their page. `selectCarouselEntry`
    (browse.ts) sent mixes/stations to `playRadio`; it now calls `openMix`
    for `(VL)RD…`, `station:` and endpoint-only cards (the context menu's
    test), with the card's playback endpoint, else the RD playlist.
    `playCarouselEntry` still plays. Test: `browse.test.ts`.
  - Done (2026-12-10): Library page (`{ view: 'library' }`,
    `LibraryView.svelte`). Sidebar button below New (`data-sidebar-library`,
    full and compact, `go('library')`); title bar heading "Library".
    Contents: `core/libraryItems.ts` over `buildSidebarItems` (album, artist
    and song pins left out), custom (sidebar) order or A to Z
    (`Intl.Collator`, base, numeric; a folder's contents too), saved as
    setting `librarySort`. Folder card: 2x2 covers plus folder mark; opens a
    popup (`data-library-folder-popup`) of its playlists. Header: labelled
    40px buttons (the sort switch's height), New folder
    (`openFolderDialog(null)`) and New playlist (`openPlaylistPicker()`).
    Icon `ph-squares-four`. The folder popup centres on the page area
    (`data-library-popup-area`: the Library column's left and width, from
    below the 48px title bar to above `--cherry-player-height`), re-measured
    on resize; the scrim still covers the window. Preview: popup centre 700
    = column centre, window centre 550. Cards
    have the playlist/folder context menus. Preview: 5 equal cards, popup
    lists the folder's 4. Tests: `libraryItems.test.ts`,
    `libraryView.test.ts`, `sidebarPins.test.ts`. Not yet: drag to reorder
    in the grid, play buttons on cards.
  - Done (2026-12-10): CompactPlayer's "Expand player" is a caret-up button
    (`data-expand-player`) after the time; the cover stays a click target
    (`data-cover-expand`, aria-hidden, tabindex -1, no hover caret).
    Preview: 32px, 8px after the time. Test: `compactPlayerBar.test.ts`.
  - Done (2026-12-09): Light-mode cards. `--color-card` light is #ffffff
    (was #f4f4f5, the page colour) in app.css and theme.ts SURFACE_TOKENS
    (so tinted surfaces keep the gap); `.cherry-card` (SettingsSection, the
    About footer card, the About link) gets a 1px `--color-line` edge and a
    faint shadow in light mode. The Home mood chips use the card colour too
    and turn white. Preview, tinted: card rgb(255,232,234) on page
    rgb(245,222,225). Test: `themeTransitions.test.ts`.
  - Done (2026-12-09): App menu (AccountButton). Order: Profile, account
    switcher | Settings, Developer (submenu, devtools on), Keyboard
    shortcuts | update (when available or ready), About, Quit. AppMenu items
    take `highlight` (`data-highlight`, amber-400/15 fill, amber-200 bold
    text). The avatar's update ring is `.update-ring`: a 2px amber outline
    with a 2px offset (gap shows what is behind), replacing the flush
    `ring-2`. The badge (`data-update-badge`) is the menu row's own
    `ph-fill ph-arrow-circle-up` in amber, with no backing circle (it joins
    the ring) and a small dark dot behind the arrow cut-out. AppMenu: one
    row layout (`.menu-row`, 20px `.menu-slot` lead and trail; radio lists
    always reserve the check slot), `.menu-separator`, width 60 (was 56);
    `swapRows()` eases the menu's height from the old rows' to the new
    rows' (180ms; snaps under reduced motion), with the position following
    each frame so an upward menu keeps its bottom on the anchor; the rows are
    `{#key openSubmenu}` with a 10px slide-in from the side entered. Page
    scrolls reposition the menu instead of closing it (it still closes when
    the anchor is removed). Preview: 270 → 141px over ~10 frames; open and
    100px higher after a 100px scroll.
    Checked in the preview with a spoofed update and the Developer submenu.
    Tests: `accountButton.test.ts`, `appMenu.test.ts`.
  - Done (2026-12-09): Settings order is Account, Integrations, Appearance,
    Player, Data, Experimental, Updates (SECTIONS and the markup). The chip
    bar's `.scrolled::before` (only once pinned) is a solid fill
    (`--chip-bar-fill`: the title bar colour on the page, the popover in the
    dialog) widened to the scroller by a 100vmax spread shadow clipped to its
    height plus a 1px border (`--chip-bar-border`, white 10%;
    `clip-path: inset(0 -100vmax -1px)`), so it spans the content area
    without horizontal scroll; 8px padding above and below the chips. Checked
    in the preview: none at rest, fill and
    border when pinned, none again at the top. Test:
    `themeTransitions.test.ts`.
  - Test baseline (2026-12-10, Windows): typecheck clean; 659 unit + 186 UI +
    112 node tests passing, 1 skipped (Phosphor CSS regenerated for the new
    icons). `npm run test:smoke` passes (re-run before the release commit).

## Parked

- YouTube Music Recap (year-end "Wrapped"), investigated 2026-12-01:
  - Endpoint: browseId `FEmusic_listening_review` (youtubei.js 18 `getRecap()`
    / `parser/ytmusic/Recap.js`: header `HighlightsCarousel` story cards,
    SectionList of ItemSection / MusicCarouselShelf / Message).
  - WEB_REMIX (signed in, any cver incl. 1.20261124.01.00) gets a
    `messageRenderer` "Update YouTube Music — Get the latest version of the
    app to see your Recap". ANDROID_MUSIC with cookie auth gets HTTP 400.
    The user sees Recap only in the mobile app. Not reachable without mobile
    OAuth or app impersonation, which we won't ship.
  - Probe script: `logs/recap-probe.js` (gitignored; run in dev DevTools).
  - Alternative if wanted: a Cherry Recap from Last.fm
    `user.getTopTracks/TopArtists/TopAlbums` (period `12month`).

## Known bugs

- None open. Bug 5's fix (removal without an entry id) assumes the reload's
  rows carry entry ids, which is true for fresh reads; it was never reproduced.
- Not verified on a real desktop yet: the tray restore (Windows/Linux),
  scrobbling with the window hidden and muted, and the 2.4 tray menu change
  (Play/Pause label and pins still update; the smoke test does not open it).

## Next

- Before tagging 2.4.2: run `npm run test:smoke` and check romaji in the
  packaged app (dictionary over `cherry://app/kuromoji/`), Discord art on a
  music video, the Settings default playlist art and the big player's Queue
  with art (not seen on screen; the browser pane stops at the disclaimer).
- Verify the 2.4.2 lyrics work in the signed-in app (see Done): a music
  video with an intro (captions should start after it), a "(feat. …)" song,
  the About page's Lyrics providers text, and romaji on a Japanese song with
  the switch on. The segment map could not be
  seen signed out (YouTube sends no song/video pairs then), so its parsing
  follows the response shape seen in public reports and fixtures only.
- Check light mode across the 2.4 chrome changes. Nothing below was looked
  at in light mode: the solid title bar, sidebar, player bar and queue
  (`--chrome-behind`, `--chrome-edge`), banner and album-art title bar
  colours, the back button and title bar page actions, the account tile,
  and the player bar's sunken seek track (light mode swaps `--color-white`
  and `--color-black`, so its "lighter" mix and inner shadow invert).
- File splitting is done for 2.4. Largest remaining non-test sources (lines):
  `player.ts` 866 (load logic; leave unless needed), `PlayerBar.svelte` 555,
  `playlists.ts` 467, `electron/main.mjs` 464, `mappers.ts` 408. None needs
  splitting now.
