import type { LyricWord } from '$lib/core/models';
import { wordProgress } from '$lib/core/lyricWords';

export type WordFillOptions = {
  words: LyricWord[];
  /** Current playback time, read every frame (see lyricProgress). */
  time: () => number;
  /** Repaint every frame: the line being sung while playing. */
  running: boolean;
};

/**
 * Sets `--progress` on each `[data-word]` child as its word is sung: one
 * frame loop for the whole line rather than one per word.
 */
export function wordFill(node: HTMLElement, initial: WordFillOptions) {
  let options = initial;
  let frame = 0;
  const last: string[] = [];
  function paint() {
    const seconds = options.time();
    node.querySelectorAll<HTMLElement>('[data-word]').forEach((element, index) => {
      const word = options.words[index];
      if (!word) return;
      const value = `${Math.round(wordProgress(word, seconds) * 1000) / 10}%`;
      if (last[index] !== value) { last[index] = value; element.style.setProperty('--progress', value); }
    });
  }
  function loop() {
    paint();
    frame = options.running ? requestAnimationFrame(loop) : 0;
  }
  loop();
  return {
    update(next: WordFillOptions) {
      if (next.words !== options.words) last.length = 0;
      options = next;
      if (!frame) loop();
    },
    destroy() { cancelAnimationFrame(frame); frame = 0; },
  };
}
