import { afterEach, expect, it, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import AboutView from '../../src/lib/ui/views/AboutView.svelte';

// 2.4 is Wakkanai, which has a bundled photo.
vi.hoisted(() => { Object.assign(globalThis, { __APP_VERSION__: '2.4.0', __CHERRY_BUILD__: 'test — 2026-12-09 00:00:00Z' }); });
vi.mock('$lib/ui/components/UpdateSettings.svelte', async () => ({ default: (await import('./stubs/Empty.svelte')).default }));
// jsdom has no 2D canvas; the drawing itself is covered in halftone.test.ts.
const halftone = vi.hoisted(() => vi.fn(() => ({})));
vi.mock('$lib/ui/actions/halftone', () => ({ halftone }));

let component: ReturnType<typeof mount> | undefined;
afterEach(() => { if (component) unmount(component); document.body.innerHTML = ''; });

it('washes the top of About with the codename city drawn as dots, and credits the photo', () => {
  const target = document.createElement('div');
  document.body.append(target);
  component = mount(AboutView, { target });
  flushSync();

  const wash = target.querySelector<HTMLCanvasElement>('canvas[data-city-wash]')!;
  expect(wash.dataset.cityWash).toBe('Wakkanai');
  expect(wash.getAttribute('aria-hidden')).toBe('true');
  expect(wash.classList.contains('absolute')).toBe(true);   // adds no height
  expect(wash.classList.contains('-top-12')).toBe(true);    // up under the title bar
  expect(wash.className).toContain('mask-image:linear-gradient(to_bottom');
  // Behind the page's content.
  expect(wash.nextElementSibling?.classList.contains('z-[1]')).toBe(true);
  const [, params] = halftone.mock.calls[0] as unknown as [HTMLCanvasElement, { src: string; focusY: number }];
  expect(params.src).toMatch(/wakkanai\.webp/);

  // CC BY-SA requires credit: the photo is listed with its author and licence.
  const credit = [...target.querySelectorAll('#settings-about a')].find(a => a.textContent?.includes('Wakkanai photo'))!;
  expect(credit.textContent?.trim()).toBe('Wakkanai photo by Kitayama');
  expect(credit.getAttribute('href')).toBe('https://commons.wikimedia.org/wiki/File:Wakkanai_city_view.jpg');
  expect(credit.parentElement?.textContent).toContain('CC BY-SA 4.0');
});
