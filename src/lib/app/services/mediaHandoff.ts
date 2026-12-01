// Media element handoff between tracks. Chromium drops audio focus when its
// last registered media player is destroyed, so the previous (already started)
// element is kept, paused, until the replacement is playing. Rapid skips
// discard unstarted elements instead of accumulating buffers.

const startedMedia = new WeakSet<HTMLMediaElement>();
let outgoingMedia: { media: HTMLMediaElement; cleanup: () => void } | null = null;
function disposeMedia(media: HTMLMediaElement, cleanup: () => void): void {
  cleanup();
  media.pause();
  media.removeAttribute('src');
  media.load();
  media.remove();
}
export function releaseOutgoingMedia(): void {
  const outgoing = outgoingMedia;
  outgoingMedia = null;
  if (outgoing) disposeMedia(outgoing.media, outgoing.cleanup);
}

/** Record that `media` actually started playing (it may now be handed off). */
export function markMediaStarted(media: HTMLMediaElement): void {
  startedMedia.add(media);
}

/**
 * Retire a detached element. A started one is held until the next `playing`
 * (or a stop/pause-clear) releases it; an unstarted one is disposed at once.
 */
export function handOffMedia(previous: HTMLMediaElement, cleanup: () => void): void {
  if (startedMedia.has(previous)) {
    releaseOutgoingMedia();
    outgoingMedia = { media: previous, cleanup };
  } else disposeMedia(previous, cleanup);
}
