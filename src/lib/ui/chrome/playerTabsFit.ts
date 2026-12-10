import { playerTabsBelow } from '$lib/app/services/layout';

/**
 * Whether the big player's view tabs fit centred in the title bar.
 *
 * The bar centres them between two equal flex-1 groups, so each side gets
 * half of what the tabs leave, and the wider side's content (on the right:
 * video controls and the window buttons, which never shrink) must fit in that
 * half or it runs over the tabs.
 */
export function playerTabsFit(m: { width: number; left: number; right: number; tabs: number; gap: number }): boolean {
  return m.tabs + 2 * Math.max(m.left, m.right) + 2 * m.gap <= m.width;
}

/** Width of a flex row's content as laid out without shrinking: its
 *  children, the gaps between them and its own horizontal padding. */
function contentWidth(row: HTMLElement): number {
  const style = getComputedStyle(row);
  const children = [...row.children] as HTMLElement[];
  const gap = parseFloat(style.columnGap) || 0;
  const sum = children.reduce((total, child) => total + child.offsetWidth, 0);
  return sum + gap * Math.max(0, children.length - 1) + (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
}

/**
 * On the title bar while it is over the big player: measures the bar, its
 * left and right groups and the tabs (`data-player-tabs`, wherever they are
 * rendered) and sets `playerTabsBelow` when they would overlap, so the tabs
 * move to a row under the bar. Their placement does not change any of the
 * widths it measures, so it cannot flip back and forth.
 */
export function watchPlayerTabs(header: HTMLElement, active: boolean) {
  let observer: ResizeObserver | null = null;
  let mutations: MutationObserver | null = null;

  const measure = () => {
    const left = header.querySelector<HTMLElement>('.cherry-topbar-navigation');
    const right = header.querySelector<HTMLElement>('.cherry-topbar-actions');
    const tabs = header.querySelector<HTMLElement>('[data-player-tabs] > *');
    if (!left || !right || !tabs) return;
    const style = getComputedStyle(header);
    const width = header.clientWidth - (parseFloat(style.paddingLeft) || 0) - (parseFloat(style.paddingRight) || 0);
    playerTabsBelow.set(!playerTabsFit({ width, left: contentWidth(left), right: contentWidth(right), tabs: tabs.offsetWidth, gap: parseFloat(style.columnGap) || 0 }));
  };

  // Observe the bar and every group's children: the right group gains the
  // quality menu in video mode and the tabs lose Lyrics there.
  const observe = () => {
    observer?.disconnect();
    observer = new ResizeObserver(measure);
    observer.observe(header);
    for (const el of header.querySelectorAll<HTMLElement>('.cherry-topbar-navigation > *, .cherry-topbar-actions > *, [data-player-tabs] > *')) observer.observe(el);
    measure();
  };

  const start = () => {
    if (typeof ResizeObserver === 'undefined') return;
    observe();
    mutations = new MutationObserver(observe);
    mutations.observe(header, { childList: true, subtree: true });
  };
  const stop = () => {
    observer?.disconnect(); observer = null;
    mutations?.disconnect(); mutations = null;
    playerTabsBelow.set(false);
  };

  if (active) start();
  return {
    update(next: boolean) { if (next === active) return; active = next; if (active) start(); else stop(); },
    destroy: stop,
  };
}
