<script lang="ts">
  import SettingsSection from '$lib/ui/components/SettingsSection.svelte';
  import { settingsStore, updateSettings } from '$lib/app/services/settings';
  import type { CherrySettings } from '$lib/infra/storage/settingsRepo';

  type PlayerButtonKey =
    | 'playerShowPrev'
    | 'playerShowShuffle'
    | 'playerShowRepeat'
    | 'playerShowSleepTimer'
    | 'playerShowQueue'
    | 'playerShowLyrics'
    | 'playerShowNext'
    | 'playerShowVolume'
    | 'playerShowAddToPlaylist'
    | 'playerShowMore';
  // In player bar order. Add to playlist and More options are off by
  // default (video is switched in the big player only); the rest are on (settingsRepo defaults).
  const PLAYER_BUTTONS: { key: PlayerButtonKey; label: string; icon: string }[] = [
    { key: 'playerShowShuffle', label: 'Shuffle', icon: 'ph-shuffle' },
    { key: 'playerShowPrev', label: 'Previous', icon: 'ph-skip-back' },
    { key: 'playerShowNext', label: 'Next', icon: 'ph-skip-forward' },
    { key: 'playerShowRepeat', label: 'Repeat', icon: 'ph-repeat' },
    { key: 'playerShowAddToPlaylist', label: 'Add to playlist', icon: 'ph-plus-circle' },
    { key: 'playerShowSleepTimer', label: 'Sleep timer', icon: 'ph-moon' },
    { key: 'playerShowLyrics', label: 'Lyrics', icon: 'ph-microphone-stage' },
    { key: 'playerShowQueue', label: 'Queue', icon: 'ph-queue' },
    { key: 'playerShowVolume', label: 'Volume', icon: 'ph-speaker-high' },
    { key: 'playerShowMore', label: 'More options', icon: 'ph-dots-three' },
  ];
  $: shown = (key: PlayerButtonKey) => !!$settingsStore[key];
</script>

<!-- Headed pill switches like Appearance's (video fit, hiding the big
     player's controls), then the player bar's optional buttons as labelled
     chips under a live preview of the bar. The lyrics button turns lyrics
     on; word-by-word applies to lyrics with word timing (enhanced LRC), and
     romanized lyrics to Japanese lyrics, read by Cherry itself. -->
<SettingsSection
  id="settings-player"
  title="Player"
  description="Video and player controls."
