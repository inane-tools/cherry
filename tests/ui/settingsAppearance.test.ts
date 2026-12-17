import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import SettingsView from '../../src/lib/ui/views/SettingsView.svelte';
import { settingsStore, updateSettings } from '../../src/lib/app/services/settings';
import { playerStore } from '../../src/lib/app/services/player';
import { DEFAULT_SETTINGS } from '../../src/lib/infra/storage/settingsRepo';
import { authStore } from '../../src/lib/app/services/auth';
import { channelsStore } from '../../src/lib/app/services/account';

// Build-time constants that Vite defines for the app bundle.
vi.hoisted(() => { Object.assign(globalThis, { __APP_VERSION__: '2.3.0', __CHERRY_BUILD__: 'test — 2026-11-10 00:00:00Z', __CHERRY_BUILD_NUMBER__: '417' }); });

vi.mock('$lib/app/services/settings', async () => ({ settingsStore: (await import('svelte/store')).writable({}), updateSettings: vi.fn() }));
vi.mock('$lib/app/services/auth', async () => ({
  authStore: (await import('svelte/store')).writable(null),
  beginYtmLogin: vi.fn(), cancelYtmLogin: vi.fn(), finishYtmLogin: vi.fn(), pollYtmStatus: vi.fn(), signInWithCookie: vi.fn(), signOut: vi.fn(),
}));
vi.mock('$lib/app/services/playlists', async () => {
  const { writable } = await import('svelte/store');
  return { libraryError: writable(null), libraryLoading: writable(false), playlistStore: writable([]), refreshLibrary: vi.fn(), reloadAll: vi.fn() };
});
vi.mock('$lib/app/services/account', async () => {
  const { writable } = await import('svelte/store');
  return { activeChannelStore: writable(null), channelsStore: writable([]), refreshActiveProfile: vi.fn(), selectChannel: vi.fn() };
});
vi.mock('$lib/app/services/theme', () => ({ applyCustomAccent: vi.fn(), previewCustomAccent: vi.fn() }));
vi.mock('$lib/app/services/playlistEdit', () => ({ setDefaultPlaylist: vi.fn() }));
vi.mock('$lib/app/services/addablePlaylists', async () => ({ addablePlaylistsStore: (await import('svelte/store')).writable([]), loadAddablePlaylists: vi.fn() }));
vi.mock('$lib/app/services/lastfm', () => ({ beginAuth: vi.fn(), completeAuth: vi.fn() }));
vi.mock('$lib/app/services/devtools', () => ({ openDevTools: vi.fn(), reloadFrontend: vi.fn() }));
vi.mock('$lib/app/services/player', async () => ({ playerStore: (await import('svelte/store')).writable({ track: null }), refreshDiscord: vi.fn() }));
vi.mock('$lib/app/services/maintenance', () => ({ clearAllData: vi.fn(), clearCache: vi.fn(), formatCacheSize: vi.fn(async () => '0 B') }));
vi.mock('$lib/app/services/navigation', async (original) => ({ ...(await original<object>()), go: vi.fn() }));
vi.mock('$lib/ui/components/UpdateSettings.svelte', async () => ({ default: (await import('./stubs/Empty.svelte')).default }));

let target: HTMLElement;
let component: ReturnType<typeof mount>;

beforeEach(() => {
  vi.mocked(updateSettings).mockClear();
  settingsStore.set({ ...DEFAULT_SETTINGS, theme: 'dark', accentSource: 'song', compactSidebar: false });
  playerStore.set({ track: null } as never);
  target = document.createElement('div');
  document.body.append(target);
  component = mount(SettingsView, { target });
  flushSync();
});
afterEach(() => { unmount(component); target.remove(); });

const radio = (group: string, name: string) =>
  [...target.querySelectorAll<HTMLButtonElement>(`[role="radiogroup"][aria-label="${group}"] [role="radio"]`)]
    .find(button => button.textContent?.trim() === name)!;

