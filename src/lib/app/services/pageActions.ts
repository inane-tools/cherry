import { writable } from 'svelte/store';

/** A page's third button: playlist options, or save to library. */
export type PageExtraAction = {
  label: string;
  icon: string;
  /** Highlighted, e.g. a saved playlist. */
  active?: boolean;
  onclick: (event: MouseEvent) => void;
};

/** The header buttons of the open page (playlist, album, mix), mirrored in
 *  the title bar when the experimental option is on. */
export type PageActions = {
  play?: () => void;
  shuffle?: () => void;
  shuffleActive?: boolean;
  /** Nothing playable yet. */
  disabled?: boolean;
  extra?: PageExtraAction | null;
};

export const pageActions = writable<PageActions | null>(null);

let owner: object | null = null;

/** Publish for the page that owns `token`. When pages swap, the new one may
 *  mount before the old one is destroyed; only the current owner clears. */
export function setPageActions(token: object, actions: PageActions): void {
  owner = token;
  pageActions.set(actions);
}

export function clearPageActions(token: object): void {
  if (owner !== token) return;
  owner = null;
  pageActions.set(null);
}
