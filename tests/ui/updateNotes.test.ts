import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { mount, unmount, tick } from 'svelte';
import { writable } from 'svelte/store';
vi.hoisted(() => { Object.assign(globalThis, { __APP_VERSION__: '2.3.0' }); });
vi.mock('../../src/lib/app/services/updates', () => ({
  updateStore: writable({ environment: 'windows', initialized: true, phase: 'available', version: '2.0.1',
    notes: '## Fixed\n\n- **Playback**\n\n[Details](https://github.com/inane-tools/cherry/releases)', received: 0, total: 0, error: '' }),
  updateSpoofed: writable(false),
  initializeUpdates: vi.fn(async () => {}), checkUpdates: vi.fn(), downloadUpdate: vi.fn(), installUpdate: vi.fn(),
}));
vi.mock('../../src/lib/desktop/opener', () => ({ openUrl: vi.fn(async () => {}) }));
import { updateStore } from '../../src/lib/app/services/updates';
import { openUrl } from '../../src/lib/desktop/opener';
import UpdateSettings from '../../src/lib/ui/components/UpdateSettings.svelte';
let target: HTMLDivElement;
let component: ReturnType<typeof mount>;
beforeEach(() => { target = document.createElement('div'); document.body.appendChild(target); component = mount(UpdateSettings, { target }); });
afterEach(async () => { await unmount(component); target.remove(); });

it('formats notes only when expanded, keeps them during download, and opens links externally', async () => {
  await tick();
  expect(target.querySelector('.release-notes')).toBeNull();
  const details = target.querySelector('details')!;
  details.open = true; details.dispatchEvent(new Event('toggle')); await tick();
  await vi.waitFor(() => expect(target.querySelector('.release-notes h2')?.textContent).toBe('Fixed'));
  expect(target.querySelector('li strong')?.textContent).toBe('Playback');
  updateStore.update(state => ({ ...state, phase: 'downloading', received: 50, total: 100 })); await tick();
  expect(details.isConnected).toBe(true);
  target.querySelector('a')!.click();
  expect(openUrl).toHaveBeenCalledWith('https://github.com/inane-tools/cherry/releases');
});

it('marks a spoofed update as spoofed, so it is never taken for a real one', async () => {
  const { updateSpoofed } = await import('../../src/lib/app/services/updates');
  const { default: UpdateSettings } = await import('../../src/lib/ui/components/UpdateSettings.svelte');
  const { mount, unmount, flushSync } = await import('svelte');
  const host = document.body.appendChild(document.createElement('div'));
  const app = mount(UpdateSettings, { target: host });
  expect(host.querySelector('[data-update-spoofed]')).toBeNull();
  (updateSpoofed as unknown as { set(v: boolean): void }).set(true);
  flushSync();
  expect(host.querySelector('[data-update-spoofed]')?.textContent).toContain('Spoofed update');
  (updateSpoofed as unknown as { set(v: boolean): void }).set(false);
  unmount(app);
  host.remove();
});

it('shows the release as a row with the Cherry logo, naming the new version once found', async () => {
  updateStore.update(state => ({ ...state, phase: 'available' })); await tick();
  expect(target.querySelector('[data-update-logo]')?.getAttribute('src')).toMatch(/logo/);
  const name = target.querySelector('[data-update-name]')!;
  expect(name.textContent).toContain('Cherry 2.0.1');
  // Its codename after a space, in the accent and bold, as on the About page.
  expect(name.textContent!.replace(/\s+/g, ' ').trim()).toBe('Cherry 2.0.1 Furano');
  expect(name.querySelector('[data-update-codename]')!.className).toContain('text-[var(--color-accent2)]');
  expect(name.querySelector('[data-update-codename]')!.className).toContain('font-bold');
  expect(target.querySelector('#cherry-updates .ph-arrow-circle-up')).not.toBeNull();
  // The action that moves the update along is the accent one.
  const download = [...target.querySelectorAll('button')].find(button => button.textContent?.trim() === 'Download')!;
  expect(download.dataset.tone).toBe('accent');
  updateStore.update(state => ({ ...state, phase: 'current' })); await tick();
  expect(name.textContent).toContain('Cherry 2.3.0');
  expect(name.textContent).toContain('Nayoro');
  expect(target.querySelector('#cherry-updates .ph-arrow-circle-up')).toBeNull();
  updateStore.update(state => ({ ...state, phase: 'available' }));
});