it('shows theme, accent and sidebar choices as selectable previews', () => {
  expect(radio('Theme', 'Dark').getAttribute('aria-checked')).toBe('true');
  expect(radio('Theme', 'Light').getAttribute('aria-checked')).toBe('false');
  radio('Theme', 'Light').click();
  expect(updateSettings).toHaveBeenCalledWith({ theme: 'light' });

  expect(radio('Accent colour source', 'Song art').getAttribute('aria-checked')).toBe('true');
  radio('Accent colour source', 'Custom').click();
  expect(updateSettings).toHaveBeenCalledWith({ accentSource: 'custom' });

  expect(radio('Sidebar layout', 'Full').getAttribute('aria-checked')).toBe('true');
  radio('Sidebar layout', 'Compact').click();
  expect(updateSettings).toHaveBeenCalledWith({ compactSidebar: true });
});

it('uses the playing artwork in the song-art preview', () => {
  expect(radio('Accent colour source', 'Song art').querySelector('img')).toBeNull();
  playerStore.set({ track: { videoId: 'v', title: 'Song', artists: [], thumbnails: [{ url: 'https://art/cover.jpg' }] } } as never);
  flushSync();
  expect(radio('Accent colour source', 'Song art').querySelector('img')?.getAttribute('src')).toBe('https://art/cover.jpg');
});

it('lists every section in order, each with a title and a subtitle, and no chip bar', () => {
  expect(target.querySelector('nav[aria-label="Settings sections"]')).toBeNull();
  const ids = [...target.querySelectorAll('[data-settings-section]')].map(node => node.id);
  expect(ids).toEqual(['settings-account', 'settings-integrations', 'settings-appearance', 'settings-player', 'settings-data', 'settings-experimental', 'settings-updates']);
  for (const id of ids) {
    const section = target.querySelector(`#${id}`)!;
    expect(section.querySelector('h2')?.textContent?.trim(), id).toBeTruthy();
    expect(section.querySelector('h2 + p')?.textContent?.trim(), id).toBeTruthy();
  }
});

it('keeps Integrations and Experimental collapsed until opened', () => {
  const header = (id: string) => target.querySelector<HTMLElement>(`#settings-${id} [role="button"][aria-expanded]`)!;
  expect(header('integrations').getAttribute('aria-expanded')).toBe('false');
  expect(header('experimental').getAttribute('aria-expanded')).toBe('false');
  // Keyboard shortcuts moved to the account menu's pop-up.
  expect(target.querySelector('#settings-shortcuts')).toBeNull();
  expect(header('player')).toBeNull();

  header('integrations').click(); flushSync();
  expect(header('integrations').getAttribute('aria-expanded')).toBe('true');
  header('experimental').click(); flushSync();
  expect(header('experimental').getAttribute('aria-expanded')).toBe('true');
  header('integrations').click(); header('experimental').click(); flushSync();
});

it('keeps the experimental toggles out of Player and in the Experimental section', () => {
  const label = 'Music visualizer in the background';
  expect(target.querySelector(`#settings-player [aria-label="${label}"]`)).toBeNull();
  expect(target.querySelector(`#settings-experimental [aria-label="${label}"]`)).not.toBeNull();
  // Video only plays in the big player, so there is no video-behind-the-window option.
  expect(target.querySelector('[aria-label="Music video in the background"]')).toBeNull();
});

it('always shows the developer options in the Experimental section, under the experimental features', () => {
  // No unlock needed (defaults); the DevTools group sits under the toggles.
  const experimental = target.querySelector('#settings-experimental')!;
  expect(experimental.querySelector('h2')?.textContent?.trim()).toBe('Experimental');
  expect(experimental.textContent).toContain('Experimental options, never worn... [ developer options here too, things may be broken. ]');
  expect([...experimental.querySelectorAll('p.font-semibold')].map(p => p.textContent?.trim())).toEqual(['DevTools']);
  const devTools = experimental.querySelector<HTMLButtonElement>('[aria-label="Developer tools"]')!;
  expect(devTools.getAttribute('aria-checked')).toBe('false');
  devTools.click();
  expect(updateSettings).toHaveBeenCalledWith({ devToolsEnabled: true });
  const open = [...experimental.querySelectorAll('button')].find(button => button.textContent?.trim() === 'Open DevTools')!;
  expect(open.disabled).toBe(true); // until developer tools are enabled
  expect([...target.querySelectorAll('h2')].filter(h => h.textContent?.trim() === 'Developer')).toHaveLength(0);
  // The logo no longer hides a toggle.
  expect(target.querySelector('#settings-about button[aria-label="Cherry"]')).toBeNull();
});

