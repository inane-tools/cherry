<script lang="ts">
  import SettingsSection from '$lib/ui/components/SettingsSection.svelte';
  import Toggle from '$lib/ui/components/Toggle.svelte';
  import { settingsStore, updateSettings } from '$lib/app/services/settings';
  import { openDevTools, reloadFrontend } from '$lib/app/services/devtools';
  import { isDesktop } from '$lib/app/services/platform';
  import { updateStore, updateSpoofed, startUpdateSpoof, stopUpdateSpoof, spoofUpdatePhase, type Phase } from '$lib/app/services/updates';
  import { go } from '$lib/app/services/navigation';
  import { startSignInPreview } from '$lib/app/services/signInPreview';
  import { tick } from 'svelte';

  /** Every stage the update UI has, in the order an update goes through them. */
  const UPDATE_STAGES: { phase: Phase; label: string }[] = [
    { phase: 'checking', label: 'Checking' },
    { phase: 'current', label: 'Up to date' },
    { phase: 'available', label: 'Available' },
    { phase: 'downloading', label: 'Downloading' },
    { phase: 'ready', label: 'Ready' },
    { phase: 'installing', label: 'Installing' },
    { phase: 'error', label: 'Error' },
  ];

  async function showUpdates(): Promise<void> {
    go('settings');
    await tick();
    document.getElementById('settings-updates')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  /** Collapsible; Settings opens it when its chip is used. */
  export let open = false;
</script>

<SettingsSection
  id="settings-experimental"
  collapsible
  bind:open
  title="Experimental"
  description="Experimental options, never worn... [ developer options here too, things may be broken. ]"
>
  <div class="flex flex-col gap-3">
    <label class="flex items-center justify-between gap-4">
      <span class="flex items-center gap-2 text-[12px] text-zinc-300">
        <i class="ph-duotone ph-waveform shrink-0 text-sm text-zinc-500" aria-hidden="true"></i>Music visualizer in the background
      </span>
      <Toggle checked={$settingsStore.visualizerEnabled} label="Music visualizer in the background"
        onchange={(value) => updateSettings({ visualizerEnabled: value })} />
    </label>
    <label class="flex items-center justify-between gap-4">
      <span class="flex items-center gap-2 text-[12px] text-zinc-300">
        <i class="ph-duotone ph-play-circle shrink-0 text-sm text-zinc-500" aria-hidden="true"></i>Redesigned player bar
      </span>
      <Toggle checked={$settingsStore.playerBarRedesign} label="Redesigned player bar"
        onchange={(value) => updateSettings({ playerBarRedesign: value })} />
    </label>
  </div>

  <!-- Debug tools for Cherry itself, always listed under the experimental
       features; DevTools still need the switch turned on first. -->
  <div class="mt-6 flex flex-col gap-3">
    <!-- -mb-1: 8px to its rows, as every other group label in Settings. -->
    <p class="-mb-1 text-[12px] font-semibold text-zinc-200">DevTools</p>
    <label class="flex items-center justify-between gap-4">
      <span class="flex items-center gap-2 text-[12px] text-zinc-300">
        <i class="ph ph-code shrink-0 text-sm text-zinc-500" aria-hidden="true"></i>Enable developer tools
      </span>
      <Toggle checked={$settingsStore.devToolsEnabled} label="Developer tools"
        onchange={(value) => updateSettings({ devToolsEnabled: value })} />
    </label>
    <div class="flex items-center justify-between gap-4">
      <span class="flex items-center gap-2 text-[12px] text-zinc-300">
        <i class="ph-duotone ph-code-block shrink-0 text-sm text-zinc-500" aria-hidden="true"></i>Chromium DevTools
        <span class="text-zinc-600">(F12)</span>
      </span>
      <div class="flex gap-2">
        <button class="cherry-settings-button"
          disabled={!$settingsStore.devToolsEnabled || !isDesktop()} onclick={() => openDevTools()}>Open DevTools</button>
        <button class="cherry-settings-button"
          onclick={reloadFrontend}>Reload</button>
      </div>
    </div>

    <!-- The signed-out flow (welcome gate, then Settings with the sign-in
         buttons) without signing out; the buttons only act out their steps. -->
    <div class="flex items-center justify-between gap-4">
      <span class="flex items-center gap-2 text-[12px] text-zinc-300">
        <i class="ph-duotone ph-sign-in shrink-0 text-sm text-zinc-500" aria-hidden="true"></i>Sign-in flow
        <span class="text-zinc-600">(stays signed in)</span>
      </span>
      <button data-sign-in-preview-start class="cherry-settings-button"
        onclick={startSignInPreview}>Preview</button>
    </div>

    <!-- A fake update played through the real update UI (Updates in
         Settings, the account menu), to see every stage without a release.
         Nothing is downloaded or installed. -->
    <label class="flex items-center justify-between gap-4">
      <span class="flex items-center gap-2 text-[12px] text-zinc-300">
        <i class="ph-duotone ph-arrow-circle-up shrink-0 text-sm text-zinc-500" aria-hidden="true"></i>Spoof an update
      </span>
      <Toggle checked={$updateSpoofed} label="Spoof an update"
        onchange={(value) => (value ? startUpdateSpoof() : stopUpdateSpoof())} />
    </label>
    {#if $updateSpoofed}
      <div data-update-spoof class="flex flex-col gap-2 pl-6">
        <div class="flex flex-wrap gap-1.5" role="group" aria-label="Spoofed update stage">
          {#each UPDATE_STAGES as stage (stage.phase)}
            <button
              data-spoof-phase={stage.phase}
              aria-pressed={$updateStore.phase === stage.phase}
              class="cherry-settings-button" data-size="sm"
              onclick={() => spoofUpdatePhase(stage.phase)}>{stage.label}</button>
          {/each}
        </div>
        <p class="text-[11px] text-zinc-500">
          Check, Download and Install in <button class="text-zinc-300 underline-offset-2 hover:underline" onclick={showUpdates}>Updates</button>
          play through the stages too. Nothing is downloaded or installed.
        </p>
      </div>
    {/if}
  </div>
</SettingsSection>
