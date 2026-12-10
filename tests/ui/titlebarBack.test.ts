import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import { writable } from 'svelte/store';
import Titlebar from '../../src/lib/ui/chrome/Titlebar.svelte';
import { back, canGoBack, go } from '../../src/lib/app/services/navigation';
import { playerExpanded, playerTabsBelow } from '../../src/lib/app/services/layout';
import { DEFAULT_SETTINGS } from '../../src/lib/infra/storage/settingsRepo';
import { clearPageActions, setPageActions } from '../../src/lib/app/services/pageActions';

vi.mock('$lib/desktop/window', () => ({ getCurrentWindow: () => ({ close: vi.fn(), minimize: vi.fn(), toggleMaximize: vi.fn() }) }));
vi.mock('$lib/app/services/settings', async () => ({ settingsStore: (await import('svelte/store')).writable({}), updateSettings: vi.fn() }));
vi.mock('$lib/app/services/navigation', async () => {
  const { writable } = await import('svelte/store');
  return { back: vi.fn(), go: vi.fn(), canGoBack: writable(false), pageStore: writable({ view: 'home' }) };
});
vi.mock('$lib/app/services/layout', async () => {
  const { writable } = await import('svelte/store');
  return { playerExpanded: writable(false), sidebarDrawerOpen: writable(false), expandedPlayerPanel: writable('art'), playerTabsBelow: writable(false) };
});
vi.mock('$lib/app/services/queue', async () => ({ upNext: (await import('svelte/store')).writable([]) }));
vi.mock('$lib/app/services/player', async () => {
  const { writable } = await import('svelte/store');
  return { videoMode: writable(false), videoPreferred: writable(false), videoResolution: writable(null), setVideoMode: vi.fn(), playerStore: writable({ status: 'idle', track: null }) };
});
vi.mock('$lib/app/services/videoQuality', async () => ({ videoQualities: (await import('svelte/store')).writable([]), pickVideoRepresentation: vi.fn(() => null) }));
vi.mock('$lib/app/services/queueSidebar', async () => {
  const { writable } = await import('svelte/store');
  return { queueSidebarVisible: writable(false), queueSidebarFits: writable(false) };
});

let target: HTMLElement;
let component: ReturnType<typeof mount>;
const backButton = () => target.querySelector<HTMLButtonElement>('button[aria-label="Back"]');

beforeEach(async () => {
  const { settingsStore } = await import('$lib/app/services/settings');
  (settingsStore as ReturnType<typeof writable>).set({ ...DEFAULT_SETTINGS });
  canGoBack.set(false); playerExpanded.set(false); vi.mocked(back).mockClear();
  target = document.createElement('div'); document.body.append(target);
  component = mount(Titlebar, { target }); flushSync();
});
afterEach(() => { unmount(component); target.remove(); });

it('always shows the back button with the thicker glyph, disabled with nowhere to go back', () => {
  const button = backButton()!;
  expect(button.disabled).toBe(true);
  expect(button.classList.contains('cherry-pill-back')).toBe(true);
  expect(button.querySelector('[data-back-glyph] polyline')!.getAttribute('stroke-width')).toBe('24');
  canGoBack.set(true); flushSync();
  expect(backButton()!.disabled).toBe(false);
  backButton()!.click();
  expect(back).toHaveBeenCalledOnce();
});

it('collapses the expanded player instead of navigating back', () => {
  playerExpanded.set(true); flushSync();
  expect(backButton()!.disabled).toBe(false);
  backButton()!.click(); flushSync();
  expect(backButton()!.disabled).toBe(true);
  expect(back).not.toHaveBeenCalled();
});

it('hosts the big player view tabs and video button, centred between the two sides', async () => {
  const tabs = () => target.querySelector('[role="group"][aria-label="Expanded player view"]');
  expect(tabs()).toBeNull();
  playerExpanded.set(true); flushSync();
  expect(tabs()!.closest('.cherry-topbar-player')).not.toBeNull();
  expect(target.querySelector('.cherry-topbar-actions button[aria-label="Watch music video"]')).not.toBeNull();
  expect(target.querySelector('.cherry-topbar-actions')!.classList.contains('flex-1')).toBe(true);
  playerExpanded.set(false); flushSync();
  expect(tabs()).toBeNull();
  expect(target.querySelector('button[aria-label="Watch music video"]')).toBeNull();
});

