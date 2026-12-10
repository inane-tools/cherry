<script lang="ts">
  import { lyricsStore, toggleLyrics } from '$lib/app/services/lyrics';
  import { settingsStore } from '$lib/app/services/settings';
  import { queueSidebarVisible } from '$lib/app/services/queueSidebar';
  $: lyricsAvailable = $lyricsStore.status === 'ready' || !!$lyricsStore.data;
  $: on = !!$settingsStore.lyricsEnabled;
  $: canToggle = lyricsAvailable || $settingsStore.lyricsEnabled;
  $: lyricsTitle = $lyricsStore.status === 'loading' ? 'Loading lyrics…'
    : lyricsAvailable ? 'Lyrics' : 'Lyrics unavailable for this track';
</script>

<!-- Hidden while the queue sidebar shows: its Lyrics tab takes the place of
     the line above the bar. -->
{#if $settingsStore.playerShowLyrics && !$queueSidebarVisible}
<button class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xl disabled:cursor-default disabled:text-zinc-600 {lyricsAvailable && on ? 'text-[var(--color-accent)]' : 'text-zinc-400 enabled:hover:text-white'}"
  disabled={!canToggle} title={lyricsTitle} aria-label={lyricsTitle} aria-pressed={on} onclick={toggleLyrics}>
  <i class="{on ? 'ph-fill' : 'ph'} ph-microphone-stage" aria-hidden="true"></i>
</button>
{/if}