it('opens the brand accounts list from the account header, collapsed by default', () => {
  const header = () => target.querySelector<HTMLElement>('#settings-account [role="button"]');
  expect(header()).toBeNull(); // signed out: nothing to toggle

  authStore.set({ accountLabel: 'Me' } as never);
  channelsStore.set([
    { name: 'Account', isChannel: false },
    { name: 'Main channel', pageId: '', isChannel: true },
    { name: 'Brand channel', pageId: 'p1', isChannel: true },
  ] as never);
  flushSync();
  expect(header()!.getAttribute('aria-expanded')).toBe('false');
  expect(target.textContent).not.toContain('Brand channel');

  // Header buttons (refresh, sign out) keep their own job.
  target.querySelector<HTMLButtonElement>('#settings-account button[data-refresh-playlists]')!.click(); flushSync();
  expect(header()!.getAttribute('aria-expanded')).toBe('false');

  header()!.click(); flushSync();
  expect(header()!.getAttribute('aria-expanded')).toBe('true');
  expect(target.textContent).toContain('Brand channel');
  header()!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); flushSync();
  expect(target.textContent).not.toContain('Brand channel');
  authStore.set(null); channelsStore.set([]);
});

it('lets the sidebar move to either side of the window', () => {
  expect(radio('Sidebar side', 'Left side').getAttribute('aria-checked')).toBe('true');
  radio('Sidebar side', 'Right side').click();
  expect(updateSettings).toHaveBeenCalledWith({ sidebarSide: 'right' });
});

it('offers the player bar redesign as an experimental toggle, off by default', () => {
  for (const [label, key] of [['Redesigned player bar', 'playerBarRedesign']] as const) {
    const toggle = target.querySelector<HTMLButtonElement>(`#settings-experimental [aria-label="${label}"]`)!;
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    toggle.click();
    expect(updateSettings).toHaveBeenCalledWith({ [key]: true });
  }
});


it('replaces the gradient and tint switches with one Colour intensity choice', () => {
  // Defaults: gradients on, tint off = Subtle.
  expect(radio('Colour intensity', 'Subtle').getAttribute('aria-checked')).toBe('true');
  expect(target.querySelector('#settings-appearance [aria-label="Background gradients"]')).toBeNull();
  radio('Colour intensity', 'Neutral').click();
  expect(updateSettings).toHaveBeenCalledWith({ gradientsEnabled: false, tintedBackground: false });
  radio('Colour intensity', 'Rich').click();
  expect(updateSettings).toHaveBeenCalledWith({ gradientsEnabled: true, tintedBackground: true });
  // Tint without gradients (no longer offered) reads as Rich.
  settingsStore.update(s => ({ ...s, gradientsEnabled: false, tintedBackground: true })); flushSync();
  expect(radio('Colour intensity', 'Rich').getAttribute('aria-checked')).toBe('true');
  settingsStore.update(s => ({ ...s, gradientsEnabled: false, tintedBackground: false })); flushSync();
  expect(radio('Colour intensity', 'Neutral').getAttribute('aria-checked')).toBe('true');
  // No helper line under the switch; the explanation is the choice's tooltip.
  expect(target.querySelector('[data-intensity-detail]')).toBeNull();
  expect(radio('Colour intensity', 'Neutral').title).toContain('Grey window');
});

