// Raw page-header scanning for artist, album and playlist browse pages: title,
// artist/creator lines, description, artwork and header actions.

import type { Thumbnail } from '$lib/core/models';
import type { BrowseTarget, PageAction } from './rawHome';
import { browseTarget, findFirst, isNoiseSegment, textOf, thumbnailsOf, type Json } from './rawScan';

/** Header shared by artist / album / (playlist) browse pages. */
export interface PageHeader {
  /** Positive proof from YouTube's editable playlist header. */
  canEdit?: boolean;
  title: string;
  subtitle?: string;
  /** Best-effort artist line (album/artist pages). */
  artist?: string;
  /** Playlist creator, separate from media type/year/count metadata. */
  author?: string;
  /** The creator's (or album artist's) small avatar, when the header has one. */
  authorAvatar?: string;
  /** Where the creator's name links (their profile or artist page). */
  authorTarget?: BrowseTarget;
  description?: string;
  thumbnails: Thumbnail[];
  banner?: Thumbnail[];
  actions?: PageAction[];
}

/** Renderers that carry a page header, in the order we prefer them. */
const HEADER_RENDERERS = [
  'musicImmersiveHeaderRenderer',
  'musicVisualHeaderRenderer',
  'musicDetailHeaderRenderer',
  'musicResponsiveHeaderRenderer',
  'musicEditablePlaylistDetailHeaderRenderer',
];

/** Extract the title/description/artwork block from an artist or album page. */
export function scanPageHeader(raw: Json): PageHeader | null {
  const node = findFirst(raw, (value) => HEADER_RENDERERS.some((key) => value?.[key]));
  if (!node) return null;
  let header = HEADER_RENDERERS.map((key) => node[key]).find(Boolean);
  if (!header) return null;
  // A playlist you own has an *editable* header that wraps the real one
  // (`musicEditablePlaylistDetailHeaderRenderer.header.musicResponsiveHeaderRenderer`).
  // Without unwrapping, every field (including title) read as missing and the
  // whole header was discarded.
  const inner =
    header?.header?.musicResponsiveHeaderRenderer ??
    header?.header?.musicDetailHeaderRenderer ??
    header?.header?.musicVisualHeaderRenderer;
  if (inner) header = inner;
  return {
    ...(node.musicEditablePlaylistDetailHeaderRenderer ? { canEdit: true } : {}),
    title: textOf(header.title) ?? textOf(node.title) ?? '',
    subtitle: textOf(header.subtitle) ?? textOf(node.subtitle) ?? textOf(header.subscriptionButton?.subscribeButtonRenderer?.longSubscriberCountText),
    artist: artistHintOf(header),
    author: creatorOf(header),
    ...(creatorAvatarOf(header) ? { authorAvatar: creatorAvatarOf(header) } : {}),
    ...(creatorTargetOf(header) ? { authorTarget: creatorTargetOf(header) } : {}),
    description: descriptionOf(header) ?? descriptionFromPage(raw),
    thumbnails: thumbnailsOf(header.foregroundThumbnail ?? header.thumbnail ?? header),
    ...(header.foregroundThumbnail || node.musicImmersiveHeaderRenderer ? { banner: thumbnailsOf(header.thumbnail) } : {}),
    actions: pageActions(header),
  };
}

function pageActions(header: Json): PageAction[] {
  const roots = [header.buttons, header.playButton, header.menu?.menuRenderer?.topLevelButtons, header.menu?.menuRenderer?.items];
  const actions: PageAction[] = [];
  const seen = new Set<string>();
  const pending = [...roots].reverse();
  let visited = 0;
  while (pending.length && visited++ < 1000) {
    const node = pending.pop();
    if (!node || typeof node !== 'object') continue;
    const button = node.buttonRenderer ?? node.musicPlayButtonRenderer ?? node.menuNavigationItemRenderer;
    if (button) {
      if (button.isDisabled) continue;
      const command = button.navigationEndpoint ?? button.playNavigationEndpoint ?? button.command ?? button.serviceEndpoint;
      const watch = command?.watchPlaylistEndpoint ?? command?.watchEndpoint;
      const playback = watch && (watch.videoId || watch.playlistId)
        ? { videoId: watch.videoId, playlistId: watch.playlistId, params: watch.params } : undefined;
      const browse = browseTarget(command);
      const share = !!command?.shareEntityEndpoint;
      const label = textOf(button.text) ?? button.accessibilityPlayData?.accessibilityData?.label ?? button.tooltip ?? (playback ? 'Play mix' : share ? 'Share' : '');
      if (label && (playback || browse || share)) {
        const key = JSON.stringify([label, playback, browse, share]);
        if (!seen.has(key)) { seen.add(key); actions.push({ label, ...(playback ? { playback } : {}), ...(browse ? { browse } : {}), ...(share ? { share: true } : {}) }); }
      }
      continue;
    }
    pending.push(...(Array.isArray(node) ? [...node].reverse() : Object.values(node).reverse()));
  }
  return actions;
}

