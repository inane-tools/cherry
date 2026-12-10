<script lang="ts">
  import { tick } from 'svelte';
  import { authStore } from '$lib/app/services/auth';
  import { activeChannelStore, channelsStore, selectChannel } from '$lib/app/services/account';
  import { homeSectionsStore, reloadAll } from '$lib/app/services/playlists';
  import { go } from '$lib/app/services/navigation';
  import { isDesktop } from '$lib/app/services/platform';
  import { updateStore } from '$lib/app/services/updates';
  import { getCurrentWindow } from '$lib/desktop/window';
  import { settingsStore } from '$lib/app/services/settings';
  import { openDevTools } from '$lib/app/services/devtools';
  import logoUrl from '$lib/assets/logo.png';
  import AppMenu, { type AppMenuAction } from './AppMenu.svelte';
  import ShortcutsDialog from './ShortcutsDialog.svelte';
  import DevLogDialog from './DevLogDialog.svelte';

  /** A square tile like the sidebar's navigation buttons. `wide` stretches it
   *  to share the expanded sidebar's icon row; otherwise it is 40×40. */
  export let wide = false;
  /** Open the menu towards the content: right-aligned for a right-side sidebar. */
  export let menuAlign: 'left' | 'right' = 'left';
  /** `round`: a 32px circle like the title bar's buttons (extended title bar). */
  export let shape: 'tile' | 'round' = 'tile';
  let open = false;
  /** The keyboard shortcuts pop-up (its home since it left Settings). */
  let shortcutsOpen = false;
  /** The developer log pop-up (Developer submenu, developer tools on). */
  let devLogOpen = false;
  let anchor: HTMLButtonElement;
  $: profile = $activeChannelStore;
  $: name = profile?.name || $authStore?.accountLabel || 'Guest';
  $: initial = name.trim().charAt(0).toUpperCase() || 'G';
  $: target = $homeSectionsStore.find(section => section.header?.profile)?.header?.profile
    ?? (profile?.pageId?.startsWith('UC') ? { browseId: profile.pageId } : undefined);
  // Updates are announced here (the avatar badge and the first menu item)
  // rather than in the top bar.
  $: update = $updateStore.phase === 'available' || $updateStore.phase === 'ready' ? $updateStore : null;
  $: updateLabel = update ? `Update ${update.phase === 'ready' ? 'ready' : 'available'} · v${update.version}` : '';
  // Brand accounts, as Settings → Account lists them: a quick switcher
  // submenu when the Google account has more than one channel.
  $: channels = $authStore && $channelsStore.length > 1 ? $channelsStore.filter(channel => channel.isChannel) : [];
  $: activePage = profile?.pageId ?? '';
  $: switcher = channels.length ? [{
    label: 'Switch account',
    icon: 'ph ph-users-three',
    submenu: channels.map(channel => ({
      label: channel.name,
      icon: 'ph ph-user-circle',
      avatar: channel.avatarUrl,
      checked: (channel.pageId ?? '') === activePage,
      action: () => switchChannel(channel.pageId ?? ''),
    })),
  }] : [];
  // Only while Settings → Experimental → Developer tools is on.
  $: developer = $settingsStore.devToolsEnabled ? [{
    label: 'Developer',
    icon: 'ph ph-code',
    submenu: [
      { label: 'Open DevTools', icon: 'ph ph-bug', disabled: !isDesktop(), action: () => { void openDevTools(); } },
      { label: 'Developer log', icon: 'ph ph-list-magnifying-glass', action: () => { devLogOpen = true; } },
    ],
  }] : [];
  // The account first, then the app: Settings (it has no other menu entry,
  // only Ctrl+,) with the developer tools (when on) right under it, then a
  // divider, an available update (on the update yellow) and About and Quit.
  $: items = [
    { label: 'Profile', icon: 'ph ph-user', avatar: profile?.avatarUrl, disabled: !target, action: showProfile },
    ...switcher,
    { label: 'Settings', icon: 'ph ph-gear-six', separated: true, action: () => go('settings') },
    ...developer,
    { label: 'Keyboard shortcuts', icon: 'ph ph-keyboard', action: () => { shortcutsOpen = true; } },
    ...(update ? [{ label: updateLabel, icon: 'ph-fill ph-arrow-circle-up text-amber-400', highlight: true, separated: true, action: showUpdates }] : []),
    { label: 'About Cherry', icon: 'ph ph-info', image: logoUrl, separated: !update, action: () => go('about') },
    { label: 'Quit Cherry', icon: 'ph ph-sign-out', disabled: !isDesktop(), action: () => getCurrentWindow().close() },
  ] satisfies AppMenuAction[];

  async function showProfile() {
    if (!target) return;
    const { openProfile } = await import('$lib/app/services/browse');
    openProfile(target, name, profile?.avatarUrl ? [{ url: profile.avatarUrl }] : []);
  }

  /** The same switch as Settings → Account: set the channel, then reload the
   *  library and home feed for it. */
  async function switchChannel(pageId: string) {
    if (pageId === activePage) return;
    try {
      await selectChannel(pageId);
      await reloadAll();
    } catch (e) {
      console.warn('[cherry] account switch failed:', e);
    }
  }

  async function showUpdates() {
    // Updates live in Settings.
    go('settings');
    await tick();
    document.getElementById('cherry-updates')?.scrollIntoView({ block: 'center' });
  }
