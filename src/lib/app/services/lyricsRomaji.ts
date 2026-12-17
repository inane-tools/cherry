import { writable } from 'svelte/store';
import type { Lyrics } from '$lib/core/models';
import { hasJapanese, isJapanese } from '$lib/core/romaji';
import { readJapaneseLines, type LineReading } from '$lib/infra/romaji/romaji';
import { lyricsStore } from './lyrics';
import { settingsStore } from './settings';

/**
 * Romaji for the lyrics on screen, line by line (null for a line with no
 * Japanese). Only set while Romanized lyrics is on and the lyrics have kana;
 * `lyrics` is the lyrics it belongs to, so a view never pairs it with others.
 */
export const lyricsReading = writable<{ lyrics: Lyrics; lines: LineReading[] } | null>(null);

/** How many lyrics views are on screen; romaji is read only while some are. */
const viewers = writable(0);

/**
 * Called by a lyrics view while it is mounted, so a song whose lyrics nobody
 * is looking at never starts the 17 MB dictionary. Returns the release.
 */
export function watchLyricsReading(): () => void {
  viewers.update(count => count + 1);
  let released = false;
  return () => { if (!released) { released = true; viewers.update(count => count - 1); } };
}

export function startLyricsRomaji(): () => void {
  let lyrics: Lyrics | null = null;
  let enabled = false;
  let watching = false;
  const onScreen = () => watching;
  let shown: Lyrics | null = null;
  let generation = 0;
  // Lyrics objects are cached by the lyrics service, so going back to a song
  // finds its reading here without asking the worker again.
  const cache = new WeakMap<Lyrics, LineReading[]>();
  function sync() {
    const target = enabled && lyrics && hasJapanese(lyrics.lines) ? lyrics : null;
    if (target === shown) return;
    const known = target ? cache.get(target) : undefined;
    // Not on screen yet: wait (a reading already made is shown at once).
    if (target && !known && !onScreen()) { if (shown) { shown = null; generation++; lyricsReading.set(null); } return; }
    shown = target; const id = ++generation;
    if (!target) { lyricsReading.set(null); return; }
    if (known) { lyricsReading.set({ lyrics: target, lines: known }); return; }
    lyricsReading.set(null);
    // Only the Japanese lines go to the reader; the rest stay null.
    const japanese = target.lines.flatMap((line, index) => isJapanese(line.text) ? [index] : []);
    readJapaneseLines(japanese.map(index => target.lines[index].text)).then(read => {
      const lines: LineReading[] = target.lines.map(() => null);
      japanese.forEach((index, position) => { lines[index] = read[position] ?? null; });
      cache.set(target, lines);
      if (id === generation) lyricsReading.set({ lyrics: target, lines });
    }).catch(error => {
      // Romaji is extra: the lyrics stay as they are.
      if (id === generation) { shown = null; console.warn('[cherry] Could not read the lyrics into romaji:', error); }
    });
  }
  const stops = [
    lyricsStore.subscribe(value => { lyrics = value.data; sync(); }),
    settingsStore.subscribe(value => { enabled = !!value.lyricsRomanized; sync(); }),
    viewers.subscribe(count => { watching = count > 0; sync(); }),
  ];
  return () => { generation++; stops.forEach(stop => stop()); lyricsReading.set(null); };
}
