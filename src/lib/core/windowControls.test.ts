import { describe, expect, it } from 'vitest';
import { windowControlsOnSide, type WindowControlsLayout } from './windowControls';

const layout = (patch: Partial<WindowControlsLayout>): WindowControlsLayout =>
  ({ platform: 'other', windowControls: true, nativeLeft: 0, nativeRight: 0, ...patch });

describe('windowControlsOnSide', () => {
  it('puts macOS traffic lights on the left and Windows captions on the right', () => {
    expect(windowControlsOnSide('left', layout({ platform: 'macos' }))).toBe(true);
    expect(windowControlsOnSide('right', layout({ platform: 'macos' }))).toBe(false);
    expect(windowControlsOnSide('left', layout({ platform: 'windows' }))).toBe(false);
    expect(windowControlsOnSide('right', layout({ platform: 'windows' }))).toBe(true);
  });

  it('follows the measured overlay on Linux', () => {
    expect(windowControlsOnSide('left', layout({ platform: 'linux', nativeLeft: 80 }))).toBe(true);
    expect(windowControlsOnSide('right', layout({ platform: 'linux', nativeLeft: 80 }))).toBe(false);
    expect(windowControlsOnSide('right', layout({ platform: 'linux', nativeRight: 96 }))).toBe(true);
    expect(windowControlsOnSide('left', layout({ platform: 'linux' }))).toBe(false);
  });

  it('finds none with window controls turned off or in the web build', () => {
    expect(windowControlsOnSide('right', layout({ platform: 'windows', windowControls: false }))).toBe(false);
    expect(windowControlsOnSide('left', layout({ platform: 'macos', windowControls: false }))).toBe(false);
    expect(windowControlsOnSide('left', layout({}))).toBe(false);
    expect(windowControlsOnSide('right', layout({}))).toBe(false);
  });
});
