import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';

// The UI font is Onest (Latin + Cyrillic) with bundled Japanese, Korean and
// Chinese faces behind it. Each face must be imported (so Vite bundles its WOFF2 slices into
// dist/, which packaging ships), be a declared dependency and be credited in
// About. Tests run from the project root.
const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');
const faces: { family: string; pkg: string; css?: string; credit: string }[] = [
  { family: 'Onest Variable', pkg: '@fontsource-variable/onest', credit: 'Onest' },
  { family: 'M PLUS 2 Variable', pkg: '@fontsource-variable/m-plus-2', credit: 'M PLUS 2' },
  // Pretendard also has kana, so it must come after M PLUS 2.
  { family: 'Pretendard Variable', pkg: 'pretendard', css: 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css', credit: 'Pretendard' },
  { family: 'Noto Sans SC Variable', pkg: '@fontsource-variable/noto-sans-sc', credit: 'Noto Sans SC' },
];

function fontStack(): string[] {
  const match = read('src/app.css').match(/--font-sans:\s*([^;]+);/);
  return (match?.[1] ?? '').split(',').map(f => f.trim().replace(/^'|'$/g, ''));
}

it('puts Onest first, then the CJK faces, then system fallbacks', () => {
  const stack = fontStack();
  expect(stack.slice(0, faces.length)).toEqual(faces.map(f => f.family));
  expect(stack.at(-1)).toBe('sans-serif');
  expect(stack.join(',')).not.toMatch(/roboto|gabarito/i);
});

it('bundles, declares and credits every bundled face', () => {
  const main = read('src/main.ts');
  const pkg = JSON.parse(read('package.json')) as { dependencies: Record<string, string> };
  const about = read('src/lib/ui/views/settings/AboutSettings.svelte');
  for (const face of faces) {
    expect(main).toContain(`import '${face.css ?? face.pkg}';`);
    expect(pkg.dependencies[face.pkg]).toBeTruthy();
    expect(about).toContain(`name: '${face.credit}', use: `);
  }
  expect(main).not.toContain('gabarito');
});
