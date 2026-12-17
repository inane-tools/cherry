import type { LyricWord } from '$lib/core/models';
import { wordsProgress } from '$lib/core/lyricWords';

export type LyricProgressOptions = {
  /** When the line starts and ends, in seconds of playback. */
  start: number;
  end: number;
  /** Current playback time; read every frame so the fill moves smoothly
   *  (the player store only updates a few times a second). */
  time: () => number;
  /** Repaint every frame (the line being sung while playing). Otherwise the
   *  fill is painted once per update: past and next lines, and a paused
   *  track, do not move, so a frame loop for them is wasted work. */
  running: boolean;
  /** The line's word timing, if any: the fill then keeps pace with the
   *  words (weighted by their length) instead of moving at a steady rate. */
  words?: LyricWord[];
};

/** Sets `--progress` (0–100%) on the node as playback moves through a line. */
export function lyricProgress(node: HTMLElement, initial: LyricProgressOptions) {
  let options = initial;
  let frame = 0;
  let last = '';
  function paint() {
    const { start, end, time, words } = options;
    const span = Math.max(0.001, end - start);
    const amount = words?.length ? wordsProgress(words, time()) : Math.min(1, Math.max(0, (time() - start) / span));
    const value = `${Math.round(amount * 1000) / 10}%`;
    if (value !== last) { last = value; node.style.setProperty('--progress', value); }
  }
  function loop() {
    paint();
    frame = options.running ? requestAnimationFrame(loop) : 0;
  }
  loop();
  return {
    update(next: LyricProgressOptions) {
      options = next;
      // A running loop picks the new options up on its next frame.
      if (!frame) loop();
    },
    destroy() { cancelAnimationFrame(frame); frame = 0; },
  };
}