it('groups the window buttons with the playlist bar, without a Layout heading or queue option, and offers a zoom reset', () => {
  expect(target.querySelector('#appearance-layout')).toBeNull();
  const layout = target.querySelector('[data-appearance-layout]')!;
  // The queue sidebar is shown and hidden from the title bar instead.
  expect(target.textContent).not.toContain('Pin the queue');
  expect(layout.querySelector('[role="radiogroup"][aria-label="Window buttons"]')).not.toBeNull();
  const reset = () => [...target.querySelectorAll<HTMLButtonElement>('#settings-appearance button')].find(button => button.textContent?.trim() === 'Reset');
  expect(reset()).toBeUndefined();
  settingsStore.update(s => ({ ...s, uiZoom: 1.2 })); flushSync();
  reset()!.click();
  expect(updateSettings).toHaveBeenCalledWith({ uiZoom: 1 });
});

it('lays Player out as headed switches and player bar buttons, with no helper text or lyrics source settings', () => {
  // The lyrics sources are fixed; the player bar's lyrics button turns the
  // line on and off.
  expect(target.querySelector('[role="radiogroup"][aria-label="Lyrics source"]')).toBeNull();
  expect(target.querySelector('#settings-player [aria-label="Show lyrics when available"]')).toBeNull();
  expect(target.querySelector('#player-lyrics')).toBeNull();
  // Video fit and hiding the controls are headed pill switches like Appearance's.
  expect(radio('Video fit', 'Fill').getAttribute('aria-checked')).toBe('true'); // default: fill
  expect(radio('Video fit', 'Fit').getAttribute('aria-checked')).toBe('false');
  radio('Video fit', 'Fit').click();
  expect(updateSettings).toHaveBeenCalledWith({ videoLetterboxing: true });
  // The big player's controls hide while watching unless turned off.
  expect(radio('Controls in video mode', 'Auto hide').getAttribute('aria-checked')).toBe('true');
  radio('Controls in video mode', 'Always Show').click();
  expect(updateSettings).toHaveBeenCalledWith({ bigPlayerAutoHide: false });
  // Word-by-word lyrics are on and romanized lyrics off by default.
  expect(radio('Word-by-word lyrics', 'On').getAttribute('aria-checked')).toBe('true');
  radio('Word-by-word lyrics', 'Off').click();
  expect(updateSettings).toHaveBeenCalledWith({ lyricsWordTiming: false });
  expect(radio('Romanized lyrics', 'Hide').getAttribute('aria-checked')).toBe('true');
  radio('Romanized lyrics', 'Show').click();
  expect(updateSettings).toHaveBeenCalledWith({ lyricsRomanized: true });
  // No uppercase group headings and no helper text: every heading matches
  // Appearance's, and the section has no small grey notes.
  const player = target.querySelector('#settings-player')!;
  expect(player.querySelector('h3.uppercase')).toBeNull();
  // (The section's one-line description under its title stays, as in every section.)
  expect([...player.querySelectorAll('.text-\\[11px\\].text-zinc-500')].map(p => p.textContent?.trim())).toEqual(['Video and player controls.']);
  expect([...player.querySelectorAll('p.font-semibold')].map(p => p.textContent?.trim())).toEqual(['Video fit', 'Controls in video mode', 'Word-by-word lyrics', 'Romanized lyrics', 'Player bar buttons']);
  expect(target.querySelector('#settings-experimental [aria-label="Redesigned big player"]')).toBeNull();
  const chip = (label: string) => [...target.querySelectorAll<HTMLButtonElement>('#settings-player button[aria-pressed]')]
    .find(button => button.textContent?.trim() === label)!;
  // The old buttons keep their defaults (Next and Volume now optional, still on);
  // the new ones start off.
  for (const label of ['Shuffle', 'Previous', 'Next', 'Repeat', 'Sleep timer', 'Lyrics', 'Queue', 'Volume']) expect(chip(label).getAttribute('aria-pressed'), label).toBe('true');
  for (const label of ['Add to playlist', 'More options']) expect(chip(label).getAttribute('aria-pressed'), label).toBe('false');
  // Video is switched in the big player only, so the bar has no Video chip.
  expect(chip('Video')).toBeUndefined();
  chip('More options').click();
  expect(updateSettings).toHaveBeenCalledWith({ playerShowMore: true });
  chip('Next').click();
  expect(updateSettings).toHaveBeenCalledWith({ playerShowNext: false });
  expect(target.querySelectorAll('[data-player-preview] i.ph-video')).toHaveLength(0);
});