>
  <div class="flex flex-col gap-6">
    <div class="flex flex-wrap gap-x-6 gap-y-4">
      <div>
        <p class="mb-2 text-[12px] font-semibold text-zinc-200">Video fit</p>
        <div class="cherry-segmented" role="radiogroup" aria-label="Video fit">
          {#each [{ value: true, label: 'Fit', icon: 'ph-rectangle' }, { value: false, label: 'Fill', icon: 'ph-corners-out' }] as option (option.label)}
            <button role="radio" aria-checked={!!$settingsStore.videoLetterboxing === option.value} onclick={() => updateSettings({ videoLetterboxing: option.value })}>
              <i class="ph {option.icon} text-sm leading-none" aria-hidden="true"></i>{option.label}
            </button>
          {/each}
        </div>
      </div>
      <div>
        <p class="mb-2 text-[12px] font-semibold text-zinc-200">Controls in video mode</p>
        <div class="cherry-segmented" role="radiogroup" aria-label="Controls in video mode">
          {#each [{ value: true, label: 'Auto hide', icon: 'ph-eye-slash' }, { value: false, label: 'Always Show', icon: 'ph-eye' }] as option (option.label)}
            <button role="radio" aria-checked={($settingsStore.bigPlayerAutoHide !== false) === option.value} onclick={() => updateSettings({ bigPlayerAutoHide: option.value })}>
              <i class="ph {option.icon} text-sm leading-none" aria-hidden="true"></i>{option.label}
            </button>
          {/each}
        </div>
      </div>
    </div>

    <div class="flex flex-wrap gap-x-6 gap-y-4">
      <div>
        <p class="mb-2 text-[12px] font-semibold text-zinc-200">Word-by-word lyrics</p>
        <div class="cherry-segmented" role="radiogroup" aria-label="Word-by-word lyrics" title="Fill each word as it is sung, on songs with word timing">
          {#each [{ value: true, label: 'On', icon: 'ph-text-aa' }, { value: false, label: 'Off', icon: 'ph-text-align-center' }] as option (option.label)}
            <button role="radio" aria-checked={($settingsStore.lyricsWordTiming !== false) === option.value} onclick={() => updateSettings({ lyricsWordTiming: option.value })}>
              <i class="ph {option.icon} text-sm leading-none" aria-hidden="true"></i>{option.label}
            </button>
          {/each}
        </div>
      </div>
      <div>
        <p class="mb-2 text-[12px] font-semibold text-zinc-200">Romanized lyrics</p>
        <div class="cherry-segmented" role="radiogroup" aria-label="Romanized lyrics" title="Romaji under Japanese lyrics">
          {#each [{ value: true, label: 'Show', icon: 'ph-translate' }, { value: false, label: 'Hide', icon: 'ph-eye-slash' }] as option (option.label)}
            <button role="radio" aria-checked={!!$settingsStore.lyricsRomanized === option.value} onclick={() => updateSettings({ lyricsRomanized: option.value })}>
              <i class="ph {option.icon} text-sm leading-none" aria-hidden="true"></i>{option.label}
            </button>
          {/each}
        </div>
      </div>
    </div>

    <section aria-labelledby="player-buttons">
      <p id="player-buttons" class="mb-2 text-[12px] font-semibold text-zinc-200">Player bar buttons</p>
      <!-- Live preview: play/pause always shows; the rest follow the chips. -->
      <div class="flex h-11 items-center gap-1 rounded-xl bg-[var(--chrome-behind,var(--color-surface))] px-3 text-zinc-300 ring-1 ring-inset ring-white/[0.06]" aria-hidden="true" data-player-preview>
        {#if shown('playerShowShuffle')}<i class="ph ph-shuffle w-7 text-center text-base"></i>{/if}
        {#if shown('playerShowPrev')}<i class="ph-fill ph-skip-back w-7 text-center text-base"></i>{/if}
        <span class="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--color-accent)] text-white"><i class="ph-fill ph-play text-sm"></i></span>
        {#if shown('playerShowNext')}<i class="ph-fill ph-skip-forward w-7 text-center text-base"></i>{/if}
        {#if shown('playerShowRepeat')}<i class="ph ph-repeat w-7 text-center text-base"></i>{/if}
        <span class="mx-2 h-2 flex-1 rounded-full bg-white/[0.08]"></span>
        {#if shown('playerShowAddToPlaylist')}<i class="ph ph-plus-circle w-7 text-center text-base"></i>{/if}
        {#if shown('playerShowSleepTimer')}<i class="ph ph-moon w-7 text-center text-base"></i>{/if}
        {#if shown('playerShowLyrics')}<i class="ph ph-microphone-stage w-7 text-center text-base"></i>{/if}
        {#if shown('playerShowQueue')}<i class="ph ph-queue w-7 text-center text-base"></i>{/if}
        {#if shown('playerShowVolume')}<i class="ph ph-speaker-high w-7 text-center text-base"></i>{/if}
        {#if shown('playerShowMore')}<i class="ph ph-dots-three w-7 text-center text-base"></i>{/if}
      </div>
      <div class="mt-3 flex flex-wrap gap-2">
        {#each PLAYER_BUTTONS as button (button.key)}
          {@const on = shown(button.key)}
          <button
            type="button"
            class="cherry-settings-button !pl-2.5"
            title={`${on ? 'Hide' : 'Show'} ${button.label}`}
            aria-label={`${on ? 'Hide' : 'Show'} ${button.label}`}
            aria-pressed={on}
            onclick={() => updateSettings({ [button.key]: !on } as Partial<CherrySettings>)}
          >
            <i class="{on ? 'ph-fill' : 'ph'} {button.icon} text-base leading-none" aria-hidden="true"></i>{button.label}
          </button>
        {/each}
      </div>
    </section>
  </div>
</SettingsSection>
