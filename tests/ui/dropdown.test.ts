import { afterEach, expect, it } from 'vitest';
import { mount, unmount, flushSync } from 'svelte';
import Dropdown from '../../src/lib/ui/components/Dropdown.svelte';

let component: ReturnType<typeof mount> | undefined;
afterEach(() => { if (component) unmount(component); component = undefined; document.body.innerHTML = ''; });

it('colours the player dropdown arrow like its label', () => {
  const target = document.createElement('div'); document.body.append(target);
  component = mount(Dropdown, { target, props: { value: 'a', options: [{ value: 'a', label: '1080p' }], variant: 'player', ariaLabel: 'Video quality' } });
  flushSync();
  const caret = target.querySelector('button i.ph-caret-down')!;
  // Inherits the button's text colour instead of a dimmer grey.
  expect(caret.classList.contains('text-zinc-500')).toBe(false);
  expect(caret.classList.contains('text-current')).toBe(true);
});
