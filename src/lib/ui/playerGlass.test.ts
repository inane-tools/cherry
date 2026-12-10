import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';

// Controls over the big player's art or video used a backdrop blur, which
// re-blurs the moving picture under each control on every video frame. They
// now use a light wash plus a text shadow, which cost nothing per frame.
const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

it('draws the big player controls without a backdrop blur', () => {
  for (const path of [
    'src/lib/ui/chrome/PlayerBar.svelte',
    'src/lib/ui/chrome/Titlebar.svelte',
    'src/lib/ui/components/PlayerViewTabs.svelte',
    'src/lib/ui/components/VideoControls.svelte',
  ]) {
    expect(read(path), path).not.toMatch(/backdrop-filter|backdrop-blur/);
  }
});

it('gives them a light wash that follows the theme, and a text shadow for legibility', () => {
  const css = read('src/app.css');
  expect(css).toMatch(/--player-glass: color-mix\(in srgb, var\(--color-white\) \d+%, transparent\);/);
  expect(css).not.toMatch(/--player-glass: color-mix\(in srgb, var\(--color-surface\)/);
  expect(css).toMatch(/header\[data-titlebar\]\.over-player \{\s*text-shadow: var\(--player-text-shadow\);/);
});