it('moves the big player view tabs to a row under the bar when the bar is too narrow for them', () => {
  const tabs = () => target.querySelector('[role="group"][aria-label="Expanded player view"]');
  playerExpanded.set(true); flushSync();
  expect(tabs()!.closest('[data-player-tabs-below]')).toBeNull();
  playerTabsBelow.set(true); flushSync();
  const below = tabs()!.closest<HTMLElement>('[data-player-tabs-below]')!;
  expect(below.classList.contains('top-full')).toBe(true);
  // Still in the header, so it fades with the bar over idle video.
  expect(below.closest('header')).not.toBeNull();
  expect(target.querySelectorAll('[role="group"][aria-label="Expanded player view"]')).toHaveLength(1);
  playerTabsBelow.set(false); playerExpanded.set(false); flushSync();
});

it('mirrors the page play, shuffle and options buttons at the right of the bar', async () => {
  const group = () => target.querySelector('[role="group"][aria-label="Page actions"]');
  const page = {};
  const play = vi.fn(), shuffle = vi.fn(), options = vi.fn();
  setPageActions(page, { play, shuffle, shuffleActive: true, extra: { label: 'Playlist actions', icon: 'ph ph-dots-three', onclick: options } });
  flushSync();
  const buttons = [...group()!.querySelectorAll('button')];
  expect(buttons.map(button => button.getAttribute('aria-label'))).toEqual(['Play', 'Shuffle play', 'Playlist actions']);
  expect(group()!.closest('.cherry-topbar-actions')).not.toBeNull();
  expect(buttons[1].className).toContain('text-[var(--color-accent2)]');
  buttons.forEach(button => button.click());
  expect(play).toHaveBeenCalledOnce(); expect(shuffle).toHaveBeenCalledOnce(); expect(options).toHaveBeenCalledOnce();
  // Disabled while nothing is playable; gone when the page goes away or the big player covers it.
  setPageActions(page, { play, shuffle, disabled: true }); flushSync();
  expect(group()!.querySelector<HTMLButtonElement>('button[aria-label="Play"]')!.disabled).toBe(true);
  playerExpanded.set(true); flushSync();
  expect(group()).toBeNull();
  playerExpanded.set(false); clearPageActions(page); flushSync();
  expect(group()).toBeNull();
});

it('hides the page buttons from the bar when the window is too narrow', async () => {
  unmount(component);
  // jsdom has no layout: report the bar's width by hand.
  let report: (width: number) => void = () => {};
  vi.stubGlobal('ResizeObserver', class {
    constructor(callback: ResizeObserverCallback) { report = width => callback([{ contentRect: { width } } as ResizeObserverEntry], this as never); }
    observe() {} disconnect() {}
  });
  component = mount(Titlebar, { target }); flushSync();
  const group = () => target.querySelector('[role="group"][aria-label="Page actions"]');
  const page = {};
  setPageActions(page, { play: vi.fn(), shuffle: vi.fn() });
  report(900); flushSync();
  expect(group()).not.toBeNull();
  report(560); flushSync();
  expect(group()).toBeNull();
  // The rest of the bar stays.
  expect(target.querySelector('button[aria-label="Back"]')).not.toBeNull();
  report(700); flushSync();
  expect(group()).not.toBeNull();
  clearPageActions(page); vi.unstubAllGlobals();
});

