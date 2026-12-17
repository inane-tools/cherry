import { afterEach, expect, it, vi } from 'vitest';
import { get, writable } from 'svelte/store';
const mocks = vi.hoisted(() => ({ read: vi.fn() }));
vi.mock('$lib/infra/romaji/romaji', () => ({ readJapaneseLines: mocks.read }));
vi.mock('./lyrics', () => ({ lyricsStore: writable({ status: 'idle', data: null }) }));
vi.mock('./settings', () => ({ settingsStore: writable({ lyricsRomanized: false }) }));
import { lyricsStore } from './lyrics';
import { settingsStore } from './settings';
import { lyricsReading, startLyricsRomaji, watchLyricsReading } from './lyricsRomaji';
const lyrics = lyricsStore as unknown as ReturnType<typeof writable<{ status: string; data: unknown }>>;
const settings = settingsStore as unknown as ReturnType<typeof writable<{ lyricsRomanized: boolean }>>;
const japanese = { synced: true, lines: [{ text: '夢ならば' }, { text: 'Hello' }] };
const english = { synced: true, lines: [{ text: 'Hello' }] };
const result = [{ romanized: 'yume nara ba', reading: [] }, null];
let release = () => {};
afterEach(() => { release(); mocks.read.mockReset(); lyrics.set({ status: 'idle', data: null }); settings.set({ lyricsRomanized: false }); });

it('reads Japanese lyrics only while Romanized lyrics is on, and remembers them', async () => {
  mocks.read.mockResolvedValue([result[0]]);
  const stop = startLyricsRomaji();
  release = watchLyricsReading();
  try {
    lyrics.set({ status: 'ready', data: japanese });
    expect(mocks.read).not.toHaveBeenCalled(); // off by default
    settings.set({ lyricsRomanized: true });
    await vi.waitFor(() => expect(get(lyricsReading)).toEqual({ lyrics: japanese, lines: result }));
    // Only the Japanese line goes to the reader.
    expect(mocks.read).toHaveBeenCalledWith(['夢ならば']);
    // English lyrics: nothing to read.
    lyrics.set({ status: 'ready', data: english });
    expect(get(lyricsReading)).toBeNull();
    // Back to the Japanese song: from memory, no second read.
    lyrics.set({ status: 'ready', data: japanese });
    expect(get(lyricsReading)).toEqual({ lyrics: japanese, lines: result });
    expect(mocks.read).toHaveBeenCalledOnce();
    settings.set({ lyricsRomanized: false });
    expect(get(lyricsReading)).toBeNull();
  } finally { stop(); }
});

it('drops a reading that finishes after the song changed, and survives a failed read', async () => {
  let finish!: (value: unknown) => void;
  mocks.read.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  settings.set({ lyricsRomanized: true });
  const stop = startLyricsRomaji();
  release = watchLyricsReading();
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  try {
    lyrics.set({ status: 'ready', data: japanese });
    lyrics.set({ status: 'ready', data: english });
    finish([result[0]]); await Promise.resolve(); await Promise.resolve();
    expect(get(lyricsReading)).toBeNull();
    const other = { synced: false, lines: [{ text: 'すき' }] };
    mocks.read.mockRejectedValueOnce(new Error('no dictionary'));
    lyrics.set({ status: 'ready', data: other });
    await vi.waitFor(() => expect(warn).toHaveBeenCalled());
    expect(get(lyricsReading)).toBeNull();
  } finally { stop(); }
});

it('reads nothing until a lyrics view is on screen', async () => {
  mocks.read.mockResolvedValue([result[0]]);
  settings.set({ lyricsRomanized: true });
  const stop = startLyricsRomaji();
  try {
    lyrics.set({ status: 'ready', data: japanese });
    await Promise.resolve();
    expect(mocks.read).not.toHaveBeenCalled();
    release = watchLyricsReading();
    await vi.waitFor(() => expect(get(lyricsReading)).toEqual({ lyrics: japanese, lines: result }));
    // Closing the view keeps what was read: reopening shows it without a new read.
    release(); release(); // a second release changes nothing
    lyrics.set({ status: 'ready', data: english }); lyrics.set({ status: 'ready', data: japanese });
    expect(get(lyricsReading)).toEqual({ lyrics: japanese, lines: result });
    expect(mocks.read).toHaveBeenCalledOnce();
  } finally { stop(); }
});
