import { afterEach, expect, it } from 'vitest';
import { mount, unmount, tick } from 'svelte';
import { SvelteMap } from 'svelte/reactivity';
import EntityHeader from '../../src/lib/ui/components/EntityHeader.svelte';

let component: ReturnType<typeof mount> | undefined;
afterEach(async () => { if (component) await unmount(component); document.body.innerHTML = ''; });

it('keeps the loading header in place and reveals cover and banner only after their images load', async () => {
  const target = document.createElement('div'); document.body.append(target);
  const state = new SvelteMap([['loading', true]]);
  component = mount(EntityHeader, { target, props: {
    thumbnails: [{ url: 'https://example.com/cover.jpg', width: 512, height: 512 }],
    banner: [{ url: 'https://example.com/banner.jpg', width: 1440, height: 500 }],
    get loading() { return state.get('loading')!; },
  } });
  await tick();
  const cover = target.querySelector('[data-entity-cover] img')!;
  const banner = target.querySelector('[data-entity-banner] img')!;
  expect(target.querySelector('header')?.getAttribute('aria-busy')).toBe('true');
  expect(target.querySelector('[aria-label="Loading details"]')).not.toBeNull();
  expect(cover.classList.contains('opacity-0')).toBe(true);
  expect(banner.classList.contains('opacity-0')).toBe(true);
  state.set('loading', false); await tick();
  expect(target.querySelector('[aria-label="Loading details"]')).toBeNull();
  expect(cover.classList.contains('opacity-0')).toBe(true);
  cover.dispatchEvent(new Event('load')); await tick();
  expect(cover.classList.contains('opacity-100')).toBe(true);
  expect(banner.classList.contains('opacity-0')).toBe(true);
  banner.dispatchEvent(new Event('load')); await tick();
  expect(banner.classList.contains('opacity-100')).toBe(true);
  expect(target.querySelector('[data-entity-cover]')).not.toBeNull();
});

it('uses the compact header with the cover beside the text', async () => {
  const target = document.createElement('div'); document.body.append(target);
  component = mount(EntityHeader, { target, props: { thumbnails: [{ url: 'https://example.com/cover.jpg', width: 512, height: 512 }] } });
  await tick();
  expect(target.querySelector('[data-entity-banner]')).toBeNull();
  // A compact header on the plain window: no box, a 144px cover beside the text.
  const header = target.querySelector<HTMLElement>('header')!;
  expect(header.hasAttribute('data-entity-compact')).toBe(true);
  expect(header.classList.contains('cherry-chrome-card')).toBe(false);
  expect(header.querySelector<HTMLElement>('[data-entity-cover]')!.classList.contains('h-36')).toBe(true);
  expect(target.querySelector('[data-entity-cover] img')).not.toBeNull();
});

it('shows a banner as a rounded card with the round avatar overlapping it', async () => {
  const target = document.createElement('div'); document.body.append(target);
  component = mount(EntityHeader, { target, props: {
    thumbnails: [{ url: 'https://example.com/face.jpg', width: 512, height: 512 }],
    banner: [{ url: 'https://example.com/banner.jpg', width: 1440, height: 500 }],
    round: true,
  } });
  await tick();
  const banner = target.querySelector<HTMLElement>('[data-entity-banner]')!;
  expect(banner.classList.contains('rounded-2xl')).toBe(true);
  const cover = target.querySelector<HTMLElement>('[data-entity-cover]')!;
  expect(cover.classList.contains('rounded-full')).toBe(true);
  expect(cover.classList.contains('ring-4')).toBe(true);
  expect(cover.parentElement!.classList.contains('-mt-14')).toBe(true);
  expect(banner.compareDocumentPosition(cover) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});