it('puts Search, Home and Explore before a Back-and-title pill and the account at the right, always shown', async () => {
  const nav = () => target.querySelector('[role="group"][aria-label="Navigation"]');
  const account = () => target.querySelector('button[aria-label="Main menu"]');
  // No setting: this is the only title bar layout.
  expect(DEFAULT_SETTINGS).not.toHaveProperty('titlebarPageActions');
  expect([...nav()!.querySelectorAll('button')].map(button => button.getAttribute('aria-label'))).toEqual(['Search', 'Home', 'Explore']);
  expect(nav()!.closest('.cherry-topbar-navigation')).not.toBeNull();
  // Search is its own circle; Home and Explore share one 32px pill (no
  // backgrounds of their own). The current view (Home) is marked for screen readers.
  const search = nav()!.querySelector<HTMLElement>('button[aria-label="Search"]')!;
  expect(search.classList.contains('rounded-full')).toBe(true);
  expect(search.closest('[data-nav-pill]')).toBeNull();
  const navPill = nav()!.querySelector<HTMLElement>('[data-nav-pill]')!;
  expect(navPill.classList.contains('cherry-topbar-pill')).toBe(true);
  expect([...navPill.querySelectorAll('button')].map(button => button.getAttribute('aria-label'))).toEqual(['Home', 'Explore']);
  expect([...navPill.querySelectorAll('button')].some(button => button.classList.contains('cherry-nav-button'))).toBe(false);
  expect(nav()!.querySelector('[aria-current="page"]')?.getAttribute('aria-label')).toBe('Home');
  // Back and the page title share one 32px pill, right after the buttons.
  const pill = nav()!.nextElementSibling as HTMLElement;
  expect(pill.matches('[data-topbar-pill]')).toBe(true);
  expect(pill.classList.contains('h-8')).toBe(true);
  expect(pill.firstElementChild).toBe(backButton());
  expect(pill.querySelector('[aria-label="Current page"]')).not.toBeNull();
  expect(target.querySelector('.cherry-topbar-back-slot')).toBeNull();
  // Title only: no detail line, and Explore is called "Explore".
  const { pageStore } = await import('$lib/app/services/navigation');
  const identity = () => pill.querySelector<HTMLElement>('[aria-label="Current page"]')!;
  expect(identity().textContent).not.toContain('Home');
  (pageStore as ReturnType<typeof writable>).set({ view: 'explore' }); flushSync();
  expect(identity().textContent!.trim()).toBe('Explore');
  (pageStore as ReturnType<typeof writable>).set({ view: 'home' }); flushSync();
  expect(account()!.closest('.cherry-topbar-actions')).not.toBeNull();
  expect(account()!.classList.contains('rounded-full')).toBe(true);
});

it('shows only Back in the pill over the big player, no Next up', async () => {
  const { upNext } = await import('$lib/app/services/queue');
  (upNext as ReturnType<typeof writable>).set([{ track: { videoId: 'next', title: 'Next song', artists: [], thumbnails: [] } }]);
  playerExpanded.set(true); flushSync();
  expect(target.querySelector('[aria-label="Up next"]')).toBeNull();
  expect(target.querySelector('[data-topbar-pill]')!.children).toHaveLength(1); // just Back
  (upNext as ReturnType<typeof writable>).set([]);
});

it('styles the big player controls like the title bar buttons elsewhere', async () => {
  const { settingsStore } = await import('$lib/app/services/settings');
  (settingsStore as ReturnType<typeof writable>).set({ ...DEFAULT_SETTINGS });
  playerExpanded.set(true); flushSync();
  // The view switch is a 32px pill like Home / Explore, keeping its labels:
  // the current view white on the hover fill rather than an accent chip.
  const tabs = target.querySelector('[aria-label="Expanded player view"]')!;
  expect(tabs.classList.contains('h-8')).toBe(true);
  const buttons = [...tabs.querySelectorAll('button')];
  expect(buttons.map(button => button.textContent!.trim())).toEqual(['Art', 'Queue', 'Lyrics']);
  expect(buttons.every(button => button.classList.contains('h-8') && !button.querySelector('i'))).toBe(true);
  expect(buttons.some(button => button.className.includes('color-accent'))).toBe(false);
  expect(buttons[0].classList.contains('current')).toBe(true);
  expect(buttons[1].classList.contains('current')).toBe(false);
  // The video button matches the bar's round 32px buttons too.
  const video = target.querySelector<HTMLButtonElement>('header button[aria-label="Watch music video"]')!;
  expect(video.classList.contains('h-8')).toBe(true);
  expect(video.classList.contains('text-base')).toBe(true);
});

it('keeps the Queue tab in the big player even while the pinned queue is on screen', async () => {
  const { settingsStore } = await import('$lib/app/services/settings');
  const { queueSidebarVisible } = await import('$lib/app/services/queueSidebar');
  const tabs = () => [...target.querySelectorAll('[aria-label="Expanded player view"] button')].map(button => button.textContent);
  (settingsStore as ReturnType<typeof writable>).set({ ...DEFAULT_SETTINGS });
  (queueSidebarVisible as ReturnType<typeof writable>).set(true);
  playerExpanded.set(true); flushSync();
  expect(tabs()).toEqual(['Art', 'Queue', 'Lyrics']);
  (queueSidebarVisible as ReturnType<typeof writable>).set(false); flushSync();
});

