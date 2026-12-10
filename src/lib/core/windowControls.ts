/** Which desktop shell the window runs in ('other' is the web build). */
export type DesktopPlatform = 'windows' | 'macos' | 'linux' | 'other';

export interface WindowControlsLayout {
  platform: DesktopPlatform;
  /** The "window controls" setting: Cherry draws (or reserves) caption buttons. */
  windowControls: boolean;
  /** Linux overlay insets measured by nativeTitlebar.ts, in CSS pixels. */
  nativeLeft: number;
  nativeRight: number;
}

/** Whether window controls sit in the title bar on this side of the window:
 *  macOS traffic lights on the left, Windows captions on the right, and on
 *  Linux wherever the window manager's overlay reserves room. */
export function windowControlsOnSide(side: 'left' | 'right', layout: WindowControlsLayout): boolean {
  if (!layout.windowControls) return false;
  switch (layout.platform) {
    case 'macos': return side === 'left';
    case 'windows': return side === 'right';
    case 'linux': return (side === 'left' ? layout.nativeLeft : layout.nativeRight) > 0;
    default: return false;
  }
}
