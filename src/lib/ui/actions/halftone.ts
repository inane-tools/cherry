/**
 * A still photo drawn as a grid of dots in the accent colour, inverted:
 * darker parts of the photo (buildings, hills) get bigger, stronger dots and a
 * bright sky stays empty, so the city reads as a lit skyline on the dark page. It is drawn once, and again only
 * when the canvas is resized or the accent changes, so nothing runs while the
 * page just sits there.
 */

/** CSS pixels per dot cell. */
export const CELL = 7;

/**
 * Dot strength per cell (0–1): the photo's darkness, stretched to the visible
 * cells' range so a dull, overcast photo still spans light to dark, from
 * greyscale pixel values already scaled to one pixel per cell.
 */
export function cellLevels(pixels: Uint8ClampedArray, cells: number): Float32Array {
  const levels = new Float32Array(cells);
  let lo = 255, hi = 0;
  for (let i = 0; i < cells; i++) {
    const v = pixels[i * 4]; // greyscale: red is enough
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  const span = Math.max(1, hi - lo);
  for (let i = 0; i < cells; i++) levels[i] = (hi - pixels[i * 4]) / span;
  return levels;
}

/** The part of the photo shown, scaled to cover the grid, centred on focusY. */
export function coverRect(imgW: number, imgH: number, cols: number, rows: number, focusY: number) {
  const scale = Math.max(cols / imgW, rows / imgH);
  const sw = cols / scale, sh = rows / scale;
  const sx = (imgW - sw) / 2;
  const sy = Math.min(imgH - sh, Math.max(0, focusY * imgH - sh / 2));
  return { sx, sy, sw, sh };
}

function parseHex(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  const n = m ? parseInt(m[1], 16) : 0xff4d5e;
  return [n >> 16, (n >> 8) & 255, n & 255];
}

const accentNow = () => document.documentElement.style.getPropertyValue('--color-accent') || getComputedStyle(document.documentElement).getPropertyValue('--color-accent');

/** Svelte action: draw `src` as tinted dots, filling the canvas. */
export function halftone(canvas: HTMLCanvasElement, params: { src: string; focusY: number }) {
  const g = canvas.getContext('2d');
  if (!g) return {};
  let image: HTMLImageElement | null = null;
  let accent = '';
  let size = '';
  let { src, focusY } = params;

  function draw() {
    if (!image) return;
    const dpr = devicePixelRatio || 1;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const cols = Math.ceil(w / CELL), rows = Math.ceil(h / CELL);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    size = `${w}x${h}`;
    accent = accentNow().trim();

    // Scale the photo down to one pixel per cell, then read the brightness.
    const sample = document.createElement('canvas');
    sample.width = cols;
    sample.height = rows;
    const s = sample.getContext('2d', { willReadFrequently: true })!;
    const { sx, sy, sw, sh } = coverRect(image.naturalWidth, image.naturalHeight, cols, rows, focusY);
    s.drawImage(image, sx, sy, sw, sh, 0, 0, cols, rows);
    const levels = cellLevels(s.getImageData(0, 0, cols, rows).data, cols * rows);

    const [r, gr, b] = parseHex(accent);
    const cell = CELL * dpr;
    g!.clearRect(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < levels.length; i++) {
      const v = levels[i];
      if (v < 0.08) continue;
      const radius = cell * 0.45 * Math.sqrt(v);
      g!.fillStyle = `rgba(${r}, ${gr}, ${b}, ${(0.25 + 0.75 * v).toFixed(3)})`;
      g!.beginPath();
      g!.arc(((i % cols) + 0.5) * cell, (((i / cols) | 0) + 0.5) * cell, radius, 0, Math.PI * 2);
      g!.fill();
    }
    canvas.dataset.ready = '';
  }

  function load() {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => { image = img; draw(); };
    img.onerror = () => console.warn('[about] Could not load the city photo');
    img.src = src;
  }

  // Redraw on a new size, or when the accent changes (a new song's colours).
  const ro = new ResizeObserver(() => { if (`${canvas.clientWidth}x${canvas.clientHeight}` !== size) draw(); });
  ro.observe(canvas);
  const mo = new MutationObserver(() => { if (accentNow().trim() !== accent) draw(); });
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ['style', 'class'] });
  load();

  return {
    update(next: { src: string; focusY: number }) {
      focusY = next.focusY;
      if (next.src !== src) { src = next.src; load(); } else draw();
    },
    destroy() { ro.disconnect(); mo.disconnect(); },
  };
}
