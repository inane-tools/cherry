import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { videoControls } from './videoControls';

let node: HTMLDivElement;
let chrome: HTMLElement;
let button: HTMLButtonElement;
let action: ReturnType<typeof videoControls>;
const idle = () => node.hasAttribute('data-video-idle');
beforeEach(() => {
  vi.useFakeTimers();
  node = document.createElement('div');
  node.innerHTML = '<header data-video-controls><button>Control</button></header><div data-background></div>';
  document.body.appendChild(node);
  chrome = node.querySelector('header')!; button = node.querySelector('button')!;
});
afterEach(() => { action?.destroy(); node.remove(); vi.useRealTimers(); });

it('keeps audio, paused video and other non-enabled views visible', () => {
  action = videoControls(node, { enabled: false });
  vi.advanceTimersByTime(30000);
  expect(idle()).toBe(false);
  action.update({ enabled: true }); vi.advanceTimersByTime(1000);
  action.update({ enabled: false }); vi.advanceTimersByTime(10000);
  expect(idle()).toBe(false); expect(chrome.inert).toBe(false);
});

it('hides idle video chrome without letting playback-clock updates restart the timer', () => {
  action = videoControls(node, { enabled: true });
  for (let i = 0; i < 30; i++) { action.update({ enabled: true }); vi.advanceTimersByTime(100); }
  expect(idle()).toBe(true); expect(chrome.inert).toBe(true);
  expect(chrome.getAttribute('aria-hidden')).toBe('true');
  node.dispatchEvent(new MouseEvent('pointermove', { bubbles: true }));
  expect(idle()).toBe(false); expect(chrome.inert).toBe(false);
  expect(chrome.hasAttribute('aria-hidden')).toBe(false);
  vi.advanceTimersByTime(2399); expect(idle()).toBe(false);
  vi.advanceTimersByTime(1); expect(idle()).toBe(true);
});

it('holds controls visible while hovering, then hides after leaving', () => {
  action = videoControls(node, { enabled: true });
  button.dispatchEvent(new MouseEvent('pointerover', { bubbles: true }));
  vi.advanceTimersByTime(10000); expect(idle()).toBe(false);
  node.dispatchEvent(new MouseEvent('pointerleave'));
  vi.advanceTimersByTime(2400); expect(idle()).toBe(true);
});

it('reveals controls for keyboard users and keeps focused controls accessible', () => {
  action = videoControls(node, { enabled: true });
  vi.advanceTimersByTime(2400); expect(idle()).toBe(true);
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab' }));
  expect(chrome.inert).toBe(false);
  button.focus(); vi.advanceTimersByTime(10000);
  expect(idle()).toBe(false);
  node.dispatchEvent(new MouseEvent('pointermove', { bubbles: true }));
  vi.advanceTimersByTime(2400); expect(idle()).toBe(true);
});

it('does not hide an open dropdown or timer menu; closing it starts a fresh idle period', async () => {
  action = videoControls(node, { enabled: true });
  button.setAttribute('aria-expanded', 'true'); await Promise.resolve();
  vi.advanceTimersByTime(10000); expect(idle()).toBe(false);
  button.setAttribute('aria-expanded', 'false'); await Promise.resolve();
  vi.advanceTimersByTime(2300); expect(idle()).toBe(false);
  vi.advanceTimersByTime(100); expect(idle()).toBe(true);
});

it('restores visible controls and clears scheduled work on destruction', () => {
  action = videoControls(node, { enabled: true });
  vi.advanceTimersByTime(2400); expect(idle()).toBe(true);
  action.destroy(); vi.advanceTimersByTime(10000);
  expect(idle()).toBe(false); expect(chrome.inert).toBe(false);
});

it('can hide sooner and as soon as the pointer leaves, like YouTube’s player', () => {
  action = videoControls(node, { enabled: true, idleMs: 1500, hideOnLeave: true });
  node.dispatchEvent(new MouseEvent('pointermove', { bubbles: true }));
  vi.advanceTimersByTime(1499); expect(idle()).toBe(false);
  vi.advanceTimersByTime(1); expect(idle()).toBe(true);
  node.dispatchEvent(new MouseEvent('pointermove', { bubbles: true }));
  expect(idle()).toBe(false);
  node.dispatchEvent(new MouseEvent('pointerleave'));
  expect(idle()).toBe(true);
  // An open menu still keeps them up.
  node.dispatchEvent(new MouseEvent('pointermove', { bubbles: true }));
  button.setAttribute('aria-expanded', 'true');
  node.dispatchEvent(new MouseEvent('pointerleave'));
  expect(idle()).toBe(false);
});

