import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import AboutView from '../../src/lib/ui/views/AboutView.svelte';

// Build-time constants that Vite defines for the app bundle.
vi.hoisted(() => { Object.assign(globalThis, { __APP_VERSION__: '2.3.0', __CHERRY_BUILD__: 'test — 2026-11-10 00:00:00Z' }); });
vi.mock('$lib/ui/components/UpdateSettings.svelte', async () => ({ default: (await import('./stubs/Empty.svelte')).default }));
vi.mock('../../src/lib/ui/views/settings/openExternal', () => ({ openExternal: vi.fn() }));
import { openExternal } from '../../src/lib/ui/views/settings/openExternal';

let target: HTMLElement;
let component: ReturnType<typeof mount>;

beforeEach(() => {
  target = document.createElement('div');
  document.body.append(target);
  component = mount(AboutView, { target });
  flushSync();
});
afterEach(() => { unmount(component); target.remove(); });

it('is a page titled About Cherry', () => {
  expect(target.querySelector('h1')?.textContent?.trim()).toBe('About Cherry');
});

it('orders About as the Cherry header, then the disclaimer, Contributors & Open Source and the inane.tools card together', () => {
  const heading = (text: string) => [...target.querySelectorAll('h2')].find(h => h.textContent?.trim().startsWith(text))!;
  const follows = (a: Node, b: Node) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
  const sections = target.querySelector('[data-about-sections]')!;
  const [disclaimer, credits, footer] = [...sections.children];
  expect(disclaimer.querySelector('h2')?.textContent?.trim()).toBe('Disclaimer');
  expect(credits.id).toBe('settings-about');
  expect(footer.matches('[data-about-footer]')).toBe(true);
  expect(sections.children).toHaveLength(3);
  expect(follows(heading('Cherry').closest('[data-about-hero]')!, sections)).toBe(true);
  expect(target.querySelector('[aria-label="Bluesky"]')).toBeNull();
  expect(footer.querySelector('[data-link="x"]')).not.toBeNull();
});

