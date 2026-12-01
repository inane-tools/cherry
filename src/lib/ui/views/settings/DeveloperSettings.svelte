<script lang="ts">
  import SettingsSection from '$lib/ui/components/SettingsSection.svelte';
  import Toggle from '$lib/ui/components/Toggle.svelte';
  import { settingsStore, updateSettings } from '$lib/app/services/settings';
  import { openDevTools, reloadFrontend } from '$lib/app/services/devtools';
  import { isDesktop } from '$lib/app/services/platform';
</script>

{#if $settingsStore.developerUnlocked}
<!-- Developer -->
<SettingsSection
  title="Developer"
  description="Debug tools for Cherry itself."
>
  <div>
    <label class="flex items-center justify-between gap-4 py-3 first:pt-0">
      <span class="flex items-center gap-2 text-[12px] text-zinc-300"><i class="ph ph-code shrink-0 text-sm text-zinc-500"></i>Enable developer tools</span>
      <Toggle
        checked={$settingsStore.devToolsEnabled}
        label="Developer tools"
        onchange={(value) => updateSettings({ devToolsEnabled: value })}
      />
    </label>
    <div class="flex items-center justify-between gap-4 py-3 last:pb-0">
      <span class="flex items-center gap-2 text-[12px] text-zinc-300">
        <i class="ph-duotone ph-code-block shrink-0 text-sm text-zinc-500"></i>Chromium DevTools
        <span class="text-zinc-600">(F12)</span>
      </span>
      <div class="flex gap-2">
        <button
          class="rounded-lg bg-white/[0.06] h-8 px-3 text-[11px] text-zinc-400 transition-colors hover:bg-white/[0.1] hover:text-white disabled:opacity-40"
          disabled={!$settingsStore.devToolsEnabled || !isDesktop()}
          onclick={() => openDevTools()}
        >
          Open DevTools
        </button>
        <button
          class="rounded-lg bg-white/[0.06] h-8 px-3 text-[11px] text-zinc-400 transition-colors hover:bg-white/[0.1] hover:text-white"
          onclick={reloadFrontend}
        >
          Reload
        </button>
      </div>
    </div>
  </div>
</SettingsSection>
{/if}
