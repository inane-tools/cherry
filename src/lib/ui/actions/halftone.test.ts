import { describe, expect, it } from 'vitest';
import { cellLevels, coverRect } from './halftone';
import { citySlug, cityPhotoFor } from '$lib/app/services/cityPhotos';
import { releaseCodename } from '$lib/app/services/release';

describe('city halftone', () => {
  it('inverts the photo, darkest cells strongest, stretched so a dull photo still has contrast', () => {
    const px = new Uint8ClampedArray([100, 100, 100, 255, 150, 150, 150, 255, 125, 125, 125, 255]);
    expect([...cellLevels(px, 3)]).toEqual([1, 0, 0.5]);
  });

  it('covers the grid with the photo, centred on its focus and kept inside it', () => {
    // A 4:3 photo on a wide 100×20 grid: full width, a band of rows at the focus.
    const r = coverRect(400, 300, 100, 20, 0.7);
    expect(r.sx).toBe(0);
    expect(r.sw).toBe(400);
    expect(r.sh).toBe(80);
    expect(r.sy).toBe(170); // 0.7 × 300 − 40
    expect(coverRect(400, 300, 100, 20, 1).sy).toBe(220); // clamped to the bottom
  });

  it('finds the bundled photo by codename, and none for a city without one', () => {
    expect(citySlug('Yūbari')).toBe('yubari');
    expect(citySlug('Ōita')).toBe('oita');
    const wakkanai = cityPhotoFor('Wakkanai')!;
    expect(wakkanai.url).toMatch(/wakkanai\.webp/);
    expect(wakkanai.license).toBe('CC BY-SA 4.0');
    expect(cityPhotoFor('Nayoro')).toBeNull();
  });

  it('has a credited photo for every codename from 2.4 (Wakkanai) on, and no uncredited files', () => {
    const missing: string[] = [];
    let count = 0;
    for (let major = 2; major < 10; major++) {
      for (let minor = major === 2 ? 4 : 0; minor < 10; minor++) {
        const codename = releaseCodename(`${major}.${minor}.0`);
        if (!codename) break;
        count++;
        const photo = cityPhotoFor(codename);
        if (!photo || !photo.author || !photo.license || !photo.source.startsWith('https://commons.wikimedia.org/wiki/File:')) missing.push(codename);
      }
    }
    expect(missing).toEqual([]);
    expect(count).toBe(24);
    const files = Object.keys(import.meta.glob('$lib/assets/cities/*.webp'));
    expect(files).toHaveLength(24);
  });
});
