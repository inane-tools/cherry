<script lang="ts">
  import Spinner from '$lib/ui/components/Spinner.svelte';
  import SettingsSection from '$lib/ui/components/SettingsSection.svelte';
  import Toggle from '$lib/ui/components/Toggle.svelte';
  import Dropdown from '$lib/ui/components/Dropdown.svelte';
  import { get } from 'svelte/store';
  import { signInWithCookie, signOut } from '$lib/app/services/auth';
  import { abandonSignIn, cancelSignIn, signInState, startSignIn } from '$lib/app/services/signIn';
  import { libraryError, libraryLoading, playlistStore, refreshLibrary, reloadAll } from '$lib/app/services/playlists';
  import {
    activeChannelStore,
    channelsStore,
    refreshActiveProfile,
    selectChannel,
  } from '$lib/app/services/account';
  import { settingsStore, updateSettings } from '$lib/app/services/settings';
  import { setDefaultPlaylist } from '$lib/app/services/playlistEdit';
  import { addablePlaylistsStore, loadAddablePlaylists } from '$lib/app/services/addablePlaylists';
  import { errorMessage, isDesktop } from '$lib/app/services/platform';
  import { thumbnailSources } from '$lib/core/models';
  import { shownAuth, signInPreview, stopSignInPreview } from '$lib/app/services/signInPreview';

  /** Called after a successful sign-out (Settings refreshes the data size). */
  export let onSignedOut: () => void | Promise<void> = () => {};
  /** "Clear everything" signs out too; Settings uses this to drop a stale message. */
  export function clearMessage(): void {
    message = '';
  }

  // The default-playlist list must only contain writable playlists.
  void loadAddablePlaylists();

  // The login window flow is shared with the welcome gate (services/signIn).
  $: phase = $signInState.phase;
  $: popupStatus = $signInState.status;
  $: if ($signInState.error) error = $signInState.error;
  let message = '';
  let error = '';

  // Manual fallback
  let showPaste = false;
  /** Brand account list, opened from the account name in the header. */
  let showChannels = false;
  $: hasBrandAccounts = !!$shownAuth && $channelsStore.length > 1;
  let cookie = '';
  let label = '';
  let busy = false;

  $: playlistOptions = [
    { value: '', label: 'Always ask', icon: 'ph-question' },
    ...($settingsStore.defaultPlaylistBrowseId &&
    !$addablePlaylistsStore.some((p) => p.browseId === $settingsStore.defaultPlaylistBrowseId)
      ? [
          {
            value: $settingsStore.defaultPlaylistBrowseId,
            label: $settingsStore.defaultPlaylistTitle || 'Saved default',
          },
        ]
      : []),
    ...$addablePlaylistsStore.map((p) => ({ value: p.browseId, label: p.title, images: thumbnailSources(p.thumbnails ?? [], 60) })),
  ];

  async function setDefaultPlaylistById(id: string): Promise<void> {
    const playlist = get(addablePlaylistsStore).find((p) => p.browseId === id) ?? null;
    await setDefaultPlaylist(playlist);
  }

  $: profile = $activeChannelStore;
  $: name = profile?.name || $shownAuth?.accountLabel || 'No session';
  $: initial = name.charAt(0).toUpperCase() || 'Y';

  async function chooseChannel(pageId: string) {
    if (busy) return;
    busy = true; error = ''; message = '';
    try {
      await selectChannel(pageId);
      await reloadAll();
    } catch (e) { error = e instanceof Error ? e.message : String(e); }
    finally { busy = false; }
  }

  function loginWithYouTube() {
    message = '';
    error = '';
    void startSignIn(({ playlists, preview }) => {
      // Acting out a sign-in ends the preview, as a real one would.
      if (preview) stopSignInPreview();
      else message = `Signed in — ${playlists} playlists loaded.`;
    });
  }

  function cancelLogin() {
    cancelSignIn();
  }

  async function disconnect() {
    abandonSignIn();
    message = '';
    error = '';
    try {
      await signOut();
      message = 'Signed out.';
      await onSignedOut();
    } catch (e) {
      error = `Could not sign out: ${errorMessage(e)} Please try again.`;
    }
  }

  async function refreshPlaylists() {
    message = '';
    error = '';
    try {
      await refreshLibrary();
      await refreshActiveProfile();
      message = `Playlists refreshed — ${get(playlistStore).length} loaded.`;
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    }
  }

  async function pasteLogin(e: SubmitEvent) {
    e.preventDefault();
    // Sign-in preview: the token is not used, and the session stays as it is.
    if ($signInPreview) { cookie = ''; stopSignInPreview(); return; }
    busy = true;
    message = '';
    error = '';
    try {
      await signInWithCookie(cookie, label);
      await reloadAll();
      await refreshActiveProfile();
      cookie = '';
      message = `Token saved — ${get(playlistStore).length} playlists loaded.`;
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    } finally {
      busy = false;
    }
  }

