# Changelog

All notable changes to Cherry are documented here. The format is based on
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and this project
adheres to [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [2.4.2] — 2026-12-17

### Added

- Romanized lyrics: Japanese lyrics get romaji right under each word, like
  furigana (captions over a video show it under the line). Cherry reads the
  Japanese itself, on your computer, with kuromoji.js; nothing is sent
  anywhere, and some kanji readings can be wrong. Settings → Player →
  Romanized lyrics (off).
- Word-by-word lyrics: on lyrics that time each word (enhanced LRC), the line
  being sung fills word by word, in the Lyrics view and in the captions over
  a video. Settings → Player → Word-by-word lyrics (on).
- The big player's Queue view shows the album art beside the queue when the
  window is wide enough, like the Lyrics view.
- The full license texts of the third-party software in Cherry now ship with
  it, in its licenses folder.

### Changed

- Synced lyrics now always win over plain ones: YouTube Music's timed lyrics
  are used before LRCLIB's plain text.

### Fixed

- Discord showed blurry art for some songs and music videos: it now gets the
  song art at 512 px, and a music video's largest still that exists.
- The default playlist menu in Settings showed no playlist art when the
  library loaded after it.
- Music videos get synced lyrics far more often: lyrics timed to the album
  track are moved onto the video, past its intro or skits, when YouTube Music
  says how the two line up.
- Songs whose YouTube Music title carries extras such as "(feat. …)",
  "(Remastered)" or "- Radio Edit" find their LRCLIB lyrics again. A match
  found that way must have the same artist and length, and words that agree
  with YouTube Music's.

## [2.4.1] — 2026-12-12

Wakkanai.

### Fixed

- The big player keeps the view you pick (Art or Video, Queue, Lyrics). With
  video on, a song without a video opens Lyrics for you; clicking the Lyrics
  tab there now keeps Lyrics for the songs after it, instead of jumping back
  to the video or the art. Reopening the player on that song opens Lyrics
  again, as the first time, and turning video off returns to your view.

## [2.4.0] — 2026-12-10

Wakkanai.

### Added

- Sign-in onboarding. The welcome screen walks you through it: accept the
  disclaimer, sign in to YouTube in the login window, pick your brand
  account if you have more than one, and Cherry opens. The welcome screen
  has the release's city background, the inane flower and the full version
  line. Settings still opens with Ctrl + , for pasting a session token.
- A Library page, opened from the sidebar below New: your playlists and
  folders in a grid, in your sidebar order or A to Z. A folder opens in a
  popup with its playlists, and the header creates playlists and folders.
- About Cherry is its own page, opened from the account menu or the link at
  the end of Settings. A big Cherry icon with the name, version and
  Releases sits over a photo of the release's codename city (2.4: Wakkanai)
  drawn as dots in the accent colour. Below it are the disclaimer,
  Contributors & Open Source, and an inane.tools card.
- Synced lyrics in video mode, as captions over the video: the current line
  fills with colour as it is sung, with the next one below it. A lyrics
  button in the player's control row turns them on or off. Only lyrics timed
  to the video itself are used (an LRCLIB match within 2 seconds of the
  video's length), so a video with an intro shows "No lyrics timed to this
  video" instead of drifting lyrics.
- Video mode has a Lyrics tab that opens over the video, like the Queue, for
  timed and untimed lyrics.
- The queue sidebar and the queue popup have a Song tab: the playing song's
  cover, title and artists, buttons for the artist and the album, and a
  Credits card with each person's roles.
- With the queue sidebar showing, lyrics are in its Lyrics tab, with the big
  player's line highlight and scrolling.
- Drag the queue sidebar's edge to resize it (260–480px); the width is
  remembered. A button beside your profile picture shows and hides the
  sidebar, which shows by default when the window has room.
- Settings → Appearance: put the sidebar on the left or right of the window.
- Next and Volume can be hidden from the player bar, and two optional buttons
  can be added: Add to playlist and More options.
- The account menu has a Switch account submenu when your Google account has
  brand accounts.
- Keyboard shortcuts open as a pop-up from the account menu.
- New interface font: Onest replaces Gabarito. Cyrillic now uses the app's
  own typeface, and Japanese (M PLUS 2), Korean (Pretendard) and Chinese
  (Noto Sans SC) use bundled fonts instead of system fallbacks. Each
  language's fonts load only when needed.
- Developer log: with "Enable developer tools" on (Settings → Experimental),
  the account menu has a Developer submenu with Open DevTools and Developer
  log. The log keeps playback and stream errors in memory (up to 200), and a
  red pill in the top bar shows new entries. Nothing is recorded while
  developer tools are off.
- Experimental → DevTools: "Spoof an update" plays a fake update through the
  real update screens, and "Sign-in flow → Preview" shows the welcome screen
  and its onboarding while you stay signed in. Neither changes anything.
- Settings → Experimental: a switch for a redesigned player bar (off by
  default).

### Changed

- A new big player. It fills the window under a see-through top bar with
  Back, the Art or Video / Queue / Lyrics switch and the video button. The
  controls are one compact row like the player bar, with the title bar
  doubling as the seek bar: click or drag anywhere on it to scrub, labels
  included (the artist names there are not links). In video mode the controls and the top bar hide
  like YouTube's after 1.5 seconds without moving the mouse ("Controls in
  video mode": Auto hide or Always Show). On narrow windows the tabs move to
  a row under the top bar.
- The big player remembers its tab, also after a restart. On wide windows
  the Lyrics view shows the album art beside the lyrics. Timed lyrics start
  at the centre of the view, and the lyrics messages (loading, unavailable,
  failed) sit in its middle.
- Music videos play only in the big player. Collapsing it carries on with
  the song's audio from the same point, and opening it goes back to the
  video. The choice is remembered.
- The player bar is a flush, full-width bar along the bottom of the window.
  Its expand button is a visible arrow right after the time. Text is a step
  brighter, and the seek track takes the bar's colour.
- The sidebar, queue sidebar and top bar sit flush against the window edges,
  square, with thin lines between them. Each runs to the top of the window
  when no window buttons share its side.
- The top bar holds Search, Home and Explore, then the back button and the
  page title, with the account button at the right. On playlist, album and
  mix pages it also shows their play, shuffle and options buttons, except
  in a narrow window, where they stay in the page header only.
- The top bar, sidebar, player bar, queue, menus, popovers, dialogs and
  toasts use solid colours from the window's accent wash instead of frosted
  glass, and theme colour changes move together across the window.
- Playlist, album and mix pages have a lighter header: a small accent label
  for the kind, the title, one line with the author, year, song count and
  length, and an accent Play button. They no longer wash the window in the
  cover art. Artist and profile pages use the same header, with their banner
  as a rounded card above it. Song lists have tidier spacing.
- The queue is plainer and more compact: an underlined "Queue" title, bold
  "Now playing" and "Next from: …" headings, and rows without drag handles.
- Clicking a mix or station card opens its page instead of starting it; the
  card's play button starts it.
- Settings is one page in the main area (before signing in it opens over the
  welcome screen). The section chips are gone, and every section has a
  subtitle. Integrations sits under Account. Updates shows the release with
  the Cherry logo and codename, and the About Cherry link shows the version,
  codename and build date.
- Settings controls share one flat style: opaque rounded buttons, with pill
  switches for choices. Appearance has Theme, Colour intensity (Neutral,
  Subtle or Rich) and Accent colour as small switches with colour swatches,
  and Player has pill switches for Video fit and video controls.
- Settings → Player has no Lyrics group. Lyrics always come from LRCLIB
  first, then YouTube Music.
- The developer options are always listed in Settings → Experimental;
  tapping the logo in About no longer unlocks them.
- Light mode: Settings and About cards are white with a hairline edge, and
  grey text is easier to read.
- The account menu is in three groups, and an available update sits on a
  yellow highlight above About. The update ring around your profile picture
  is a thin ring with an arrow badge. The menu resizes smoothly into
  submenus and stays open when the page scrolls.
- The inane.tools logo is now the flower mark the website uses.

### Removed

- The experimental "Music video in the background" option. Videos play only
  in the big player.

### Fixed

- Many songs failed with "no supported source" or "The stream format is
  unavailable", and HD video stopped or fell back to 360p. YouTube now
  serves only part of some stream files, and Cherry's media relay gave up on
  YouTube's redirects. Cherry now follows those redirects (to YouTube's own
  servers only) and checks a stream the way the player will read it before
  playing it, moving on to another file or player client when one is cut
  short or refused.
- Songs that failed to start now retry with a different YouTube player
  client instead of the same one.
- Songs start sooner: no wasted watch-page request, a player client that
  doesn't answer is dropped after 7 seconds, and the first song after launch
  no longer waits for the player script.
- Less CPU and GPU use while playing, especially with lyrics over video and
  in the big player.
- The top bar no longer flashes the previous song's colour as the big player
  opens and closes.
- The floating lyrics above the player stay hidden on the Settings and About
  pages.

## [2.3.1] — 2026-11-11

Nayoro.

### Fixed

- Last.fm scrobbles are counted from real listening time, so long tracks played
  in a hidden or muted window reach the scrobble point.
- Clicking the tray icon (or Show Cherry in its menu) restores a minimized
  window instead of leaving it minimized.
- A damaged saved queue order is rebuilt on launch instead of skipping or
  repeating songs.
- Cancelling YouTube sign-in while a status check was running no longer
  finishes the sign-in or leaves a stale status message.
- A song removed from a playlist no longer reappears after a reload when the
  playlist was loaded from an older cache.

## [2.3.0] — 2026-11-10

Nayoro.

### Changed

- Settings is wider and opens as one page with section chips (Account,
  Appearance, Player, Integrations, Data, Shortcuts, About) that jump to and
  follow the section in view. Player follows Appearance; Integrations,
  keyboard shortcuts and the open-source list start collapsed and open when
  their chip is used.
- Appearance shows its choices as previews: theme thumbnails (including a split
  System preview), the current song's artwork for song-art accents, full and
  covers-only sidebar layouts, and small examples beside each surface toggle.
- Everything that floats shares one blurred glass surface that keeps the theme
  and accent tint: the navigation, library, account and queue panels, the player
  bar (with its accent gradient) and its popovers, menus, dropdowns,
  notifications, search and the remaining dialogs. Settings and the new
  playlist, new folder and edit details sheets stay opaque. Reduced-transparency settings use near-solid surfaces.
  With gradients turned off, the light-theme player bar is now flat too.
- With the compact sidebar (and window controls on the right), the back button
  sits over the sidebar's icon column and the page title lines up with the
  page content.
- The account moved from the top bar to its own panel at the bottom of the
  sidebar (and the narrow-layout drawer): the avatar in the compact sidebar, and
  the avatar with name and handle in the full one.
  Its menu holds Settings, your profile and Quit. Available updates appear there
  too, and the avatar gets a yellow ring and arrow badge instead of the top-bar
  badge.
- The player scrubber sits on a darker inset that stands out from the bar.
- The expanded player dims the window all the way up, behind the top bar.

### Added

- Experimental music visualizer (Settings → Player, off by default) behind the
  window, in the accent colours: a spectrum flower that pulses with the bass and
  spins with the mids, rings that burst out on beats and sparks on the treble,
  all spiralling outward through a zooming feedback echo. It fades out when
  playback pauses and stays off with reduced motion and in video mode. Desktop
  audio is now requested in CORS mode from Cherry's own media proxy so it can be
  read; playback itself is unchanged.
- Experimental music video in the background (Settings → Player, off by
  default): in video mode the video plays dimmed behind the window while the
  player is collapsed, and moves back into the player when it is expanded.

## [2.2.1] — 2026-11-10

Nemuro.

### Fixed

- The sleep timer pauses the song that is actually playing when the track changes
  during its fade-out, and a next song still loading when the fade ends stays paused.
- Previous restarts a restored song shown past three seconds instead of skipping
  back to the song before it.
- Last.fm scrobbles of a restored song are dated from when playback starts, not
  from when the app opened.
- A playlist or album that only partly loads (a later page failed) is no longer
  cached as the whole list, so reopening it fetches every song again, and its
  song count is not lowered to the number that loaded.
- A song removed from a playlist no longer reappears, or plays, when the playlist
  is refreshed or reopened before YouTube's reads catch up.

## [2.2.0] — 2026-11-06

Nemuro.

### Changed

- The title bar spans the full window. The sidebar is split into floating
  navigation and library panels, and the floating player spans the full bottom edge.
- Home and Explore carousels extend to the window edges behind both floating
  sidebars. The sidebar and sidebar queue backgrounds no longer use blur.
- Back navigation uses a regular left inset; macOS traffic lights and left-aligned
  Linux controls retain their own space.
- The expanded sidebar has a separate account section below the library, with
  Settings accessible from the top-right corner.
- Expanded and drawer navigation share an icon row with Search, Home and Explore.
  New scrolls with the library in every sidebar layout. Sidebar fades follow actual overflow and resize
  with the window, streamed playlists and folder expansion.
- The compact player’s untimed-lyrics prompt fades away after five seconds for
  each song. Lyrics remain accessible from the lyrics button.
- The full-width title bar respects native Linux controls on either side and
  macOS traffic lights, including changes to app scaling and control visibility.

### Fixed

- Settings and Search block sidebar resizing and cancel an active resize drag.
- Confirmed playlist additions stay visible while YouTube's reads catch up,
  including default-playlist saves, the playlist picker, bulk adds and new playlists.
  Refresh also reloads the open playlist; older streams cannot restore invalidated caches.
- Switching to a main account without a delegated brand ID works and stays selected
  after refreshing the library or restarting. Account-switch failures are shown in Settings.
- Late album/artist responses cannot repopulate a page after leaving or switching accounts.
  Open album and artist pages reload for the selected account.
- Slow playlist playback requests cannot replace a newer queue or playlist selection.

## [2.1.2] — 2026-11-01

Mombetsu.

### Fixed

- Linux titlebar controls use the desktop's button layout and icon theme. Show
  window controls applies immediately while retaining the page and playback.
- Linux window corners remain rounded when controls change; maximized and
  fullscreen windows use square corners.
- Linux media-player widgets can set shuffle and repeat, with queue settings
  synchronized back to the desktop through MPRIS.
- Linux/macOS titlebar spacing accounts for the full left-side control group,
  sidebar width and UI zoom. The top-right menu remains clickable with the large
  queue open.
- Linux/macOS scrolling titlebar blur gains a subtle tint. Expanded sidebars
  keep the blur over the content column, with a light divider at the sidebar edge.
  Compact sidebars retain the full-width topbar treatment without a divider.

Windows retains its existing window controls, titlebar styling and media-session
behavior. A broader titlebar redesign is deferred to the 2.2 series.

## [2.1.1] — 2026-10-31

Mombetsu.

### Added

- Queues remember the playlist, album or mix they were started from and show a
  link back to it. Manual additions switch to a regular queue; automatic source
  pagination and mix refills preserve context.
- An Account setting can hide YouTube-only playlists from the sidebar/library.

### Fixed

- Album popularity spans one to five bars between the least- and most-played tracks.
- The profile's Personal mix card opens its contents instead of starting playback.
- Opening the playing playlist from the queue preserves its artwork in the top bar.

## [2.1.0] — 2026-10-30

Mombetsu.

### Added

- Album track lists show five-bar popularity based on YouTube's reported plays,
  relative to the most-played track in that album. Missing counts stay unavailable.
- Album context menus include Open album.

### Fixed

- Artist Albums headings open their discography grid rather than an empty playlist.
- Artist Top songs keep song context menus instead of being mistaken for mixes
  because their menus contain a Start mix endpoint.
- YouTube API and artwork requests use Chromium's OS-aware network transport,
  matching the login window, while retaining explicit account/channel cookies.
- Retry transient connection resets for GET/HEAD requests once, without replaying
  playlist edits or other mutations. Show bounded DNS/TLS connection diagnostics
  instead of a generic IPC fetch failure; certificate errors do not prompt relogin.

## [2.0.3] — 2026-10-24

Furano.

### Fixed

- Include empty and video-only YouTube playlists in the library and editable
  playlist menus, alongside YouTube Music playlists.
- Keep playlist reads and edits isolated when switching Google accounts or
  brand channels. Preserve confirmed edits while server responses catch up.
- Load all library pages, keep already loaded playlists visible if a later page
  fails, and avoid saving incomplete results as a complete library.
- Correct playlist rename requests and allow clearing playlist descriptions.
- Keep playlist image errors readable above dialogs and distinguish successful
  image uploads from YouTube permission denials when applying the cover.
- Restore macOS traffic-light alignment after native window layout changes and
  avoid resetting their visibility on unrelated settings saves.

### Changed

- macOS sidebar and topbar backgrounds follow the page surface and accent wash,
  while retaining the scrolling topbar blur.

### Known issues

- YouTube can still deny applying a custom playlist cover with HTTP 403. This
  release improves the error message; it does not resolve that permission denial.

## [2.0.2] — 2026-10-23

Furano.

### Added

- macOS DMG installers for Apple Silicon and Intel on GitHub Releases, using
  the Windows installer's artwork for the disk image. These builds are ad-hoc
  signed, not notarized, and use manual updates.
- Native macOS traffic lights, application menus and Dock activation.

### Changed

- macOS sidebar content avoids the traffic lights; the topbar and sidebar share
  a connected background, with spacing adjusted for compact mode and UI zoom.
- macOS uses a single Dock entry without a menu-bar tray.
- Release publication waits for Windows, Linux and both macOS architectures.

## [2.0.1] — 2026-10-23

Furano.

### Changed

- Added the inane.tools Bluesky profile to Settings, with aligned social icons.
- Song context menus include Go to album, resolving missing album links on demand.
- Last.fm's scrobbling threshold is a slider with 1% steps from 1–100%, including
  25%. It uses the zoom slider's styling and saves on release; the default stays 50%.
- Add-to-playlist actions use the playlist icon so they differ from Add to queue.

### Fixed

- Update release notes render Markdown and HTML with readable headings, lists,
  links and code, instead of displaying the markup as text.
- Album navigation headers use the fetched album's artist and metadata rather
  than retaining the artist of the song used to open it.
- Unlinked composer names on soundtrack songs no longer get replaced by linked
  album names; raw mix/video metadata keeps artist, album and year separate.
- Keep the outgoing media session alive until the next song/video starts, so
  Windows media controls do not disappear during the source handoff.
- Allow Chromium's actual MPRIS service name through the Flatpak sandbox so
  GNOME and KDE can discover Cherry's playback controls.
- Missing commas between credited names, including YouTube's newline-separated
  contributors, while preserving existing punctuation.
- Album context menus now include Copy music link; artist link actions remain available.
- Adding songs to Liked Songs uses song ratings instead of the playlist-edit
  endpoint that returned HTTP 400. Removing a liked song clears its rating.

## [2.0.0] — 2026-10-19

Furano. The Electron transition; installing from Tauri remains a manual switch.

To migrate, keep Cherry 1.x installed, close it, install 2.0 and choose
**Migrate from 1.x** on the welcome screen after accepting the disclaimer.
Check your imported data before optionally uninstalling the old version.

### Added

- An account menu opens your profile, Settings or quits Cherry, and displays the
  app version. The sidebar's New button uses a matching anchored creation menu.

- Common actions sit in a cursor-adjacent shortcut row on longer context menus,
  with consistent icon spacing and clearer music/video link actions. Text fields
  support native copy, paste and editing menus.

- Search only songs, artists, albums or playlists using `@songs`, `@artists`,
  `@albums` and `@playlists`, or the labeled result filters. Search requests and
  caches respect the selected category. Search now sits above Home in the sidebar.

- Pin albums, artists and songs to the sidebar from their context menus. Mixed
  pins persist and reorder together above playlists/folders in either sidebar
  layout; album/artist pins open their pages and song pins start playback.

- Create playlists with a title, description and optional cover image in the same
  sheet used for editing. Selected songs carry over from the playlist picker;
  retrying failed details or artwork saves reuses the newly created playlist.

- Home shelf headings retain account pictures and profile links. User profiles
  show their avatar/banner and YouTube's public and signed-in shelves, with
  working mix playback, playlist links and continuation/More navigation.

- Add songs, playlists and albums to the queue from context menus, including
  Home/Explore/artist carousels and search. Additions preserve playback and the
  existing play order, including shuffle; an empty queue is cued without autoplay.

- Added **Migrate from 1.x** to the welcome screen, unlocked by accepting the
  disclaimer. Preview and import supported preferences, pins, folders and sidebar
  order, with verified backups, rollback and recovery after an interrupted import.
- Carry over YouTube Music sign-in and Last.fm credentials through Windows
  Credential Manager or Linux Secret Service, re-encrypting them for Electron.
  Existing Electron accounts are kept. Flatpak includes the secret-tool helper.

### Fixed

- Sidebar pins and their order are isolated by YouTube channel, including rapid
  account switches and imported 1.x settings. Existing pins stay with their
  previously selected channel.
- Long playlist/album views render only the visible rows, retaining full-list
  playback, keyboard navigation and source indexes for duplicate songs. Small
  artwork requests use display-sized images while expanded art stays high resolution.

- Automatically skip songs explicitly blocked in your region. Restricted music
  video counterparts fall back to the original audio when available.

- Back/Forward restores Home and Explore scroll positions, including carousels
  and filter rows. Explore keeps its loaded sections and pagination for that
  history visit; fresh navigation still starts at the top.

- Browse subpages follow YouTube's grid/list structure instead of forcing every
  collection into Home carousels, with matching loading placeholders and working
  pagination. These pages use Cherry's icon in the top bar. Carousel and filter
  rows now use their arrows exclusively, without manual scrolling or scrollbars.

- Home preserves YouTube's section order without generating a history-based
  Listen again fallback. The account avatar appears on the first visible shelf;
  YouTube's profile endpoint is retained even when supplied by a later section.

- Profile carousels can load beyond their preview items using each section's
  continuation or More endpoint. Grid/song continuations append without duplicate
  items; retries preserve existing content and page pagination stays independent.

- Align banner fades with the artwork on playlist, album, artist and profile
  pages. Header details and artwork reveal when ready, loading shelves match
  the finished layout, and page changes share reduced-motion-aware transitions.

- Rebuilt custom scrollbars so their thumbs cannot change the measured scroll
  range. Content growth updates size and position together; dragging rebases
  safely as content loads. Shared vertical and horizontal scrollbars cover
  menus, dialogs, lyrics, queues, text fields and carousels, retaining the look.
- Metadata updates no longer reset a page's scroll position. Playlist header
  details reveal together once creator metadata arrives; album and artist
  headers also wait for their details instead of filling in piecemeal.
- Remove individual songs from editable playlists using their unique playlist
  entry IDs, preserving other copies of the same video and the playing queue.

- Playlist playback highlights only the playing occurrence when a song appears
  more than once, including with shuffle. Overlapping identical add-to-playlist
  requests share one write; intentional duplicate additions remain supported.

- Settings dims and covers the top bar navigation; expanded player Queue/Lyrics
  shading follows the light theme. Playlist creator metadata loads when opening
  cards from Home and updates the page and top bar.

- Home/Explore/artist context menus cover artists, mixes/stations and button-style
  navigation cards. Menu routing honors YouTube's page type as well as browse IDs,
  and keeps normal selection and station playback endpoints intact.

- Context menus remain visible inside the fullscreen player.

- Installed builds allow generated DASH manifests through the content security
  policy, preventing HD video from silently falling back to the 360p file.
- New queue entries get separate media clocks; late events and saved positions
  from an outgoing song cannot seek into or skip the following song.
- Queue opening mounts only visible rows, with overscan, keyboard navigation and
  drag sources retained while scrolling. Large queues no longer build every row.
- Media streams use Chromium's network backend to avoid an uncaught Node/Undici
  parser assertion when connections end while playback has buffered the response.
  Cancellation also handles a pending body read without touching a closed stream.
- Brand-channel login/session capture, streaming recovery and video-quality
  switching. Created playlists retain edit permissions and refresh after edits.
- Windows Jump Lists open the selected playlist; preview playback controls and
  media-card identity are wired to Electron.
- Cache clearing preserves preferences and credentials, full reset prevents
  stale settings writes, logout clears browser sign-in data, and Settings sizes
  the full local profile rather than only the HTTP cache.
- Ported Discord Rich Presence, Last.fm scrobbling and playlist-art uploads.

- Recover stalled audio/video with a fresh stream while preserving position.
  Bound stream resolution, media startup and adaptive-video fallback waits so
  playback cannot stay stuck indefinitely; failed retries show an error.
- Show a buffering spinner inside both play buttons after a 300 ms delay,
  avoiding flashes during quick song changes.

### Changed

- Profile, artist, album and playlist pages share the playlist-style header,
  with banner art fading behind the details and soft cover-art backdrops where
  no banner is available. Banners extend behind the top bar and scroll with the
  page. A shallow top wash uses the player bar's subtle accent tint, follows the
  Accent gradients setting and stays off on banner pages. Wash colours crossfade;
  a shallow, even top-bar blur with a 90%
  surface overlay appears behind the controls only while scrolled down.
  Album and playlist headers share a
  shorter layout in both themes.

- Home and Explore use two-row top bar headings; Home's time-based greeting
  appears above the page name. Home filters gain scroll arrows and edge fades
  when more filters are available offscreen.

- Top bar artwork uses matching 32px sizing and 8px gaps, with artist portraits
  and larger page icons. Page headers center shorter details against their 176px
  artwork while keeping fuller details aligned at the top;
  artist/profile portraits share that size and the compact banner spacing used
  by playlist and album pages.

- Moved Back from the sidebar into the top bar beside the current page's
  artwork, title and details. Home and Explore use filled icons and two-row
  page headings.

- Compact-player transport and secondary actions use consistent spacing and
  icon/button sizes. The active queue button keeps its regular queue glyph;
  active sleep timers retain fixed button sizing with the countdown in the tooltip.

- A floating, rounded compact player puts playback controls on the left and
  secondary actions on the right. Artwork and track information fill the middle
  and form the seek bar, with the timestamp always visible. Narrow layouts move
  controls to a second row; queue popups follow the player's measured height.
  Play buttons and the seek fill use vertical accent gradients, and the seek
  background follows the tinted-surfaces option.

- Shared theme colors transition over 300 ms, respecting reduced motion. The
  accent picker previews immediately and defers surface/wash updates until
  release. Startup restores the last committed palette before fading in content,
  avoiding a flash of the default red accent.
- The first Home shelf always uses the larger heading; later shelves use the
  standard size, including Listen again when it appears below the first shelf.

- Reduced retained playback-response data and released temporary theme image/canvas
  buffers before artwork transitions. Disk-restored cache entries now obey the
  memory limit, with expired entries removed before valid entries are evicted.
- Shared artwork recovery listeners only while images need recovery, and skipped
  thumbnail/preload and tray scheduling work on ordinary playback-clock ticks.
- Removed obsolete WebView memory trimming, GTK window masks and WebKit animation
  workarounds; Chromium keeps native CSS transitions on every platform.

- Replaced Boxicons with Phosphor fill, duotone and regular variants.
  Icons are bundled locally; native Windows caption glyphs and the original
  Discord/Last.fm integration logos are retained.
- Toggle icons use outline/filled states where applicable. Player transport
  glyphs match the other controls without shrinking the play-button background;
  sidebar Back and New icons match the navigation icon sizes.
- Expanded playback keeps secondary buttons below the main controls. During
  video playback, idle top/bottom controls slide away with a fade and return on
  interaction; paused video, audio and queue views keep their controls visible.
  Songs and videos can enter fullscreen using the bottom-right button, with
  volume in the bottom left and Escape returning to the expanded player.
  Video controls hide after 2.4 seconds with a quicker fade. Top controls share
  Home's button backgrounds and fit two rows in narrow windows; the background
  gradient starts lower on the screen.
- Replaced the Tauri host with Electron/Chromium, retaining the Cherry frontend
  and automatic release codenames. The original Cherry repository adopts Electron;
  Tauri source and releases are preserved in cherry-tauri. macOS is deferred.
- Windows caption buttons use the system Segoe Fluent/MDL2 glyphs, scale with
  app zoom and use black or white ink for light and dark themes.
- Added a minimal one-click NSIS installer: progress, then launch Cherry.
  Setup uses the dedicated install-cherry artwork; the app icon stays unchanged.
  Windows packaging produces only NSIS; Linux targets AppImage and Flatpak.
- Windows installs its Start menu shortcut under **inane → Cherry**, separate
  from the legacy Tauri shortcut. Desktop shortcut creation is disabled to avoid
  another shared-name collision.
- GitHub-based updates for Windows and AppImage use explicit download and
  install actions, progress in the accent color and the existing topbar badge.
  Windows/AppImage use inane-tools/cherry; Flatpak bundles update manually.
  The Electron 1.7.1 → 2.0 transition was verified through a temporary bridge;
  that bridge is now retired. Legacy Tauri update metadata stays pinned to 1.7.0.

## [1.7.1] — 2026-10-17

Fukagawa. Withdrawn Electron preview.
The Electron changes are included in the 2.0.0 notes above.

## [1.7.0] — 2026-10-16

Fukagawa.

### Added

- Lyrics above the compact player and in the expanded player's Lyrics tab,
  enabled by default. LRCLIB is preferred, with YouTube Music as a fallback.
  Timed lyrics follow playback and support click-to-seek; untimed lyrics remain
  readable without invented timestamps. Lyrics controls gray out when unavailable.
- Music-video playback in the expanded player, with adaptive HD up to 1080p,
  Highest, Auto and remembered resolution choices. Optional black letterboxing
  preserves the full frame without changing the layout.
- Station playback and Start radio, with continuation loading and bounded queues.

### Changed

- Expanded-player Art, Queue and Lyrics tabs use the artwork backdrop and retain
  the selected tab when collapsed. Video mode offers Video and Queue; lyrics
  pause in video mode to avoid mismatched timing.
- Video preference survives audio-only songs and app restarts. Restored video
  prepares without autoplaying; next-track video streams are prefetched and
  overlapping lookups are shared. Collapsing keeps playback running.
- Expanded artwork preloads and crossfades with the background and accent colors.
  The compact player slides down as the expanded player opens.
- Smoother shared animations, lyric highlighting and scrolling, respecting
  reduced motion and the existing Linux rendering workarounds.
- Startup reveals the initial content over a plain themed background, replacing
  the animated splash. Network and artwork waits have a bounded startup budget.
- Pasted YouTube links show clickable song or playlist previews. Closing search
  clears the query and results instead of replaying the previous search.
- Player settings have their own section. Playback library credits and LRCLIB
  attribution are included in Open Source & Contributors.
- Clicking the Cherry logo five times now disables Developer options as well as
  enabling them, including the DevTools shortcut and any open DevTools window.

### Fixed

- Homepage playlist and album play buttons play the displayed collection rather
  than an unrelated recommendation mix. Loading spinners rotate around their center.
- Expanded artwork rejects YouTube's tiny missing-thumbnail placeholder and tries
  available sizes, retaining maximum resolution wherever it exists.
- Stream caches are isolated by account and channel; stale requests cannot refill
  a cleared cache or overwrite a newer playback request.
- Compact lyrics no longer flash loading or untimed states before lookup finishes.
  Manual scrolling temporarily pauses lyric following without playback scrolling
  constantly revealing the scrollbar.
- Sleep timers retain their deadline when paused during the fade and use the
  remaining time when resumed.
- Updated devalue and source-map-js for security fixes.

## [1.6.2] — 2026-10-16

Shibetsu maintenance update.

### Added

- Signed app updates from GitHub Releases for Windows NSIS and Linux AppImage,
  with startup checks and a Settings download/install flow. Installation waits
  for your confirmation and preserves the queue and settings before restarting.
- Signed installer artifacts and update metadata in CI. Flatpak users get a
  link to the latest release bundle instead of attempting an in-app installation.

## [1.6.1] — 2026-10-15

Shibetsu maintenance update.

### Fixed

- Restoring a paused song at startup does not publish Discord presence until
  audio playback actually begins.
- Discord clears bypass the playback update delay, run after in-flight updates,
  and disconnect the IPC session so stale presence cannot linger or be restored
  by a pending update. Failed clears are reported and retried by the keep-alive.
- Restored and cued paused tracks now start the same one-minute presence cleanup
  timer as normal pauses. Playback errors clear presence instead of advertising
  a track that cannot play.

### Changed

- Installer CI produces only Windows NSIS and Linux AppImage/Flatpak, caches
  Rust dependencies, shares release-profile compilation with native tests,
  and builds the frontend once per installer job.
- Clicking Discord's album artwork opens the current song on YouTube; clicking
  the small Cherry icon opens inane.tools.

## [1.6.0] — 2026-10-14

Shibetsu — a refreshed Home experience, more playlist controls and desktop integration.

### Added

- Optional persistent queue sidebar with the same surface as the library rail.
  Queue content stays below the topbar, including with the expanded player.
  The player queue button returns when the window or app scale leaves too little room.
- Owned playlists can be deleted from their page or context menu, with an
  explicit permanent-deletion confirmation.
- Tray menu shows the current song, artist and album, with previous/next,
  shuffle, repeat and pinned-playlist controls.
- Windows taskbar Jump List includes pinned and recently used playlists, with
  artwork icons and playback shortcuts that work when Cherry is running or launching.

### Fixed

- Accent and theme changes no longer interpolate inherited colour tokens for
  700 ms. The backdrop uses a short crossfade, avoiding repeated gradient
  repaints and lag behind the colour picker.
- Accent-picker drag events are coalesced into one control preview per frame;
  expensive surface tinting and backdrop changes apply on release.
- Saving/removing playlists uses the correct structured Innertube target,
  fixing HTTP 400 responses. Rejected writes no longer report success locally.
- Expanded artwork keeps the image URL that actually loaded after a fallback,
  and retries failed images on connection recovery or returning to the app.
- Playlist artwork falls back through available sizes and refreshes stale
  library artwork URLs after repeated failures.
- Expanded player closes when navigating to a page, including pressing Home
  again, opening a search result, or going Back/Forward.
- Settings dropdown menus no longer get clipped by collapsible sections or the
  Settings scroll area. Menus open upward when needed to fit the window.

### Changed

- Softer two-colour top backdrop, with a matching secondary hue derived from
  the active accent and the existing surface tinting preserved.
- Rounded metadata chips and action buttons in playlist and album views, plus
  an artist subtitle chip. Queue headers align the title, count chip and buttons.
- Owned-playlist editing and deletion live in a three-dot menu beside Play and
  Shuffle; other playlists retain their save/remove library button.
- Song credits uses the shared sheet header, spacing and typography, with one
  close control instead of a redundant footer button.
- Explore is a separate page, opened from the sidebar below Home. Compact
  song-row play overlays are slightly transparent without blur.
- New folders, created playlists and newly saved playlists appear first below
  pins. Pins can be reordered only within their group; their thumbnails no
  longer start native image drags.
- Folder icons show the first four playlist covers in a rounded, inset grid,
  with an accent-tinted frame, clear dividers and a centered folder glyph.
- Home keeps YouTube's section/item ordering, supports additional card formats,
  filter chips, navigation buttons and paginated recommendations. Song shelves
  use the server's row count; unsupported stations remain hidden.
- Carousels keep the left inset and right-edge layout, scroll by whole columns,
  and show flat controls above the row. Hover play buttons start playback while
  clicking the rest of a collection card opens it.
- Refreshed Cherry's icon across the app, desktop launchers and installers.
- Release codename advances automatically to Shibetsu for the 1.6 series.

### Removed

- Close-to-tray behavior; closing the main window exits normally.
- Tray seek, mute and volume controls, and the playback-status line.

## [1.5.0] — 2026-10-11

### Added

- Window-controls preference in Appearance, with native GTK buttons on Linux.
- Linux Flatpak and AppImage downloads alongside the Windows NSIS installer.
- Native desktop build workflow for Windows NSIS, Linux DEB/AppImage and direct
  Flatpak distribution. macOS configuration is prepared; builds are deferred.

### Changed

- Search uses a compact floating bar above scrollable results, with focus on
  opening and songs first. The release codename advances to Sunagawa.
- Linux uses Secret Service directly for sandbox-compatible credential storage.
- Linux closes normally without relying on a tray host; macOS supports Dock reopen.
- Linux window controls follow desktop button placement, Cherry's light/dark
  theme and live app scaling, with rounded hover backgrounds at the window edges.
- Linux popup and artwork fades use frame-by-frame updates; hover feedback is
  immediate to avoid flickering CSS transitions in WebKit.

### Fixed

- Cleared, replaced or closed searches cannot restore stale responses.
- Linux mouse/touch window interaction no longer crashes under the GTK controls.
- Flatpak prevents duplicate generic WebKit media-player entries; direct Linux
  builds can use the filtered session-bus launcher.
- Linux data-size reporting includes WebKit storage and caches, and full data
  cleanup completes before the next webview starts.

## [1.4.2] — 2026-10-10

### Changed

- Folder, playlist creation/editing and search popups now follow the redesigned
  Settings view, with plain bold headings and compact fields without extra panels.
  New folder and playlist fields no longer show a redundant name label.
- Floating and expanded-player queues share a compact layout with opaque
  backgrounds, smaller artwork and consistent headings and controls.
- Playlist and album action buttons use the same corner rounding as compact
  sidebar artwork, and compact sidebar hover labels no longer have an outline.
- Codex (OpenAI) is credited for code review, bug fixes, regression tests and UI
  refinements.

### Fixed

- Pending streams can no longer restart playback after stopping or signing out.
- Signing out after restoring a saved session clears account and library state;
  failures to delete saved credentials are reported instead of hidden.
- Stale channel, library and cache requests cannot overwrite refreshed data or
  repopulate account state after sign-out.
- Failed Last.fm scrobbles keep the original song's timestamp when retried.

## [1.4.1] — 2026-10-10

### Added

- **Release codenames** — every release is named after a Japanese city, taken in
  ascending order of population (so later releases get bigger cities). The name
  shows beside the version in **Settings → About** and advances automatically
  when the minor version bumps; patch releases keep their minor's name.
- A **Releases** button in the About card, linking to the GitHub releases page.

### Changed

- **Settings was restyled** — flat, borderless sections with plain headings and
  no per-row icons, and the native dropdowns are now consistent in-app menus.
  The account and data sections were simplified.
- **Developer options are hidden by default** — tap the Cherry logo five times
  in Settings → About to unlock them.

## [1.4.0] — 2026-10-08

### Added

- **Tinted surfaces** (Appearance): a Material-You-style variant that mixes the
  accent into the neutral background and card colours (stronger on light theme).
- **Player button visibility** (Appearance): hide the previous, shuffle, repeat,
  sleep-timer or queue buttons from the player.

### Changed

- The app typeface is now **Gabarito** (was Zalando Sans).
- The default UI scale is 10% larger — the zoom slider's "100%" now renders at
  the size 110% used to.

## [1.3.0] — 2026-10-08

A feature release on top of the 1.2 layout work. Thanks to **jannuary** and
**Claude** for the audit, tests and player features (see
[CONTRIBUTORS.md](CONTRIBUTORS.md)).

### Added

- **Keyboard shortcuts**: Space / K play-pause, ← / → seek 5 s, J / L seek
  10 s, Ctrl + ← / → previous / next, Ctrl + ↑ / ↓ volume, M mute, S shuffle,
  R repeat, Ctrl + F or / search, Ctrl + , settings (⌘ on macOS). They never
  fire while typing. Listed in Settings → Keyboard shortcuts.
- **Sleep timer** in the player bar and full-screen player: 5, 15, 30, 45, 60
  or 90 minutes with a countdown and an 8-second fade-out, or "end of track",
  which lets the song finish and cues the next one paused.
- **Repeat button** (off / all / one). Repeat existed but had no control.
- **UI zoom** — a slider in Settings → Appearance scales the whole window
  (50–200%) with visible steps; the chosen level is restored on launch.
- **More Last.fm control** — toggle "now playing", choose how much of a track
  must play before scrobbling (50 / 75 / 90%) and skip tracks under a chosen
  length.
- The overlay scrollbar is now **draggable**.
- **Song credits** — right-click a song → "Song credits" to see writers,
  producers and performers (when YouTube Music provides them).
- **Square album art** option for the expanded player (Appearance): shows the
  cover as a square above the title, with a blurred copy behind it.
- Unit tests: a Vitest suite for the TypeScript layers (`npm test`).

### Fixed

- Skipping quickly could play the previous song while the next one was shown.
- Turning shuffle off jumped to a different song.
- Adding songs to the queue with shuffle on re-shuffled the whole queue
  (already-played songs came back); "Play next" landed in a random place.
- Songs played on repeat-one were scrobbled only once, and scrobbles that
  failed while a retry was running could be lost.
- A playlist that failed to load once looked empty for 30 minutes.
- Playlists without an explicit count could show absurd song counts (e.g. the
  year and the count glued together).
- The Stop media key resumed playback when paused.
- Some unrelated errors were reported as sign-in or rate-limit problems.
- Shuffle and repeat changes made from the player bar were not remembered.
- Reading the saved session no longer blocks the window at startup.
- The expanded player's cover no longer flashes black or **pops in** when
  opening or changing tracks: the previous cover stays until the next has
  loaded, then crossfades. It also no longer occasionally fails to load (the
  fallback chain restarts per track).
- **Album pages show the artist again** (the typed header's `author` is read as
  a string / `.text`, with the header's artist line as a fallback).
- The OS **window title now actually follows the current song** — a missing
  window permission had silently blocked `setTitle`.
- Pale album-art accents no longer wash out white text: the accent is clamped to
  a readable brightness, and the secondary accent stays legible as text.

### Changed

- The home loading skeleton now mirrors the real home layout (a hero row plus
  ordinary sections) instead of overflowing the page.
- The compact-sidebar toggle moved to Appearance, and the minimize-to-tray
  option was removed (the tray will be reworked).
- The Open source section is now **Open Source & Contributors** and credits the
  fork's authors alongside the dependency list.

### Security

- The built-in HTTP relay only talks to YouTube / Google hosts (redirects
  included); it used to forward requests anywhere, including `localhost`.
- YouTube's signature-deciphering script now runs in an isolated Web Worker
  without access to the app's internals, instead of inside the app page.
- The Last.fm API secret and session key moved from the plaintext settings file
  to the OS keychain (migrated automatically; removed by "Clear everything").

## [1.2.1] — 2026-10-08

### Fixed

- **In-app sign-in failed after "Clear data".** The main window's WebView2
  `additionalBrowserArgs` set the shared WebView2 environment, which broke the
  login window ("failed to receive message from webview"). Those browser flags
  (media-session de-duplication, hardware media keys and the autoplay policy)
  now go through the `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS` environment
  variable — the path sign-in already relied on.
- **"Clear data" did not stick on installs upgraded from the previous "xylo"
  identity**: the next launch re-imported the old settings. The one-time
  migration is now recorded, so clearing the app's data is permanent.

## [1.2.0] — 2026-10-08

A big layout and polish release. The sidebar was rebuilt around folders and
drag-to-reorder, Home and Explore merged into one page, and the player gained a
full-screen view with the queue inline.

### Added

- **Rebuilt sidebar.** The rail is now a single, user-organised list of
  playlists and folders instead of fixed "created / folders / saved" sections.
  Drag to reorder, drop a playlist onto a folder to add it, drop it between a
  folder's open children to place it exactly, and reorder folders. The order is
  remembered.
- **Playlist folders** — create, rename and delete; drag playlists in and out.
  Open folders sit on an accent-tinted panel, and their open/closed state is
  remembered across restarts.
- **Pinned playlists** float to the top of the rail (right-click → Pin). Pinned
  rows show a pin badge, cannot be dragged, and pinning is offered only from the
  rail's context menu.
- **Resizable rail** — drag its right edge in the expanded layout (remembered).
- **Compact rail** — an icon-only mode with hover tooltips (Settings →
  Appearance).
- **Sidebar navigation** — Back, Home, Search and New now live in the rail.
- **Responsive layout** — below ~820px the rail becomes a slide-in drawer opened
  from the top bar.
- **Full-screen player** — click the album art to expand the player into a
  now-playing card with a "Next up" chip and the queue shown inline.
- **Time-based greeting** on the Home page.
- **Disable background gradients** option in Appearance.
- **Window title follows the current track.**
- Playlist / album / artist pages show the type, song count and total time as
  chips, top-aligned with the artwork.

### Changed

- **Home and Explore are one page.** Explore now loads lazily beneath the home
  feed; the separate Explore view and the "Your playlists" grid were removed.
- **Top bar** holds the account avatar (hover for a settings cog) and the
  narrow-mode menu; the now-playing summary was removed.
- **Player bar** is more compact and responsive — the controls wrap to a second
  row on small widths, the album art is the expand button, and the gradient and
  shadow were tuned.
- **Search** is a single-line sheet (field + submit + close) and remembers the
  last query; Settings and Search open as floating panels below the top bar.
- **Settings** — the Appearance tab was merged into Cherry, and option rows got
  icons.
- **Queue** — clear is now a trash button with an "N up next" count chip; the
  gradient header line and title icon were removed and the labels use
  normal-case text.
- **New/Edit playlist and New folder dialogs** restyled; the Edit sheet's cover
  image is itself the upload button (hover to change it).
- **Dark theme** surface colours neutralised (no blue/purple tint).
- **Windows** — removed the duplicate "Cherry" media-controls entry (WebView2's
  own media session), leaving only Cherry's session with metadata and controls.

### Fixed

- Dragging a sidebar item into the gap between rows no longer sends it to the
  bottom.
- The full-screen player's background artwork no longer occasionally fails to
  load (falls back hi-res → cover → a small thumbnail).
- Album pages always show the artist, falling back to the header's artist line.
- Removed a batch of dead code and unused exports.

## [1.1.0] — 2026-09-30

A large feature release: playlist editing, Last.fm, theming, queue management,
and a set of playback and search fixes.

### Added

- **Playlist editing** — create playlists, add and remove songs, rename, and
  edit descriptions. Only playlists you can edit are ever offered as targets.
- **Default save playlist** — Settings → Playlists. The track menu saves
  straight to it, and otherwise asks which playlist to use.
- **Save / unsave playlists** you did not create (add and remove from library).
- **Queue management** — the player's Up next panel (now "**Queue**") lists the
  whole remaining queue in play order and lets you jump to a track (dropping
  everything before it), drag-reorder, remove individual tracks, and clear.
- **Last.fm scrobbling** — Settings → Last.fm. Connect with your own Last.fm API
  key/secret through the desktop authorisation flow; Cherry sends "now playing"
  and scrobbles, and queues failed scrobbles for retry. Signing is done in Rust,
  so no key ships in the app.
- **Appearance** — Settings → Appearance. Choose the theme (System / Light /
  Dark) and the accent colour (follow the album art, or pick a custom colour).
- **Custom playlist images** — set a JPG/PNG cover from Edit details.
- **Pasted links** — dropping a YouTube / YouTube Music song or playlist URL
  into the search box opens that song or playlist.
- **Developer tools** — Settings → Developer: open the WebView DevTools
  (F12 / Ctrl+Shift+I once enabled).
- Playlist descriptions are now shown on the playlist page and loaded into Edit
  details.

### Changed

- **Settings is organised into tabs** — Profile (Account, Discord, Last.fm),
  Cherry (Playlists, Application, Data & Cache, Developer), Appearance, and
  About (Cherry info, Disclaimer, Open source).
- **Redesigned the New playlist, Edit playlist and Queue popups** to match the
  app's elevated-card look: rounded panels with a thin accent edge, an
  icon-tiled header with title/subtitle, and roomier rounded rows.
- **Playlist header metadata and single-track lookups are now cached**, so a
  playlist's description and artwork appear instantly on re-open instead of
  after a refetch.
- **Large playlists load progressively** — the first page appears immediately
  and the rest streams in; "Play playlist" starts playing on the first page
  instead of waiting for every page.
- **Faster track switching** — the next track's stream is prefetched and
  resolved stream URLs are cached, and the player remembers which Innertube
  client last worked so it does not retry a dead one each time.
- The playlist rail separates the playlists **you created** from ones you
  **saved**, with a divider.
- Removed the play-button loading equaliser; playback starts quickly enough now.
- The Open source list now credits `md5`, `sha1` and `webview2-com`.

### Fixed

- Adding a song to a playlist failed with **HTTP 400** — the edit endpoint
  needs the playlist id *without* the `VL` prefix.
- Queue drag-reorder dropped the track into the wrong slot (the target index was
  off by the current play position).
- The scrollbar no longer jitters on long playlists.
- **Custom playlist images now apply correctly**, and upload failures report the
  real reason (the resumable-upload start request needs a non-empty body —
  Google answered the previous empty request with `411 Length Required`).
- Playlist **descriptions** were not loaded — own playlists wrap the header in
  `musicEditablePlaylistDetailHeaderRenderer`, which the parser did not unwrap.
- The **editable-playlists** set now loads reliably (and reloads when the brand
  channel resolves), which fixes the missing rail divider and the Edit action
  appearing only after visiting Settings.
- Search now surfaces the **top-result artist** — an exact artist search
  (e.g. "Toby Fox") previously listed only related artists.
- You can no longer remove **your own** playlists from the library.

## [1.0.3] — 2026-09-25

Initial release: a lightweight, native-feeling YouTube Music desktop client on
Tauri v2 + Svelte 5, with in-app sign-in, multiple brand channels, OS media
controls, Discord Rich Presence, and a cached Innertube backend.

[1.7.0]: https://github.com/inane-tools/cherry/compare/v1.6.2...main
[1.6.2]: https://github.com/inane-tools/cherry/releases/tag/v1.6.2
[1.6.1]: https://github.com/inane-tools/cherry/releases/tag/v1.6.1
[1.6.0]: https://github.com/inane-tools/cherry/releases/tag/v1.6.0
[1.5.0]: https://github.com/inane-tools/cherry/releases/tag/v1.5.0
[1.4.1]: https://github.com/inane-tools/cherry/releases/tag/v1.4.1
[1.4.2]: https://github.com/inane-tools/cherry/releases/tag/v1.4.2
[1.4.0]: https://github.com/inane-tools/cherry/releases/tag/v1.4.0
[1.3.0]: https://github.com/inane-tools/cherry/releases/tag/v1.3.0
[1.2.1]: https://github.com/inane-tools/cherry/releases/tag/v1.2.1
[1.2.0]: https://github.com/inane-tools/cherry/releases/tag/v1.2.0
[1.1.0]: https://github.com/inane-tools/cherry/releases/tag/v1.1.0
[1.0.3]: https://github.com/inane-tools/cherry/releases/tag/v1.0.3
