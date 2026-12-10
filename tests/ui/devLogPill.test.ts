import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';

vi.mock('$lib/app/services/settings', async () => ({ settingsStore: (await import('svelte/store')).writable({ devToolsEnabled: false }) }));
import DevLogPill from '../../src/lib/ui/components/DevLogPill.svelte';
import { clearDevLog, logDev } from '../../src/lib/app/services/devLog';
import { settingsStore } from '../../src/lib/app/services/settings';

const setDevTools = (on: boolean) => (settingsStore as unknown as { set(value: object): void }).set({ devToolsEnabled: on });
let target: HTMLElement;
let component: ReturnType<typeof mount>;
const pill = () => target.querySelector<HTMLButtonElement>('[data-dev-log-pill]');

beforeEach(() => {
  setDevTools(false); clearDevLog();
  target = document.createElement('div');
  document.body.append(target);
  component = mount(DevLogPill, { target });
  flushSync();
});
afterEach(() => { unmount(component); target.remove(); clearDevLog(); setDevTools(false); });

it('stays hidden while developer tools are off or nothing new was logged', () => {
  logDev('stream', 'ignored while off'); flushSync();
  expect(pill()).toBeNull();
  setDevTools(true); flushSync();
  expect(pill()).toBeNull();
});

it('shows the count and the latest entry, shortened, with the full entry on hover', () => {
  setDevTools(true);
  logDev('stream', 'Stream failed, retrying without the cache');
  const long = 'Media element error 2: MEDIA_ERR_NETWORK while fetching the proxied googlevideo stream for this track';
  logDev('media', long, 'Song (abc123)');
  flushSync();
  expect(pill()!.querySelector('[data-dev-log-count]')!.textContent?.trim()).toBe('2');
  const message = pill()!.querySelector('.truncate')!;
  expect(message.textContent?.trim()).toBe(long);
  expect(pill()!.className).toContain('max-w-64');
  expect(pill()!.title).toMatch(/\[media\] Media element error 2: .+ — Song \(abc123\)$/);
});

it('opens the log from the pill and disappears once the entries are seen', () => {
  setDevTools(true);
  logDev('stream', 'Stream failed'); flushSync();
  pill()!.click(); flushSync();
  expect(document.querySelector('[role=dialog][aria-label="Developer log"]')).not.toBeNull();
  expect(pill()).toBeNull();
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); flushSync();
  logDev('player', 'Network stream failed.'); flushSync();
  expect(pill()!.querySelector('[data-dev-log-count]')!.textContent?.trim()).toBe('1');
});
