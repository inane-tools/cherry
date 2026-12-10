export type VideoControlsOptions = {
  enabled: boolean;
  /** How long the pointer must rest before the chrome fades (default 2400ms). */
  idleMs?: number;
  /** Hide as soon as the pointer leaves the player, as YouTube's player does,
   *  instead of waiting out the idle time. */
  hideOnLeave?: boolean;
  /** Treat the whole app shell as the player: the title bar (marked
   *  `data-video-controls` too) hides and shows with the controls, moving
   *  over it counts as being in the player, and leaving means leaving the
   *  window. The shell gets `data-video-idle` as well. */
  shell?: boolean;
  /** Whether the cursor is still over the window (desktop only). While the
   *  pointer is on the title bar's drag region the page gets no events, so
   *  this is polled to notice it leaving the window from there. */
  cursorInside?: () => Promise<boolean>;
};

/** How often the title-bar hold checks that the cursor is still on the window. */
const BAR_POLL_MS = 250;

/** Reveal video chrome on interaction, then fade it after a short idle period. */
export function videoControls(node: HTMLElement, initial: VideoControlsOptions) {
  let options = initial;
  let enabled = initial.enabled;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let overControls = false;
  let keyboard = false;
  let hidden = false;
  const shell = initial.shell ? node.closest<HTMLElement>('[data-page-content]') : null;
  const area = shell ?? node;
  const controls = () => [...area.querySelectorAll<HTMLElement>('[data-video-controls]')];
  function show() {
    hidden = false;
    node.removeAttribute('data-video-idle');
    shell?.removeAttribute('data-video-idle');
    for (const control of controls()) { control.inert = false; control.removeAttribute('aria-hidden'); }
  }
  // The title bar is mostly a window-drag region, and Electron sends the page
  // no pointer events over those: to the page the pointer just stops (or
  // "leaves"). So a pointer last seen in or right under the bar counts as
  // being on the bar, which keeps the controls up, as hovering them does.
  let lastY = Number.POSITIVE_INFINITY;
  let poll: ReturnType<typeof setInterval> | undefined;
  function stopPoll() { clearInterval(poll); poll = undefined; }
  /** On the bar the page is blind: ask the window until the pointer comes
   *  back (any pointer event) or has left the window, then hide as usual. */
  function watchBar() {
    stopPoll();
    const check = options.cursorInside;
    if (!check) return;
    poll = setInterval(() => {
      void check().then(inside => {
        if (inside || poll === undefined) return;
        offWindow();
      // No answer (an older main process without the command): rather than
      // hold the controls up for good, fall back to the plain idle fade.
      }).catch(offWindow);
    }, BAR_POLL_MS);
  }
  function offWindow() {
    if (poll === undefined) return;
    stopPoll();
    lastY = Number.POSITIVE_INFINITY;
    // The page saw no event as the pointer crossed the drag region, so a
    // title-bar button it last hovered (Back, the view tabs) still counts as
    // hovered: without this reset the controls would never hide.
    overControls = false;
    if (enabled && options.hideOnLeave) hide(); else arm();
  }
  function nearBar(y: number): boolean {
    const bar = shell?.querySelector<HTMLElement>('[data-titlebar][data-video-controls]');
    if (!bar) return false;
    const bottom = bar.getBoundingClientRect().bottom;
    return y > 0 && y <= bottom + 24;
  }
  function hide() {
    if (nearBar(lastY)) { watchBar(); return; }
    const focused = keyboard && area.contains(document.activeElement);
    if (overControls || focused || area.querySelector('[aria-expanded="true"]')) return;
    hidden = true;
    node.setAttribute('data-video-idle', '');
    shell?.setAttribute('data-video-idle', '');
    for (const control of controls()) { control.inert = true; control.setAttribute('aria-hidden', 'true'); }
  }
  function arm() {
    clearTimeout(timer);
    if (!enabled) return;
    timer = setTimeout(hide, options.idleMs ?? 2400);
  }
  function pointer(event: Event) {
    stopPoll();
    keyboard = false;
    if (event instanceof MouseEvent) lastY = event.clientY;
    const target = event.target instanceof Element ? event.target : null;
    overControls = !!target?.closest('[data-video-controls]');
    show(); arm();
  }
  function leave(event: Event) {
    stopPoll();
    overControls = false;
    if (event instanceof MouseEvent) {
      lastY = event.clientY;
      // Into the title bar's drag region: stay up until the pointer is back.
      // Nothing hides while disabled (audio, paused), so no need to watch.
      if (enabled && nearBar(lastY)) { clearTimeout(timer); show(); watchBar(); return; }
    }
    if (enabled && options.hideOnLeave) { clearTimeout(timer); hide(); return; }
    arm();
  }
  function key() { if (enabled) { keyboard = true; show(); arm(); } }
  function focus() { show(); arm(); }
  const observer = new MutationObserver(() => { if (enabled && !hidden) arm(); });
  observer.observe(area, { subtree: true, attributes: true, attributeFilter: ['aria-expanded'] });
  area.addEventListener('pointermove', pointer);
  area.addEventListener('pointerdown', pointer);
  area.addEventListener('pointerover', pointer);
  area.addEventListener('pointerleave', leave);
  area.addEventListener('focusin', focus);
  area.addEventListener('focusout', focus);
  window.addEventListener('keydown', key, true);
  arm();
  return {
    update(next: VideoControlsOptions) {
      options = next;
      if (enabled === next.enabled) return; // Playback-clock ticks must not reset idle time.
      enabled = next.enabled;
      // A disabled player never hides, so stop asking the window about the cursor.
      if (!enabled) stopPoll();
      show(); arm();
    },
    destroy() {
      clearTimeout(timer); stopPoll(); observer.disconnect(); show();
      area.removeEventListener('pointermove', pointer);
      area.removeEventListener('pointerdown', pointer);
      area.removeEventListener('pointerover', pointer);
      area.removeEventListener('pointerleave', leave);
      area.removeEventListener('focusin', focus);
      area.removeEventListener('focusout', focus);
      window.removeEventListener('keydown', key, true);
    },
  };
}
