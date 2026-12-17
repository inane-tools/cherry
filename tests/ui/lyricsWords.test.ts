import { afterEach, expect, it, vi } from 'vitest';
import { mount, unmount, tick } from 'svelte';
import type { Writable } from 'svelte/store';
vi.mock('$lib/app/services/lyrics', async () => {
  const { writable } = await import('svelte/store');
  const lyrics = { synced: true, source: 'LRCLIB', lines: [
    { text: 'Hello world', startSeconds: 1, endSeconds: 3,
      words: [{ text: 'Hello ', startSeconds: 1, endSeconds: 2 }, { text: 'world', startSeconds: 2, endSeconds: 3 }, { text: '(echo)', startSeconds: 2.5, endSeconds: 3, background: true }] },
    { text: 'Plain line', startSeconds: 4, endSeconds: 6 },
    { text: '夢なら、', startSeconds: 7, endSeconds: 9 },
    { text: '夢を見る', startSeconds: 10, endSeconds: 12,
      words: [{ text: '夢を', startSeconds: 10, endSeconds: 11 }, { text: '見る', startSeconds: 11, endSeconds: 12 }] }] };
  return { lyricsStore: writable({ status: 'ready', data: lyrics }), retryLyrics: vi.fn(),
    activeLyricAt: (data: typeof lyrics, s: number) => data.lines.findIndex(l => s >= l.startSeconds && s < l.endSeconds) };
});
vi.mock('$lib/app/services/lyricsRomaji', async () => ({ lyricsReading: (await import('svelte/store')).writable(null), watchLyricsReading: () => () => {} }));
vi.mock('$lib/app/services/player', async () => ({ playerStore: (await import('svelte/store')).writable({ positionSeconds: 1.5, status: 'paused', track: { videoId: 'v' } }),
  seekTo: vi.fn(), currentMediaElement: () => null }));
vi.mock('$lib/app/services/settings', async () => ({ settingsStore: (await import('svelte/store')).writable({ lyricsWordTiming: true, lyricsRomanized: false }) }));
vi.mock('$lib/app/services/layout', async () => ({ playerExpanded: (await import('svelte/store')).writable(true) }));
vi.mock('$lib/app/services/playerPanel', () => ({ choosePlayerPanel: vi.fn() }));
import { get } from 'svelte/store';
import LyricsView from '../../src/lib/ui/components/LyricsView.svelte';
import { settingsStore } from '$lib/app/services/settings';
import { lyricsStore } from '$lib/app/services/lyrics';
import { lyricsReading } from '$lib/app/services/lyricsRomaji';
const settings = settingsStore as unknown as Writable<Record<string, unknown>>;
const reading = lyricsReading as unknown as Writable<unknown>;

let component: ReturnType<typeof mount> | undefined;
afterEach(async () => {
  if (component) await unmount(component);
  document.body.innerHTML = ''; reading.set(null); settings.set({ lyricsWordTiming: true, lyricsRomanized: false });
});
const view = async () => {
  const target = document.createElement('div'); document.body.append(target);
  component = mount(LyricsView, { target, props: { expanded: true } });
  await tick();
  return target;
};
/** What the romaji worker would give for these lyrics (lines 0 and 1 have no Japanese). */
const read = () => reading.set({ lyrics: get(lyricsStore).data, lines: [null, null,
  { romanized: 'yume nara、', reading: [{ text: '夢', romanized: 'yume ' }, { text: 'なら', romanized: 'nara' }, { text: '、' }] },
  { romanized: 'yume o miru', reading: [{ text: '夢', romanized: 'yume ' }, { text: 'を', romanized: 'o ' }, { text: '見る', romanized: 'miru' }] }] });

it('fills the sung line word by word, background vocals included', async () => {
  const target = await view();
  const words = [...target.querySelectorAll<HTMLElement>('[data-line="0"] [data-word]')];
  expect(words.map(word => word.textContent)).toEqual(['Hello ', 'world', '(echo)']);
  // Half-way through "Hello" at 1.5s; "world" not started yet.
  expect(words.map(word => word.style.getPropertyValue('--progress'))).toEqual(['50%', '0%', '0%']);
  expect(target.querySelector('[data-line="0"] [data-lyric-words]')!.classList.contains('lyric-words-active')).toBe(true);
  expect(words[2].classList.contains('lyric-word-bg')).toBe(true);
  // Screen readers get the line once, not word by word.
  expect(target.querySelector('[data-line="0"] .sr-only')!.textContent).toBe('Hello world');
  // A line without word timing is plain text.
  expect(target.querySelector('[data-line="1"]')!.textContent!.trim()).toBe('Plain line');
  settings.set({ lyricsWordTiming: false, lyricsRomanized: false }); await tick();
  expect(target.querySelector('[data-line="0"] [data-word]')).toBeNull();
  expect(target.querySelector('[data-line="0"]')!.textContent).toContain('Hello world');
});

it('puts romaji under each Japanese word when Romanized lyrics is on', async () => {
  const target = await view();
  read(); await tick();
  // Off: the reading is ignored.
  expect(target.querySelector('[data-reading]')).toBeNull();
  settings.set({ lyricsWordTiming: true, lyricsRomanized: true }); await tick();
  const line = target.querySelector('[data-line="2"]')!;
  const ruby = [...line.querySelectorAll('ruby[data-reading]')];
  expect(ruby.map(item => [item.firstChild!.textContent, item.querySelector('rt')!.textContent])).toEqual([['夢', 'yume'], ['なら', 'nara']]);
  expect(ruby[0].classList.contains('lyric-ruby-spaced')).toBe(true);
  expect(line.textContent).toContain('、');
  expect(line.querySelector('[data-lyric-romanized]')).toBeNull();
  // English lines get nothing.
  expect(target.querySelector('[data-line="0"] [data-reading], [data-line="0"] [data-lyric-romanized]')).toBeNull();
  // With the word fill on a word-timed line, romaji goes on its own line below.
  const timed = target.querySelector('[data-line="3"]')!;
  expect(timed.querySelector('[data-word]')).not.toBeNull();
  expect(timed.querySelector('[data-lyric-romanized]')!.textContent).toBe('yume o miru');
  settings.set({ lyricsWordTiming: false, lyricsRomanized: true }); await tick();
  expect(timed.querySelectorAll('ruby[data-reading]')).toHaveLength(3);
});

it('ignores a reading made for other lyrics', async () => {
  settings.set({ lyricsWordTiming: true, lyricsRomanized: true });
  const target = await view();
  reading.set({ lyrics: { synced: true, lines: [] }, lines: [null, null, { romanized: 'x', reading: [{ text: '夢', romanized: 'x' }] }] }); await tick();
  expect(target.querySelector('[data-reading]')).toBeNull();
});
