<script lang="ts">
  import { onDestroy } from 'svelte';
  import { captionIn, captionOut } from '$lib/ui/transitions';
  import { lyricsStore, activeLyricAt, retryLyrics } from '$lib/app/services/lyrics';
  import { playerStore, currentMediaElement } from '$lib/app/services/player';
  import { lyricProgress } from '$lib/ui/actions/lyricProgress';
  import { settingsStore } from '$lib/app/services/settings';
  import { lyricsReading, watchLyricsReading } from '$lib/app/services/lyricsRomaji';
  // Romaji is read only while a lyrics view is on screen.
  onDestroy(watchLyricsReading());

  // Lyrics over the big player's video, like captions: the current line,
  // filled in as it is sung, with the next one below at half size. Turned on and off with
  // the lyrics button in the player's control row (settings.videoLyrics).
  // lyrics.ts only lets lyrics timed to the video through in video mode.
  /** How long "No lyrics timed to this video" stays before fading. */
  const NOTE_MS = 1000;

  $: data = $lyricsStore.data;
  $: lines = data?.synced ? data.lines : [];
  /** Romaji under the caption, when on and these lyrics are Japanese. */
  $: readings = $settingsStore.lyricsRomanized && $lyricsReading?.lyrics === data ? $lyricsReading.lines : null;
  $: position = $playerStore.positionSeconds;
  $: active = activeLyricAt(data, position);
  /** The last line that has started (it may have ended: a gap before the next). */
  $: started = lastStarted(lines, position);
  function lastStarted(list: typeof lines, seconds: number): number {
    for (let i = list.length - 1; i >= 0; i--) if ((list[i].startSeconds ?? Infinity) <= seconds) return i;
    return -1;
  }
  // Each line is one element that changes role, so the next line itself
  // rises and grows into the current one's place while a new next line comes
  // in at the bottom, and the old line lifts away (see roleStyle).
  type Role = 'past' | 'current' | 'next';
  $: shown = [started - 1, started, started + 1].filter(i => i >= 0 && i < lines.length && !!lines[i].text);
  // Arguments, not closures: the template only re-runs on values it is passed.
  function role(i: number, active: number, started: number): Role { return i === active ? 'current' : i > started ? 'next' : 'past'; }
  /** Lines run to the next one's start; the last gets a few seconds. */
  function endOf(i: number, list: typeof lines, duration: number): number {
    const line = list[i];
    return line.endSeconds ?? list[i + 1]?.startSeconds ?? Math.min((line.startSeconds ?? 0) + 5, duration || Infinity);
  }
  const now = () => currentMediaElement()?.currentTime ?? $playerStore.positionSeconds;
  // Only the current line of a playing track moves; the rest paint once.
  $: playing = $playerStore.status === 'playing';

  /** The next line is the current one at this scale, so it can grow into it. */
  const NEXT_SCALE = 0.5;
  const GAP = 8;
  let heights: Record<number, number> = {};
  $: nextIndex = shown.find(i => i > started) ?? -1;
  $: nextHeight = nextIndex >= 0 ? (heights[nextIndex] ?? 0) * NEXT_SCALE : 0;
  $: lift = nextHeight ? nextHeight + GAP : 0;
  $: stackHeight = (active >= 0 ? heights[active] ?? 0 : 0) + lift;
  function roleStyle(r: Role, lift: number): string {
    if (r === 'next') return `transform: translateY(0) scale(${NEXT_SCALE}); opacity: 0.85;`;
    if (r === 'current') return `transform: translateY(${-lift}px) scale(1); opacity: 1;`;
    return `transform: translateY(${-lift - 28}px) scale(0.97); opacity: 0;`;
  }

  // The "no lyrics" note shows briefly for each video, then gets out of the way.
  let noteShown = true;
  let noteTimer: ReturnType<typeof setTimeout> | undefined;
  let noteFor = '';
  $: missing = $lyricsStore.status === 'missing' || ($lyricsStore.status === 'ready' && !data);
  $: {
    const key = missing ? `missing:${$playerStore.track?.videoId ?? ''}` : '';
    if (key !== noteFor) {
      noteFor = key;
      clearTimeout(noteTimer);
      noteShown = true;
      if (missing) noteTimer = setTimeout(() => (noteShown = false), NOTE_MS);
    }
  }
  onDestroy(() => clearTimeout(noteTimer));
</script>