it('gives every Settings button and dropdown the app’s pill shape and control tint', () => {
  // Open every collapsed section so their buttons render too.
  for (const header of target.querySelectorAll<HTMLElement>('[role="button"][aria-expanded="false"]')) header.click();
  flushSync();
  const buttons = [...target.querySelectorAll<HTMLButtonElement>('button')];
  expect(buttons.length).toBeGreaterThan(20);
  // Square-ish corners are only for the preview cards (rounded-xl).
  const offShape = buttons.filter(button => /\brounded-(lg|md)\b/.test(button.className));
  expect(offShape.map(button => button.getAttribute('aria-label') ?? button.textContent!.trim())).toEqual([]);
  // Outside those cards the plain white tints give way to the shared control
  // background.
  const ownTint = buttons.filter(button => !button.classList.contains('rounded-xl') && /\bbg-white\/\[0\.0[346]\]/.test(button.className));
  expect(ownTint.map(button => button.getAttribute('aria-label') ?? button.textContent!.trim())).toEqual([]);
});

it('shows theme and intensity as small switches with split circles, and accents as swatches', () => {
  // Theme: a compact pill switch, each choice with a half-and-half circle.
  const theme = target.querySelector('[role="radiogroup"][aria-label="Theme"]')!;
  expect(theme.classList.contains('cherry-segmented')).toBe(true);
  for (const name of ['System', 'Light', 'Dark']) {
    const halves = radio('Theme', name).querySelectorAll('[data-split-circle] > span');
    expect(halves, name).toHaveLength(2);
  }
  expect(theme.querySelector('.h-16')).toBeNull(); // no window mock-ups
  // Colour intensity sits beside Theme, in the same row.
  const intensityGroup = target.querySelector('[role="radiogroup"][aria-label="Colour intensity"]')!;
  expect(intensityGroup.parentElement!.parentElement).toBe(theme.parentElement!.parentElement);
  // Accent: the same switch, in that row too (it wraps when there is no room);
  // Custom is a rainbow, Song art is half cover, half accent.
  const accentGroup = target.querySelector('[role="radiogroup"][aria-label="Accent colour source"]')!;
  expect(accentGroup.classList.contains('cherry-segmented')).toBe(true);
  expect(accentGroup.parentElement!.parentElement).toBe(theme.parentElement!.parentElement);
  expect(theme.parentElement!.parentElement!.classList.contains('flex-wrap')).toBe(true);
  expect(radio('Accent colour source', 'Custom').querySelector<HTMLElement>('[data-swatch="rainbow"]')!.getAttribute('style')).toContain('conic-gradient');
  playerStore.set({ track: { videoId: 'v', title: 'Song', artists: [], thumbnails: [{ url: 'https://art/cover.jpg' }] } } as never);
  flushSync();
  const song = radio('Accent colour source', 'Song art');
  expect(song.querySelector('[data-split-circle] img')).not.toBeNull();
  expect(song.querySelector<HTMLElement>('[data-split-circle] [data-accent-half]')!.className).toContain('bg-[var(--color-accent)]');
  // Intensity: the accent gradient on one half (none for Neutral), the surface on the other.
  const intensity = target.querySelector('[role="radiogroup"][aria-label="Colour intensity"]')!;
  expect(intensity.classList.contains('cherry-segmented')).toBe(true);
  const gradientHalf = (name: string) => radio('Colour intensity', name).querySelector<HTMLElement>('[data-gradient-half]')!.getAttribute('style') ?? '';
  expect(gradientHalf('Neutral')).not.toContain('gradient');
  expect(gradientHalf('Subtle')).toContain('linear-gradient');
  expect(gradientHalf('Rich')).toContain('linear-gradient');
});

