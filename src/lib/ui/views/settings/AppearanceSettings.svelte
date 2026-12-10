<script lang="ts">
  import SettingsSection from '$lib/ui/components/SettingsSection.svelte';
  import { onDestroy } from 'svelte';
  import { get } from 'svelte/store';
  import { settingsStore, updateSettings } from '$lib/app/services/settings';
  import { applyCustomAccent, previewCustomAccent } from '$lib/app/services/theme';
  import { playerStore } from '$lib/app/services/player';
  import {
    applyZoom,
    ZOOM_MAX,
    ZOOM_MIN,
    ZOOM_STEP,
    ZOOM_STEPS,
    zoomFillPercent,
  } from '$lib/app/services/zoom';

  // UI zoom is applied live while dragging but only persisted on release, so the
  // slider handle never fights the asynchronous settings write.
  let zoomDraft: number | null = null;
  $: zoomValue = zoomDraft ?? ($settingsStore.uiZoom ?? 1);

  const THEME_OPTIONS: { value: 'system' | 'light' | 'dark'; label: string }[] = [
    { value: 'system', label: 'System' },
    { value: 'light', label: 'Light' },
    { value: 'dark', label: 'Dark' },
  ];
  const ACCENT_SOURCE_OPTIONS: { value: 'song' | 'custom'; label: string }[] = [
    { value: 'song', label: 'Song art' },
    { value: 'custom', label: 'Custom' },
  ];
  const ACCENT_PRESETS = ['#ff4d5e', '#ff8a5c', '#8b5cf6', '#22c55e', '#0ea5e9', '#f5a524'];
  const SIDEBAR_OPTIONS = [
    { compact: false, label: 'Full', icon: 'ph ph-sidebar-simple' },
    { compact: true, label: 'Compact', icon: 'ph ph-squares-four' },
  ];
  // Fixed colours: the previews show each theme as it looks, whatever theme is
  // active (Tailwind neutrals are remapped in light mode). background = the
  // window behind everything, surface = cards and bars on it.
  const THEME_PREVIEW = {
    dark: { background: '#050505', surface: '#26262a' },
    light: { background: '#e4e4e7', surface: '#ffffff' },
  };
  /** Each theme choice's circle: its background on the left half and its
   *  surface on the right; System splits light against dark. */
  const themeHalves = (mode: 'system' | 'light' | 'dark'): [string, string] => mode === 'system'
    // A light grey rather than pure white, so the circle still reads as a
    // circle on the white chip of the chosen option.
    ? ['#d9d9de', THEME_PREVIEW.dark.background]
    : [THEME_PREVIEW[mode].background, THEME_PREVIEW[mode].surface];
  // The song-art tile shows the artwork the accent is currently taken from.
  $: previewArt = $playerStore.track?.thumbnails?.[0]?.url ?? '';

  // Coalesce picker events, preview controls only, and repaint tinted surfaces
  // and the backdrop once the chosen colour is committed.
  let accentFrame = 0;
  let pendingAccent = '';
  function previewAccent(value: string): void {
    if (!pendingAccent) document.documentElement.classList.add('no-accent-transition');
    pendingAccent = value;
    if (accentFrame) return;
    accentFrame = requestAnimationFrame(() => {
      accentFrame = 0;
      previewCustomAccent(pendingAccent);
    });
  }
  function commitAccent(value: string): void {
    cancelAnimationFrame(accentFrame);
    accentFrame = 0;
    pendingAccent = '';
    document.documentElement.classList.remove('no-accent-transition');
    applyCustomAccent(value);
    void updateSettings({ accentColor: value });
  }
  onDestroy(() => {
    cancelAnimationFrame(accentFrame);
    if (pendingAccent) {
      document.documentElement.classList.remove('no-accent-transition');
      applyCustomAccent(get(settingsStore).accentColor);
    }
  });
  // Colour intensity: one choice over the two stored switches.
  // gradientsEnabled = the window wash and accent-mixed bars, menus and toasts;
  // tintedBackground = accent mixed into the neutral surfaces too (cards,
  // fields, menus). The rare "tinted without gradients" pair reads as Rich.
  type Intensity = 'neutral' | 'subtle' | 'rich';
  const INTENSITY_OPTIONS: { value: Intensity; label: string; detail: string; gradientsEnabled: boolean; tintedBackground: boolean }[] = [
    { value: 'neutral', label: 'Neutral', detail: 'Grey window; only controls use the accent', gradientsEnabled: false, tintedBackground: false },
    { value: 'subtle', label: 'Subtle', detail: 'An accent wash and tinted bars', gradientsEnabled: true, tintedBackground: false },
    { value: 'rich', label: 'Rich', detail: 'Cards, menus and fields take the colour too', gradientsEnabled: true, tintedBackground: true },
  ];
  $: intensity = ($settingsStore.tintedBackground ? 'rich' : $settingsStore.gradientsEnabled ? 'subtle' : 'neutral') as Intensity;
  // Previews use the theme's own neutrals, not the live (possibly tinted)
  // tokens, so Neutral always looks neutral.
  let lightPreview = false;
  $: { void $settingsStore.theme; lightPreview = typeof document !== 'undefined' && document.documentElement.classList.contains('light'); }
  $: previewBase = THEME_PREVIEW[lightPreview ? 'light' : 'dark'];
  const mixAccent = (amount: number, base: string) => amount ? `color-mix(in srgb, var(--color-accent) ${amount}%, ${base})` : base;
  /** Intensity circle: the accent wash on the left half (none for Neutral,
   *  stronger for Rich), the theme's surface on the right (tinted for Rich). */
  function intensityHalves(option: (typeof INTENSITY_OPTIONS)[number], base: { background: string; surface: string }, light: boolean): [string, string] {
    const surface = mixAccent(option.tintedBackground ? (light ? 13 : 10) : 0, base.surface);
    const wash = option.tintedBackground ? 85 : 55;
    const left = option.gradientsEnabled
      ? `background: linear-gradient(to bottom, color-mix(in srgb, var(--color-accent) ${wash}%, ${base.background}), ${surface})`
      : `background: ${base.background}`;
    return [left, `background: ${surface}`];
  }

  function resetZoom(): void {
    zoomDraft = null;
    applyZoom(1);
    void updateSettings({ uiZoom: 1 });
  }
  /** Which window edge the sidebar sits on. */
  $: compact = !!$settingsStore.compactSidebar;
  const SIDEBAR_SIDES: { value: 'left' | 'right'; label: string; icon: string }[] = [
    { value: 'left', label: 'Left side', icon: 'ph ph-sidebar-simple' },
    { value: 'right', label: 'Right side', icon: 'ph ph-sidebar-simple -scale-x-100' },
  ];
