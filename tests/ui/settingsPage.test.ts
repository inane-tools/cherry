import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';

// App.svelte is too large to mount here; check where Settings renders.
const app = readFileSync(resolve(process.cwd(), 'src/App.svelte'), 'utf8');

it('renders Settings as a page in the content area, and as a panel only over the sign-in gate', () => {
  const main = app.slice(app.indexOf('<main'), app.indexOf('</main>'));
  expect(main).toMatch(/\$pageStore\.view === 'settings'[\s\S]*<SettingsView \/>/);
  expect(app).toContain('{#if signedOut}<SettingsOverlay />{/if}');
  expect(readFileSync(resolve(process.cwd(), 'src/lib/ui/components/SettingsOverlay.svelte'), 'utf8')).toContain('<SettingsView dialog />');
});