<div class="video-lyrics pointer-events-none flex min-h-0 flex-1 flex-col items-center justify-end px-6 pb-6 text-center" role="region" aria-label="Lyrics" aria-live="polite">
  {#if $lyricsStore.status === 'loading' && !data}
    <p class="caption-note">Loading lyrics…</p>
  {:else if $lyricsStore.status === 'error'}
    <button class="caption-note pointer-events-auto hover:text-white" onclick={retryLyrics}>Couldn’t load lyrics · Retry</button>
  {:else if data && !data.synced}
    <!-- Not timed to this video: no captions (the Lyrics tab shows them). -->
  {:else if !data}
    <p class="caption-note transition-opacity duration-300 motion-reduce:transition-none {noteShown ? '' : 'opacity-0'}" aria-hidden={!noteShown} data-caption-note>No lyrics timed to this video.</p>
  {:else}
    <!-- Lines stack from the bottom; their roles move them (transform only),
         and the stack's height follows so the shade behind stays fitted. -->
    <div class="caption-stack relative w-full max-w-4xl" style:height={`${stackHeight}px`}>
      {#each shown as i (i)}
        {@const r = role(i, active, started)}
        <div class="caption-slot absolute inset-x-0 bottom-0" in:captionIn out:captionOut>
          <p bind:offsetHeight={heights[i]} style={roleStyle(r, lift)} data-role={r}
            data-caption-line={r === 'current' ? '' : undefined} data-caption-next={r === 'next' ? '' : undefined}
            class="caption-line caption-shaded relative mx-auto w-fit max-w-full text-[26px] font-extrabold leading-tight tracking-[-0.01em] sm:text-[34px]">
            <span class="caption-fill" use:lyricProgress={{ start: lines[i].startSeconds ?? 0, end: endOf(i, lines, $playerStore.durationSeconds), time: now, running: r === 'current' && playing,
              words: $settingsStore.lyricsWordTiming !== false ? lines[i].words : undefined }}>{lines[i].text}</span>{#if readings?.[i]}<span class="caption-romanized block" data-caption-romanized>{readings[i]?.romanized}</span>{/if}
          </p>
        </div>
      {/each}
    </div>
  {/if}
</div>

<style>
  /* A soft shade behind each line, fitted to its words (the line is w-fit):
     a blurred pill rather than one wide ellipse stretched over the whole row.
     It scales with the line, so the small next line gets a small one. */
  .caption-stack { transition: height 380ms cubic-bezier(0.22, 1, 0.36, 1); }
  .caption-shaded::before {
    content: ''; position: absolute; inset: -6px -18px; z-index: -1;
    border-radius: 999px; background: rgb(0 0 0 / 0.42); filter: blur(20px);
    pointer-events: none;
  }
  .caption-line {
    isolation: isolate; /* keeps the shade (z-index -1) behind its own words */
    transform-origin: 50% 100%;
    transition: transform 420ms cubic-bezier(0.22, 1, 0.36, 1), opacity 320ms cubic-bezier(0.37, 0, 0.63, 1);
  }
  @media (prefers-reduced-motion: reduce) { .caption-stack, .caption-line { transition: none; } }
  /* A tight dark edge and a wide glow on the glyphs (on the text, not the
     line, so the shade above is not shadowed too). drop-shadow, not
     text-shadow, which would paint over the clipped fill. */
  .caption-fill, .caption-note {
    filter: drop-shadow(0 1px 1px rgb(0 0 0 / 0.9)) drop-shadow(0 2px 6px rgb(0 0 0 / 0.6)) drop-shadow(0 0 18px rgb(0 0 0 / 0.45));
  }
  /* Sung part in the accent (lightly mixed with white to stay bright), the rest in clear (not faint) white.
     Inline with the background sliced across line breaks, so a wrapped line
     fills in reading order instead of every row at once. */
  .caption-fill {
    --progress: 0%;
    background-image: linear-gradient(90deg,
      color-mix(in srgb, var(--color-accent2) 80%, white) var(--progress),
      rgb(255 255 255 / 0.78) var(--progress));
    -webkit-background-clip: text; background-clip: text;
    -webkit-box-decoration-break: slice; box-decoration-break: slice;
    color: transparent;
  }
  .caption-note { font-size: 12px; color: rgb(255 255 255 / 0.85); }
  .caption-romanized {
    margin-top: 0.2em; font-size: 0.5em; font-weight: 700; color: rgb(255 255 255 / 0.85);
    filter: drop-shadow(0 1px 1px rgb(0 0 0 / 0.9)) drop-shadow(0 2px 6px rgb(0 0 0 / 0.6));
  }
</style>
