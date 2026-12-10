import { afterEach, expect, it, vi } from 'vitest';
vi.mock('./platform', () => ({ isDesktop: vi.fn(() => false) }));
vi.mock('$lib/desktop/core', () => ({ invoke: vi.fn() }));
import { isDesktop } from './platform';
import { invoke } from '$lib/desktop/core';
import { THEME_TRANSITION_MS, applyArtworkTheme, applyCustomAccent, coordinateArtworkPresentation, setAccentSource, resetArtworkTheme, previewCustomAccent, restoreStartupAppearance } from './theme';

afterEach(() => { setAccentSource('song'); resetArtworkTheme(); vi.mocked(isDesktop).mockReturnValue(false); vi.unstubAllGlobals(); });
it('waits for artwork presentation before committing a prepared theme', async () => {
  setAccentSource('song');
  let release!: () => void;
  const ready = new Promise<void>(resolve => { release = resolve; });
  const handler = vi.fn(() => ready);
  const stop = coordinateArtworkPresentation(handler);
  let finished = false;
  const request = applyArtworkTheme('art-a').then(() => { finished = true; });
  await Promise.resolve();
  expect(handler).toHaveBeenCalledWith('art-a');
  expect(finished).toBe(false);
  release(); await request;
  expect(finished).toBe(true);
  stop();
});
it('does not let a delayed artwork transition overwrite a newly chosen custom accent', async () => {
  setAccentSource('song');
  let release!: () => void;
  const stop = coordinateArtworkPresentation(() => new Promise(resolve => { release = resolve; }));
  const request = applyArtworkTheme('old-art');
  await Promise.resolve();
  setAccentSource('custom'); applyCustomAccent('#00aa55');
  const expected = document.documentElement.style.getPropertyValue('--color-accent');
  release(); await request;
  expect(document.documentElement.style.getPropertyValue('--color-accent')).toBe(expected);
  stop();
});

it('restores the committed palette before startup without saving picker previews', () => {
  applyCustomAccent('#1266aa');
  const expected = document.documentElement.style.getPropertyValue('--color-accent');
  const snapshot = localStorage.getItem('cherry.appearance');
  previewCustomAccent('#ddaa11');
  expect(document.documentElement.style.getPropertyValue('--color-accent')).not.toBe(expected);
  expect(localStorage.getItem('cherry.appearance')).toBe(snapshot);
  restoreStartupAppearance();
  expect(document.documentElement.style.getPropertyValue('--color-accent')).toBe(expected);
});

it('ignores a corrupt startup palette', () => {
  applyCustomAccent('#1266aa');
  const expected = document.documentElement.style.getPropertyValue('--color-accent');
  localStorage.setItem('cherry.appearance', '{broken');
  expect(() => restoreStartupAppearance()).not.toThrow();
  expect(document.documentElement.style.getPropertyValue('--color-accent')).toBe(expected);
});


it('releases decoded theme artwork before awaiting the expanded presentation', async () => {
  vi.mocked(isDesktop).mockReturnValue(true);
  vi.mocked(invoke).mockResolvedValue('fixture');
  const image = document.createElement('img');
  image.decode = vi.fn(async () => {});
  vi.stubGlobal('Image', function () { return image; });
  let canvas: HTMLCanvasElement | undefined;
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
    canvas = this;
    return { drawImage: vi.fn(), getImageData: () => ({ data: new Uint8ClampedArray([200, 50, 50, 255]) }) } as unknown as CanvasRenderingContext2D;
  });
  let release!: () => void;
  const presented = vi.fn(() => new Promise<void>(resolve => { release = resolve; }));
  const stop = coordinateArtworkPresentation(presented);
  try {
    const request = applyArtworkTheme('resource-art');
    await vi.waitFor(() => expect(presented).toHaveBeenCalled());
    expect(image.getAttribute('src')).toBeNull();
    expect(canvas?.width).toBe(0);
    expect(canvas?.height).toBe(0);
    release(); await request;
  } finally { release?.(); stop(); }
});

it('marks the window while theme colours animate, so elements follow them instead of chasing', () => {
  vi.useFakeTimers();
  const root = document.documentElement;
  try {
    root.classList.add('theme-ready');
    applyCustomAccent('#00ff00');
    expect(root.classList.contains('theme-changing')).toBe(true);
    vi.advanceTimersByTime(THEME_TRANSITION_MS);
    expect(root.classList.contains('theme-changing')).toBe(true);
    vi.advanceTimersByTime(60);
    expect(root.classList.contains('theme-changing')).toBe(false);
    // Colour-picker previews skip the animation altogether.
    previewCustomAccent('#0000ff');
    expect(root.classList.contains('theme-changing')).toBe(false);
  } finally {
    root.classList.remove('theme-ready', 'theme-changing');
    vi.useRealTimers();
  }
});

it('leaves the window alone when the next song brings the same colours', () => {
  vi.useFakeTimers();
  const root = document.documentElement;
  try {
    root.classList.add('theme-ready');
    applyCustomAccent('#336699');
    vi.advanceTimersByTime(THEME_TRANSITION_MS + 60);
    expect(root.classList.contains('theme-changing')).toBe(false);
    // Same colour: no transition mark, so no whole-window restyle.
    applyCustomAccent('#336699');
    expect(root.classList.contains('theme-changing')).toBe(false);
    // A preview in between still lets the committed colour apply.
    previewCustomAccent('#ff0000');
    applyCustomAccent('#336699');
    expect(root.classList.contains('theme-changing')).toBe(true);
  } finally {
    root.classList.remove('theme-ready', 'theme-changing');
    vi.useRealTimers();
  }
});
