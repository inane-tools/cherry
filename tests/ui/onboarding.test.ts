import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import { get } from 'svelte/store';

// The real sign-in flow (services/signIn) and gate; only the login window,
// the account calls and navigation are stand-ins.
vi.hoisted(() => { Object.assign(globalThis, { __APP_VERSION__: '2.4.0', __CHERRY_BUILD__: 'test — 2026-12-10 00:00:00Z' }); });
vi.mock('$lib/app/services/auth', async () => ({
  authStore: (await import('svelte/store')).writable(null),
  beginYtmLogin: vi.fn(async () => {}), cancelYtmLogin: vi.fn(), finishYtmLogin: vi.fn(async () => {}), pollYtmStatus: vi.fn(),
}));
vi.mock('$lib/app/services/playlists', async () => ({ playlistStore: (await import('svelte/store')).writable([]), reloadAll: vi.fn(async () => {}) }));
vi.mock('$lib/app/services/account', async () => {
  const { writable } = await import('svelte/store');
  return { activeChannelStore: writable(null), channelsStore: writable([]), selectChannel: vi.fn(async () => {}), refreshActiveProfile: vi.fn(async () => null) };
});
vi.mock('$lib/app/services/navigation', () => ({ go: vi.fn() }));
vi.mock('$lib/app/services/platform', async (original) => ({ ...(await original<object>()), isDesktop: () => true }));
vi.mock('$lib/app/services/cityPhotos', () => ({ cityPhotoFor: () => null }));
vi.mock('$lib/desktop/core', () => ({ invoke: vi.fn() }));

import { cancelYtmLogin, finishYtmLogin, pollYtmStatus } from '../../src/lib/app/services/auth';
import { activeChannelStore, channelsStore, selectChannel } from '../../src/lib/app/services/account';
import { go } from '../../src/lib/app/services/navigation';
import { gateHeld } from '../../src/lib/app/services/signIn';
import AuthGate from '../../src/lib/ui/components/AuthGate.svelte';

let target: HTMLDivElement;
let component: ReturnType<typeof mount>;
const step = () => target.querySelector('[data-onboarding-step]')!.getAttribute('data-onboarding-step');
const button = (label: string) => [...target.querySelectorAll('button')].find(item => item.textContent?.trim().includes(label))!;
async function settle(): Promise<void> {
  for (let i = 0; i < 10; i++) await Promise.resolve();
  flushSync();
}
async function signIn(): Promise<void> {
  expect(step()).toBe('disclaimer');
  const checkbox = target.querySelector('input')!;
  checkbox.checked = true; checkbox.dispatchEvent(new Event('change', { bubbles: true })); flushSync();
  target.querySelector<HTMLButtonElement>('[data-onboarding-accept]')!.click(); flushSync();
  expect(step()).toBe('signin');
  target.querySelector<HTMLButtonElement>('[data-onboarding-sign-in]')!.click(); await settle();
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  channelsStore.set([]); activeChannelStore.set(null); gateHeld.set(false);
  target = document.createElement('div'); document.body.append(target);
  component = mount(AuthGate, { target }); flushSync();
});
afterEach(() => { unmount(component); target.remove(); vi.useRealTimers(); });

it('shows the flower mark and the version line like the About link', () => {
  expect(target.querySelector('img[alt="inane.tools"]')?.getAttribute('src')).toMatch(/inane-mark/);
  expect(target.querySelector('[data-gate-version]')!.textContent).toBe('v2.4.0 Wakkanai · 2026-12-10 00:00:00Z');
});

