# Status

Last updated 2026-12-01. Current release: **2.3.1 Nayoro** (tag `v2.3.1`).
Test baseline (2026-11-11): typecheck clean; 577 unit + 66 UI + 105 node tests
passing, with 1 platform-only node test skipped (the Windows-only test on
Linux, the KDE MPRIS test on Windows).

## Done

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
  Appearance, Player, Integrations, Data, Shortcuts, About;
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

- 2.4.0 (started 2026-12-01). `package.json`/lock bumped to 2.4.0. Nothing
  user-visible yet, so no CHANGELOG entry; CHANGELOG, metainfo and
  `docs/releases/2.4.0.md` come at release.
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
  - Test baseline (2026-12-01, Windows): typecheck clean; 587 unit + 68 UI +
    110 node tests passing, 1 skipped; `npm run test:smoke` passes.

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

- File splitting is done for 2.4. Largest remaining non-test sources (lines):
  `player.ts` 866 (load logic; leave unless needed), `PlayerBar.svelte` 555,
  `playlists.ts` 467, `electron/main.mjs` 464, `mappers.ts` 408. None needs
  splitting now.
