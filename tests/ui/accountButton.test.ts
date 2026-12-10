import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import AccountButton from '../../src/lib/ui/components/AccountButton.svelte';
import { updateStore } from '../../src/lib/app/services/updates';

vi.hoisted(() => { Object.assign(globalThis, { __APP_VERSION__: '2.3.0', __CHERRY_BUILD_NUMBER__: '417' }); });
vi.mock('$lib/app/services/settings', async () => ({ settingsStore: (await import('svelte/store')).writable({ devToolsEnabled: false }) }));
vi.mock('$lib/app/services/devtools', () => ({ openDevTools: vi.fn(async () => true) }));
// As in the desktop app, where Open DevTools (and Quit) are enabled.
vi.mock('$lib/app/services/platform', async (importOriginal) => ({ ...(await importOriginal<object>()), isDesktop: () => true }));
vi.mock('$lib/app/services/navigation', () => ({ go: vi.fn() }));
vi.mock('$lib/app/services/auth', async () => ({ authStore: (await import('svelte/store')).writable({ accountLabel: 'Listener' }) }));
vi.mock('$lib/app/services/playlists', async () => {
  const { writable } = await import('svelte/store');
  return { homeSectionsStore: writable([]), playlistStore: writable([{}, {}, {}]), reloadAll: vi.fn(async () => {}) };
});
vi.mock('$lib/app/services/account', async () => {
  const { writable } = await import('svelte/store');
  return { activeChannelStore: writable(null), channelsStore: writable([]), selectChannel: vi.fn(async () => {}) };
});
vi.mock('$lib/desktop/window', () => ({ getCurrentWindow: () => ({ close: vi.fn() }) }));

let target: HTMLElement;
let component: ReturnType<typeof mount>;
const base = { environment: 'development', initialized: true, notes: '', received: 0, total: 0, error: '' } as const;

beforeEach(() => { target = document.createElement('div'); document.body.append(target); });
afterEach(() => { unmount(component); target.remove(); document.querySelectorAll('[role=menu]').forEach(menu => menu.remove()); });

function open(wide: boolean) {
  component = mount(AccountButton, { target, props: { wide } });
  flushSync();
  const button = target.querySelector<HTMLButtonElement>('button[aria-haspopup=menu]')!;
  return button;
}
const menuLabels = () => [...document.querySelectorAll('[role=menu] [role=menuitem]')].map(item => item.textContent?.trim());

it('shows no update badge or menu item while up to date', () => {
  updateStore.set({ ...base, phase: 'idle', version: '' });
  const button = open(false);
  expect(button.getAttribute('aria-label')).toBe('Main menu');
  expect(button.querySelector('[data-update-badge]')).toBeNull();
  button.click(); flushSync();
  expect(menuLabels()).toEqual(['Profile', 'Settings', 'Keyboard shortcuts', 'About Cherry', 'Quit Cherry']);
});

it.each([false, true])('rings the avatar and lists an available update on yellow, just above About (wide: %s)', async (wide) => {
  updateStore.set({ ...base, phase: 'available', version: '2.3.1' });
  const button = open(wide);
  expect(button.getAttribute('aria-label')).toBe('Main menu, Update available · v2.3.1');
  // A gapped outline ring, not the old flush ring.
  expect(button.classList.contains('update-ring')).toBe(true);
  expect(button.classList.contains('ring-amber-400')).toBe(false);
  // The badge uses the very glyph of the menu's update row.
  const badge = button.querySelector('[data-update-badge] i')!;
  // No backing circle or ring of its own: it joins the avatar's ring.
  expect(button.querySelector('[data-update-badge]')!.className).not.toMatch(/bg-\[var\(--color-popover\)\]|ring-/);
  button.click(); flushSync();
  for (const glyph of [badge, menuItem('Update available · v2.3.1').querySelector('.menu-slot i')!]) {
    expect(glyph.classList.contains('ph-fill') && glyph.classList.contains('ph-arrow-circle-up')).toBe(true);
  }
  expect(menuLabels()).toEqual(['Profile', 'Settings', 'Keyboard shortcuts', 'Update available · v2.3.1', 'About Cherry', 'Quit Cherry']);
  const item = menuItem('Update available · v2.3.1');
  expect(item.hasAttribute('data-highlight')).toBe(true);
  expect(item.className).toContain('bg-amber-400/15');
  // The last group starts at the update.
  expect(item.previousElementSibling?.getAttribute('role')).toBe('separator');
  expect(menuItem('About Cherry').previousElementSibling?.getAttribute('role')).not.toBe('separator');
  // Updates live in Settings.
  const { go } = await import('$lib/app/services/navigation');
  vi.mocked(go).mockClear();
  item.click();
  expect(go).toHaveBeenCalledWith('settings');
});

it('is a square tile like the navigation buttons, named in its tooltip', () => {
  updateStore.set({ ...base, phase: 'idle', version: '' });
  const button = open(true);
  expect(button.className).toContain('rounded-lg');
  expect(button.className).not.toContain('rounded-full');
  // The picture (here the initial's gradient) fills the tile edge to edge.
  expect(button.firstElementChild!.className).toContain('h-full w-full');
  expect(button.getAttribute('title')).toBe('Listener');
  expect(button.textContent?.trim()).toBe('L');
});