</script>

{#snippet splitCircle(left: string, right: string, size: string, leftAttr: string = '')}
  <!-- Two halves of one circle; leftAttr marks the left half for tests. -->
  <span class="relative block shrink-0 overflow-hidden rounded-full ring-1 ring-inset ring-white/15 {size}" data-split-circle aria-hidden="true">
    <span class="absolute inset-y-0 left-0 w-1/2" style={left} data-gradient-half={leftAttr === 'gradient' ? '' : undefined}></span>
    <span class="absolute inset-y-0 right-0 w-1/2" style={right}></span>
  </span>
{/snippet}

<!-- Grouped as Theme, intensity and accent; Layout (sidebar, queue, window
     buttons) and Zoom. -->
<SettingsSection
  id="settings-appearance"
  title="Appearance"
  description="Theme, colours, layout and zoom."
>
  <div class="flex flex-col gap-6">
    <!-- Theme, how much of the window takes the accent and where the accent
         comes from, on one row when they fit (wrapping when not): small pill
         switches like the section chips, each choice with a circle of its
         colours. -->
    <div class="flex flex-wrap gap-x-8 gap-y-5">
      <div>
        <p class="mb-2 text-[12px] font-semibold text-zinc-200">Theme</p>
        <div class="cherry-segmented" role="radiogroup" aria-label="Theme">
          {#each THEME_OPTIONS as option (option.value)}
            {@const halves = themeHalves(option.value)}
            <button role="radio" aria-checked={$settingsStore.theme === option.value} onclick={() => updateSettings({ theme: option.value })}>
              {@render splitCircle(`background: ${halves[0]}`, `background: ${halves[1]}`, 'h-4 w-4')}{option.label}
            </button>
          {/each}
        </div>
      </div>
      <div class="min-w-0">
        <p class="mb-2 text-[12px] font-semibold text-zinc-200">Colour intensity</p>
        <div class="cherry-segmented" role="radiogroup" aria-label="Colour intensity">
          {#each INTENSITY_OPTIONS as option (option.value)}
            {@const halves = intensityHalves(option, previewBase, lightPreview)}
            <button role="radio" aria-checked={intensity === option.value} title={option.detail}
              onclick={() => updateSettings({ gradientsEnabled: option.gradientsEnabled, tintedBackground: option.tintedBackground })}>
              {@render splitCircle(halves[0], halves[1], 'h-4 w-4', 'gradient')}{option.label}
            </button>
          {/each}
        </div>
      </div>

      <div>
        <p class="mb-2 text-[12px] font-semibold text-zinc-200">Accent colour</p>
        <!-- Song art: half the cover, half the accent it gives; Custom: a rainbow. -->
        <div class="cherry-segmented" role="radiogroup" aria-label="Accent colour source">
          {#each ACCENT_SOURCE_OPTIONS as option (option.value)}
            <button role="radio" aria-checked={$settingsStore.accentSource === option.value} onclick={() => updateSettings({ accentSource: option.value })}>
              {#if option.value === 'song'}
                <span class="relative block h-4 w-4 shrink-0 overflow-hidden rounded-full ring-1 ring-inset ring-white/15" data-split-circle aria-hidden="true">
                  <span class="absolute inset-y-0 left-0 w-1/2 overflow-hidden bg-[var(--color-art)]">
                    {#if previewArt}<img src={previewArt} alt="" class="h-full w-4 max-w-none object-cover" />{/if}
                  </span>
                  <span class="absolute inset-y-0 right-0 w-1/2 bg-[var(--color-accent)]" data-accent-half></span>
                </span>
              {:else}
                <span class="block h-4 w-4 shrink-0 rounded-full ring-1 ring-inset ring-white/15" data-swatch="rainbow" aria-hidden="true"
                  style="background: conic-gradient(from 180deg, #ff4d5e, #f5a524, #facc15, #22c55e, #0ea5e9, #8b5cf6, #ec4899, #ff4d5e)"></span>
              {/if}{option.label}
            </button>
          {/each}
        </div>
        {#if $settingsStore.accentSource === 'custom'}
          <div class="mt-3 flex flex-wrap items-center gap-2">
            <input
              type="color"
              value={$settingsStore.accentColor}
              oninput={(e) => previewAccent((e.currentTarget as HTMLInputElement).value)}
              onchange={(e) => commitAccent((e.currentTarget as HTMLInputElement).value)}
              class="h-8 w-10 cursor-pointer rounded-md border border-white/10 bg-transparent"
              aria-label="Accent colour"
            />
            <div class="flex items-center gap-1.5">
              {#each ACCENT_PRESETS as preset (preset)}
                <button
                  class="h-6 w-6 rounded-full border border-white/15 transition-transform hover:scale-110"
                  style="background: {preset}"
                  title={preset}
                  aria-label={`Accent ${preset}`}
                  onclick={() => updateSettings({ accentColor: preset })}
                ></button>
              {/each}
            </div>
          </div>
        {/if}
      </div>
    </div>

    <div data-appearance-layout>
      <!-- Each control under its own heading, as Theme and Colour are. -->
      <div class="flex flex-wrap gap-x-8 gap-y-5">
        <div>
          <p class="mb-2 text-[12px] font-semibold text-zinc-200">Playlist bar</p>
          <div class="cherry-segmented" role="radiogroup" aria-label="Sidebar layout">
            {#each SIDEBAR_OPTIONS as option (option.label)}
              <button role="radio" aria-checked={compact === option.compact} onclick={() => updateSettings({ compactSidebar: option.compact })}>
                <i class="{option.icon} text-sm leading-none" aria-hidden="true"></i>{option.label}
              </button>
            {/each}
          </div>
        </div>
        <div>
          <p class="mb-2 text-[12px] font-semibold text-zinc-200">Playlist bar alignment</p>
          <div class="cherry-segmented" role="radiogroup" aria-label="Sidebar side">
            {#each SIDEBAR_SIDES as side (side.value)}
              <button role="radio" aria-checked={($settingsStore.sidebarSide ?? 'left') === side.value} onclick={() => updateSettings({ sidebarSide: side.value })}>
                <i class="{side.icon} text-sm leading-none" aria-hidden="true"></i>{side.label}
              </button>
            {/each}
          </div>
        </div>
        <div>
          <p class="mb-2 text-[12px] font-semibold text-zinc-200">Window buttons</p>
          <div class="cherry-segmented" role="radiogroup" aria-label="Window buttons" title="Minimise, maximise and close in the top bar">
            {#each [{ value: true, label: 'Show', icon: 'ph-app-window' }, { value: false, label: 'Hide', icon: 'ph-rectangle' }] as option (option.label)}
              <button role="radio" aria-checked={!!$settingsStore.windowControls === option.value} onclick={() => updateSettings({ windowControls: option.value })}>
                <i class="ph {option.icon} text-sm leading-none" aria-hidden="true"></i>{option.label}
              </button>
            {/each}
          </div>
        </div>
      </div>
    </div>

    <div>
      <div class="mb-2 flex items-center justify-between gap-2">
        <span class="text-[12px] font-semibold text-zinc-200">Zoom</span>
        <span class="flex items-center gap-2">
          {#if Math.abs(zoomValue - 1) > 0.001}
            <button class="cherry-settings-button" data-size="sm" onclick={resetZoom}>
              <i class="ph ph-arrow-counter-clockwise" aria-hidden="true"></i>Reset
            </button>
          {/if}
          <span class="text-[11px] tabular-nums text-zinc-500">{Math.round(zoomValue * 100)}%</span>
        </span>
      </div>
      <input
        type="range"
        min={ZOOM_MIN}
        max={ZOOM_MAX}
        step={ZOOM_STEP}
        value={zoomValue}
        style="--fill: {zoomFillPercent(zoomValue)}%"
        class="cherry-range cherry-range-always w-full"
        aria-label="UI zoom"
        oninput={(e) => {
          zoomDraft = Number((e.currentTarget as HTMLInputElement).value);
          applyZoom(zoomDraft);
        }}
        onchange={() => {
          if (zoomDraft !== null) {
            void updateSettings({ uiZoom: zoomDraft });
            zoomDraft = null;
          }
        }}
      />
      <!-- Visible step markers, aligned to the handle's travel (half a thumb
           in from each end). -->
      <div class="pointer-events-none mt-1.5 flex justify-between px-[6px]">
        {#each ZOOM_STEPS as step (step)}
          <span
            class="h-1.5 w-px rounded-full {Math.abs(step - zoomValue) < ZOOM_STEP / 2
              ? 'bg-[var(--color-accent2)]'
              : 'bg-white/15'}"
          ></span>
        {/each}
      </div>
    </div>
  </div>
</SettingsSection>
