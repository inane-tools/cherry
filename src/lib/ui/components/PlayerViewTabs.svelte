<script lang="ts">
  import { expandedPlayerPanel } from '$lib/app/services/layout';
  import { videoMode } from '$lib/app/services/player';
  import { choosePlayerPanel } from '$lib/app/services/playerPanel';

  // The big player's view switch (Art or Video, Queue, Lyrics), in the title bar:
  // a 32px pill like the bar's Home / Explore pill, the current view white on
  // the hover fill. Queue stays even with the pinned queue on screen: it is
  // always one click from the big player.
  type Panel = 'art' | 'queue' | 'lyrics';
  // In video mode the Lyrics view opens over the video, as the Queue does
  // (captions are the control row's lyrics button).
  $: views = [
    { panel: 'art', label: $videoMode ? 'Video' : 'Art' },
    { panel: 'queue', label: 'Queue' },
    { panel: 'lyrics', label: 'Lyrics' },
  ] as { panel: Panel; label: string }[];
</script>

<div class="player-view-switch flex h-8 shrink-0 items-center rounded-full" role="group" aria-label="Expanded player view">
  {#each views as view (view.panel)}
    {@const active = $expandedPlayerPanel === view.panel}
    <button class="flex h-8 shrink-0 items-center rounded-full px-3 text-xs font-semibold leading-none transition-colors {active ? 'current text-white' : 'text-zinc-300 hover:text-white'}"
      aria-pressed={active} onclick={() => choosePlayerPanel(view.panel)}>{view.label}</button>
  {/each}
</div>

<style>
  .player-view-switch { background: var(--chrome-control-background); }
  .player-view-switch > button:hover, .player-view-switch > button.current { background: var(--chrome-control-hover-background); }
</style>
