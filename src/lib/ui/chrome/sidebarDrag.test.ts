import { describe, expect, it } from 'vitest';
import type { Playlist, PlaylistFolder } from '$lib/core/models';
import type { SidebarItem } from '$lib/core/sidebarItems';
import { dragOverTarget, planDrop } from './sidebarDrag';

const playlist = (browseId: string): Playlist => ({ browseId, title: browseId, thumbnails: [] });
const folder = (id: string, ids: string[]): PlaylistFolder => ({ id, name: id, playlistIds: ids });
const items: SidebarItem[] = [
  { id: 'pinA', type: 'playlist', playlist: playlist('pinA') },
  { id: 'pinB', type: 'playlist', playlist: playlist('pinB') },
  { id: 'list1', type: 'playlist', playlist: playlist('list1') },
  { id: 'f1', type: 'folder', folder: folder('f1', ['c1', 'c2']), items: [playlist('c1'), playlist('c2')] },
  { id: 'list2', type: 'playlist', playlist: playlist('list2') },
];
const pinned = new Set(['pinA', 'pinB']);

describe('planDrop', () => {
  it('reorders pins only among pins', () => {
    expect(planDrop({ kind: 'pin', id: 'pinB', topIndex: 1 }, { kind: 'pin', index: 0 }, items, pinned))
      .toEqual({ kind: 'reorder-pin', id: 'pinB', beforeId: 'pinA' });
    // Dropping after the last pin means "move to the end of the pins".
    expect(planDrop({ kind: 'pin', id: 'pinA', topIndex: 0 }, { kind: 'pin', index: 2 }, items, pinned))
      .toEqual({ kind: 'reorder-pin', id: 'pinA', beforeId: null });
    expect(planDrop({ kind: 'pin', id: 'pinA', topIndex: 0 }, { kind: 'top', index: 3 }, items, pinned)).toBeNull();
    expect(planDrop({ kind: 'playlist', id: 'list1', topIndex: 2, folderId: null, childIndex: -1 }, { kind: 'pin', index: 0 }, items, pinned)).toBeNull();
  });

  it('moves playlists into, within and out of folders', () => {
    const list1 = { kind: 'playlist', id: 'list1', topIndex: 2, folderId: null, childIndex: -1 } as const;
    expect(planDrop(list1, { kind: 'folder', folderId: 'f1' }, items, pinned))
      .toEqual({ kind: 'into-folder', id: 'list1', folderId: 'f1' });
    expect(planDrop(list1, { kind: 'in-folder', folderId: 'f1', index: 1 }, items, pinned))
      .toEqual({ kind: 'move-playlist', id: 'list1', folderId: 'f1', beforeId: 'c2' });
    expect(planDrop(list1, { kind: 'in-folder', folderId: 'f1', index: 2 }, items, pinned))
      .toEqual({ kind: 'move-playlist', id: 'list1', folderId: 'f1', beforeId: null });
    const child = { kind: 'playlist', id: 'c1', topIndex: -1, folderId: 'f1', childIndex: 0 } as const;
    expect(planDrop(child, { kind: 'top', index: 4 }, items, pinned))
      .toEqual({ kind: 'move-playlist', id: 'c1', folderId: null, beforeId: 'list2' });
  });

  it('reorders folders at the top level only', () => {
    const f1 = { kind: 'folder', id: 'f1', topIndex: 3 } as const;
    expect(planDrop(f1, { kind: 'top', index: 2 }, items, pinned)).toEqual({ kind: 'reorder-folder', id: 'f1', beforeId: 'list1' });
    expect(planDrop(f1, { kind: 'top', index: 5 }, items, pinned)).toEqual({ kind: 'reorder-folder', id: 'f1', beforeId: null });
    expect(planDrop(f1, { kind: 'folder', folderId: 'f1' }, items, pinned)).toBeNull();
    expect(planDrop(f1, { kind: 'in-folder', folderId: 'f1', index: 0 }, items, pinned)).toBeNull();
    expect(planDrop(f1, null, items, pinned)).toBeNull();
  });
});

describe('dragOverTarget', () => {
  // Rows are 40px tall, stacked from y = 0, one per top-level item.
  function list(): HTMLElement {
    const el = document.createElement('div');
    items.forEach((item, i) => {
      const row = document.createElement('div');
      row.dataset.topId = item.id;
      row.dataset.topIndex = String(i);
      row.getBoundingClientRect = () => ({ top: i * 40, height: 40 } as DOMRect);
      el.append(row);
    });
    return el;
  }
  const over = (target: Element, clientY: number) => {
    const dataTransfer = { dropEffect: '' };
    let prevented = false;
    const event = { target, clientY, dataTransfer, preventDefault: () => { prevented = true; } } as unknown as DragEvent;
    return { event, dataTransfer, prevented: () => prevented };
  };

  it('refuses to drop a pin outside the pins', () => {
    const listEl = list();
    const drag = { kind: 'pin', id: 'pinA', topIndex: 0 } as const;
    const outside = over(listEl.children[2], 85);
    expect(dragOverTarget(outside.event, drag, { topItems: items, pinnedIds: pinned, listEl })).toBeNull();
    expect(outside.dataTransfer.dropEffect).toBe('none');
    expect(outside.prevented()).toBe(false);
    const below = over(listEl.children[1], 70);
    expect(dragOverTarget(below.event, drag, { topItems: items, pinnedIds: pinned, listEl })).toEqual({ kind: 'pin', index: 2 });
    expect(below.prevented()).toBe(true);
  });

  it('keeps top-level drops below the pins and ignores no-op positions', () => {
    const listEl = list();
    const drag = { kind: 'folder', id: 'f1', topIndex: 3 } as const;
    // Over the first pin: clamped to just after the pins.
    expect(dragOverTarget(over(listEl.children[0], 5).event, drag, { topItems: items, pinnedIds: pinned, listEl })).toEqual({ kind: 'top', index: 2 });
    // Right above or below itself changes nothing.
    expect(dragOverTarget(over(listEl.children[3], 125).event, drag, { topItems: items, pinnedIds: pinned, listEl })).toBeNull();
    expect(dragOverTarget(over(listEl.children[4], 190).event, drag, { topItems: items, pinnedIds: pinned, listEl })).toEqual({ kind: 'top', index: 5 });
  });
});
