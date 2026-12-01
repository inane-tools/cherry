// Tray context menu. `update_tray` also carries track metadata for MPRIS and
// the taskbar, so most updates (track/title changes) leave the menu as it was.
// Rebuilding the native menu for each of them is wasted work, so only rebuild
// when the menu's own inputs change.

const REPEAT_MODES = ['off', 'all', 'one'];
const MAX_PINNED = 30;

function menuInputs(state) {
  return {
    playing: !!state.playing,
    hasTrack: !!state.hasTrack,
    shuffle: !!state.shuffle,
    repeat: REPEAT_MODES.includes(state.repeat) ? state.repeat : null,
    pinned: (state.pinned ?? []).slice(0, MAX_PINNED).map(p => [String(p.browseId), String(p.title)]),
  };
}

/** The part of a tray state the context menu shows; equal keys mean an equal menu. */
export function trayMenuKey(state) {
  return JSON.stringify(menuInputs(state));
}

/** Menu template for `Menu.buildFromTemplate`. */
export function trayMenuTemplate(state, { action, show, quit }) {
  const { playing, hasTrack, shuffle, repeat, pinned } = menuInputs(state);
  return [
    { label: playing ? 'Pause' : 'Play', enabled: hasTrack, click: action('toggle') },
    { label: 'Previous', enabled: hasTrack, click: action('prev') },
    { label: 'Next', enabled: hasTrack, click: action('next') },
    { label: 'Shuffle', type: 'checkbox', checked: shuffle, click: action('shuffle') },
    { label: 'Repeat', submenu: REPEAT_MODES.map(mode => ({ label: mode, type: 'radio', checked: repeat === mode, click: action('repeat:' + mode) })) },
    ...(pinned.length ? [{ type: 'separator' }, ...pinned.map(([browseId, title]) => ({ label: title.replaceAll('&', '&&'), click: action('playlist:' + browseId) }))] : []),
    { type: 'separator' }, { label: 'Show Cherry', click: show }, { label: 'Quit', click: quit },
  ];
}

/**
 * Returns `update(state)`, which calls `apply(template)` only when the menu
 * would differ from the last one applied.
 */
export function createTrayMenu({ apply, action, show, quit }) {
  let last;
  return state => {
    const key = trayMenuKey(state);
    if (key === last) return false;
    apply(trayMenuTemplate(state, { action, show, quit }));
    last = key;
    return true;
  };
}
