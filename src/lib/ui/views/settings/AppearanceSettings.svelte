<script lang="ts">
  import SettingsSection from '$lib/ui/components/SettingsSection.svelte';
  import Toggle from '$lib/ui/components/Toggle.svelte';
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

  const THEME_OPTIONS: { value: 'system' | 'light' | 'dark'; label: string; icon: string }[] = [
    { value: 'system', label: 'System', icon: 'ph-duotone ph-desktop' },
    { value: 'light', label: 'Light', icon: 'ph-duotone ph-sun' },
    { value: 'dark', label: 'Dark', icon: 'ph ph-moon' },
  ];
  const ACCENT_SOURCE_OPTIONS: { value: 'song' | 'custom'; label: string; icon: string }[] = [
    { value: 'song', label: 'Song art', icon: 'ph-duotone ph-vinyl-record' },
    { value: 'custom', label: 'Custom', icon: 'ph-duotone ph-paint-bucket' },
  ];
  const ACCENT_PRESETS = ['#ff4d5e', '#ff8a5c', '#8b5cf6', '#22c55e', '#0ea5e9', '#f5a524'];
  const SIDEBAR_OPTIONS = [
    { compact: false, label: 'Full', icon: 'ph ph-sidebar-simple' },
    { compact: true, label: 'Covers only', icon: 'ph ph-squares-four' },
  ];
  // Fixed colours: the previews show each theme as it looks, whatever theme is
  // active (Tailwind neutrals are remapped in light mode).
  const THEME_PREVIEW = {
    dark: { surface: '#050505', panel: '#161616', art: '#262626', text: '#3f3f46' },
    light: { surface: '#f4f4f5', panel: '#ffffff', art: '#e4e4e7', text: '#d4d4d8' },
  };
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
</script>

