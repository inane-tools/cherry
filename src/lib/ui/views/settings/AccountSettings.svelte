<script lang="ts">
  import Spinner from '$lib/ui/components/Spinner.svelte';
  import SettingsSection from '$lib/ui/components/SettingsSection.svelte';
  import Toggle from '$lib/ui/components/Toggle.svelte';
  import Dropdown from '$lib/ui/components/Dropdown.svelte';
  import { onDestroy } from 'svelte';
  import { get } from 'svelte/store';
  import {
    authStore,
    beginYtmLogin,
    cancelYtmLogin,
    finishYtmLogin,
    pollYtmStatus,
    signInWithCookie,
    signOut,
  } from '$lib/app/services/auth';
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

  /** Called after a successful sign-out (Settings refreshes the data size). */
  export let onSignedOut: () => void | Promise<void> = () => {};
  /** "Clear everything" signs out too; Settings uses this to drop a stale message. */
  export function clearMessage(): void {
    message = '';
  }

  // The default-playlist list must only contain writable playlists.
  void loadAddablePlaylists();

  type LoginPhase = 'idle' | 'starting' | 'waiting';
  let phase: LoginPhase = 'idle';
  let popupStatus = '';
  let message = '';
  let error = '';
  let polling = false;
  // Bumped by every start, cancel and sign-out. A poll that resolves after its
  // attempt ended (e.g. Cancel while it was awaiting) must not write status or
  // finish a sign-in the user abandoned.
  let loginAttempt = 0;
  let statusTimer: ReturnType<typeof setInterval> | null = null;

  // Manual fallback
  let showPaste = false;
  let cookie = '';
  let label = '';
  let busy = false;

  $: playlistOptions = [
    { value: '', label: 'Always ask' },
    ...($settingsStore.defaultPlaylistBrowseId &&
    !$addablePlaylistsStore.some((p) => p.browseId === $settingsStore.defaultPlaylistBrowseId)
      ? [
          {
            value: $settingsStore.defaultPlaylistBrowseId,
            label: $settingsStore.defaultPlaylistTitle || 'Saved default',
          },
        ]
      : []),
    ...$addablePlaylistsStore.map((p) => ({ value: p.browseId, label: p.title })),
  ];

  async function setDefaultPlaylistById(id: string): Promise<void> {
    const playlist = get(addablePlaylistsStore).find((p) => p.browseId === id) ?? null;
    await setDefaultPlaylist(playlist);
  }

  $: profile = $activeChannelStore;
  $: name = profile?.name || $authStore?.accountLabel || 'No session';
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

  function stopPolling() {
    if (statusTimer) clearInterval(statusTimer);
    statusTimer = null;
  }

  async function checkLogin() {
    // Never overlap polls: reading native cookies while another read (or the
    // window teardown) is in flight is what tripped the wry panic.
    if (polling) return;
    polling = true;
    const attempt = loginAttempt;
    try {
      const status = await pollYtmStatus();
      if (attempt !== loginAttempt) return;
      if (!status.open && !status.loggedIn) {
        // The user closed the window. Stop polling instead of hammering the
        // browser cookie store after its login window has closed.
        stopPolling();
        if (phase === 'waiting') {
          phase = 'idle';
          popupStatus = 'Login window closed';
        }
        return;
      }
      popupStatus = status.loggedIn ? 'Account detected — finishing…' : `Waiting for sign-in…`;
    if (status.loggedIn) {
      stopPolling();
      try {
        await finishYtmLogin();
        // Resolve the channel context and the profile straight away, instead
        // of leaving the top bar/account blank until a later reload.
        await reloadAll();
        await refreshActiveProfile();
        message = `Signed in — ${get(playlistStore).length} playlists loaded.`;
      } catch (e) {
        error = e instanceof Error ? e.message : String(e);
      } finally {
        phase = 'idle';
      }
    }
    } finally {
      polling = false;
    }
  }

  function startPolling() {
    stopPolling();
    statusTimer = setInterval(() => void checkLogin(), 2500);
    void checkLogin();
  }

  async function loginWithYouTube() {
    loginAttempt++;
    phase = 'starting';
    message = '';
    error = '';
    try {
      await beginYtmLogin();
      phase = 'waiting';
      startPolling();
    } catch (e) {
      phase = 'idle';
      error = e instanceof Error ? e.message : String(e);
    }
  }

  function cancelLogin() {
    loginAttempt++;
    stopPolling();
    cancelYtmLogin();
    phase = 'idle';
    popupStatus = '';
  }

  async function disconnect() {
    loginAttempt++;
    stopPolling();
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

  onDestroy(stopPolling);
</script>

<SettingsSection id="settings-account" title={name} description={`${profile?.handle ? `${profile.handle} · ` : ''}${$playlistStore.length} playlists`}>
  <span slot="leading" class="h-9 w-9 shrink-0 overflow-hidden rounded-full bg-[var(--color-avatar)]">
    {#if profile?.avatarUrl}
      <img src={profile.avatarUrl} alt="" class="h-full w-full object-cover" />
    {:else}
      <span class="flex h-full w-full items-center justify-center bg-gradient-to-br from-[var(--color-accent)] to-[var(--color-accent2)] text-sm font-bold text-[#181818]">{initial}</span>
    {/if}
  </span>

  <span slot="action">
    {#if $authStore}
      <div class="flex items-center gap-2">
        <button
          class="flex h-8 w-8 items-center justify-center rounded-lg bg-white/[0.06] text-zinc-400 transition-colors hover:bg-white/[0.1] hover:text-white disabled:opacity-40"
          disabled={$libraryLoading}
          onclick={refreshPlaylists}
          title="Refresh playlists"
          aria-label="Refresh playlists"
        >
          <i class="ph ph-arrow-clockwise text-sm" class:animate-spin={$libraryLoading}></i>
        </button>
        <button
          class="flex items-center gap-1.5 rounded-lg bg-rose-500/10 h-8 px-3 text-[11px] text-rose-300 transition-colors hover:bg-rose-500/20"
          onclick={disconnect}
        >
          <i class="ph ph-sign-out text-sm"></i>
          Sign out
        </button>
      </div>
    {/if}
  </span>

  {#if $authStore && $libraryError}
    <p class="mb-3 text-xs text-amber-200">Signed in, but the library could not be loaded: {$libraryError}</p>
  {/if}
  {#if $authStore?.persistence === 'memory'}
    <p class="mb-3 text-xs text-amber-200">Signed in for this session only. Secure credential storage is unavailable; unlock your system keyring to remember sign-in after closing Cherry.</p>
  {/if}
  {#if !$authStore && phase !== 'waiting'}
    <button
      class="cherry-btn-scrim flex w-full items-center justify-center gap-2 rounded-lg bg-[var(--color-accent)] px-3 py-2.5 text-[12px] font-semibold text-white transition-colors hover:bg-[var(--color-accent2)] disabled:opacity-40"
      disabled={phase === 'starting' || !isDesktop()}
      onclick={loginWithYouTube}
    >
      <i class="ph-fill ph-youtube-logo text-base"></i>
      {phase === 'starting' ? 'Opening…' : 'Sign in with YouTube Music'}
    </button>
    {#if !isDesktop()}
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

  {#if !$authStore}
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
          class="cherry-btn-scrim rounded-lg bg-[var(--color-accent)] h-8 px-3 text-[11px] font-semibold text-white transition-colors hover:bg-[var(--color-accent2)] disabled:opacity-40"
        >
          {busy ? 'Saving…' : 'Save'}
        </button>
      </form>
    {/if}
  {/if}

  {#if $authStore && $channelsStore.length > 1}
    <div class="mt-4 border-t border-white/[0.06] pt-3">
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

  {#if $authStore}
    <div class="mt-4 border-t border-white/[0.06] pt-3">
      <div class="mb-4 flex items-center justify-between gap-4">
        <span class="flex items-center gap-2 text-[12px] text-zinc-300"><i class="ph-fill ph-youtube-logo text-base" aria-hidden="true"></i>Show YouTube playlists</span>
        <Toggle checked={$settingsStore.showYoutubePlaylists} label="Show YouTube playlists" onchange={(value) => updateSettings({ showYoutubePlaylists: value })} />
      </div>
      <div class="flex items-center justify-between gap-4">
        <span class="text-[12px] text-zinc-300">Default save playlist</span>
        <Dropdown
          value={$settingsStore.defaultPlaylistBrowseId}
          options={playlistOptions}
          onchange={setDefaultPlaylistById}
          buttonClass="max-w-[55%]"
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
