<script lang="ts">
  import AccountSettings from './settings/AccountSettings.svelte';
  import AppearanceSettings from './settings/AppearanceSettings.svelte';
  import PlayerSettings from './settings/PlayerSettings.svelte';
  import ExperimentalSettings from './settings/ExperimentalSettings.svelte';
  import IntegrationsSettings from './settings/IntegrationsSettings.svelte';
  import DataSettings from './settings/DataSettings.svelte';
  import AboutSettings from './settings/AboutSettings.svelte';
  import SettingsSection from '$lib/ui/components/SettingsSection.svelte';
  import UpdateSettings from '$lib/ui/components/UpdateSettings.svelte';
  import { go } from '$lib/app/services/navigation';
  import { buildDate, versionName } from '$lib/app/services/release';
  import logoUrl from '$lib/assets/logo.png';

  // Each section is its own component in ./settings. This view owns which
  // collapsible sections are open and the two links between sections:
  // signing out refreshes the data size, and "Clear everything" (which signs
  // out) clears the account message. The sections are one scrolling column;
  // there is no chip bar to jump between them.
  /** In the signed-out floating panel (SettingsOverlay) rather than the
   *  page area: the panel keeps its accent wash and About inline. */
  export let dialog = false;

  let account: AccountSettings | undefined;
  let data: DataSettings | undefined;
  /** Collapsible sections, closed until opened. */
  let openSections: Record<string, boolean> = { 'settings-integrations': false, 'settings-experimental': false };
</script>

<div class="relative mx-auto max-w-4xl {dialog ? '' : 'pt-6'}" data-settings-page={dialog ? undefined : ''} data-settings-content>
  {#if dialog}
    <!-- The same shallow accent wash as the app shell, scrolling with the panel. -->
    <div class="cherry-dialog-wash pointer-events-none absolute -inset-x-6 -top-6 h-56" aria-hidden="true"></div>
  {/if}
  <header class="relative mb-5">
    <h1 class="text-[26px] font-extrabold tracking-tight text-white sm:text-[32px]">Settings</h1>
  </header>

  <div class="flex flex-col gap-3">
    <AccountSettings bind:this={account} onSignedOut={() => data?.refreshCacheLabel()} />
    <IntegrationsSettings bind:open={openSections['settings-integrations']} />
    <AppearanceSettings />
    <PlayerSettings />
    <DataSettings bind:this={data} onCleared={() => account?.clearMessage()} />
    <ExperimentalSettings bind:open={openSections['settings-experimental']} />
    <!-- Updates stay in Settings; the About page is for reading. -->
    <SettingsSection id="settings-updates" title="Updates" description="New versions of Cherry, checked at startup.">
      <UpdateSettings />
    </SettingsSection>
    {#if dialog}
      <!-- Signed out, the About page would open behind the sign-in gate, so
           the panel keeps About (and its disclaimer) inline. -->
      <AboutSettings />
    {:else}
      <button type="button" data-about-link
        class="cherry-card flex items-center gap-3 rounded-xl bg-[var(--color-card)] p-5 text-left transition-colors hover:bg-white/[0.06]"
        onclick={() => go('about')}>
        <img src={logoUrl} alt="" draggable="false" class="h-8 w-8 shrink-0" />
        <span class="min-w-0 flex-1">
          <span class="block text-[14px] font-semibold text-white">About Cherry</span>
          <!-- "v2.4.0 Wakkanai · build date": the version with its codename, then the build. -->
          <span class="block text-[11px] tabular-nums text-zinc-500">{[`v${versionName(__APP_VERSION__)}`, buildDate(__CHERRY_BUILD__)].filter(Boolean).join(' · ')}</span>
        </span>
        <i class="ph ph-caret-right text-base text-zinc-500" aria-hidden="true"></i>
      </button>
    {/if}
  </div>
</div>
