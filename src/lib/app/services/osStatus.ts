// OS integration for the player: the OS media session (media keys, SMTC,
// MPRIS) via Electron IPC, Discord Rich Presence, clearing both after a long
// pause, and the window title. Reads player state from playerState.ts; the
// player core (player.ts) calls in when playback changes.
import { get } from 'svelte/store';
import { getCurrentWindow } from '$lib/desktop/window';
import { bestThumbnail, trackDisplayArtists } from '$lib/core/models';
import { invokeSafe, isDesktop } from './platform';
import { settingsStore } from './settings';
import { playerStore } from './playerState';
import { releaseOutgoingMedia } from './mediaHandoff';
import { discordArtwork } from './discordArt';

// Discord presence is coalesced (see queueDiscord): Discord drops SET_ACTIVITY
// updates beyond 5 per 20 s, which used to leave presence stuck on a stale
// track when skipping/scrubbing quickly.
const DISCORD_MIN_GAP_MS = 4100;
let discordLastPush = 0;
let discordTimer: ReturnType<typeof setTimeout> | null = null;
let discordDirty = false;
let discordWork: Promise<void> = Promise.resolve();
let seekPushTimer: ReturnType<typeof setTimeout> | null = null;


/** How long a paused track may linger before the OS/Discord status is cleared. */
const PAUSE_CLEAR_MS = 60_000;
let pauseClearTimer: ReturnType<typeof setTimeout> | null = null;
/**
 * Set once a long pause has cleared the status. Without it the 15 s Discord
 * keep-alive (and any other push) would immediately re-advertise the track that
 * is only paused. Cleared as soon as playback resumes or a new track loads.
 */
let statusSuppressed = false;
/** Restoring metadata alone must never advertise listening on Discord. */
let discordAwaitingPlayback = false;

/**
 * Drop the OS media session and Discord presence once a track has been paused
 * for a minute, so a forgotten pause doesn't keep advertising as "listening".
 *
 * The same rule governs Discord Rich Presence: while paused the presence is
 * updated with a "· Paused" marker, and after `PAUSE_CLEAR_MS` the presence is
 * cleared outright (see `discord_clear_presence`). `statusSuppressed` then stops
 * the 15 s keep-alive and any queued update from re-advertising the track, so a
 * long pause really does end on Discord's side rather than showing "Paused"
 * forever. Resuming (or loading/stopping) lifts the suppression immediately.
 */
export function schedulePauseClear(): void {
  cancelPauseClear();
  pauseClearTimer = setTimeout(() => {
    pauseClearTimer = null;
    if (get(playerStore).status !== 'paused') return;
    statusSuppressed = true;
    releaseOutgoingMedia();
    void invokeSafe('media_cleared');
    void refreshDiscord();
  }, PAUSE_CLEAR_MS);
}

export function cancelPauseClear(): void {
  if (pauseClearTimer) {
    clearTimeout(pauseClearTimer);
    pauseClearTimer = null;
  }
  // Resuming (or loading/stopping) lifts the suppression.
  statusSuppressed = false;
}

/**
 * Keep the OS window title in step with what is playing:
 * `Song - Artist [ Cherry ]`, falling back to just `Cherry` when idle.
 *
 * Only fires `setTitle` when the composed title actually changes, so the
 * ~4-per-second position updates never reach the window manager.
 */
let titleUnsub: (() => void) | null = null;
let lastWindowTitle = '';
export function initWindowTitle(): void {
  if (titleUnsub) return;
  titleUnsub = playerStore.subscribe((state) => {
    const title = state.track
      ? `${state.track.title} - ${trackDisplayArtists(state.track)} [ Cherry ]`
      : 'Cherry';
    if (title === lastWindowTitle) return;
    lastWindowTitle = title;
    if (!isDesktop()) return;
    void getCurrentWindow().setTitle(title).catch(() => undefined);
  });
}


export async function pushMediaState(): Promise<void> {
  const st = get(playerStore);
  if (!st.track || st.status === 'error') releaseOutgoingMedia();
  // A long pause already cleared the status; don't re-advertise it.
  if (statusSuppressed) return;
  const t = st.track;
  if (!t) {
    await invokeSafe('media_cleared');
    return;
  }
  // NOTE: the command takes an `info` argument, so the payload must be nested.
  // (A flat object silently failed to deserialize, which is why the OS media
  // card never appeared at all.)
  await invokeSafe('media_now_playing', {
    info: {
      trackId: t.videoId, volume: st.muted ? 0 : st.volume,
      title: t.title,
      artist: t.artists.map((a) => a.name).join(', '),
      album: t.album?.name ?? '',
      artwork: bestThumbnail(t.thumbnails, 512),
      durationSecs: Math.round(st.durationSeconds || t.durationSeconds || 0),
      // The SMTC (taskbar preview + Action Center card) renders its scrubber
      // from this, so it must be the live position.
      positionSecs: Math.round(st.positionSeconds),
      isPlaying: st.status === 'playing',
      isLoading: st.status === 'loading',
    },
  });
}

export async function pushOsState(): Promise<void> {
  await pushMediaState();
  await queueDiscord();
}

