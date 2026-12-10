// Accent theming.
//
// Two sources: the current track's artwork (the default, like many players) or
// a fixed custom colour the user picks. The choice lives in settings and is
// pushed here by `services/appearance.ts`; the player only themes from artwork
// while the source is 'song'.
//
// The artwork image is fetched through the Electron relay (`http_proxy_fetch_base64`)
// rather than assigned directly to an <img>, because drawing a cross-origin image
// to a canvas taints it and makes `getImageData` throw. The colour maths lives in
// `themeColor.ts`.

import { isDesktop } from './platform';
import { clampLuminance, dominantColour, fromHex, mix, toHex, vividify, type Rgb } from './themeColor';

/** How long a theme colour change eases (the root tokens in app.css, the
 *  accent wash crossfade and the title bar's player colour). */
export const THEME_TRANSITION_MS = 300;

let changingTimer: ReturnType<typeof setTimeout> | null = null;
/** While the root tokens animate, `.theme-changing` stops elements' own colour
 *  transitions (app.css): they would chase the moving tokens and end late. */
function markThemeChanging(): void {
  const root = document.documentElement;
  if (!root.classList.contains('theme-ready') || root.classList.contains('no-accent-transition')) return;
  root.classList.add('theme-changing');
  if (changingTimer) clearTimeout(changingTimer);
  // One frame of slack so the class outlives the last frame of the tokens.
  changingTimer = setTimeout(() => { root.classList.remove('theme-changing'); changingTimer = null; }, THEME_TRANSITION_MS + 50);
}

const DEFAULT_PAIR = {
  accent: { r: 255, g: 77, b: 94 } as Rgb,
  accent2: { r: 255, g: 138, b: 92 } as Rgb,
};

/**
 * 'song' = follow the album art (default); 'custom' = a fixed colour set by the
 * user. `setAccentSource` is called by `appearance.ts` when settings change.
 */
let accentSource: 'song' | 'custom' = 'song';
let artworkGeneration = 0;
let artworkPresentation: ((url: string) => Promise<void>) | null = null;
/** Let the expanded player align its decoded images with the prepared accent. */
export function coordinateArtworkPresentation(handler: (url: string) => Promise<void>): () => void {
  artworkPresentation = handler;
  return () => { if (artworkPresentation === handler) artworkPresentation = null; };
}
export function setAccentSource(source: 'song' | 'custom'): void {
  if (source !== accentSource) artworkGeneration++;
  accentSource = source;
}

/**
 * The accent is a *fill* colour, so the same value that looks right on the
 * near-black theme reads too heavy on the light one. Track the theme here and
 * lighten the accent toward white when in light mode.
 */
let lightMode = false;
let current = { accent: DEFAULT_PAIR.accent, accent2: DEFAULT_PAIR.accent2 };
const SNAPSHOT_KEY = 'cherry.appearance';
let lastSnapshot = '';

/** Restore a small visual snapshot before mounting; settings remain authoritative. */
export function restoreStartupAppearance(): void {
  try {
    const saved = JSON.parse(localStorage.getItem(SNAPSHOT_KEY) ?? 'null');
    if (!saved || typeof saved.light !== 'boolean' || typeof saved.tinted !== 'boolean') return;
    const accent = typeof saved.accent === 'string' ? fromHex(saved.accent) : null;
    const accent2 = typeof saved.accent2 === 'string' ? fromHex(saved.accent2) : null;
    if (!accent || !accent2) return;
    current = { accent, accent2 };
    lightMode = saved.light;
    tinted = saved.tinted;
    document.documentElement.classList.toggle('light', lightMode);
    document.documentElement.classList.toggle('dark', !lightMode);
    applyAccent();
  } catch { /* Missing or unavailable storage must not block launch. */ }
}

function saveAppearanceSnapshot(): void {
  const snapshot = JSON.stringify({ accent: toHex(current.accent), accent2: toHex(current.accent2), light: lightMode, tinted });
  if (snapshot === lastSnapshot) return;
  try { localStorage.setItem(SNAPSHOT_KEY, snapshot); lastSnapshot = snapshot; } catch { /* Optional visual cache. */ }
}

const cache = new Map<string, Rgb | null>();
/** Bounded so a long listening session can't grow this without limit. */
const CACHE_MAX = 40;

function remember(artworkUrl: string, colour: Rgb | null): void {
  cache.set(artworkUrl, colour);
  while (cache.size > CACHE_MAX) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
}

/** Mix a colour toward white. */
function lighten(c: Rgb, amount: number): Rgb {
  return {
    r: c.r + (255 - c.r) * amount,
    g: c.g + (255 - c.g) * amount,
    b: c.b + (255 - c.b) * amount,
  };
}

/**
 * Write the current accent to the CSS variables, clamped for readability.
 *
 * `--color-accent` is a fill that white text sits on, so it is never allowed to
 * get too light. `--color-accent2` is mostly used as text, so it stays light
 * enough to read on the dark theme and dark enough to read on the light one.
 */
function applyAccent(preview = false): void {
  const root = document.documentElement.style;
  const accent = lightMode
    ? clampLuminance(lighten(current.accent, 0.15), 0.4, 0.62)
    : clampLuminance(current.accent, 0.28, 0.6);
  const accent2 = lightMode
    ? clampLuminance(current.accent2, 0.2, 0.55)
    : clampLuminance(current.accent2, 0.55, 1);
  const tokens: Record<string, string> = { '--color-accent': toHex(accent), '--color-accent2': toHex(accent2) };
  if (preview) {
    for (const [token, value] of Object.entries(tokens)) root.setProperty(token, value);
    return;
  }
  Object.assign(tokens, surfaceTint());
  // The same colours again (the next song from the same album, a repeat):
  // nothing would move, so skip the whole-window transition and its restyle.
  if (Object.entries(tokens).every(([token, value]) => root.getPropertyValue(token) === value)) {
    saveAppearanceSnapshot();
    return;
  }
  markThemeChanging();
  for (const [token, value] of Object.entries(tokens)) {
    if (value) root.setProperty(token, value); else root.removeProperty(token);
  }
  saveAppearanceSnapshot();
}