function creatorOf(header: Json): string | undefined {
  // Current playlist headers put the owner beside the avatar stack rather
  // than in straplineTextOne. Its label is attributed text, not a runs array.
  const facepileText = header?.facepile?.avatarStackViewModel?.text;
  const facepileName = typeof facepileText?.content === 'string'
    ? facepileText.content.trim() : textOf(facepileText);
  if (facepileName) return facepileName;
  const sources = [header?.straplineTextOne, header?.straplineTextTwo, header?.subtitle, header?.author];
  for (const source of sources) {
    const linked = source?.runs?.find((run: Json) => /^UC/.test(run?.navigationEndpoint?.browseEndpoint?.browseId ?? '') && run?.text?.trim());
    if (linked) return linked.text.trim();
  }
  for (const source of [header?.author, header?.straplineTextOne]) {
    const name = textOf(source);
    if (name && !isNoiseSegment(name)) return name;
  }
  return undefined;
}

/** The avatar beside the creator: the first face of the current playlist
 *  header's avatar stack, else the strapline thumbnail (album artist). */
function creatorAvatarOf(header: Json): string | undefined {
  const sources = header?.facepile?.avatarStackViewModel?.avatars?.[0]?.avatarViewModel?.image?.sources;
  const face = Array.isArray(sources) ? sources.at(-1)?.url : undefined;
  if (typeof face === 'string' && face) return face;
  const strapline = thumbnailsOf(header?.straplineThumbnail);
  return strapline.at(-1)?.url || undefined;
}

/** The creator's channel: a browse command inside the avatar stack (its tap
 *  target), else the first channel-linked run of the strapline/subtitle. */
function creatorTargetOf(header: Json): BrowseTarget | undefined {
  const facepile = header?.facepile;
  const tap = facepile && findFirst(facepile, (value) => typeof value?.browseEndpoint?.browseId === 'string');
  const fromFacepile = tap && browseTarget(tap);
  if (fromFacepile) return fromFacepile;
  for (const source of [header?.straplineTextOne, header?.straplineTextTwo, header?.subtitle, header?.author]) {
    const run = source?.runs?.find((item: Json) => /^UC/.test(item?.navigationEndpoint?.browseEndpoint?.browseId ?? ''));
    const target = run && browseTarget(run.navigationEndpoint);
    if (target) return target;
  }
  return undefined;
}

/**
 * Best-effort artist line for a page header. YouTube stores it inconsistently:
 * usually `subtitle`, sometimes `straplineTextOne`, while `secondSubtitle`
 * holds the media type / year. Return the first segment that isn't noise.
 */
function artistHintOf(header: Json): string | undefined {
  const sources = [
    textOf(header?.subtitle),
    textOf(header?.straplineTextOne),
    textOf(header?.straplineTextTwo),
    textOf(header?.secondSubtitle),
    textOf(header?.author),
  ].filter((t): t is string => Boolean(t));
  for (const source of sources) {
    const segment = source
      .split('•')
      .map((s) => s.trim())
      .find((s) => s && !isNoiseSegment(s));
    if (segment) return segment;
  }
  return undefined;
}

/**
 * A playlist/album description is not plain text: it is wrapped in a
 * `musicDescriptionShelfRenderer` (`description.musicDescriptionShelfRenderer
 * .description.runs`), so `textOf(header.description)` alone found nothing.
 */
function descriptionOf(header: Json): string | undefined {
  const direct = textOf(header?.description);
  if (direct) return direct;
  const shelf = header?.description?.musicDescriptionShelfRenderer ?? header?.musicDescriptionShelfRenderer;
  if (!shelf) return undefined;
  return textOf(shelf.description) ?? textOf(shelf);
}

/** Fallback: the description shelf can live outside the header (playlist pages). */
function descriptionFromPage(raw: Json): string | undefined {
  const node = findFirst(raw, (value) => value?.musicDescriptionShelfRenderer);
  if (!node) return undefined;
  const shelf = node.musicDescriptionShelfRenderer;
  return textOf(shelf?.description) ?? textOf(shelf);
}
