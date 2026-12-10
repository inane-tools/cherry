import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';

// App.svelte sets data-sidebar-full-height when no window controls share the
// sidebar's edge; the rules that act on it live in app.css and the markup it
// targets in Titlebar.svelte (tests run from the project root).
const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');
function rule(css: string, selector: string): string {
  const start = css.indexOf(`\n${selector} {`);
  if (start < 0) return '';
  return css.slice(start, css.indexOf('}', start));
}

it('runs the sidebar to the top and starts the title bar beside it', () => {
  const css = read('src/app.css');
  expect(rule(css, '.cherry-shell[data-sidebar-full-height] .cherry-sidebar-rail-full')).toContain('padding-top: 0');
  const bar = rule(css, '.cherry-shell[data-sidebar-full-height] > [data-titlebar]');
  expect(bar).toContain('left: var(--cherry-inset-left)');
  expect(bar).toContain('right: var(--cherry-inset-right)');
  expect(read('src/lib/ui/chrome/Titlebar.svelte')).toMatch(/<header[^>]*\sdata-titlebar\b/);
  expect(read('src/App.svelte')).toContain('data-sidebar-full-height={sidebarFullHeight');
});

it('treats the pinned queue like the sidebar on the right edge', () => {
  const css = read('src/app.css');
  // Flush: from under the title bar to the bottom, a hairline toward the page.
  expect(rule(css, '.cherry-sidebar-rail-full, .cherry-queue-rail-full')).toContain('padding-top: 48px');
  expect(rule(css, '.cherry-queue-rail-full .cherry-sidebar')).toContain('inset 1px 0 0 var(--chrome-edge)');
  // Full height without right-edge controls; the title bar ends at the queue.
  expect(rule(css, '.cherry-shell[data-queue-full-height] .cherry-queue-rail-full')).toContain('padding-top: 0');
  expect(rule(css, '.cherry-shell[data-queue-full-height] > [data-titlebar]'))
    .toContain('right: calc(var(--cherry-inset-right) + var(--cherry-queue-rail))');
  const app = read('src/App.svelte');
  expect(app).toContain('data-queue-full-height={queueFullHeight');
  expect(app).toMatch(/queueFullHeight = .*windowControlsOnSide\('right'/);
});
