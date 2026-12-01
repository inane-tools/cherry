<script lang="ts">
  // Mute button with a vertical volume slider that opens on hover. Used by both
  // the compact bar and the expanded player.
  import { playerStore, setMuted, setVolume } from '$lib/app/services/player';
  import { frameOpacity } from '$lib/ui/actions/frameOpacity';

  /** Classes for the hover wrapper (its position differs per player view). */
  let wrapperClass = 'relative flex items-center';
  export { wrapperClass as class };
  /** Extra classes for the mute button. */
  export let buttonClass = '';
  /** Which edge of the button the popup lines up with. */
  export let placement: 'left' | 'right' = 'right';

  let volOpen = false;
  $: st = $playerStore;

  function onVol(e: Event) {
    setVolume(Number((e.target as HTMLInputElement).value));
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions : hover wrapper for the volume popup -->
<div
  class={wrapperClass}
  onmouseenter={() => (volOpen = true)}
  onmouseleave={() => (volOpen = false)}
>
  <button
    class="flex h-9 w-9 items-center justify-center rounded-full text-xl text-zinc-400 hover:text-white {buttonClass}"
    onclick={() => setMuted(!st.muted)}
    title="Mute"
    aria-label="Mute"
  >
    {#if st.muted || st.volume === 0}
      <i class="ph-fill ph-speaker-slash"></i>
    {:else if st.volume < 0.5}
      <i class="ph ph-speaker-low"></i>
    {:else}
      <i class="ph ph-speaker-high"></i>
    {/if}
  </button>
  <div
    use:frameOpacity={{ visible: volOpen, duration: 150 }}
    class="absolute bottom-full {placement === 'left' ? 'left-0' : 'right-0'} z-10 flex w-9 justify-center rounded-lg cherry-glass px-2 py-3 shadow-[0_18px_50px_rgba(0,0,0,0.55)] transition-opacity duration-150 {volOpen
      ? 'pointer-events-auto opacity-100'
      : 'pointer-events-none opacity-0'}"
  >
    <input
      type="range"
      min="0"
      max="1"
      step="0.01"
      value={st.muted ? 0 : st.volume}
      oninput={onVol}
      class="cherry-range-v"
      style="--fill: {(st.muted ? 0 : st.volume) * 100}%"
      aria-label="Volume"
    />
  </div>
</div>
