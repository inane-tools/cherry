import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';

vi.mock('$lib/app/services/settings', async () => ({ settingsStore: (await import('svelte/store')).writable({ devToolsEnabled: true }) }));
vi.mock('$lib/app/services/links', () => ({ copyText: vi.fn(async () => true) }));
import DevLogDialog from '../../src/lib/ui/components/DevLogDialog.svelte';
import { clearDevLog, logDev } from '../../src/lib/app/services/devLog';
import { copyText } from '../../src/lib/app/services/links';

let target: HTMLElement;
let component: ReturnType<typeof mount>;
const onclose = vi.fn();

beforeEach(() => {
  clearDevLog();
  target = document.createElement('div');
  document.body.append(target);
});
afterEach(() => { unmount(component); target.remove(); clearDevLog(); });

it('lists the log and copies it as plain text', async () => {
  logDev('player', 'Network stream failed.', 'Song (abc123)');
  logDev('warn', 'HD manifest generation failed');
  component = mount(DevLogDialog, { target, props: { onclose } });
  flushSync();
  const items = [...target.querySelectorAll('[data-dev-log] li')];
  expect(items).toHaveLength(2);
  expect(items[0].textContent).toContain('[player]');
  expect(items[0].textContent).toContain('Song (abc123)');
  target.querySelector<HTMLButtonElement>('[data-dev-log-copy]')!.click();
  await vi.waitFor(() => expect(target.querySelector('[role=status]')?.textContent).toContain('Copied'));
  const text = vi.mocked(copyText).mock.calls[0][0];
  expect(text.split('\n')).toHaveLength(2);
  expect(text).toMatch(/^\d{4}-\d{2}-\d{2}T[\d:.]+Z \[player\] Network stream failed\. — Song \(abc123\)\n.+\[warn\] HD manifest generation failed$/);
  expect(text).not.toContain('<');
});

it('shows an empty state with Copy disabled', () => {
  component = mount(DevLogDialog, { target, props: { onclose } });
  flushSync();
  expect(target.textContent).toContain('Nothing logged yet.');
  expect(target.querySelector<HTMLButtonElement>('[data-dev-log-copy]')!.disabled).toBe(true);
});