</script>

<SettingsSection
  id="settings-account"
  title={name}
  description={`${profile?.handle ? `${profile.handle} · ` : ''}${$playlistStore.length} playlists`}
  onToggle={hasBrandAccounts ? () => (showChannels = !showChannels) : undefined}
  expanded={showChannels}
>
  <span slot="leading" class="h-11 w-11 shrink-0 overflow-hidden rounded-full bg-[var(--color-avatar)]">
    {#if profile?.avatarUrl}
      <img src={profile.avatarUrl} alt="" class="h-full w-full object-cover" />
    {:else}
      <span class="flex h-full w-full items-center justify-center bg-gradient-to-br from-[var(--color-accent)] to-[var(--color-accent2)] text-sm font-bold text-[#181818]">{initial}</span>
    {/if}
  </span>

  <span slot="action">
    {#if $shownAuth}
      <div class="flex items-center gap-2">
        <button
          class="cherry-settings-button"
          disabled={$libraryLoading}
          onclick={refreshPlaylists}
          title="Refresh playlists"
          data-refresh-playlists
        >
          <i class="ph ph-arrow-clockwise text-sm" class:animate-spin={$libraryLoading}></i>
          {$libraryLoading ? 'Refreshing…' : 'Refresh'}
        </button>
        <button
          class="cherry-settings-button" data-tone="danger"
          onclick={disconnect}
        >
          <i class="ph ph-sign-out text-sm"></i>
          Sign out
        </button>
      </div>
    {/if}
  </span>

  {#if $shownAuth && $libraryError}
    <p class="mb-3 text-xs text-amber-200">Signed in, but the library could not be loaded: {$libraryError}</p>
  {/if}
  {#if $shownAuth?.persistence === 'memory'}
    <p class="mb-3 text-xs text-amber-200">Signed in for this session only. Secure credential storage is unavailable; unlock your system keyring to remember sign-in after closing Cherry.</p>
  {/if}
  {#if !$shownAuth && phase !== 'waiting'}
    <button
      class="cherry-settings-button w-full !h-10" data-tone="accent"
      disabled={phase === 'starting' || (!isDesktop() && !$signInPreview)}
      onclick={loginWithYouTube}
    >
      <i class="ph-fill ph-youtube-logo text-base"></i>
      {phase === 'starting' ? 'Opening…' : 'Sign in with YouTube Music'}
    </button>
    {#if !isDesktop() && !$signInPreview}
      <p class="mt-2 text-[10px] text-zinc-600">In-app sign-in needs the desktop app.</p>
    {/if}
  {/if}

  {#if phase === 'waiting'}
    <div class="flex items-center justify-between gap-3 rounded-lg border border-[var(--color-accent)]/20 bg-black/20 px-3 py-2.5 text-[11px] text-zinc-300">
      <span class="flex min-w-0 items-center gap-2">
        <Spinner />
        <span class="truncate">{popupStatus || 'Sign in to YouTube Music in the opened window.'}</span>
      </span>
      <button class="shrink-0 text-zinc-400 transition-colors hover:text-white" onclick={cancelLogin}>Cancel</button>
    </div>
  {/if}

  {#if !$shownAuth}
    <button
      class="mt-3 flex items-center gap-1 text-[10px] text-zinc-500 transition-colors hover:text-zinc-300"
      onclick={() => (showPaste = !showPaste)}
    >
      <i class={showPaste ? 'ph ph-caret-up' : 'ph ph-caret-down'}></i>
      Paste a session token instead
    </button>
    {#if showPaste}
      <form class="mt-2 flex flex-col gap-2 sm:flex-row" onsubmit={pasteLogin}>
        <input
          bind:value={label}
          placeholder="Label (optional)"
          class="rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-[11px] text-zinc-100 outline-none transition-colors placeholder:text-zinc-600 focus:border-[var(--color-accent)]/60 sm:w-28"
        />
        <input
          bind:value={cookie}
          type="password"
          placeholder="paste Cookie header…"
          class="min-w-0 flex-1 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 font-mono text-[11px] text-zinc-100 outline-none transition-colors placeholder:text-zinc-600 focus:border-[var(--color-accent)]/60"
        />
        <button
          disabled={busy || !cookie.trim()}
          class="cherry-settings-button" data-tone="accent"
        >
          {busy ? 'Saving…' : 'Save'}
        </button>
      </form>
    {/if}
  {/if}

  {#if hasBrandAccounts && showChannels}
    <div class="mt-4 border-t border-white/[0.06] pt-3">
      <!-- Collapsed by default; the account name above toggles it. -->
      <div class="flex flex-col gap-0.5">
        {#each $channelsStore.filter((c) => c.isChannel) as channel}
          <button
            disabled={busy}
            class="flex items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[11px] transition-colors disabled:opacity-50 {$activeChannelStore && ($activeChannelStore.pageId ?? '') ===
            (channel.pageId ?? '')
              ? 'bg-[var(--color-accent)]/15 text-white'
              : 'text-zinc-400 hover:bg-white/5'}"
            onclick={() => chooseChannel(channel.pageId ?? '')}
          >
            <span class="h-5 w-5 shrink-0 overflow-hidden rounded-full bg-[var(--color-avatar)]">
              {#if channel.avatarUrl}
                <img src={channel.avatarUrl} alt="" class="h-full w-full object-cover" />
              {:else}
                <span class="flex h-full w-full items-center justify-center text-[9px] text-[var(--color-accent2)]">{channel.name.charAt(0).toUpperCase()}</span>
              {/if}
            </span>
            <span class="min-w-0 flex-1 truncate">{channel.name}</span>
            {#if $activeChannelStore && ($activeChannelStore.pageId ?? '') === (channel.pageId ?? '')}
              <i class="ph ph-check text-sm text-[var(--color-accent2)]"></i>
            {/if}
          </button>
        {/each}
      </div>
    </div>
  {/if}

  {#if $shownAuth}
    <!-- Two evenly spaced rows: label, and the control at the right. -->
    <div class="mt-4 flex flex-col gap-3 border-t border-white/[0.06] pt-4" data-account-rows>
      <div class="flex items-center justify-between gap-4">
        <span class="text-[12px] text-zinc-300">Show YouTube playlists</span>
        <Toggle checked={$settingsStore.showYoutubePlaylists} label="Show YouTube playlists" onchange={(value) => updateSettings({ showYoutubePlaylists: value })} />
      </div>
      <div class="flex items-center justify-between gap-4">
        <span class="shrink-0 text-[12px] text-zinc-300">Default save playlist</span>
        <Dropdown
          value={$settingsStore.defaultPlaylistBrowseId}
          options={playlistOptions}
          onchange={setDefaultPlaylistById}
          buttonClass="max-w-[18rem]"
          ariaLabel="Default save playlist"
        />
      </div>
    </div>
  {/if}

  {#if message}
    <p class="mt-3 flex items-start gap-1.5 text-[11px] text-emerald-300">
      <i class="ph-fill ph-check-circle mt-0.5 shrink-0"></i>{message}
    </p>
  {/if}
  {#if error}
    <p class="mt-3 flex items-start gap-1.5 text-[11px] text-rose-300">
      <i class="ph-fill ph-warning-circle mt-0.5 shrink-0"></i>{error}
    </p>
  {/if}
</SettingsSection>
