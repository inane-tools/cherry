import { afterEach, expect, it, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import { get } from 'svelte/store';
vi.mock('$lib/app/services/settings', async () => {
  const { writable } = await import('svelte/store');
  const { DEFAULT_SETTINGS } = await import('$lib/infra/storage/settingsRepo');
  return { settingsStore: writable({ ...DEFAULT_SETTINGS }), updateSettings: vi.fn() };
});
import { settingsStore } from '$lib/app/services/settings';
import { DEFAULT_SETTINGS } from '$lib/infra/storage/settingsRepo';
import { playerExpanded } from '$lib/app/services/layout';
import PlayerBar from '../../src/lib/ui/chrome/PlayerBar.svelte';

let component: ReturnType<typeof mount> | undefined;
afterEach(() => { if (component) unmount(component); component = undefined; playerExpanded.set(false); document.body.innerHTML = ''; });

function open(settings: Partial<typeof DEFAULT_SETTINGS> = {}) {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  settingsStore.set({ ...DEFAULT_SETTINGS, ...settings });
  const shell = document.createElement('div'); shell.dataset.pageContent = ''; document.body.append(shell);
  component = mount(PlayerBar, { target: shell });
  playerExpanded.set(true); flushSync();
  return shell;
}

it('lays the big player’s controls out in one row like the small player', async () => {
  const shell = open();
  const bar = shell.querySelector('[data-big-bar] .big-bar')!;
  const labels = (selector: string) => [...bar.querySelectorAll(`${selector} button`)].map(button => button.getAttribute('aria-label'));
  // Transport, then the title pill that is also the seek bar, then extras.
  expect([...bar.children].slice(0, 3).map(node => node.className.split(' ')[0])).toEqual(['big-bar-transport', 'big-bar-info', 'big-bar-extras']);
  expect(labels('.big-bar-transport')).toEqual(expect.arrayContaining(['Previous', 'Play', 'Next']));
  expect(bar.querySelector('.big-bar-info input[aria-label="Seek"]')).not.toBeNull();
  expect(labels('.big-bar-extras')).toContain('Fullscreen');
  // The whole pill scrubs: nothing in it but the seek input takes the pointer.
  const { playerStore } = await import('$lib/app/services/player');
  playerStore.update(p => ({ ...p, track: { videoId: 'v', title: 'Song', artists: [{ name: 'Artist', browseId: 'UC1' }], album: { name: 'Album' }, thumbnails: [], durationSeconds: 200 } as never })); flushSync();
  const info = bar.querySelector('.big-bar-info')!;
  expect(info.textContent).toContain('Artist');
  expect(info.querySelectorAll('button, a, .pointer-events-auto')).toHaveLength(0);
  expect([...info.children].filter(child => child.tagName !== 'INPUT').every(child => child.classList.contains('pointer-events-none'))).toBe(true);
  playerStore.update(p => ({ ...p, track: null })); flushSync();
  // No separate, larger seek row or 64px play button.
  expect(shell.querySelector('.expanded-player .h-16.w-16')).toBeNull();
});

it('runs the big player under the title bar, with its video shade', async () => {
  const shell = open();
  const player = shell.querySelector<HTMLElement>('.expanded-player')!;
  expect(player.classList.contains('top-0')).toBe(true);
  expect(player.classList.contains('pt-12')).toBe(true);
  expect(shell.querySelector('[data-topbar-scrim]')).not.toBeNull();
  const { videoMode } = await import('$lib/app/services/player');
  videoMode.set(true); flushSync();
  const shade = shell.querySelector<HTMLElement>('[data-video-shade]')!;
  expect(shade.classList.contains('top-[55%]')).toBe(true);
  expect(shade.classList.contains('from-black/85')).toBe(true);
  expect(shade.classList.contains('via-black/40')).toBe(true);
  videoMode.set(false); flushSync();
});

it('adds a matching shade at the top in video mode, behind the title bar', async () => {
  const shell = open();
  const { videoMode } = await import('$lib/app/services/player');
  videoMode.set(true); flushSync();
  const top = shell.querySelector<HTMLElement>('[data-video-top-shade]')!;
  expect(top.classList.contains('top-0')).toBe(true);
  expect(top.classList.contains('from-black/85')).toBe(true);
  expect(top.classList.contains('video-control-chrome')).toBe(true);
  // It replaces the title bar's lighter audio-mode shade.
  expect(shell.querySelector('[data-topbar-scrim]')).toBeNull();
  videoMode.set(false); flushSync();
  expect(shell.querySelector('[data-video-top-shade]')).toBeNull();
});

it('has no Next up chip or header row in the big player', () => {
  const shell = open();
  expect(shell.querySelector('.expanded-player .expanded-header')).toBeNull();
  expect(shell.querySelector('[data-next-up-chip]')).toBeNull();
});

it('shows synced lyrics as captions over the video, toggled from the control row', async () => {
  const { videoMode, playerStore } = await import('$lib/app/services/player');
  const { lyricsStore } = await import('$lib/app/services/lyrics');
  const { expandedPlayerPanel } = await import('$lib/app/services/layout');
  const { updateSettings } = await import('$lib/app/services/settings');
  const shell = open();
  videoMode.set(true);
  lyricsStore.set({ status: 'ready', data: { synced: true, lines: [{ text: 'First line', startSeconds: 1, endSeconds: 4 }, { text: 'Second line', startSeconds: 4 }] } });
  playerStore.update(p => ({ ...p, positionSeconds: 2 })); flushSync();
  // On the Video view, undimmed, the current line filling in and the next below.
  expect(get(expandedPlayerPanel)).toBe('art');
  expect(shell.querySelector('[data-caption-line] .caption-fill')!.textContent).toBe('First line');
  expect(shell.querySelector('[data-caption-next]')!.textContent).toBe('Second line');
  expect(shell.querySelector('.video-lyrics-host [data-caption-line]')).not.toBeNull(); // drops with the controls
  // The shade behind the words is per line and fits the text (w-fit), not the full width.
  const lineEl = shell.querySelector<HTMLElement>('[data-caption-line]')!;
  expect(lineEl.classList.contains('caption-shaded')).toBe(true);
  expect(lineEl.classList.contains('w-fit')).toBe(true);
  expect(shell.querySelector('.caption-stack.caption-shaded')).toBeNull();
  expect(shell.querySelector<HTMLElement>('[data-panel-dim]')!.classList.contains('opacity-0')).toBe(true);
  // The Lyrics view opens over the video (dimmed), as the Queue does, and
  // reads the timed lines there too.
  expandedPlayerPanel.set('lyrics'); flushSync();
  expect(get(expandedPlayerPanel)).toBe('lyrics');
  expect(shell.querySelector<HTMLElement>('[data-panel-dim]')!.classList.contains('opacity-0')).toBe(false);
  expect(shell.querySelector('[data-lyrics-layout="stacked"]')!.textContent).toContain('Second line');
  expect(shell.querySelector('[data-lyrics-art]')).toBeNull();
  expandedPlayerPanel.set('art'); flushSync();
  const toggle = shell.querySelector<HTMLButtonElement>('[data-big-bar] .big-bar-extras [data-video-lyrics-toggle]')!;
  expect(toggle.getAttribute('aria-pressed')).toBe('true');
  toggle.click();
  expect(updateSettings).toHaveBeenCalledWith({ videoLyrics: false });
  settingsStore.update(s => ({ ...s, videoLyrics: false })); flushSync();
  expect(shell.querySelector('[data-caption-line]')).toBeNull();
  videoMode.set(false); flushSync();
  expect(shell.querySelector('[data-video-lyrics-toggle]')).toBeNull(); // video mode only
  lyricsStore.set({ status: 'idle', data: null });
  playerStore.update(p => ({ ...p, positionSeconds: 0 })); flushSync();
});

it('lets the no-lyrics note go after a second', async () => {
  vi.useFakeTimers();
  try {
    const { videoMode } = await import('$lib/app/services/player');
    const { lyricsStore } = await import('$lib/app/services/lyrics');
    const shell = open();
    videoMode.set(true);
    lyricsStore.set({ status: 'missing', data: null }); flushSync();
    const note = shell.querySelector<HTMLElement>('[data-caption-note]')!;
    expect(note.classList.contains('opacity-0')).toBe(false);
    vi.advanceTimersByTime(1100); flushSync();
    expect(note.classList.contains('opacity-0')).toBe(true);
    videoMode.set(false); lyricsStore.set({ status: 'idle', data: null }); flushSync();
  } finally { vi.useRealTimers(); }
});

it('keeps the controls up while watching when auto-hide is off in Settings', async () => {
  vi.useFakeTimers();
  try {
    const { videoMode, playerStore } = await import('$lib/app/services/player');
    const { videoReady } = await import('$lib/app/services/playerState');
    for (const autoHide of [true, false]) {
      const shell = open({ bigPlayerAutoHide: autoHide });
      videoMode.set(true); videoReady.set(true);
      playerStore.update(p => ({ ...p, status: 'playing' })); flushSync();
      vi.advanceTimersByTime(3000);
      expect(shell.hasAttribute('data-video-idle'), `autoHide ${autoHide}`).toBe(autoHide);
      unmount(component!); component = undefined; shell.remove();
      videoMode.set(false); videoReady.set(false);
      playerStore.update(p => ({ ...p, status: 'idle' })); flushSync();
    }
  } finally { vi.useRealTimers(); }
});

it('grows the next lyric into the current one, with a new next line arriving on its own', async () => {
  const { videoMode, playerStore } = await import('$lib/app/services/player');
  const { lyricsStore } = await import('$lib/app/services/lyrics');
  const shell = open();
  videoMode.set(true);
  lyricsStore.set({ status: 'ready', data: { synced: true, lines: [
    { text: 'One', startSeconds: 1, endSeconds: 4 }, { text: 'Two', startSeconds: 4, endSeconds: 7 }, { text: 'Three', startSeconds: 7 },
  ] } });
  playerStore.update(p => ({ ...p, positionSeconds: 2 })); flushSync();
  const next = shell.querySelector<HTMLElement>('[data-caption-next]')!;
  expect(next.textContent!.trim()).toBe('Two');
  playerStore.update(p => ({ ...p, positionSeconds: 5 })); flushSync();
  // The very element that was "next" is now the current line (it animates
  // there by its own transform), and "Three" is a new element below it.
  expect(shell.querySelector('[data-caption-line]')).toBe(next);
  expect(next.dataset.role).toBe('current');
  expect(shell.querySelector('[data-caption-next]')!.textContent!.trim()).toBe('Three');
  videoMode.set(false); lyricsStore.set({ status: 'idle', data: null });
  playerStore.update(p => ({ ...p, positionSeconds: 0 })); flushSync();
});

it('opens untimed lyrics over the video from the Lyrics tab, and remembers the pick', async () => {
  const { videoMode } = await import('$lib/app/services/player');
  const { lyricsStore } = await import('$lib/app/services/lyrics');
  const { expandedPlayerPanel, playerExpanded } = await import('$lib/app/services/layout');
  const shell = open();
  let tabs: ReturnType<typeof mount> | undefined;
  try {
    videoMode.set(true);
    lyricsStore.set({ status: 'ready', data: { synced: false, lines: [{ text: 'Plain line' }] } }); flushSync();
    // No captions for them, and no extra button over the video.
    expect(shell.querySelector('[data-caption-line]')).toBeNull();
    expect(shell.querySelector('.video-lyrics-host button')).toBeNull();
    const { default: PlayerViewTabs } = await import('../../src/lib/ui/components/PlayerViewTabs.svelte');
    const bar = document.createElement('div'); document.body.append(bar);
    tabs = mount(PlayerViewTabs, { target: bar }); flushSync();
    const tab = [...bar.querySelectorAll<HTMLButtonElement>('button')].find(b => b.textContent === 'Lyrics');
    expect(tab).toBeDefined();
    tab!.click(); flushSync();
    expect(get(expandedPlayerPanel)).toBe('lyrics');
    expect(get(settingsStore).playerPanel).toBe('lyrics');
    expect(shell.querySelector('[data-lyrics-layout="stacked"]')!.textContent).toContain('Plain line');
    // Something switches the view by itself; reopening the player returns to the pick.
    expandedPlayerPanel.set('art');
    playerExpanded.set(false); flushSync(); playerExpanded.set(true); flushSync();
    expect(get(expandedPlayerPanel)).toBe('lyrics');
  } finally {
    if (tabs) unmount(tabs);
    settingsStore.update(s => ({ ...s, playerPanel: 'art' }));
    expandedPlayerPanel.set('art'); videoMode.set(false); lyricsStore.set({ status: 'idle', data: null }); flushSync();
  }
});