it('can take the whole shell as the player, hiding the title bar with the controls', () => {
  const shell = document.createElement('div'); shell.dataset.pageContent = '';
  const bar = document.createElement('header'); bar.setAttribute('data-video-controls', '');
  const barButton = document.createElement('button'); bar.append(barButton);
  shell.append(bar, node); document.body.append(shell);
  action = videoControls(node, { enabled: true, idleMs: 1500, hideOnLeave: true, shell: true });
  vi.advanceTimersByTime(1500);
  expect(shell.hasAttribute('data-video-idle')).toBe(true);
  expect(bar.inert).toBe(true);
  // Moving over the title bar counts as being in the player.
  shell.dispatchEvent(new MouseEvent('pointermove', { bubbles: true }));
  expect(bar.inert).toBe(false);
  barButton.dispatchEvent(new MouseEvent('pointerover', { bubbles: true }));
  vi.advanceTimersByTime(10000);
  expect(shell.hasAttribute('data-video-idle')).toBe(false);
  // Leaving the window hides everything at once.
  shell.dispatchEvent(new MouseEvent('pointerleave'));
  expect(shell.hasAttribute('data-video-idle')).toBe(true);
  action.destroy();
  expect(shell.hasAttribute('data-video-idle')).toBe(false);
  expect(bar.inert).toBe(false);
  shell.remove();
});

it('keeps the controls up while the pointer is on the title bar, whose drag region sends no events', () => {
  const shell = document.createElement('div'); shell.dataset.pageContent = '';
  const bar = document.createElement('header'); bar.setAttribute('data-video-controls', ''); bar.setAttribute('data-titlebar', '');
  vi.spyOn(bar, 'getBoundingClientRect').mockReturnValue({ top: 0, bottom: 48 } as DOMRect);
  shell.append(bar, node); document.body.append(shell);
  action = videoControls(node, { enabled: true, idleMs: 1500, hideOnLeave: true, shell: true });
  // Moving up into the bar: the page sees the pointer "leave" at the top.
  shell.dispatchEvent(new MouseEvent('pointermove', { clientY: 60 }));
  shell.dispatchEvent(new MouseEvent('pointerleave', { clientY: 30 }));
  vi.advanceTimersByTime(10000);
  expect(shell.hasAttribute('data-video-idle')).toBe(false);
  // Back in the video and still: hides as usual.
  shell.dispatchEvent(new MouseEvent('pointermove', { clientY: 400 }));
  vi.advanceTimersByTime(1500);
  expect(shell.hasAttribute('data-video-idle')).toBe(true);
  // Hidden: moving to the top brings it back (the bar is no drag region then).
  shell.dispatchEvent(new MouseEvent('pointermove', { clientY: 20 }));
  expect(shell.hasAttribute('data-video-idle')).toBe(false);
  vi.advanceTimersByTime(10000);
  expect(shell.hasAttribute('data-video-idle')).toBe(false);
  // Leaving the window over the top edge still hides at once.
  shell.dispatchEvent(new MouseEvent('pointermove', { clientY: 400 }));
  shell.dispatchEvent(new MouseEvent('pointerleave', { clientY: -2 }));
  expect(shell.hasAttribute('data-video-idle')).toBe(true);
  action.destroy(); shell.remove();
});

it('hides once the pointer leaves the window from the title bar, which the page cannot see', async () => {
  const shell = document.createElement('div'); shell.dataset.pageContent = '';
  const bar = document.createElement('header'); bar.setAttribute('data-video-controls', ''); bar.setAttribute('data-titlebar', '');
  vi.spyOn(bar, 'getBoundingClientRect').mockReturnValue({ top: 0, bottom: 48 } as DOMRect);
  shell.append(bar, node); document.body.append(shell);
  let inside = true;
  const cursorInside = vi.fn(async () => inside);
  action = videoControls(node, { enabled: true, idleMs: 1500, hideOnLeave: true, shell: true, cursorInside });
  shell.dispatchEvent(new MouseEvent('pointerleave', { clientY: 30 }));
  await vi.advanceTimersByTimeAsync(1000);
  expect(cursorInside).toHaveBeenCalled();
  expect(shell.hasAttribute('data-video-idle')).toBe(false);
  // Off the window from the bar: the next check hides everything.
  inside = false;
  await vi.advanceTimersByTimeAsync(300);
  expect(shell.hasAttribute('data-video-idle')).toBe(true);
  // And it stops asking.
  const calls = cursorInside.mock.calls.length;
  await vi.advanceTimersByTimeAsync(2000);
  expect(cursorInside.mock.calls.length).toBe(calls);
  action.destroy(); shell.remove();
});