{#snippet themePreview(mode: 'system' | 'light' | 'dark')}
  <span class="relative block h-16 overflow-hidden rounded-lg" aria-hidden="true">
    {#each mode === 'system' ? (['light', 'dark'] as const) : [mode] as part (part)}
      {@const colors = THEME_PREVIEW[part]}
      <span
        class="absolute inset-0 flex gap-1 p-1.5"
        style:background={colors.surface}
        style:clip-path={mode === 'system' && part === 'dark' ? 'polygon(100% 0, 100% 100%, 0 100%)' : undefined}
      >
        <span class="flex w-1/4 flex-col gap-1 rounded-[5px] p-1" style:background={colors.panel}>
          {#each [0, 1, 2] as row (row)}<span class="h-1 rounded-full" style:background={colors.text}></span>{/each}
        </span>
        <span class="flex flex-1 flex-col gap-1">
          <span class="h-1.5 w-2/5 rounded-full bg-[var(--color-accent)]"></span>
          <span class="flex flex-1 gap-1">
            {#each [0, 1, 2] as card (card)}<span class="flex-1 rounded-[4px]" style:background={colors.art}></span>{/each}
          </span>
        </span>
      </span>
    {/each}
  </span>
{/snippet}

<SettingsSection
  id="settings-appearance"
  title="Appearance"
>
  <div class="flex flex-col gap-6">
    <div>
      <p class="mb-2 text-[12px] font-semibold text-zinc-200">Theme</p>
      <div class="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Theme">
        {#each THEME_OPTIONS as option (option.value)}
          {@const selected = $settingsStore.theme === option.value}
          <button
            role="radio"
            aria-checked={selected}
            class="group rounded-xl p-1.5 text-left transition-colors {selected ? 'bg-white/[0.06] ring-2 ring-[var(--color-accent)]' : 'bg-white/[0.03] hover:bg-white/[0.06]'}"
            onclick={() => updateSettings({ theme: option.value })}
          >
            {@render themePreview(option.value)}
            <span class="mt-1.5 flex items-center gap-1.5 px-1 text-[11px] font-medium transition-colors {selected ? 'text-white' : 'text-zinc-400 group-hover:text-white'}">
              <i class={option.icon} aria-hidden="true"></i>{option.label}
            </span>
          </button>
        {/each}
      </div>
    </div>

    <div class="grid gap-6 sm:grid-cols-2">
      <div>
        <p class="mb-2 text-[12px] font-semibold text-zinc-200">Accent colour</p>
        <div class="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Accent colour source">
          {#each ACCENT_SOURCE_OPTIONS as option (option.value)}
            {@const selected = $settingsStore.accentSource === option.value}
            <button
              role="radio"
              aria-checked={selected}
              class="group rounded-xl p-1.5 text-left transition-colors {selected ? 'bg-white/[0.06] ring-2 ring-[var(--color-accent)]' : 'bg-white/[0.03] hover:bg-white/[0.06]'}"
              onclick={() => updateSettings({ accentSource: option.value })}
            >
              <span class="flex h-12 items-center justify-center gap-2 rounded-lg bg-white/[0.04]" aria-hidden="true">
                {#if option.value === 'song'}
                  <span class="flex h-8 w-8 items-center justify-center overflow-hidden rounded-md bg-[var(--color-art)]">
                    {#if previewArt}
                      <img src={previewArt} alt="" class="h-full w-full object-cover" />
                    {:else}
                      <i class="ph-duotone ph-vinyl-record text-lg text-zinc-500"></i>
                    {/if}
                  </span>
                  <span class="flex flex-col gap-1">
                    <span class="h-2 w-6 rounded-full bg-[var(--color-accent)]"></span>
                    <span class="h-2 w-4 rounded-full bg-[var(--color-accent2)]"></span>
                  </span>
                {:else}
                  {#each ACCENT_PRESETS.slice(0, 4) as preset (preset)}
                    <span class="h-3.5 w-3.5 rounded-full" style:background={preset}></span>
                  {/each}
                {/if}
              </span>
              <span class="mt-1.5 flex items-center gap-1.5 px-1 text-[11px] font-medium transition-colors {selected ? 'text-white' : 'text-zinc-400 group-hover:text-white'}">
                <i class={option.icon} aria-hidden="true"></i>{option.label}
              </span>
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

      <div>
        <p class="mb-2 text-[12px] font-semibold text-zinc-200">Sidebar</p>
        <div class="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Sidebar layout">
          {#each SIDEBAR_OPTIONS as option (option.label)}
            {@const selected = !!$settingsStore.compactSidebar === option.compact}
            <button
              role="radio"
              aria-checked={selected}
              class="group rounded-xl p-1.5 text-left transition-colors {selected ? 'bg-white/[0.06] ring-2 ring-[var(--color-accent)]' : 'bg-white/[0.03] hover:bg-white/[0.06]'}"
              onclick={() => updateSettings({ compactSidebar: option.compact })}
            >
              <span class="flex h-12 gap-1 rounded-lg bg-white/[0.04] p-1" aria-hidden="true">
                <span class="flex shrink-0 flex-col gap-1 rounded-[5px] bg-white/[0.08] p-1 {option.compact ? 'w-4 items-center' : 'w-2/5'}">
                  {#each [0, 1, 2] as row (row)}
                    {#if option.compact}
                      <span class="h-2 w-2 rounded-[2px] bg-white/20"></span>
                    {:else}
                      <span class="flex items-center gap-1"><span class="h-2 w-2 shrink-0 rounded-[2px] bg-white/20"></span><span class="h-1 flex-1 rounded-full bg-white/15"></span></span>
                    {/if}
                  {/each}
                </span>
                <span class="flex-1 rounded-[5px] bg-white/[0.03]"></span>
              </span>
              <span class="mt-1.5 flex items-center gap-1.5 px-1 text-[11px] font-medium transition-colors {selected ? 'text-white' : 'text-zinc-400 group-hover:text-white'}">
                <i class={option.icon} aria-hidden="true"></i>{option.label}
              </span>
            </button>
          {/each}
        </div>
      </div>
    </div>

    <div>
      <p class="mb-1 text-[12px] font-semibold text-zinc-200">Surfaces</p>
      <div class="grid gap-x-6 sm:grid-cols-2">
        <label class="flex items-center gap-3 py-1.5">
          <span class="h-7 w-11 shrink-0 rounded-md ring-1 ring-inset ring-white/10" style:background="linear-gradient(to bottom, color-mix(in srgb, var(--color-accent) 40%, var(--color-surface)), var(--color-surface) 85%)" aria-hidden="true"></span>
          <span class="flex-1 text-[12px] text-zinc-300">Accent gradients</span>
          <Toggle checked={$settingsStore.gradientsEnabled} label="Background gradients" onchange={(value) => updateSettings({ gradientsEnabled: value })} />
        </label>
        <label class="flex items-center gap-3 py-1.5">
          <span class="h-7 w-11 shrink-0 rounded-md ring-1 ring-inset ring-white/10" style:background="color-mix(in srgb, var(--color-accent) 16%, var(--color-surface))" aria-hidden="true"></span>
          <span class="flex-1 text-[12px] text-zinc-300">Tint surfaces with accent</span>
          <Toggle checked={$settingsStore.tintedBackground} label="Tinted surfaces" onchange={(value) => updateSettings({ tintedBackground: value })} />
        </label>
        <label class="flex items-center gap-3 py-1.5">
          <span class="relative h-7 w-11 shrink-0 rounded-md bg-[var(--color-surface)] ring-1 ring-inset ring-white/10" aria-hidden="true"><span class="absolute inset-y-1 right-1 w-3 rounded-[3px] bg-white/15"></span></span>
          <span class="flex-1 text-[12px] text-zinc-300">Always show queue when there’s room</span>
          <Toggle checked={$settingsStore.queueSidebar} label="Always show queue (when there’s room)" onchange={(value) => updateSettings({ queueSidebar: value })} />
        </label>
        <label class="flex items-center gap-3 py-1.5">
          <span class="flex h-7 w-11 shrink-0 items-start justify-end gap-[3px] rounded-md bg-[var(--color-surface)] p-1.5 ring-1 ring-inset ring-white/10" aria-hidden="true">
            {#each [0, 1, 2] as dot (dot)}<span class="h-1 w-1.5 rounded-full bg-white/30"></span>{/each}
          </span>
          <span class="flex-1 text-[12px] text-zinc-300">Show window controls</span>
          <Toggle checked={$settingsStore.windowControls} label="Show window controls" onchange={(value) => updateSettings({ windowControls: value })} />
        </label>
      </div>
    </div>

    <div>
      <div class="mb-2 flex items-center justify-between">
        <span class="text-[12px] font-semibold text-zinc-200">Zoom</span>
        <span class="text-[11px] tabular-nums text-zinc-500">{Math.round(zoomValue * 100)}%</span>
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