it('lays out the playlist bar and window buttons as headed pill switches, without a preview', () => {
  expect(target.querySelector('[data-layout-preview]')).toBeNull();
  // Layout, side and window buttons are all pill switches.
  for (const group of ['Sidebar layout', 'Sidebar side', 'Window buttons']) {
    expect(target.querySelector(`[role="radiogroup"][aria-label="${group}"]`)!.classList.contains('cherry-segmented'), group).toBe(true);
  }
  // Each control has a heading above it, as Theme does.
  const heading = (selector: string) => target.querySelector(selector)!.parentElement!.querySelector('p')!.textContent!.trim();
  expect(heading('[role="radiogroup"][aria-label="Sidebar layout"]')).toBe('Playlist bar');
  expect(heading('[role="radiogroup"][aria-label="Sidebar side"]')).toBe('Playlist bar alignment');
  expect(heading('[role="radiogroup"][aria-label="Window buttons"]')).toBe('Window buttons');
  expect(radio('Window buttons', 'Show').getAttribute('aria-checked')).toBe('true'); // default
  radio('Window buttons', 'Hide').click();
  expect(updateSettings).toHaveBeenCalledWith({ windowControls: false });
});

it('leaves About to its own page, linked from the end of Settings', async () => {
  const { go } = await import('$lib/app/services/navigation');
  expect(target.querySelector('#settings-about')).toBeNull();
  expect([...target.querySelectorAll('h2')].map(h => h.textContent?.trim())).not.toContain('Disclaimer');
  const link = target.querySelector<HTMLButtonElement>('[data-about-link]')!;
  expect(link.textContent?.trim()).toContain('About Cherry');
  link.click();
  expect(go).toHaveBeenCalledWith('about');
});

it('titles the About link just "About Cherry", with the version, codename and build date beneath', () => {
  const link = target.querySelector<HTMLButtonElement>('[data-about-link]')!;
  const [main, detail] = [...link.querySelectorAll('span.block')].map(node => node.textContent?.trim());
  expect(main).toBe('About Cherry');
  // The version and its codename, then a dot before the build date.
  expect(detail).toBe('v2.3.0 Nayoro · 2026-11-10 00:00:00Z');
  expect(link.querySelector('img')?.getAttribute('src')).toMatch(/logo/);
  expect(link.querySelector('i.ph-info')).toBeNull();
});

it('still opens About from its link', async () => {
  const { go } = await import('$lib/app/services/navigation');
  target.querySelector<HTMLButtonElement>('[data-about-link]')!.click();
  expect(go).toHaveBeenCalledWith('about');
});