</script>

<!-- The picture fills the whole tile; hover dims it slightly like the other
     tiles' hover change. -->
<button bind:this={anchor} title={update ? `${name} · ${updateLabel}` : name} aria-label={update ? `Main menu, ${updateLabel}` : 'Main menu'} aria-haspopup="menu" aria-expanded={open}
  onclick={() => open = !open}
  class="group relative flex bg-[var(--color-avatar)] {shape === 'round' ? 'h-8 w-8 shrink-0 rounded-full' : `h-10 rounded-lg ${wide ? 'min-w-0 flex-1' : 'w-10 shrink-0'}`} {update ? 'update-ring' : ''}">
  <span class="flex h-full w-full overflow-hidden {shape === 'round' ? 'rounded-full' : 'rounded-lg'} transition-opacity group-hover:opacity-85">
    {#if profile?.avatarUrl}
      <img src={profile.avatarUrl} alt="" class="h-full w-full object-cover" />
    {:else}
      <span class="flex h-full w-full items-center justify-center bg-gradient-to-br from-[var(--color-accent)] to-[var(--color-accent2)] text-[13px] font-bold text-[#181818]">{initial}</span>
    {/if}
  </span>
  {#if update}
    <!-- The same filled arrow-in-circle as the menu's update row, sitting on
         the ring with no border of its own so the two read as one piece. A
         small dark dot behind the glyph fills its arrow cut-out, so the
         arrow does not show the picture through it. -->
    <span class="absolute -bottom-[5px] -right-[5px] flex h-[18px] w-[18px] items-center justify-center text-[18px] leading-none text-amber-400" aria-hidden="true" data-update-badge>
      <span class="absolute h-2.5 w-2.5 rounded-full bg-[#181818]"></span>
      <i class="ph-fill ph-arrow-circle-up relative block leading-none"></i>
    </span>
  {/if}
</button>

{#if open}
  <AppMenu {anchor} label="Main menu" align={menuAlign}
    onclose={() => open = false}
    {items} />
{/if}

{#if shortcutsOpen}
  <ShortcutsDialog onclose={() => shortcutsOpen = false} />
{/if}

{#if devLogOpen}
  <DevLogDialog onclose={() => devLogOpen = false} />
{/if}

<style>
  /* An update waiting: a thin yellow ring set off from the picture by a
     clear gap (an outline, so the gap shows whatever is behind the button:
     the title bar, the sidebar or the big player), following its round or
     rounded-square shape. */
  .update-ring { outline: 2px solid var(--color-amber-400, #fbbf24); outline-offset: 2px; }
</style>
