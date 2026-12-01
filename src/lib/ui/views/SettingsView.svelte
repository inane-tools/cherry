<script lang="ts">
  import { onMount } from 'svelte';
  import AccountSettings from './settings/AccountSettings.svelte';
  import AppearanceSettings from './settings/AppearanceSettings.svelte';
  import PlayerSettings from './settings/PlayerSettings.svelte';
  import IntegrationsSettings from './settings/IntegrationsSettings.svelte';
  import DataSettings from './settings/DataSettings.svelte';
  import ShortcutsSettings from './settings/ShortcutsSettings.svelte';
  import DeveloperSettings from './settings/DeveloperSettings.svelte';
  import AboutSettings from './settings/AboutSettings.svelte';

  // Each section is its own component in ./settings. This view owns the
  // section chips, scroll tracking, which collapsible sections are open, and
  // the two links between sections: signing out refreshes the data size, and
  // "Clear everything" (which signs out) clears the account message.
  let account: AccountSettings | undefined;
  let data: DataSettings | undefined;

  // ── Section chips ───────────────────────────────────────────────
  const SECTIONS = [
    { id: 'settings-account', label: 'Account' },
    { id: 'settings-appearance', label: 'Appearance' },
    { id: 'settings-player', label: 'Player' },
    { id: 'settings-integrations', label: 'Integrations' },
    { id: 'settings-data', label: 'Data' },
    { id: 'settings-shortcuts', label: 'Shortcuts' },
    { id: 'settings-about', label: 'About' },
  ];
  let activeSection = SECTIONS[0].id;
  /** Collapsible sections, closed until opened or jumped to. */
  let openSections: Record<string, boolean> = { 'settings-integrations': false, 'settings-shortcuts': false };
  let chipsScrolled = false;
  let chipBar: HTMLElement | undefined;
  let scroller: HTMLElement | null = null;

  /** The section whose top has passed under the chip bar is the current one. */
  function syncActiveSection(): void {
    if (!scroller || !chipBar) return;
    chipsScrolled = scroller.scrollTop > 0;
    const line = chipBar.getBoundingClientRect().bottom + 8;
    let current = SECTIONS[0].id;
    for (const section of SECTIONS) {
      const node = scroller.querySelector<HTMLElement>(`#${section.id}`);
      if (node && node.getBoundingClientRect().top <= line) current = section.id;
    }
    // At the very bottom the last sections may never reach the line.
    if (scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 2) current = SECTIONS[SECTIONS.length - 1].id;
    activeSection = current;
  }

  function jumpTo(id: string): void {
    const node = scroller?.querySelector<HTMLElement>(`#${id}`);
    // Jumping to a collapsed section opens it; its top stays put while it grows.
    if (id in openSections) openSections[id] = true;
    if (!scroller || !node || !chipBar) return;
    const offset = node.getBoundingClientRect().top - scroller.getBoundingClientRect().top - chipBar.offsetHeight;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    scroller.scrollTo({ top: scroller.scrollTop + offset, behavior: reduce ? 'auto' : 'smooth' });
    activeSection = id;
  }

  onMount(() => {
    scroller = chipBar?.closest<HTMLElement>('.cherry-overlay-scroll') ?? null;
    if (!scroller) return;
    scroller.addEventListener('scroll', syncActiveSection, { passive: true });
    return () => scroller?.removeEventListener('scroll', syncActiveSection);
  });
</script>

<div class="relative mx-auto max-w-4xl">
  <!-- The same shallow accent wash as the app shell, scrolling with the page. -->
  <div class="cherry-dialog-wash pointer-events-none absolute -inset-x-6 -top-6 h-56" aria-hidden="true"></div>
  <header class="relative mb-3">
    <h1 class="text-[26px] font-extrabold tracking-tight text-white sm:text-[32px]">Settings</h1>
  </header>

  <!-- Sticky offsets are measured inside the scroller's 24px padding, so -top-6
       pins the bar flush with the dialog's top edge. -->
  <nav bind:this={chipBar} class="cherry-chip-bar sticky -top-6 z-[5] -mx-6 mb-3 pb-4 pl-6 pr-14 pt-3" class:scrolled={chipsScrolled} aria-label="Settings sections">
    <div class="flex flex-wrap gap-2">
      {#each SECTIONS as section (section.id)}
        <button
          class="shrink-0 rounded-full px-3.5 py-1.5 text-[12px] font-semibold transition-colors {activeSection === section.id ? 'bg-white text-black' : 'cherry-nav-button text-zinc-200'}"
          aria-current={activeSection === section.id ? 'true' : undefined}
          onclick={() => jumpTo(section.id)}
        >{section.label}</button>
      {/each}
    </div>
  </nav>

  <div class="flex flex-col gap-3">
    <AccountSettings bind:this={account} onSignedOut={() => data?.refreshCacheLabel()} />
    <AppearanceSettings />
    <PlayerSettings />
    <IntegrationsSettings bind:open={openSections['settings-integrations']} />
    <DataSettings bind:this={data} onCleared={() => account?.clearMessage()} />
    <ShortcutsSettings bind:open={openSections['settings-shortcuts']} />
    <DeveloperSettings />
    <AboutSettings />

  </div>
</div>
