import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';
import { COMPACT_PLAYER_INSET } from '../../src/lib/app/services/layout';

// The bar's placement is markup and CSS (the component needs the whole player
// to mount), so check the sources (tests run from the project root).
const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

it('spans the window bottom as a flush bar, with the rails ending on it', () => {
  expect(COMPACT_PLAYER_INSET).toBe(0);
  const footer = read('src/lib/ui/chrome/CompactPlayer.svelte').match(/<footer[\s\S]*?>/)![0];
  expect(footer).toContain('inset-x-0');
  expect(footer).not.toMatch(/rounded-|style:left|style:right/);
  const css = read('src/app.css');
  expect(css).toContain('.cherry-sidebar-rail-full, .cherry-queue-rail-full { padding-top: 48px; padding-bottom: var(--cherry-player-height, 0px); }');
  const bar = css.slice(css.indexOf(':root .cherry-shell .compact-player-shell.cherry-playerbar::before {'));
  expect(bar.slice(0, bar.indexOf('}'))).toContain('box-shadow: inset 0 1px 0 var(--chrome-edge)');
  expect(read('src/App.svelte')).toContain('style:--cherry-player-height=');
});

it('gates Next, Volume and the new optional buttons on their settings', () => {
  const player = read('src/lib/ui/chrome/CompactPlayer.svelte');
  for (const key of ['playerShowNext', 'playerShowVolume', 'playerShowAddToPlaylist', 'playerShowMore']) {
    expect(player, key).toContain(`{#if $settingsStore.${key}}`);
  }
  expect(player).toMatch(/\{#if \$settingsStore\.playerShowNext\}[\s\S]*?aria-label="Next"/);
  expect(player).toMatch(/\{#if \$settingsStore\.playerShowVolume\}<VolumeControl/);
});

it('has no video button: video is switched on in the big player only', () => {
  expect(read('src/lib/ui/chrome/CompactPlayer.svelte')).not.toMatch(/setVideoMode|ph-video/);
  // Nor does the video play behind the window while the player is collapsed.
  expect(read('src/App.svelte')).not.toContain('videoBackground');
});

it('keeps the floating lyrics off the Settings and About pages', () => {
  const player = read('src/lib/ui/chrome/CompactPlayer.svelte');
  expect(player).toContain("$: lyricsHiddenOnPage = $pageStore.view === 'settings' || $pageStore.view === 'about';");
  expect(player).toMatch(/\{#if [^}]*!lyricsHiddenOnPage[^}]*\}\s*<div[^>]*><LyricsView \/>/);
});

it('brightens the bar\'s secondary text and idle icons a step, for contrast on the tinted glass', () => {
  const source = read('src/lib/ui/chrome/CompactPlayer.svelte');
  expect(source).toMatch(/\.compact-player-shell :global\(\.text-zinc-400\), \.compact-player-shell :global\(\.text-zinc-500\) \{ color: var\(--color-zinc-300\); \}/);
  expect(source).toMatch(/\.compact-player-shell :global\(\.text-zinc-600\) \{ color: var\(--color-zinc-400\); \}/);
});

it('darkens grey text a step in light-mode Settings (page and dialog) and About', () => {
  const css = read('src/app.css');
  expect(css).toContain('html.light :is([data-settings-content], [data-about-page]) .text-zinc-500 { color: var(--color-zinc-400); }');
  expect(css).toContain('html.light :is([data-settings-content], [data-about-page]) .text-zinc-600 { color: var(--color-zinc-500); }');
  expect(read('src/lib/ui/views/SettingsView.svelte')).toMatch(/data-settings-content>/);
  expect(read('src/lib/ui/views/AboutView.svelte')).toContain('data-about-page');
});

it('puts the labelled expand button right after the time', () => {
  const player = read('src/lib/ui/chrome/CompactPlayer.svelte');
  const time = player.indexOf('{fmt(st.positionSeconds)} / {fmt(st.durationSeconds)}');
  const expand = player.indexOf('aria-label="Expand player"');
  expect(time).toBeGreaterThan(0);
  expect(expand).toBeGreaterThan(time);
  expect(player.slice(time, expand)).not.toContain('</div>'); // same row, nothing between
  expect(player.match(/aria-label="Expand player"/g)).toHaveLength(1);
});
