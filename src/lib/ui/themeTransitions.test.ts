import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';

// The theme colours animate once, on the root tokens. Anything that also ran
// its own background-colour transition on top chased those moving tokens and
// finished late, so the chrome lagged the rest of the window.
const css = readFileSync(resolve(process.cwd(), 'src/app.css'), 'utf8');

it('keeps the chrome on the root tokens\' clock, without colour transitions of its own', () => {
  expect(css).not.toMatch(/transition:\s*background-color/);
  expect(css).toContain('html.theme-changing .transition-colors { transition-duration: 0s !important; }');
  expect(css).toMatch(/transition-duration: 300ms;\s*transition-timing-function: cubic-bezier\(0\.37, 0, 0\.63, 1\);/);
});

it('gives the title bar no colour of its own over the big player', () => {
  // A cover-tinted bar showed the previous track's colour while the player
  // opened and closed.
  expect(css).not.toContain('--topbar-player');
  expect(css).not.toMatch(/\.cherry-shell(\[[^\]]*\])?\s*\{\s*transition/);
});

it('has no Settings chip bar styles left (the chips were removed)', () => {
  expect(css).not.toContain('cherry-chip-bar');
});

it('sets light-mode cards apart from the page: white, with a hairline edge', () => {
  const light = css.match(/html\.light \{[^}]*\}/)?.[0] ?? '';
  expect(light).toContain('--color-surface: #f4f4f5;');
  expect(light).toContain('--color-card: #ffffff;');
  expect(css).toContain('html.light .cherry-card { box-shadow: 0 0 0 1px var(--color-line)');
  // The tinted surfaces derive from the same pair.
  const theme = readFileSync(resolve(process.cwd(), 'src/lib/app/services/theme.ts'), 'utf8');
  expect(theme).toContain("'--color-card': { dark: '#1c1c1c', light: '#ffffff' }");
});
