// The big player's view (Art or Video, Queue, Lyrics) as the user picked it,
// saved so the player opens there again, after a restart too. Switches the
// player makes by itself (Lyrics for a song with no video, back to the art
// when there are none) set expandedPlayerPanel only, so they are not saved.

import { get } from 'svelte/store';
import { expandedPlayerPanel, type PlayerPanel } from './layout';
import { settingsStore, updateSettings } from './settings';

const PANELS: readonly PlayerPanel[] = ['art', 'lyrics', 'queue'];

/** The view saved in these settings; Art for anything unknown. */
export function playerPanelOf(settings: { playerPanel?: unknown }): PlayerPanel {
  const panel = settings.playerPanel as PlayerPanel;
  return PANELS.includes(panel) ? panel : 'art';
}

/** The saved view; Art for anything unknown. */
export function savedPlayerPanel(): PlayerPanel {
  return playerPanelOf(get(settingsStore));
}

/** Show a view the user chose, and remember it. */
export function choosePlayerPanel(panel: PlayerPanel): void {
  expandedPlayerPanel.set(panel);
  // At once in the store (the player may open on it this tick), then saved.
  settingsStore.update(settings => ({ ...settings, playerPanel: panel }));
  void updateSettings({ playerPanel: panel });
}