it('signs in, asks for the brand account when there are several, then opens the app', async () => {
  vi.mocked(pollYtmStatus).mockResolvedValue({ open: true, loggedIn: true } as never);
  vi.mocked(finishYtmLogin).mockImplementation(async () => {
    channelsStore.set([
      { name: 'Account', isChannel: false },
      { name: 'Main', pageId: '', isChannel: true },
      { name: 'Brand', pageId: 'p1', isChannel: true, handle: '@brand' },
    ]);
    activeChannelStore.set({ name: 'Main', pageId: '' });
  });
  await signIn();
  // The gate is held from the start, so the window cannot open early.
  expect(get(gateHeld)).toBe(true);
  await settle();
  expect(step()).toBe('account');
  expect(target.querySelector('h2')!.textContent).toBe('Brand account');
  expect(target.textContent).toContain('Select the account that has all your music.');
  const rows = [...target.querySelectorAll('[data-onboarding-accounts] button')].map(row => row.textContent?.replace(/\s+/g, ' ').trim());
  expect(rows).toEqual(['M Main', 'B Brand @brand']); // initial, name, handle: channels only, not the account row
  // The channel Cherry picked starts selected; picking another only selects it.
  expect(target.querySelector('[data-onboarding-accounts] [aria-checked="true"]')!.textContent).toContain('Main');
  button('Brand').click(); flushSync();
  expect(selectChannel).not.toHaveBeenCalled();
  expect(step()).toBe('account');
  expect(target.querySelector('[data-onboarding-accounts] [aria-checked="true"]')!.textContent).toContain('Brand');
  target.querySelector<HTMLButtonElement>('[data-onboarding-next]')!.click(); await settle();
  expect(selectChannel).toHaveBeenCalledWith('p1');
  expect(step()).toBe('done');
  expect(target.querySelector('[data-onboarding-done]')!.textContent).toContain('Done.');
  expect(target.textContent).toContain('Welcome to Cherry :3');
  expect(get(gateHeld)).toBe(true);
  // It lingers, then the card animates out before the app opens.
  vi.advanceTimersByTime(2000); flushSync();
  expect(target.querySelector('.gate-card.leaving')).toBeNull();
  vi.advanceTimersByTime(300); flushSync();
  expect(target.querySelector('.gate-card.leaving')).not.toBeNull();
  expect(get(gateHeld)).toBe(true);
  vi.advanceTimersByTime(300);
  expect(get(gateHeld)).toBe(false);
  expect(go).toHaveBeenCalledWith('home');
});

it('says the account was found while it finishes signing in', async () => {
  vi.mocked(pollYtmStatus).mockResolvedValue({ open: true, loggedIn: true } as never);
  let finish!: () => void;
  vi.mocked(finishYtmLogin).mockImplementation(() => new Promise<void>(resolve => { finish = resolve; }));
  await signIn(); await settle();
  expect(step()).toBe('waiting');
  expect(target.querySelector('[data-onboarding-progress]')!.textContent).toContain('Account found, signing in…');
  // Let the sign-in end, so the shared service is idle for the next test.
  finish(); await settle(); vi.runAllTimers();
});

it('skips the account step with a single channel', async () => {
  vi.mocked(pollYtmStatus).mockResolvedValue({ open: true, loggedIn: true } as never);
  vi.mocked(finishYtmLogin).mockImplementation(async () => { channelsStore.set([{ name: 'Only', pageId: '', isChannel: true }]); });
  await signIn(); await settle();
  expect(step()).toBe('done');
  vi.advanceTimersByTime(2600);
  expect(get(gateHeld)).toBe(false);
});

it('goes back to the start on Cancel or a closed window, releasing the gate', async () => {
  vi.mocked(pollYtmStatus).mockResolvedValue({ open: true, loggedIn: false } as never);
  await signIn();
  expect(step()).toBe('waiting');
  expect(target.textContent).toContain('Waiting for sign-in…');
  expect(target.querySelector('h2')!.textContent).toBe('Signing in');
  // Just the spinner and the status, no list of stages.
  expect(target.querySelector('[data-onboarding-progress] [data-onboarding-spinner]')).not.toBeNull();
  expect(target.querySelector('[data-onboarding-progress] ol')).toBeNull();
  button('Cancel').click(); flushSync();
  expect(cancelYtmLogin).toHaveBeenCalled();
  expect(step()).toBe('signin'); // back where sign-in starts
  expect(get(gateHeld)).toBe(false);

  vi.mocked(pollYtmStatus).mockResolvedValue({ open: false, loggedIn: false } as never);
  target.querySelector<HTMLButtonElement>('[data-onboarding-sign-in]')!.click(); await settle();
  expect(step()).toBe('signin');
  expect(target.querySelector('[role=alert]')?.textContent).toContain('login window was closed');
  expect(finishYtmLogin).not.toHaveBeenCalled();
});

it('starts on the disclaimer; Next needs it accepted, and Back returns to it', () => {
  expect(step()).toBe('disclaimer');
  expect(target.querySelector('[data-onboarding-sign-in]')).toBeNull();
  const next = target.querySelector<HTMLButtonElement>('[data-onboarding-accept]')!;
  expect(next.disabled).toBe(true);
  const checkbox = target.querySelector('input')!;
  checkbox.checked = true; checkbox.dispatchEvent(new Event('change', { bubbles: true })); flushSync();
  next.click(); flushSync();
  expect(step()).toBe('signin');
  target.querySelector<HTMLButtonElement>('[data-onboarding-back]')!.click(); flushSync();
  expect(step()).toBe('disclaimer');
});
