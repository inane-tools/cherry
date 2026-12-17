// A music video and its album track ("counterpart") share a segment map in
// YouTube Music's /next queue: stretches of the song and where they sit in the
// video. Lyrics timed to the song can be moved onto the video with it, so a
// video with an intro or a skit still gets synced captions.
import type { Lyrics, Track } from '$lib/core/models';
import { panelTrack } from './rawPlayback';

type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any

/** One stretch: `durationMs` of the song from `songStartMs` plays at `videoStartMs`. */
export interface TimingSegment { songStartMs: number; videoStartMs: number; durationMs: number }
export interface VideoTiming { song: Track; videoId: string; segments: TimingSegment[] }

/**
 * Every song/video pair in a /next response that carries a segment map. The
 * wrapper's primary item is usually the song and its counterpart the video;
 * the map's `primary…`/`counterpart…` fields follow the wrapper, so a wrapper
 * whose primary is the video has them the other way round.
 */
export function videoTimings(root: Json): VideoTiming[] {
  const found: VideoTiming[] = [];
  const stack = [root]; const seen = new Set<object>();
  while (stack.length && seen.size < 100_000) {
    const node = stack.pop();
    if (!node || typeof node !== 'object' || seen.has(node)) continue;
    seen.add(node);
    const wrapper = node.playlistPanelVideoWrapperRenderer;
    if (wrapper) {
      const timing = wrapperTiming(wrapper);
      if (timing) found.push(timing);
    }
    stack.push(...Object.values(node).filter(v => v && typeof v === 'object'));
  }
  return found;
}

function wrapperTiming(wrapper: Json): VideoTiming | null {
  const primary = panelTrack(wrapper.primaryRenderer?.playlistPanelVideoRenderer);
  const counterpart = wrapper.counterpart?.[0];
  const other = panelTrack(counterpart?.counterpartRenderer?.playlistPanelVideoRenderer);
  const raw = counterpart?.segmentMap?.segment;
  if (!primary || !other || !Array.isArray(raw) || primary.isMusicVideo === other.isMusicVideo) return null;
  const primaryIsSong = !primary.isMusicVideo;
  const segments = raw.map((item: Json) => {
    const primaryStart = Number(item?.primaryVideoStartTimeMilliseconds);
    const counterpartStart = Number(item?.counterpartVideoStartTimeMilliseconds);
    const durationMs = Number(item?.durationMilliseconds);
    return primaryIsSong
      ? { songStartMs: primaryStart, videoStartMs: counterpartStart, durationMs }
      : { songStartMs: counterpartStart, videoStartMs: primaryStart, durationMs };
  }).filter((segment: TimingSegment) => [segment.songStartMs, segment.videoStartMs, segment.durationMs]
    .every(value => Number.isFinite(value) && value >= 0) && segment.durationMs > 0)
    .sort((a: TimingSegment, b: TimingSegment) => a.songStartMs - b.songStartMs);
  if (!segments.length) return null;
  return primaryIsSong ? { song: primary, videoId: other.videoId, segments } : { song: other, videoId: primary.videoId, segments };
}

/**
 * Seconds to add to a moment of the song to find it in the video: the shift of
 * the stretch it falls in, or of the last stretch before it (song parts the
 * video cut keep the timing of what came before). Before the first stretch it
 * takes the first one's shift, so a video intro still delays the first line.
 */
function shiftAt(segments: TimingSegment[], songSeconds: number): number {
  const ms = songSeconds * 1000;
  let segment = segments[0];
  for (const candidate of segments) {
    if (candidate.songStartMs > ms) break;
    segment = candidate;
  }
  return (segment.videoStartMs - segment.songStartMs) / 1000;
}

/**
 * Synced song lyrics moved onto the video's timeline. Each line moves as a
 * whole (never split across stretches), and lines past the video's end are
 * dropped. Returns null when nothing is left to show.
 */
export function retimeLyrics(lyrics: Lyrics, segments: TimingSegment[], videoSeconds?: number): Lyrics | null {
  if (!lyrics.synced || !segments.length) return null;
  const end = videoSeconds && Number.isFinite(videoSeconds) && videoSeconds > 0 ? videoSeconds : Infinity;
  const lines = lyrics.lines.flatMap(line => {
    if (line.startSeconds === undefined) return [];
    const shift = shiftAt(segments, line.startSeconds);
    const startSeconds = Math.max(0, line.startSeconds + shift);
    if (startSeconds >= end) return [];
    return [{ ...line, startSeconds,
      ...(line.endSeconds !== undefined ? { endSeconds: Math.min(end, Math.max(startSeconds, line.endSeconds + shift)) } : {}),
      ...(line.words ? { words: line.words.map(word => ({ ...word,
        startSeconds: Math.max(0, word.startSeconds + shift), endSeconds: Math.max(0, word.endSeconds + shift) })) } : {}) }];
  }).sort((a, b) => a.startSeconds - b.startSeconds);
  // A cut can pull a later line in front of an earlier line's end.
  lines.forEach((line, index) => {
    const next = lines[index + 1];
    if (next && (line.endSeconds === undefined || line.endSeconds > next.startSeconds)) line.endSeconds = next.startSeconds;
  });
  return lines.some(line => line.text.trim()) ? { ...lyrics, lines } : null;
}
