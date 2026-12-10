import { afterEach, expect, it } from 'vitest';
import { buildLabel, buildNumber, versionName } from './release';

afterEach(() => { delete (globalThis as Record<string, unknown>).__CHERRY_BUILD_NUMBER__; });

it('names a version with its codename', () => {
  expect(versionName('2.3.1')).toBe('2.3.1 Nayoro');
  expect(versionName('2.4.0')).toBe('2.4.0 Wakkanai');
  expect(versionName('99.0.0')).toBe('99.0.0');
});

it('reads the injected build number, empty where Vite did not define it', () => {
  expect(buildNumber()).toBe('');
  expect(buildLabel()).toBe('');
  Object.assign(globalThis, { __CHERRY_BUILD_NUMBER__: '417' });
  expect(buildNumber()).toBe('417');
  expect(buildLabel()).toBe('Build 417');
  expect(buildLabel('abc1234')).toBe('Build abc1234');
});