/**
 * Ask for a Discord presence update.
 *
 * Updates are coalesced to one per `DISCORD_MIN_GAP_MS` and always send the
 * *current* player state, so a burst of changes (skipping tracks, scrubbing)
 * converges on the right track instead of being dropped by Discord's
 * SET_ACTIVITY rate limit and leaving the presence stuck.
 */
function queueDiscord(): void | Promise<void> {
  // Clears bypass the playback rate-limit gap and follow any in-flight write.
  const st = get(playerStore);
  if (discordAwaitingPlayback || statusSuppressed || !get(settingsStore).discordEnabled || !st.track || st.status === 'idle' || st.status === 'error') {
    return refreshDiscord();
  }
  discordDirty = true;
  if (discordTimer) return;
  const wait = Math.max(0, DISCORD_MIN_GAP_MS - (Date.now() - discordLastPush));
  discordTimer = setTimeout(() => {
    discordTimer = null;
    if (discordDirty) void flushDiscord();
  }, wait);
}

function flushDiscord(): Promise<void> {
  const task = discordWork.then(sendDiscordState);
  discordWork = task.catch(() => {});
  return task;
}

async function sendDiscordState(): Promise<void> {
  if (!isDesktop()) return;
  // Read state after importing IPC and after prior writes finish, so an old
  // snapshot cannot restore presence after Stop, disable, or a long pause.
  const { invoke } = await import('$lib/desktop/core');
  // Find large art first (a music video's still may need checking), then read
  // the state, so the presence never pairs old state with the new track.
  const artTrack = get(playerStore).track;
  const art = artTrack && get(settingsStore).discordEnabled ? await discordArtwork(artTrack.thumbnails) : '';
  discordDirty = false;
  discordLastPush = Date.now();
  const st = get(playerStore);
  const settings = get(settingsStore);
  const track = st.track;
  try {
    if (discordAwaitingPlayback || !settings.discordEnabled || !track || statusSuppressed || st.status === 'idle' || st.status === 'error') {
      await invoke('discord_clear_presence');
      return;
    }
    // The track changed while the art was found: send its small art now, and
    // its large art on the next push.
    const artwork = track === artTrack ? art : bestThumbnail(track.thumbnails, 512);
    if (track !== artTrack) queueDiscord();
    await invoke('discord_set_presence', {
      payload: {
        title: track.title,
        videoId: track.videoId,
        artist: track.artists.map((a) => a.name).join(', ') || 'Unknown artist',
        album: track.album?.name ?? '',
        artwork,
        isPlaying: st.status === 'playing',
      isLoading: st.status === 'loading',
        // Loading is neither playing nor paused, so the paused marker doesn't
        // flash between tracks.
        isPaused: st.status === 'paused',
        positionSecs: Math.round(st.positionSeconds),
        durationSecs: Math.round(st.durationSeconds || track.durationSeconds || 0),
        statusDisplay: settings.discordStatusDisplay,
      },
    });
  } catch (e) {
    // eslint-disable-next-line no-console
    console.warn('[cherry] discord presence failed:', e);
  }
}

/** Configure the Discord application id (Settings → Integrations). */
export async function setDiscordAppId(appId: string): Promise<{ configured: boolean }> {
  try {
    const { invoke } = await import('$lib/desktop/core');
    return await invoke<{ configured: boolean }>('discord_set_app_id', { appId });
  } catch (e) {
    // eslint-disable-next-line no-console
    console.warn('[cherry] discord_set_app_id failed:', e);
    return { configured: false };
  }
}

/**
 * Keep presence alive.
 *
 * Discord only accepts a connection while it is running, so a push at track
 * change can fail silently if Discord was closed (or started later). This
 * retries periodically while a track is loaded, which makes presence work for
 * the whole session rather than once.
 */
let presenceTimer: ReturnType<typeof setInterval> | null = null;
let mediaTimer: ReturnType<typeof setInterval> | null = null;
export function startPresenceKeepAlive(): void {
  if (presenceTimer) return;
  presenceTimer = setInterval(() => {
    queueDiscord();
  }, 15000);
  // Windows does not advance the SMTC timeline itself, so the taskbar preview
  // and Action Center scrubber need periodic position updates while playing.
  if (!mediaTimer) {
    mediaTimer = setInterval(() => {
      const st = get(playerStore);
      if (st.status === 'playing' && st.track) void pushMediaState();
    }, 5000);
  }
}

/** Called when the settings toggle or app id changes. */
export async function refreshDiscord(): Promise<void> {
  // Bypass the coalescing gap: a settings change should take effect at once.
  if (discordTimer) {
    clearTimeout(discordTimer);
    discordTimer = null;
  }
  discordLastPush = 0;
  await flushDiscord();
}

/** Restoring or cueing a track shows it paused; Discord waits for real playback. */
export function setDiscordAwaitingPlayback(value: boolean): void {
  discordAwaitingPlayback = value;
}

/**
 * Discord derives elapsed time from the timestamp we last sent, so a seek must
 * refresh it. Debounced because dragging the scrubber fires rapidly.
 */
export function pushOsStateSoon(): void {
  if (seekPushTimer) clearTimeout(seekPushTimer);
  seekPushTimer = setTimeout(() => void pushOsState(), 350);
}