it('shows and hides the queue sidebar from a button beside the account picture, when it fits', async () => {
  const { updateSettings } = await import('$lib/app/services/settings');
  const { queueSidebarFits, queueSidebarVisible } = await import('$lib/app/services/queueSidebar');
  const toggle = () => target.querySelector<HTMLButtonElement>('[data-queue-toggle]');
  expect(toggle()).toBeNull(); // no room for the sidebar
  (queueSidebarFits as ReturnType<typeof writable>).set(true);
  (queueSidebarVisible as ReturnType<typeof writable>).set(true); flushSync();
  expect(toggle()!.nextElementSibling!.getAttribute('aria-label')).toBe('Main menu');
  expect(toggle()!.getAttribute('aria-pressed')).toBe('true');
  toggle()!.click();
  expect(updateSettings).toHaveBeenLastCalledWith({ queueCollapsed: true });
  (queueSidebarVisible as ReturnType<typeof writable>).set(false); flushSync();
  expect(toggle()!.getAttribute('aria-pressed')).toBe('false');
  toggle()!.click();
  expect(updateSettings).toHaveBeenLastCalledWith({ queueCollapsed: false });
  // The big player covers the page, and the sidebar with it.
  playerExpanded.set(true); flushSync();
  expect(toggle()).toBeNull();
  playerExpanded.set(false); (queueSidebarFits as ReturnType<typeof writable>).set(false); flushSync();
});

it('shows the Cherry logo as the Settings page icon, like Home', async () => {
  const { pageStore } = await import('$lib/app/services/navigation');
  const icon = () => target.querySelector('[data-topbar-pill] [aria-label="Current page"] img');
  (pageStore as ReturnType<typeof writable>).set({ view: 'settings' }); flushSync();
  const home = (pageStore as ReturnType<typeof writable>);
  const settingsSrc = icon()!.getAttribute('src');
  home.set({ view: 'home' }); flushSync();
  expect(icon()!.getAttribute('src')).toBe(settingsSrc);
  expect(target.querySelector('[data-topbar-pill] .ph-gear-six')).toBeNull();
});

it('goes see-through and sits above the big player', async () => {
  const header = () => target.querySelector('header')!;
  expect(header().classList.contains('over-player')).toBe(false);
  playerExpanded.set(true); flushSync();
  expect(header().classList.contains('over-player')).toBe(true);
  playerExpanded.set(false); flushSync();
  expect(header().classList.contains('over-player')).toBe(false);
});

it('fades with idle video controls over the big player', async () => {
  const { settingsStore } = await import('$lib/app/services/settings');
  (settingsStore as ReturnType<typeof writable>).set({ ...DEFAULT_SETTINGS });
  playerExpanded.set(true); flushSync();
  // videoControls (shell mode) finds the bar by this marker.
  expect(target.querySelector('header')!.hasAttribute('data-video-controls')).toBe(true);
  playerExpanded.set(false); flushSync();
  expect(target.querySelector('header')!.hasAttribute('data-video-controls')).toBe(false);
});

it('keeps only Back, the player controls and the window buttons over the big player', async () => {
  const { settingsStore } = await import('$lib/app/services/settings');
  (settingsStore as ReturnType<typeof writable>).set({ ...DEFAULT_SETTINGS });
  playerExpanded.set(true); flushSync();
  expect(target.querySelector('[role="group"][aria-label="Navigation"]')).toBeNull();
  expect(target.querySelector('button[aria-label="Main menu"]')).toBeNull();
  expect(backButton()).not.toBeNull();
  expect(target.querySelector('[role="group"][aria-label="Expanded player view"]')).not.toBeNull();
  // The pages keep them.
  playerExpanded.set(false); flushSync();
  expect(target.querySelector('[role="group"][aria-label="Navigation"]')).not.toBeNull();
  expect(target.querySelector('button[aria-label="Main menu"]')).not.toBeNull();
});

it('shows new developer log entries in a pill just before the queue sidebar button', async () => {
  const { settingsStore } = await import('$lib/app/services/settings');
  const { queueSidebarFits } = await import('$lib/app/services/queueSidebar');
  const { clearDevLog, logDev } = await import('../../src/lib/app/services/devLog');
  (settingsStore as ReturnType<typeof writable>).set({ ...DEFAULT_SETTINGS, devToolsEnabled: true });
  (queueSidebarFits as ReturnType<typeof writable>).set(true);
  logDev('stream', 'Stream failed'); flushSync();
  const pill = target.querySelector('[data-dev-log-pill]')!;
  expect(pill.nextElementSibling).toBe(target.querySelector('[data-queue-toggle]'));
  // Not over the big player.
  playerExpanded.set(true); flushSync();
  expect(target.querySelector('[data-dev-log-pill]')).toBeNull();
  clearDevLog(); (queueSidebarFits as ReturnType<typeof writable>).set(false);
});
