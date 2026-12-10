import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';

// The component tests do not load app.css, so read the rules themselves
// (tests run from the project root).
const css = readFileSync(resolve(process.cwd(), 'src/app.css'), 'utf8');
function rule(selector: string): string {
  const start = css.indexOf(`\n${selector} {`);
  if (start < 0) return '';
  return css.slice(start, css.indexOf('}', start));
}

it('gives floating glass surfaces the sidebar chrome instead of a blur', () => {
  const glass = rule('.cherry-glass');
  expect(glass).toContain('background: var(--chrome-behind)');
  expect(glass).toContain('var(--chrome-edge)');
  expect(glass).not.toContain('backdrop-filter');
  // Defined on the root too, so menus and toasts outside the shell match.
  expect(rule(':root, .cherry-shell')).toContain('--chrome-behind');
});