/** Called by `appearance.ts` when the light/dark theme changes. */
export function setLightMode(on: boolean): void {
  if (lightMode === on) return;
  lightMode = on;
  applyAccent();
}

/**
 * Neutral surface tokens and the base each is derived from per theme. When
 * "tinted surfaces" is on, each is mixed with the accent so the whole UI picks
 * up a hint of the album-art colour (Material-You style).
 */
const SURFACE_TOKENS: Record<string, { dark: string; light: string }> = {
  '--color-surface': { dark: '#050505', light: '#f4f4f5' },
  '--color-card': { dark: '#1c1c1c', light: '#ffffff' },
  '--color-elevated': { dark: '#1a1a1a', light: '#ffffff' },
  '--color-field': { dark: '#1a1a1a', light: '#ffffff' },
  '--color-popover': { dark: '#101010', light: '#ffffff' },
  '--color-art': { dark: '#1c1c1c', light: '#ededf0' },
};

let tinted = false;

/** Called by `appearance.ts` when the "tinted surfaces" option changes. */
export function setTinted(on: boolean): void {
  if (tinted === on) return;
  tinted = on;
  applyAccent();
}

/** The neutral surface tokens: accent-tinted values, or '' to restore the
 *  stylesheet's own. */
function surfaceTint(): Record<string, string> {
  // Light surfaces are near-white, where a little accent reads even less than on
  // the near-black dark surfaces, so they get a stronger mix.
  const amount = lightMode ? 0.13 : 0.1;
  const tokens: Record<string, string> = {};
  for (const [token, base] of Object.entries(SURFACE_TOKENS)) {
    const from = tinted ? fromHex(lightMode ? base.light : base.dark) : null;
    tokens[token] = from ? toHex(mix(from, current.accent, amount)) : '';
  }
  return tokens;
}

/** Set the accent (and its lighter companion) from an RGB colour. */
function setAccent(colour: Rgb, vivid: boolean, preview = false): void {
  const base = vivid ? vividify(colour) : colour;
  current = {
    accent: base,
    accent2: {
      r: Math.min(255, base.r * 1.25 + 30),
      g: Math.min(255, base.g * 1.25 + 30),
      b: Math.min(255, base.b * 1.25 + 30),
    },
  };
  applyAccent(preview);
}

/** Reset to the built-in accent (only meaningful while following the artwork). */
export function resetArtworkTheme(): void {
  artworkGeneration++;
  if (accentSource !== 'song') return;
  current = { accent: DEFAULT_PAIR.accent, accent2: DEFAULT_PAIR.accent2 };
  applyAccent();
}

/** Apply a fixed custom accent colour (hex). */
export function applyCustomAccent(hex: string): void {
  setAccent(fromHex(hex) ?? DEFAULT_PAIR.accent, false);
}

/** Lightweight drag preview; defer backdrop and surface tint until release. */
export function previewCustomAccent(hex: string): void {
  setAccent(fromHex(hex) ?? DEFAULT_PAIR.accent, false, true);
}

async function readArtworkColour(artworkUrl: string, current: () => boolean): Promise<Rgb | null> {
  const { invoke } = await import('$lib/desktop/core');
  const base64 = await invoke<string>('http_proxy_fetch_base64', { url: artworkUrl });
  if (!current()) return null;
  if (!base64) throw new Error('empty artwork');
  const image = new Image();
  const canvas = document.createElement('canvas');
  try {
    image.src = `data:image/jpeg;base64,${base64}`;
    await image.decode();
    if (!current()) return null;
    canvas.width = canvas.height = 24;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('no 2d context');
    context.drawImage(image, 0, 0, 24, 24);
    return dominantColour(context.getImageData(0, 0, 24, 24).data);
  } finally {
    // The presentation callback may wait for other artwork. Release decoded
    // pixels and the canvas backing store before waiting for that transition.
    image.removeAttribute('src');
    canvas.width = canvas.height = 0;
  }
}

/** Adopt the dominant colour of `artworkUrl` as the app accent. */
export async function applyArtworkTheme(artworkUrl: string): Promise<void> {
  if (accentSource !== 'song') return;
  const generation = ++artworkGeneration;
  async function commit(colour: Rgb | null) {
    if (generation !== artworkGeneration || accentSource !== 'song') return;
    await artworkPresentation?.(artworkUrl);
    if (generation !== artworkGeneration || accentSource !== 'song') return;
    if (colour) setAccent(colour, true);
    else resetArtworkTheme();
  }
  if (!artworkUrl || !isDesktop()) {
    await commit(null);
    return;
  }
  if (cache.has(artworkUrl)) {
    const cached = cache.get(artworkUrl);
    await commit(cached ?? null);
    return;
  }

  try {
    const current = () => generation === artworkGeneration && accentSource === 'song';
    const colour = await readArtworkColour(artworkUrl, current);
    if (!current()) return;
    remember(artworkUrl, colour);
    await commit(colour);
  } catch (e) {
    // Artwork may be unavailable or undecodable; the default theme still works.
    // eslint-disable-next-line no-console
    console.warn('[cherry] could not theme from artwork:', e);
    remember(artworkUrl, null);
    await commit(null);
  }
}
