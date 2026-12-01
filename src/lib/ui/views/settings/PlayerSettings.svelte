<script lang="ts">
  import SettingsSection from '$lib/ui/components/SettingsSection.svelte';
  import Toggle from '$lib/ui/components/Toggle.svelte';
  import { settingsStore, updateSettings } from '$lib/app/services/settings';
  import type { CherrySettings } from '$lib/infra/storage/settingsRepo';

  type PlayerButtonKey =
    | 'playerShowPrev'
    | 'playerShowShuffle'
    | 'playerShowRepeat'
    | 'playerShowSleepTimer'
    | 'playerShowQueue'
    | 'playerShowLyrics';
  const PLAYER_BUTTONS: { key: PlayerButtonKey; label: string; icon: string }[] = [
    { key: 'playerShowPrev', label: 'Previous', icon: 'ph-skip-back' },
    { key: 'playerShowShuffle', label: 'Shuffle', icon: 'ph-shuffle' },
    { key: 'playerShowRepeat', label: 'Repeat', icon: 'ph-repeat' },
    { key: 'playerShowSleepTimer', label: 'Sleep timer', icon: 'ph-moon' },
    { key: 'playerShowQueue', label: 'Queue', icon: 'ph-queue' },
    { key: 'playerShowLyrics', label: 'Lyrics', icon: 'ph-microphone-stage' },
  ];
</script>

<SettingsSection
  id="settings-player"
  title="Player"
  description="Lyrics, video and player controls."
>
  <div class="flex flex-col gap-5">
    <div>
      <div class="mb-2 text-[12px] font-semibold text-zinc-200">Playback</div>
      <label class="mb-3 flex items-center justify-between gap-4">
        <span class="flex items-center gap-2 text-[12px] text-zinc-300"><i class="ph-fill ph-microphone-stage shrink-0 text-sm text-zinc-500"></i>Show lyrics when available</span>
        <Toggle checked={$settingsStore.lyricsEnabled} label="Show lyrics when available" onchange={(value) => updateSettings({ lyricsEnabled: value })} />
      </label>
      <label class="mb-3 flex items-center justify-between gap-4">
        <span class="text-[12px] text-zinc-300" title="Tries LRCLIB first, then YouTube Music. Uses song details without sign-in data.">Use LRCLIB for lyrics</span>
        <Toggle checked={$settingsStore.lyricsLookupEnabled} label="Prefer LRCLIB lyrics before YouTube Music" onchange={(value) => updateSettings({ lyricsLookupEnabled: value })} />
      </label>
      <label class="flex items-center justify-between gap-4">
        <span class="flex items-center gap-2 text-[12px] text-zinc-300"><i class="ph-duotone ph-film-strip shrink-0 text-sm text-zinc-500"></i>Letterbox videos</span>
        <Toggle checked={$settingsStore.videoLetterboxing} label="Show full videos with black letterboxing"
          onchange={(value) => updateSettings({ videoLetterboxing: value })} />
      </label>
      <label class="flex items-center justify-between gap-4">
        <span class="flex items-center gap-2 text-[12px] text-zinc-300">
          <i class="ph-duotone ph-waveform shrink-0 text-sm text-zinc-500" aria-hidden="true"></i>Music visualizer in the background
          <span class="rounded-full bg-white/[0.06] px-2 py-0.5 text-[10px] font-medium text-zinc-400">Experimental</span>
        </span>
        <Toggle checked={$settingsStore.visualizerEnabled} label="Music visualizer in the background"
          onchange={(value) => updateSettings({ visualizerEnabled: value })} />
      </label>
      <label class="flex items-center justify-between gap-4">
        <span class="flex items-center gap-2 text-[12px] text-zinc-300">
          <i class="ph-duotone ph-film-strip shrink-0 text-sm text-zinc-500" aria-hidden="true"></i>Music video in the background
          <span class="rounded-full bg-white/[0.06] px-2 py-0.5 text-[10px] font-medium text-zinc-400">Experimental</span>
        </span>
        <Toggle checked={$settingsStore.videoBackground} label="Music video in the background"
          onchange={(value) => updateSettings({ videoBackground: value })} />
      </label>
    </div>

    <div>
      <div class="mb-2 text-[12px] font-semibold text-zinc-200">Player buttons</div>
      <div class="flex flex-wrap items-center gap-2">
        {#each PLAYER_BUTTONS as button (button.key)}
          <button
            type="button"
            class="flex h-8 w-8 items-center justify-center rounded-lg transition-colors {$settingsStore[
              button.key
            ]
              ? 'bg-[var(--color-accent)] text-white'
              : 'bg-white/[0.06] text-zinc-400 hover:bg-white/[0.1] hover:text-white'}"
            title={`${$settingsStore[button.key] ? 'Hide' : 'Show'} ${button.label}`}
            aria-label={`${$settingsStore[button.key] ? 'Hide' : 'Show'} ${button.label}`}
            aria-pressed={$settingsStore[button.key]}
            onclick={() =>
              updateSettings({ [button.key]: !$settingsStore[button.key] } as Partial<CherrySettings>)}
          >
            <i class="{$settingsStore[button.key] && button.key !== 'playerShowQueue' ? 'ph-fill' : 'ph'} {button.icon} text-xl leading-none"></i>
          </button>
        {/each}
      </div>
    </div>
  </div>
</SettingsSection>
