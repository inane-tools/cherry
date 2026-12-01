// Helpers shared by the raw browse-JSON scanners (home feed, page headers):
// bounded tree search, text/thumbnail extraction and metadata noise filtering.

import type { Thumbnail } from '$lib/core/models';
import type { BrowseTarget } from './rawHome';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Json = any;

export const MAX_NODES = 400_000;
export const MAX_DEPTH = 26;

export function textOf(value: Json): string | undefined {
  if (typeof value === 'string' && value.trim()) return value.trim();
  if (typeof value?.simpleText === 'string' && value.simpleText.trim()) {
    return value.simpleText.trim();
  }
  if (Array.isArray(value?.runs)) {
    const joined = value.runs
      .map((r: Json) => (typeof r?.text === 'string' ? r.text : ''))
      .join('')
      .trim();
    if (joined) return joined;
  }
  return undefined;
}

export function thumbnailsOf(root: Json): Thumbnail[] {
  const found = findFirst(root, (value) => {
    if (!Array.isArray(value) || value.length === 0) return false;
    return value.every(
      (t) => t && typeof t === 'object' && typeof t.url === 'string' && t.url.length > 0,
    );
  });
  if (!Array.isArray(found)) return [];
  return found.map((t) => ({ url: String(t.url), width: t.width, height: t.height }));
}

export function findFirst(root: Json, test: (value: Json) => boolean): Json | undefined {
  const pending: { node: Json; depth: number }[] = [{ node: root, depth: 0 }];
  let cursor = 0;
  let visited = 0;
  while (cursor < pending.length && visited < MAX_NODES) {
    const { node, depth } = pending[cursor++];
    visited++;
    if (node == null) continue;
    if (test(node)) return node;
    if (typeof node !== 'object' || depth >= MAX_DEPTH) continue;
    const children = Array.isArray(node) ? node : Object.values(node);
    for (const child of children) {
      if (child && typeof child === 'object') pending.push({ node: child, depth: depth + 1 });
    }
  }
  return undefined;
}

/** Metadata segments that are noise for an artist line. */
const MEDIA_TYPE_LABELS = new Set([
  'song',
  'video',
  'single',
  'album',
  'ep',
  'playlist',
  'podcast',
  'artist',
  'movie',
  'show',
  'music video',
]);

export function isNoiseSegment(segment: string): boolean {
  const s = segment.trim();
  if (!s) return true;
  if (MEDIA_TYPE_LABELS.has(s.toLowerCase())) return true;
  // "181M views", "4.5M views", "1.2B plays", "3K likes"
  if (/^[\d.,]+[kmb]?\s+(views?|plays?|likes?|subscribers?)$/i.test(s)) return true;
  // "4 songs", "12 tracks"
  if (/^\d+\s+(songs?|tracks?|videos?)$/i.test(s)) return true;
  // A bare year ("2024") is a release date, not an artist.
  if (/^(19|20)\d{2}$/.test(s)) return true;
  return false;
}

export function browseTarget(endpoint: Json): BrowseTarget | undefined {
  const browse = endpoint?.browseEndpoint;
  if (!browse?.browseId) return undefined;
  return { browseId: browse.browseId, ...(browse.params ? { params: browse.params } : {}),
    ...(browse.browseEndpointContextSupportedConfigs?.browseEndpointContextMusicConfig?.pageType
      ? { pageType: browse.browseEndpointContextSupportedConfigs.browseEndpointContextMusicConfig.pageType } : {}) };
}
