import { afterEach, expect, it, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import CollectionHeading from '../../src/lib/ui/components/CollectionHeading.svelte';

let target: HTMLElement;
let component: ReturnType<typeof mount> | undefined;
afterEach(() => { if (component) unmount(component); component = undefined; target?.remove(); });
function render(props: Record<string, unknown>) {
  target = document.createElement('div'); document.body.append(target);
  component = mount(CollectionHeading, { target, props: props as never }); flushSync();
}

it('shows the kind and the counts as separate chips instead of an eyebrow', () => {
  render({ kind: 'Album', title: 'Record', meta: ['2024', '12 songs', '45 min'], description: 'Notes' });
  expect(target.querySelector('h1')!.textContent).toBe('Record');
  // The chips sit above the title.
  expect(target.querySelector('h1')!.previousElementSibling!.contains(target.querySelector('[data-collection-kind]'))).toBe(true);
  const meta = target.querySelector<HTMLElement>('[data-collection-meta]')!;
  // Spacing comes from margins, so compare the parts and separators.
  expect([...meta.children].map(part => part.textContent!.trim())).toEqual(['2024', '·', '12 songs', '·', '45 min']);
  // The kind is its own chip, before the counts; chip text is bold.
  const kind = target.querySelector<HTMLElement>('[data-collection-kind]')!;
  expect(kind.textContent).toBe('Album');
  expect(kind.nextElementSibling!.matches('[data-collection-meta-chip]')).toBe(true);
  expect(kind.classList.contains('font-semibold')).toBe(true);
  expect(meta.closest('[data-collection-meta-chip]')!.classList.contains('font-semibold')).toBe(true);
  expect(target.textContent).toContain('Notes');
});

it('shows the meta and then the creator as chips, the creator with a tiny avatar', () => {
  render({ kind: 'Playlist', title: 'Mine', creator: 'Someone', creatorAvatar: 'https://image.test/a.jpg', meta: ['3 songs'] });
  const label = target.querySelector<HTMLElement>('[data-creator]')!;
  expect(label.textContent!.trim()).toBe('Someone');
  expect(label.querySelector('[data-creator-avatar]')).not.toBeNull();
  const meta = target.querySelector<HTMLElement>('[data-collection-meta]')!;
  const chip = target.querySelector<HTMLElement>('[data-collection-meta-chip]')!;
  expect(chip.contains(meta)).toBe(true);
  expect(chip.classList.contains('rounded-full')).toBe(true);
  expect(chip.nextElementSibling).toBe(label);
  expect([...meta.children].map(part => part.textContent!.trim())).toEqual(['3 songs']);
  expect(label.className).toContain('font-semibold');
  expect(label.tagName).toBe('SPAN');
  unmount(component!); target.remove();
  // No avatar: the initial instead; with a handler it is a button.
  const open = vi.fn();
  render({ kind: 'Album', title: 'Record', creator: 'Band', onCreator: open, meta: [] });
  const button = target.querySelector<HTMLButtonElement>('button[data-creator]')!;
  expect(button.querySelector('[data-creator-avatar]')).toBeNull();
  expect(button.textContent).toContain('B');
  button.click();
  expect(open).toHaveBeenCalledOnce();
  unmount(component!); target.remove();
  render({ kind: 'Mix', title: 'Daily', meta: [] });
  expect(target.querySelector('[data-creator]')).toBeNull();
});

it('holds a placeholder for the song count while loading', () => {
  render({ kind: 'Playlist', title: 'Mine', meta: [], metaLoading: true });
  expect(target.querySelector('[aria-label="Loading song count"]')).not.toBeNull();
});

it('centres the text against the art when there are no buttons, as on artist pages', () => {
  target = document.createElement('div'); document.body.append(target);
  component = mount(CollectionHeading, { target, props: { kind: 'Artist', title: 'Band', meta: ['1M subscribers'] } as never }); flushSync();
  const root = target.querySelector('h1')!.closest('.flex-col')!;
  expect(root.classList.contains('justify-center')).toBe(true);
  expect(root.children).toHaveLength(1);
});