it('switches brand accounts from a submenu when there is more than one', async () => {
  const { activeChannelStore, channelsStore, selectChannel } = await import('$lib/app/services/account');
  const { reloadAll } = await import('$lib/app/services/playlists');
  const set = <T,>(store: unknown, value: T) => (store as { set(value: T): void }).set(value);
  updateStore.set({ ...base, phase: 'idle', version: '' });
  const main = { name: 'Listener', pageId: '', isChannel: true };
  const brand = { name: 'Band Page', pageId: 'UCbrand', isChannel: true, avatarUrl: 'https://example.com/a.jpg' };
  set(channelsStore, [main, brand]); set(activeChannelStore, main);
  const button = open(false);
  button.click(); flushSync();
  expect(menuLabels()).toEqual(['Profile', 'Switch account', 'Settings', 'Keyboard shortcuts', 'About Cherry', 'Quit Cherry']);
  const item = [...document.querySelectorAll<HTMLButtonElement>('[role=menu] [role=menuitem]')].find(node => node.textContent?.trim() === 'Switch account')!;
  expect(item.getAttribute('aria-haspopup')).toBe('menu');
  item.click(); flushSync();
  // In place of the menu: a row back, then each account with the current one checked.
  const choices = () => [...document.querySelectorAll<HTMLButtonElement>('[role=menu] [role=menuitemradio]')];
  expect(choices().map(node => [node.textContent?.trim(), node.getAttribute('aria-checked')])).toEqual([['Listener', 'true'], ['Band Page', 'false']]);
  document.querySelector<HTMLButtonElement>('[data-app-submenu-back]')!.click(); flushSync();
  expect(choices()).toHaveLength(0);
  [...document.querySelectorAll<HTMLButtonElement>('[role=menu] [role=menuitem]')].find(node => node.textContent?.trim() === 'Switch account')!.click(); flushSync();
  choices()[1].click(); flushSync();
  await vi.waitFor(() => expect(reloadAll).toHaveBeenCalled());
  expect(selectChannel).toHaveBeenCalledWith('UCbrand');
  expect(document.querySelector('[role=menu]')).toBeNull();
  set(channelsStore, []); set(activeChannelStore, null);
});

it('opens the keyboard shortcuts as a pop-up from the menu, closed by Escape', () => {
  updateStore.set({ ...base, phase: 'idle', version: '' });
  const button = open(false);
  button.click(); flushSync();
  [...document.querySelectorAll<HTMLButtonElement>('[role=menu] [role=menuitem]')].find(node => node.textContent?.trim() === 'Keyboard shortcuts')!.click();
  flushSync();
  expect(document.querySelector('[role=menu]')).toBeNull();
  const dialog = document.querySelector('[role=dialog][aria-label="Keyboard shortcuts"]')!;
  expect(dialog).not.toBeNull();
  expect(dialog.querySelectorAll('kbd').length).toBeGreaterThan(5);
  expect(dialog.textContent).toContain('Ctrl');
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  flushSync();
  expect(document.querySelector('[role=dialog][aria-label="Keyboard shortcuts"]')).toBeNull();
});

const menuItem = (label: string) => [...document.querySelectorAll<HTMLButtonElement>('[role=menu] [role=menuitem]')].find(node => node.textContent?.trim() === label)!;

it('divides the menu into account, settings and app groups, with About (app icon) above Quit and no footer', () => {
  updateStore.set({ ...base, phase: 'idle', version: '' });
  const button = open(false);
  button.click(); flushSync();
  const menu = document.querySelector('[role=menu]')!;
  // Each separator sits directly before the first item of its group.
  const groups = [...menu.querySelectorAll('[role=separator]')].map(node => node.nextElementSibling?.textContent?.trim());
  expect(groups).toEqual(['Settings', 'About Cherry']);
  expect(menuLabels().slice(-2)).toEqual(['About Cherry', 'Quit Cherry']);
  const about = menuItem('About Cherry');
  expect(about.querySelector('img')?.getAttribute('src')).toMatch(/logo/);
  expect(about.querySelector('i.ph-info')).toBeNull();
  // No version footer or logo strip at the bottom.
  expect(menu.querySelector('[data-app-menu-rows]')!.lastElementChild).toBe(menuItem('Quit Cherry'));
  expect(menu.lastElementChild!.hasAttribute('data-app-menu-rows')).toBe(true);
  expect(menu.textContent).not.toContain('Build');
  expect(menu.querySelector('img[alt="Cherry"]')).toBeNull();
});

it('lists a Developer submenu only while developer tools are on', async () => {
  const { settingsStore } = await import('$lib/app/services/settings');
  const { openDevTools } = await import('$lib/app/services/devtools');
  const set = (value: boolean) => (settingsStore as unknown as { set(value: object): void }).set({ devToolsEnabled: value });
  updateStore.set({ ...base, phase: 'idle', version: '' });
  set(false);
  const button = open(false);
  button.click(); flushSync();
  expect(menuLabels()).not.toContain('Developer');
  button.click(); flushSync();
  set(true); flushSync();
  button.click(); flushSync();
  // Developer sits right under Settings, in its group.
  expect(menuLabels()).toEqual(['Profile', 'Settings', 'Developer', 'Keyboard shortcuts', 'About Cherry', 'Quit Cherry']);
  expect([...document.querySelectorAll('[role=menu] [role=separator]')].map(node => node.nextElementSibling?.textContent?.trim())).toEqual(['Settings', 'About Cherry']);
  menuItem('Developer').click(); flushSync();
  // Plain actions, not a radio group like the account switcher.
  expect(menuLabels()).toEqual(['Developer', 'Open DevTools', 'Developer log']);
  menuItem('Open DevTools').click(); flushSync();
  expect(openDevTools).toHaveBeenCalled();
  button.click(); flushSync();
  menuItem('Developer').click(); flushSync();
  menuItem('Developer log').click(); flushSync();
  const dialog = document.querySelector('[role=dialog][aria-label="Developer log"]')!;
  expect(dialog).not.toBeNull();
  expect(dialog.textContent).toContain('Nothing logged yet.');
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  flushSync();
  expect(document.querySelector('[role=dialog][aria-label="Developer log"]')).toBeNull();
  set(false);
});

