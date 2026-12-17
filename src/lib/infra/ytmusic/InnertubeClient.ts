// ── Innertube client (YouTube Music, unofficial) ────────────────────
// Strategy "B": 100% custom frontend talking to YouTube Music's internal
// Innertube API via youtubei.js.
//
// Notes / trade-offs (be honest with users):
// - No official YT Music API exists; this uses the same internal endpoints
//   the web client uses. Google changes them occasionally → keep
//   `youtubei.js` pinned and update promptly when playback breaks.
// - Auth is the user's real music.youtube.com session cookie: captured
//   automatically from the embedded login window (Settings → "Continue with
//   YouTube Music") or pasted manually. Stored in the OS keychain.
//   Anonymous mode works for search; anonymous *playback* falls back to
//   TV/ANDROID player clients when YouTube bot-walls the WEB client.
// - In Electron, youtubei.js traffic relays through the main process (CORS-free); the
//   Cookie header rides along like any other header.
// - All raw-API access stays in src/lib/infra/ytmusic (these modules, the raw*
//   scanners and mappers.ts). Services/UI only see stable core models.
//
// This file is the public entry point; the code lives in the modules below.

export { setActiveChannel, getActiveChannel, resetInnertubeClient, getInnertube } from './innertube';
export type { InnertubeOptions } from './innertube';
export { clearStreamCache, getAudioStream, prefetchAudioStream } from './streams';
export { searchAll } from './search';
export { getLibraryPlaylists, getAccountProfile, getChannels, pickPrimaryChannel } from './library';
export { getHomeSections, getHomePage, getBrowsePage, getArtistPage, getAlbumPage, getCollectionTracks, streamCollectionTracks, getHomeFeed } from './pages';
export type { HomeFeedPage, ArtistPage, AlbumPage } from './pages';
export { getAddablePlaylists, createPlaylist, addTracksToPlaylist, removeTrackFromPlaylist, renamePlaylist, setPlaylistDescription, getPlaylistImageContext, setPlaylistCustomThumbnail, addPlaylistToLibrary, removePlaylistFromLibrary, deleteOwnedPlaylist } from './playlistEdits';
export { getTrack, getTrackAlbum, getSongCredits, getPlaylistMeta, getTrackLyrics, getRadioPage, getMusicVideo, getVideoTiming } from './tracks';
export { retimeLyrics } from './videoTiming';
export type { VideoTiming, TimingSegment } from './videoTiming';
export type { CreditSection, PlaylistMeta } from './tracks';