it('lists the contributors above the open source projects, with the outside committer’s bundled avatar', () => {
  const about = target.querySelector('#settings-about')!;
  const headings = [...about.querySelectorAll('h3')].map(h => h.textContent?.trim());
  expect(headings.slice(0, 2)).toEqual(['Contributors', 'Open source software']);
  const contributors = about.querySelector('#contributors-heading')!;
  const firstProject = [...about.querySelectorAll('a')].find(a => a.textContent?.trim() === 'electron-updater')!;
  expect(contributors.compareDocumentPosition(firstProject) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  // Jannuary's GitHub avatar ships with the app (no request to GitHub to show it).
  const avatar = about.querySelector<HTMLImageElement>('img[data-contributor-avatar="jannuary"]')!;
  expect(avatar).not.toBeNull();
  expect(avatar.getAttribute('src')).not.toMatch(/^https?:/);
});

it('signs the page with the inane tools logo, and leaves Updates to Settings', () => {
  const logo = target.querySelector<HTMLImageElement>('[data-about-footer] img[alt="inane.tools"]')!;
  expect(logo.getAttribute('src')).toMatch(/inane-mark\.webp/); // the website's mark
  expect(logo.classList.contains('inane-wordmark')).toBe(false); // a colour logo: never inverted
  expect(target.querySelector('#settings-updates')).toBeNull();
  expect([...target.querySelectorAll('h2')].map(h => h.textContent?.trim())).not.toContain('Updates');
});

it('opens with a hero: a large app icon beside the name, version and links', () => {
  const hero = target.querySelector<HTMLElement>('[data-about-hero]')!;
  expect(hero).not.toBeNull();
  const icon = hero.querySelector<HTMLImageElement>('img[alt="Cherry"]')!;
  // Much bigger than the 40px icon of the old card (and the Settings panel's).
  expect(icon.classList.contains('h-28')).toBe(true);
  expect(hero.querySelector('h2')?.textContent?.replace(/\s+/g, ' ').trim()).toBe('Cherry 2.3 Nayoro');
  expect(hero.querySelector('[title="Releases on GitHub"]')).not.toBeNull();
  // The inane.tools links and logo are the footer's, not the hero's.
  expect(hero.querySelector('[data-link], img[alt="inane.tools"], canvas')).toBeNull();
  // The page title is for screen readers; the title bar already says About Cherry.
  expect(target.querySelector('h1')?.classList.contains('sr-only')).toBe(true);
});

it('ends with the inane.tools card, and has no background animation', () => {
  // Version 2.3 is Nayoro, which has no city photo: no canvas at all.
  expect(target.querySelector('canvas')).toBeNull();
  const footer = target.querySelector<HTMLElement>('[data-about-footer]')!;
  // Just the logo and the links: no "Made by" label.
  expect(footer.querySelector('img[alt="inane.tools"]')).not.toBeNull();
  expect(footer.textContent).not.toMatch(/Made by/i);
  // Flat links: only X shows its handle; the website and GitHub are named
  // icons, and GitHub opens the inane.tools account, not Cherry's repo.
  const links = [...footer.querySelectorAll<HTMLButtonElement>('[data-link]')];
  expect(links.map(l => l.textContent?.trim())).toEqual(['@inanetools', '', '']);
  expect(links.map(l => l.getAttribute('aria-label'))).toEqual([null, 'The inane.tools website', 'inane.tools on GitHub']);
  for (const link of links) expect(link.className).not.toMatch(/cherry-nav-button|rounded-full|\bbg-/);
  footer.querySelector<HTMLButtonElement>('[data-link="github"]')!.click();
  expect(openExternal).toHaveBeenLastCalledWith('https://github.com/inane-tools');
  // Cherry's repository sits beside Releases in the header.
  const hero = target.querySelector<HTMLElement>('[data-about-hero]')!;
  const repo = hero.querySelector<HTMLButtonElement>('[data-repo-link]')!;
  expect(repo.previousElementSibling?.getAttribute('title')).toBe('Releases on GitHub');
  repo.click();
  expect(openExternal).toHaveBeenLastCalledWith('https://github.com/inane-tools/cherry');
  // The front page's tagline, bold and quoted, beside the logo.
  const tagline = footer.querySelector<HTMLElement>('[data-about-tagline]')!;
  expect(tagline.textContent).toBe('“fully automated selfish and hedonistic software development”');
  expect(tagline.classList.contains('font-bold')).toBe(true);
  expect(tagline.previousElementSibling?.getAttribute('alt')).toBe('inane.tools');
  // A card like the sections above it, in the page's centred column (never
  // under the floating sidebar), with the links at the row's right end.
  expect(footer.classList.contains('bg-[var(--color-card)]')).toBe(true);
  expect(footer.classList.contains('rounded-xl')).toBe(true);
  expect(footer.closest('.max-w-4xl')).not.toBeNull();
  const row = footer.querySelector<HTMLElement>('[data-about-footer-row]')!;
  expect(row.lastElementChild!.querySelector('[data-link="github"]')).not.toBeNull();
  expect(row.lastElementChild!.classList.contains('ml-auto')).toBe(true); // right-aligned, even wrapped
});

it('fits the window, with the sections along its bottom and the header centred above them', () => {
  const top = target.querySelector<HTMLElement>('[data-about-top]')!;
  const column = top.parentElement!;
  // Exactly the window less <main>'s padding, so a short page never scrolls.
  expect(column.style.minHeight).toBe('calc(100vh - 72px - var(--cherry-player-clearance, 104px))');
  expect(column.classList.contains('flex-col')).toBe(true);
  // The header's box takes the space left and centres it; the sections follow.
  expect(top.classList.contains('flex-1')).toBe(true);
  expect(top.classList.contains('justify-center')).toBe(true);
  expect(top.nextElementSibling?.matches('[data-about-sections]')).toBe(true);
});

it('heads the page without a card, and tints the disclaimer with an opaque accent card', () => {
  const hero = target.querySelector<HTMLElement>('[data-about-hero]')!;
  expect(hero.tagName).toBe('HEADER');
  // The icon stands on its own: no glow behind it.
  expect(hero.querySelector('[class*="blur-"]')).toBeNull();
  // Stacked and centred at every width (no side-by-side layout from sm: up).
  const stack = hero.querySelector<HTMLElement>('img[alt="Cherry"]')!.parentElement!;
  expect(stack.classList.contains('flex-col')).toBe(true);
  expect(stack.classList.contains('text-center')).toBe(true);
  expect(stack.className).not.toMatch(/sm:flex-row|sm:text-left/);
  expect(hero.className).not.toMatch(/\bbg-|rounded-/);
  const disclaimer = [...target.querySelectorAll('h2')].find(h => h.textContent?.trim() === 'Disclaimer')!;
  const card = disclaimer.closest('section')!;
  // The accent mixed into the solid card colour: opaque, so the wash never shows through.
  expect(card.className).toContain('bg-[color-mix(in_srgb,var(--color-accent)_14%,var(--color-card))]');
  expect(card.className).not.toMatch(/amber/);
  expect(disclaimer.className).toContain('text-[var(--color-accent2)]');
});
