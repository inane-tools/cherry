import { clearPageActions, setPageActions, type PageActions } from '$lib/app/services/pageActions';

/** Put on a page's header button row: publishes its actions for the title bar
 *  while the row exists, and clears them when the page goes away. */
export function publishPageActions(_node: HTMLElement, actions: PageActions) {
  const token = {};
  setPageActions(token, actions);
  return {
    update(next: PageActions) { setPageActions(token, next); },
    destroy() { clearPageActions(token); },
  };
}