it('keeps Updates in Settings as its own headed section, just above the About link', () => {
  const updates = target.querySelector('#settings-updates')!;
  expect(updates.querySelector('h2')?.textContent?.trim()).toBe('Updates');
  const link = target.querySelector('[data-about-link]')!;
  expect(updates.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(target.querySelector('#settings-data')!.compareDocumentPosition(updates) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

it('keeps About inline in the signed-out Settings panel, where the About page cannot show', () => {
  unmount(component);
  component = mount(SettingsView, { target, props: { dialog: true } });
  flushSync();
  expect(target.querySelector('#settings-about')).not.toBeNull();
  expect(target.querySelector('[data-about-link]')).toBeNull();
  // The panel keeps the compact card; the big hero is the About page's.
  expect(target.querySelector('[data-about-hero]')).toBeNull();
  expect(target.querySelector('img[alt="Cherry"].h-10')).not.toBeNull();
});

it('spoofs an update from Experimental, with a button for each stage', async () => {
  const { updateStore, stopUpdateSpoof } = await import('../../src/lib/app/services/updates');
  const experimental = target.querySelector('#settings-experimental')!;
  expect(experimental.querySelector('[data-update-spoof]')).toBeNull();
  experimental.querySelector<HTMLButtonElement>('[aria-label="Spoof an update"]')!.click();
  flushSync();
  const stages = [...experimental.querySelectorAll<HTMLButtonElement>('[data-spoof-phase]')];
  expect(stages.map(b => b.dataset.spoofPhase)).toEqual(['checking', 'current', 'available', 'downloading', 'ready', 'installing', 'error']);
  stages.find(b => b.dataset.spoofPhase === 'ready')!.click();
  flushSync();
  let phase = '';
  updateStore.subscribe(s => { phase = s.phase; })();
  expect(phase).toBe('ready');
  expect(experimental.querySelector('[data-spoof-phase="ready"]')!.getAttribute('aria-pressed')).toBe('true');
  stopUpdateSpoof();
});

it('previews the sign-in flow while signed in: Account shows the sign-in buttons and acts them out', async () => {
  vi.useFakeTimers();
  const { signInPreview } = await import('../../src/lib/app/services/signInPreview');
  const { beginYtmLogin } = await import('$lib/app/services/auth');
  authStore.set({ accountLabel: 'me' } as never);
  flushSync();
  const signIn = () => [...target.querySelectorAll('button')].find(b => b.textContent?.trim() === 'Sign in with YouTube Music');
  expect(signIn()).toBeUndefined();
  target.querySelector<HTMLButtonElement>('[data-sign-in-preview-start]')!.click();
  flushSync();
  expect(signIn()).toBeDefined();
  signIn()!.click();
  vi.advanceTimersByTime(6000);
  flushSync();
  expect(beginYtmLogin).not.toHaveBeenCalled();
  let previewing = true;
  signInPreview.subscribe(v => { previewing = v; })();
  expect(previewing).toBe(false); // a finished sign-in ends the preview
  authStore.set(null);
  vi.useRealTimers();
});

it('styles every Settings action button as a flat bold pill, with accent and danger tones', () => {
  const buttons = [...target.querySelectorAll<HTMLButtonElement>('.cherry-settings-button')];
  expect(buttons.length).toBeGreaterThan(5);
  // No glass (cherry-nav-button), translucent rose or local update-button styles left in the sections.
  for (const section of target.querySelectorAll('section[id^="settings-"], [id^="settings-"]')) {
    expect(section.querySelector('button.cherry-nav-button, button.update-button, button[class*="bg-rose-500/10"]')).toBeNull();
  }
  expect(target.querySelector('#settings-data .cherry-settings-button[data-tone="danger"]')?.textContent).toContain('Clear everything');
  // Player bar button chips: on is the accent fill, through aria-pressed.
  const chip = target.querySelector<HTMLButtonElement>('#settings-player button[aria-pressed].cherry-settings-button');
  expect(chip).not.toBeNull();
});

it('labels Refresh, and shows playlist thumbnails in the default save playlist picker', async () => {
  const { addablePlaylistsStore } = await import('$lib/app/services/addablePlaylists');
  authStore.set({ accountLabel: 'Me' } as never);
  (addablePlaylistsStore as unknown as { set(v: unknown): void }).set([
    { browseId: 'VLPL1', title: 'Saved songs', thumbnails: [{ url: 'https://lh3.googleusercontent.com/a=w120-h120', width: 120, height: 120 }] },
  ]);
  flushSync();
  const refresh = target.querySelector<HTMLButtonElement>('#settings-account button[data-refresh-playlists]')!;
  expect(refresh.textContent?.trim()).toBe('Refresh');
  // The account rows are plain labels, no icons.
  expect(target.querySelectorAll('[data-account-rows] > div > span i')).toHaveLength(0);
  target.querySelector<HTMLButtonElement>('button[aria-label="Default save playlist"]')!.click();
  flushSync();
  const options = [...document.querySelectorAll<HTMLButtonElement>('[role="option"]')];
  expect(options.map(o => o.textContent?.trim())).toEqual(['Always ask', 'Saved songs']);
  expect(options[0].querySelector('i.ph-question')).not.toBeNull();
  expect(options[1].querySelector('img[data-option-image]')).not.toBeNull();
  // A long title truncates: the picker may shrink in its row (min-w-0) and is
  // capped, rather than pushing off a narrow window.
  const picker = target.querySelector<HTMLButtonElement>('button[aria-label="Default save playlist"]')!;
  expect(picker.closest('[data-dropdown]')!.classList.contains('min-w-0')).toBe(true);
  expect(picker.classList.contains('max-w-[18rem]')).toBe(true);
  expect(picker.querySelector('span.truncate')).not.toBeNull();
  target.querySelector<HTMLButtonElement>('button[aria-label="Default save playlist"]')!.click();
  flushSync();
  (addablePlaylistsStore as unknown as { set(v: unknown): void }).set([]);
  authStore.set(null);
});
