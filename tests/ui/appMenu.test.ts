import { expect, it, vi } from 'vitest';
import { mount, unmount, tick } from 'svelte';
import AppMenu from '../../src/lib/ui/components/AppMenu.svelte';

it('anchors to its trigger, displays version, navigates by keyboard and dispatches once', async () => {
  const target = document.createElement('div');
  const anchor = document.createElement('button');
  document.body.append(target, anchor);
  vi.spyOn(anchor, 'getBoundingClientRect').mockReturnValue({ left: 500, right: 532, top: 20, bottom: 52, width: 32, height: 32 } as DOMRect);
  const action = vi.fn(), onclose = vi.fn();
  const component = mount(AppMenu, { target, props: {
    anchor, label: 'Main menu', branded: true, footer: 'v2.0.0 · Furano', onclose,
    items: [
      { label: 'Your profile', icon: 'ph ph-user', avatar: 'https://example.test/avatar.png', disabled: true, action },
      { label: 'Settings', icon: 'ph ph-gear-six', action },
      { label: 'Quit Cherry', icon: 'ph ph-sign-out', action },
    ],
  } });
  try {
    await tick();
    const menu = document.querySelector<HTMLElement>('[data-app-menu]')!;
    expect(target.querySelector('[role="menu"]')).toBeNull();
    expect(menu.style.top).toBe('58px');
    expect(menu.textContent).toContain('v2.0.0 · Furano');
    expect(menu.querySelector('img[alt="Cherry"]')).not.toBeNull();
    expect(menu.querySelector('img[alt="inane"]')).toBeNull();
    expect(menu.querySelector('button img')?.getAttribute('src')).toBe('https://example.test/avatar.png');
    const buttons = menu.querySelectorAll('button');
    expect(document.activeElement).toBe(buttons[1]);
    buttons[1].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(document.activeElement).toBe(buttons[2]);
    buttons[2].click();
    expect(onclose).toHaveBeenCalledOnce(); expect(action).toHaveBeenCalledOnce();
    expect(document.activeElement).toBe(anchor);
  } finally { await unmount(component); target.remove(); anchor.remove(); }
});

it('dismisses on outside pointer interaction and when another anchored menu opens', async () => {
  const target = document.createElement('div'); const anchor = document.createElement('button');
  document.body.append(target, anchor);
  const onclose = vi.fn();
  const props = { anchor, onclose, items: [{ label: 'New folder', icon: 'ph ph-folder-plus', action: vi.fn() }] };
  const first = mount(AppMenu, { target, props }); await tick();
  const second = mount(AppMenu, { target, props: { ...props, onclose: vi.fn() } });
  try {
    await tick(); expect(onclose).toHaveBeenCalledOnce();
    document.body.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
    expect(onclose).toHaveBeenCalledTimes(2);
  } finally { await unmount(first); await unmount(second); target.remove(); anchor.remove(); }
});

it('draws a divider above a separated item and a local picture in place of an icon', async () => {
  const target = document.createElement('div'); const anchor = document.createElement('button');
  document.body.append(target, anchor);
  const component = mount(AppMenu, { target, props: { anchor, onclose: vi.fn(), items: [
    { label: 'Profile', icon: 'ph ph-user' },
    { label: 'About Cherry', icon: 'ph ph-info', image: '/logo.png', separated: true },
  ] } });
  try {
    await tick();
    const menu = document.querySelector<HTMLElement>('[data-app-menu]')!;
    const [profile, about] = menu.querySelectorAll('button');
    const separator = menu.querySelector('[role=separator]')!;
    expect(profile.compareDocumentPosition(separator) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(separator.nextElementSibling).toBe(about);
    expect(about.querySelector('img')?.getAttribute('src')).toBe('/logo.png');
    expect(about.querySelector('i')).toBeNull();
  } finally { await unmount(component); target.remove(); anchor.remove(); }
});

it('lays every row out alike, fits its height to a submenu, and reserves the check slot', async () => {
  const target = document.createElement('div'); const anchor = document.createElement('button');
  document.body.append(target, anchor);
  const pick = vi.fn();
  const component = mount(AppMenu, { target, props: { anchor, onclose: vi.fn(), items: [
    { label: 'Profile', icon: 'ph ph-user' },
    { label: 'Switch account', icon: 'ph ph-users', submenu: [
      { label: 'Main', icon: 'ph ph-user', checked: true, action: pick },
      { label: 'Brand', icon: 'ph ph-user', checked: false, action: pick },
    ] },
    { label: 'Settings', icon: 'ph ph-gear-six', separated: true },
    { label: 'About Cherry', icon: 'ph ph-info' },
  ] } });
  try {
    await tick();
    const menu = document.querySelector<HTMLElement>('[data-app-menu]')!;
    // One row layout: every row has the 20px icon slot first.
    for (const row of menu.querySelectorAll('button')) {
      expect(row.classList.contains('menu-row')).toBe(true);
      expect(row.firstElementChild!.classList.contains('menu-slot')).toBe(true);
    }
    // The submenu's caret sits in the same slot as an icon.
    const opener = [...menu.querySelectorAll('button')].find(b => b.textContent?.trim() === 'Switch account')!;
    expect(opener.lastElementChild!.classList.contains('menu-slot')).toBe(true);
    // The menu fits the submenu's height rather than holding the taller one
    // (it eases there with normal motion; the test setup asks for reduced
    // motion, where it simply takes the new size).
    let height = 200;
    Object.defineProperty(menu, 'offsetHeight', { configurable: true, get: () => height });
    opener.click(); height = 120; await new Promise(resolve => setTimeout(resolve, 0));
    expect(menu.style.minHeight).toBe('');
    expect(menu.style.height).toBe('');
    const back = menu.querySelector<HTMLButtonElement>('[data-app-submenu-back]')!;
    expect(back.firstElementChild!.classList.contains('menu-slot')).toBe(true);
    // Radio rows keep the trailing slot whether checked or not.
    const radios = [...menu.querySelectorAll('[role="menuitemradio"]')];
    expect(radios.map(r => r.lastElementChild!.classList.contains('menu-slot'))).toEqual([true, true]);
    expect(radios.map(r => !!r.querySelector('.ph-check'))).toEqual([true, false]);
    back.click(); await tick();
    expect(menu.style.minHeight).toBe('');
    expect(menu.textContent).toContain('Settings');
  } finally { await unmount(component); target.remove(); anchor.remove(); }
});

it('stays open and follows its anchor when the page scrolls', async () => {
  const target = document.createElement('div'); const anchor = document.createElement('button');
  const page = document.createElement('div');
  document.body.append(target, anchor, page);
  let top = 20;
  vi.spyOn(anchor, 'getBoundingClientRect').mockImplementation(() => ({ left: 500, right: 532, top, bottom: top + 32, width: 32, height: 32 } as DOMRect));
  const onclose = vi.fn();
  const component = mount(AppMenu, { target, props: { anchor, onclose, items: [{ label: 'Settings', icon: 'ph ph-gear-six' }] } });
  try {
    await tick();
    const menu = document.querySelector<HTMLElement>('[data-app-menu]')!;
    expect(menu.style.top).toBe('58px');
    top = 120;
    page.dispatchEvent(new Event('scroll', { bubbles: false }));
    document.dispatchEvent(new Event('scroll'));
    expect(onclose).not.toHaveBeenCalled();
    expect(menu.style.top).toBe('158px');
  } finally { await unmount(component); target.remove(); anchor.remove(); page.remove(); }
});