it('hides after leaving through the drag region from a title-bar button', async () => {
  const node = document.createElement('div');
  const shell = document.createElement('div'); shell.dataset.pageContent = '';
  const bar = document.createElement('header'); bar.setAttribute('data-video-controls', ''); bar.setAttribute('data-titlebar', '');
  const back = document.createElement('button'); bar.append(back);
  vi.spyOn(bar, 'getBoundingClientRect').mockReturnValue({ top: 0, bottom: 48 } as DOMRect);
  shell.append(bar, node); document.body.append(shell);
  let inside = true;
  action = videoControls(node, { enabled: true, idleMs: 1500, hideOnLeave: true, shell: true, cursorInside: async () => inside });
  // Over Back, then onto the drag region (no more events), then off the window.
  back.dispatchEvent(new MouseEvent('pointerover', { clientY: 20, bubbles: true }));
  await vi.advanceTimersByTimeAsync(2000);
  expect(shell.hasAttribute('data-video-idle')).toBe(false);
  inside = false;
  await vi.advanceTimersByTimeAsync(300);
  expect(shell.hasAttribute('data-video-idle')).toBe(true);
  action.destroy(); shell.remove();
});

it('still hides when the cursor check is unavailable', async () => {
  const node = document.createElement('div');
  const shell = document.createElement('div'); shell.dataset.pageContent = '';
  const bar = document.createElement('header'); bar.setAttribute('data-video-controls', ''); bar.setAttribute('data-titlebar', '');
  vi.spyOn(bar, 'getBoundingClientRect').mockReturnValue({ top: 0, bottom: 48 } as DOMRect);
  shell.append(bar, node); document.body.append(shell);
  action = videoControls(node, { enabled: true, idleMs: 1500, hideOnLeave: true, shell: true, cursorInside: () => Promise.reject(new Error('Desktop feature not ported')) });
  shell.dispatchEvent(new MouseEvent('pointerleave', { clientY: 30 }));
  await vi.advanceTimersByTimeAsync(3500);
  expect(shell.hasAttribute('data-video-idle')).toBe(true);
  action.destroy(); shell.remove();
});

it('does not poll the cursor from the title bar while auto-hide is off', async () => {
  const node = document.createElement('div');
  const shell = document.createElement('div'); shell.dataset.pageContent = '';
  const bar = document.createElement('header'); bar.setAttribute('data-video-controls', ''); bar.setAttribute('data-titlebar', '');
  vi.spyOn(bar, 'getBoundingClientRect').mockReturnValue({ top: 0, bottom: 48 } as DOMRect);
  shell.append(bar, node); document.body.append(shell);
  const cursorInside = vi.fn(async () => true);
  // The audio-only big player: the title bar is player chrome, but nothing hides.
  action = videoControls(node, { enabled: false, idleMs: 1500, hideOnLeave: true, shell: true, cursorInside });
  shell.dispatchEvent(new MouseEvent('pointerleave', { clientY: 30 }));
  await vi.advanceTimersByTimeAsync(2000);
  expect(cursorInside).not.toHaveBeenCalled();
  // Turned off while the pointer rests on the bar: the poll stops too.
  action.update({ enabled: true, idleMs: 1500, hideOnLeave: true, shell: true, cursorInside });
  shell.dispatchEvent(new MouseEvent('pointerleave', { clientY: 30 }));
  await vi.advanceTimersByTimeAsync(600);
  expect(cursorInside).toHaveBeenCalled();
  action.update({ enabled: false, idleMs: 1500, hideOnLeave: true, shell: true, cursorInside });
  const calls = cursorInside.mock.calls.length;
  await vi.advanceTimersByTimeAsync(2000);
  expect(cursorInside.mock.calls.length).toBe(calls);
  expect(shell.hasAttribute('data-video-idle')).toBe(false);
  action.destroy(); shell.remove();
});
