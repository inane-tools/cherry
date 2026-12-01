// Drag-to-reorganise for the sidebar library. Sidebar keeps the `drag`/`drop`
// state (its markup and the row components compare them inline) and one
// delegated handler on the scroll container. This module works out the drop
// indicator while dragging and what a drop should do, based on `data-top-*`
// (top-level entries), `data-folder-header` (drop into a folder) and
// `data-child-*` (position inside an open folder). Full and compact layouts
// behave identically.
import type { SidebarItem } from '$lib/core/sidebarItems';

export type DragState =
  | { kind: 'pin'; id: string; topIndex: number }
  | { kind: 'playlist'; id: string; topIndex: number; folderId: string | null; childIndex: number }
  | { kind: 'folder'; id: string; topIndex: number };
export type DropState =
  | { kind: 'pin'; index: number }
  | { kind: 'top'; index: number }
  | { kind: 'in-folder'; folderId: string; index: number }
  | { kind: 'folder'; folderId: string };

/** What a drop does; Sidebar runs the matching pins/folders call. */
export type DropPlan =
  | { kind: 'reorder-pin'; id: string; beforeId: string | null }
  | { kind: 'into-folder'; id: string; folderId: string }
  | { kind: 'move-playlist'; id: string; folderId: string | null; beforeId: string | null }
  | { kind: 'reorder-folder'; id: string; beforeId: string | null };

export interface DragContext {
  topItems: SidebarItem[];
  pinnedIds: Set<string>;
  listEl: HTMLElement | undefined;
}

function belowMid(event: DragEvent, el: HTMLElement): boolean {
  const rect = el.getBoundingClientRect();
  return event.clientY > rect.top + rect.height / 2;
}

/**
 * The drop indicator for a `dragover` event (null: no indicator). Like any
 * dragover handler it calls preventDefault where a drop is allowed and sets
 * the drop effect.
 */
export function dragOverTarget(event: DragEvent, drag: DragState, { topItems, pinnedIds, listEl }: DragContext): DropState | null {
  if (drag.kind === 'pin') {
    // Pins only reorder among pins.
    const row = (event.target as HTMLElement | null)?.closest?.('[data-top-id]') as HTMLElement | null;
    if (!row || !pinnedIds.has(row.dataset.topId ?? '')) {
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'none';
      return null;
    }
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
    const index = Number(row.dataset.topIndex) + (belowMid(event, row) ? 1 : 0);
    return index === drag.topIndex || index === drag.topIndex + 1 ? null : { kind: 'pin', index };
  }
  event.preventDefault();
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';

  const target = event.target as HTMLElement | null;
  const child = target?.closest?.('[data-child-id]') as HTMLElement | null;
  const header = target?.closest?.('[data-folder-header]') as HTMLElement | null;
  const zone = target?.closest?.('[data-child-zone]') as HTMLElement | null;

  // Position inside an open folder (a child row, or the tinted padding).
  if (drag.kind === 'playlist' && (child || zone)) {
    const source = (child ?? zone) as HTMLElement;
    const folderId = (child ? source.dataset.folder : source.dataset.childZone) as string;
    const index = child
      ? Number(source.dataset.childIndex) + (belowMid(event, source) ? 1 : 0)
      : Number(zone?.dataset.childCount ?? 0);
    if (drag.folderId === folderId && (index === drag.childIndex || index === drag.childIndex + 1)) return null;
    return { kind: 'in-folder', folderId, index };
  }

  // A playlist dropped on the folder header joins the folder.
  if (drag.kind === 'playlist' && header) {
    return { kind: 'folder', folderId: header.dataset.folderHeader as string };
  }

  // Otherwise insert into the top-level order. The index comes from geometry
  // (nearest item midpoint) rather than the single hovered row, so landing in
  // a gap or on blank space inserts next to the closest item instead of
  // snapping to the bottom.
  const pinCount = topItems.filter(item => pinnedIds.has(item.id)).length;
  const index = Math.max(pinCount, topIndexAt(event, listEl, topItems.length));
  if (drag.topIndex >= 0 && (index === drag.topIndex || index === drag.topIndex + 1)) return null;
  return { kind: 'top', index };
}

/** Top-level insertion index for the pointer's Y (nearest item midpoint). */
function topIndexAt(event: DragEvent, listEl: HTMLElement | undefined, count: number): number {
  if (!listEl) return count;
  const rows = listEl.querySelectorAll<HTMLElement>('[data-top-index]');
  for (const row of rows) {
    const rect = row.getBoundingClientRect();
    if (event.clientY < rect.top + rect.height / 2) {
      return Number(row.dataset.topIndex);
    }
  }
  return rows.length;
}

/** What dropping `cur` on `target` does (null: nothing). */
export function planDrop(cur: DragState, target: DropState | null, topItems: SidebarItem[], pinnedIds: Set<string>): DropPlan | null {
  if (!target) return null;
  if (cur.kind === 'pin') {
    if (target.kind !== 'pin') return null;
    const before = topItems[target.index]?.id ?? null;
    return { kind: 'reorder-pin', id: cur.id, beforeId: before && pinnedIds.has(before) ? before : null };
  }
  if (target.kind === 'pin') return null;

  if (target.kind === 'folder') {
    return cur.kind === 'playlist' ? { kind: 'into-folder', id: cur.id, folderId: target.folderId } : null;
  }
  if (target.kind === 'in-folder') {
    if (cur.kind !== 'playlist') return null;
    const entry = topItems.find((t) => t.type === 'folder' && t.folder.id === target.folderId);
    const beforeId = entry && entry.type === 'folder' ? entry.items[target.index]?.browseId ?? null : null;
    return { kind: 'move-playlist', id: cur.id, folderId: target.folderId, beforeId };
  }
  // top-level
  const beforeId = topItems[target.index]?.id ?? null;
  return cur.kind === 'playlist'
    ? { kind: 'move-playlist', id: cur.id, folderId: null, beforeId }
    : { kind: 'reorder-folder', id: cur.id, beforeId };
}
