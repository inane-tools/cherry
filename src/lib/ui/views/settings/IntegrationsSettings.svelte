<script lang="ts">
  import SettingsSection from '$lib/ui/components/SettingsSection.svelte';
  import Toggle from '$lib/ui/components/Toggle.svelte';
  import Dropdown from '$lib/ui/components/Dropdown.svelte';
  import { get } from 'svelte/store';
  import { settingsStore, updateSettings } from '$lib/app/services/settings';
  import { beginAuth, completeAuth } from '$lib/app/services/lastfm';
  import { refreshDiscord } from '$lib/app/services/player';
  import { isDesktop } from '$lib/app/services/platform';
  import { openExternal } from './openExternal';

  /** Collapsible; Settings opens it when its chip is used. */
  export let open = false;

  // Last.fm
  let lastfmKey = get(settingsStore).lastfmApiKey;
  let lastfmSecret = get(settingsStore).lastfmApiSecret;
  let lastfmToken: string | null = null;
  let lastfmBusy = false;
  let lastfmError = '';
  let lastfmMessage = '';

  let scrobbleDraft: number | null = null;
  $: scrobblePercent = scrobbleDraft ?? ($settingsStore.lastfmScrobblePercent ?? 50);
  const SCROBBLE_STEPS = [1, ...Array.from({ length: 20 }, (_, i) => (i + 1) * 5)];

  async function commitScrobblePercent(): Promise<void> {
    const value = scrobbleDraft;
    if (value === null) return;
    await updateSettings({ lastfmScrobblePercent: value });
    if (scrobbleDraft === value) scrobbleDraft = null;
  }

  const DISCORD_STATUS_OPTIONS = [
    { value: 'details', label: 'Song title' },
    { value: 'state', label: 'Artist' },
    { value: 'name', label: 'App name' },
  ];
  const LASTFM_MIN_OPTIONS = [
    { value: '0', label: 'No minimum' },
    { value: '30', label: '30 seconds' },
    { value: '45', label: '45 seconds' },
    { value: '60', label: '60 seconds' },
  ];

  async function connectLastfm(): Promise<void> {
    lastfmError = '';
    lastfmMessage = '';
    lastfmBusy = true;
    try {
      await updateSettings({ lastfmApiKey: lastfmKey.trim(), lastfmApiSecret: lastfmSecret.trim() });
      lastfmToken = await beginAuth(lastfmKey.trim(), lastfmSecret.trim());
      lastfmMessage = 'Approve access in the browser, then click “I’ve authorized”.';
    } catch (e) {
      lastfmError = e instanceof Error ? e.message : String(e);
    } finally {
      lastfmBusy = false;
    }
  }

  async function finishLastfm(): Promise<void> {
    if (!lastfmToken) return;
    lastfmError = '';
    lastfmBusy = true;
    try {
      const { sessionKey, username } = await completeAuth(
        lastfmKey.trim(),
        lastfmSecret.trim(),
        lastfmToken,
      );
      await updateSettings({
        lastfmApiKey: lastfmKey.trim(),
        lastfmApiSecret: lastfmSecret.trim(),
        lastfmSessionKey: sessionKey,
        lastfmUsername: username,
        lastfmEnabled: true,
      });
      lastfmToken = null;
      lastfmMessage = `Connected as ${username}.`;
    } catch (e) {
      lastfmError = e instanceof Error ? e.message : String(e);
    } finally {
      lastfmBusy = false;
    }
  }

  async function disconnectLastfm(): Promise<void> {
    await updateSettings({ lastfmSessionKey: '', lastfmUsername: '', lastfmEnabled: false });
    lastfmToken = null;
    lastfmMessage = 'Disconnected from Last.fm.';
    lastfmError = '';
  }

  async function setDiscordEnabled(value: boolean) {
    await updateSettings({ discordEnabled: value });
    await refreshDiscord();
  }

  async function setStatusDisplay(value: string) {
    const mode = value === 'state' || value === 'name' ? value : 'details';
    await updateSettings({ discordStatusDisplay: mode });
    await refreshDiscord();
  }
</script>

<SettingsSection
  id="settings-integrations"
  collapsible
  bind:open
  title="Integrations"
  description="Connect Cherry to the services you use."
>
  <span slot="action" class="flex items-center gap-1.5">
    <span
      class="flex h-7 w-7 items-center justify-center rounded-lg {$settingsStore.discordEnabled
        ? 'bg-[var(--color-accent)] text-white'
        : 'bg-white/[0.06] text-zinc-400'}"
      title="Discord"
    >
      <svg viewBox="0 0 24 24" class="h-4 w-4" fill="currentColor" aria-hidden="true">
        <path
          d="M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286zM8.02 15.3312c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9555-2.4189 2.157-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.9555 2.4189-2.1569 2.4189zm7.9748 0c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9554-2.4189 2.1569-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.946 2.4189-2.1568 2.4189z"
        />
      </svg>
    </span>
    <span
      class="flex h-7 w-7 items-center justify-center rounded-lg {$settingsStore.lastfmSessionKey &&
      $settingsStore.lastfmEnabled
        ? 'bg-[var(--color-accent)] text-white'
        : 'bg-white/[0.06] text-zinc-400'}"
      title="Last.fm"
    >
      <svg viewBox="0 0 24 24" class="h-4 w-4" fill="currentColor" aria-hidden="true">
        <path
          d="M10.584 17.21l-.88-2.392s-1.43 1.594-3.573 1.594c-1.897 0-3.244-1.649-3.244-4.288 0-3.382 1.704-4.591 3.381-4.591 2.42 0 3.189 1.567 3.849 3.574l.88 2.749c.88 2.666 2.529 4.81 7.285 4.81 3.409 0 5.718-1.044 5.718-3.793 0-2.227-1.265-3.381-3.63-3.931l-1.758-.385c-1.21-.275-1.567-.77-1.567-1.595 0-.934.742-1.484 1.952-1.484 1.32 0 2.034.495 2.144 1.677l2.749-.33c-.22-2.474-1.924-3.492-4.729-3.492-2.474 0-4.893.935-4.893 3.932 0 1.87.907 3.051 3.189 3.601l1.87.44c1.402.33 1.869.907 1.869 1.704 0 1.017-.99 1.43-2.86 1.43-2.776 0-3.93-1.457-4.59-3.464l-.907-2.75c-1.155-3.573-2.997-4.893-6.653-4.893C2.144 5.333 0 7.89 0 12.233c0 4.18 2.144 6.434 5.993 6.434 3.106 0 4.591-1.457 4.591-1.457z"
        />
      </svg>
    </span>
  </span>

  <div class="flex flex-col">
    <!-- Discord -->
    <div class="pb-5">
      <div class="flex items-center justify-between gap-4">
        <span class="flex items-center gap-2 text-[12px] font-semibold text-zinc-200">
          <svg viewBox="0 0 24 24" class="h-4 w-4 shrink-0 text-zinc-400" fill="currentColor" aria-hidden="true">
            <path
              d="M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286zM8.02 15.3312c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9555-2.4189 2.157-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.9555 2.4189-2.1569 2.4189zm7.9748 0c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9554-2.4189 2.1569-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.946 2.4189-2.1568 2.4189z"
            />
          </svg>
          Discord
        </span>
        <Toggle
          checked={$settingsStore.discordEnabled}
          label="Discord"
          disabled={!isDesktop()}
          onchange={setDiscordEnabled}
        />
      </div>
      <div class="mt-3 flex items-center justify-between gap-4">
        <span class="text-[12px] text-zinc-300">Show next to your name</span>
        <Dropdown
          value={$settingsStore.discordStatusDisplay}
          options={DISCORD_STATUS_OPTIONS}
          onchange={setStatusDisplay}
          ariaLabel="Discord status display"
        />
      </div>
    </div>

    <!-- Last.fm -->
    <div class="border-t border-white/[0.06] pt-5">
      <div class="flex items-center justify-between gap-4">
        <span class="flex items-center gap-2 text-[12px] font-semibold text-zinc-200">
          <svg viewBox="0 0 24 24" class="h-4 w-4 shrink-0 text-zinc-400" fill="currentColor" aria-hidden="true">
            <path
              d="M10.584 17.21l-.88-2.392s-1.43 1.594-3.573 1.594c-1.897 0-3.244-1.649-3.244-4.288 0-3.382 1.704-4.591 3.381-4.591 2.42 0 3.189 1.567 3.849 3.574l.88 2.749c.88 2.666 2.529 4.81 7.285 4.81 3.409 0 5.718-1.044 5.718-3.793 0-2.227-1.265-3.381-3.63-3.931l-1.758-.385c-1.21-.275-1.567-.77-1.567-1.595 0-.934.742-1.484 1.952-1.484 1.32 0 2.034.495 2.144 1.677l2.749-.33c-.22-2.474-1.924-3.492-4.729-3.492-2.474 0-4.893.935-4.893 3.932 0 1.87.907 3.051 3.189 3.601l1.87.44c1.402.33 1.869.907 1.869 1.704 0 1.017-.99 1.43-2.86 1.43-2.776 0-3.93-1.457-4.59-3.464l-.907-2.75c-1.155-3.573-2.997-4.893-6.653-4.893C2.144 5.333 0 7.89 0 12.233c0 4.18 2.144 6.434 5.993 6.434 3.106 0 4.591-1.457 4.591-1.457z"
            />
          </svg>
          Last.fm
        </span>
        {#if $settingsStore.lastfmSessionKey}
          <Toggle
            checked={$settingsStore.lastfmEnabled}
            label="Scrobble to Last.fm"
            onchange={(value) => updateSettings({ lastfmEnabled: value })}
          />
        {/if}
      </div>
      {#if $settingsStore.lastfmSessionKey}
        <div class="mt-3 flex items-center justify-between gap-4">
          <span class="text-[12px] text-zinc-300">
            Connected as
            <span class="font-semibold text-[var(--color-accent2)]"
              >{$settingsStore.lastfmUsername || 'Last.fm user'}</span
            >
          </span>
          <button
            class="rounded-lg bg-white/[0.06] h-8 px-3 text-[11px] text-zinc-400 transition-colors hover:bg-white/[0.1] hover:text-white"
            onclick={disconnectLastfm}
          >
            Disconnect
          </button>
        </div>

        <div class="mt-4 flex flex-col gap-3">
          <label class="flex items-center justify-between gap-4">
            <span class="text-[12px] text-zinc-300">Send “now playing”</span>
            <Toggle
              checked={$settingsStore.lastfmNowPlaying}
              label="Send now playing"
              onchange={(value) => updateSettings({ lastfmNowPlaying: value })}
            />
          </label>
          <div>
            <div class="mb-2 flex items-center justify-between gap-4">
              <span class="text-[12px] text-zinc-300">Scrobble after</span>
              <span class="text-[11px] tabular-nums text-zinc-500">{scrobblePercent}%</span>
            </div>
            <input
              type="range" min="1" max="100" step="1" value={scrobblePercent}
              style="--fill: {((scrobblePercent - 1) / 99) * 100}%"
              class="cherry-range cherry-range-always w-full" aria-label="Scrobble after"
              aria-valuetext={`${scrobblePercent}%`}
              oninput={(event) => scrobbleDraft = Number(event.currentTarget.value)}
              onchange={commitScrobblePercent}
            />
            <div class="pointer-events-none relative mx-[6px] mt-1.5 h-1.5">
              {#each SCROBBLE_STEPS as step (step)}
                <span class="absolute h-1.5 w-px rounded-full {step === scrobblePercent ? 'bg-[var(--color-accent2)]' : 'bg-white/15'}"
                  style:left={`${((step - 1) / 99) * 100}%`}></span>
              {/each}
            </div>
          </div>
          <div class="flex items-center justify-between gap-4">
            <span class="text-[12px] text-zinc-300">Skip tracks under</span>
            <Dropdown
              value={String($settingsStore.lastfmMinDurationSeconds ?? 30)}
              options={LASTFM_MIN_OPTIONS}
              onchange={(v) => updateSettings({ lastfmMinDurationSeconds: Number(v) })}
              ariaLabel="Skip tracks under"
            />
          </div>
        </div>
      {:else}
        <p class="mt-3 text-[11px] leading-relaxed text-zinc-400">
          Scrobbling uses <span class="text-zinc-200">your own</span> Last.fm API key. Create one at
          <button
            class="text-[var(--color-accent2)] underline decoration-[var(--color-accent2)]/30 underline-offset-2 transition-colors hover:decoration-[var(--color-accent2)]"
            onclick={() => openExternal('https://www.last.fm/api/account/create')}
          >
            last.fm/api/account/create</button
          >.
        </p>
        <div class="mt-3 flex flex-col gap-2 sm:flex-row">
          <input
            bind:value={lastfmKey}
            placeholder="API key"
            class="min-w-0 flex-1 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 font-mono text-[11px] text-zinc-100 outline-none placeholder:text-zinc-600 focus:border-[var(--color-accent)]/60"
          />
          <input
            bind:value={lastfmSecret}
            type="password"
            placeholder="Shared secret"
            class="min-w-0 flex-1 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 font-mono text-[11px] text-zinc-100 outline-none placeholder:text-zinc-600 focus:border-[var(--color-accent)]/60"
          />
        </div>
        <div class="mt-3 flex flex-wrap items-center gap-2">
          <button
            class="cherry-btn-scrim flex items-center gap-1.5 rounded-lg bg-[var(--color-accent)] h-8 px-3 text-[11px] font-semibold text-white transition-colors hover:bg-[var(--color-accent2)] disabled:opacity-40"
            disabled={lastfmBusy || !lastfmKey.trim() || !lastfmSecret.trim()}
            onclick={connectLastfm}
          >
            <i class="ph ph-arrow-square-out"></i>
            {lastfmBusy ? 'Working…' : lastfmToken ? 'Restart authorization' : 'Connect Last.fm'}
          </button>
          {#if lastfmToken}
            <button
              class="rounded-lg bg-white/[0.06] h-8 px-3 text-[11px] font-semibold text-zinc-200 transition-colors hover:bg-white/[0.1] disabled:opacity-40"
              disabled={lastfmBusy}
              onclick={finishLastfm}
            >
              I’ve authorized
            </button>
          {/if}
        </div>
        {#if lastfmMessage}
          <p class="mt-2 flex items-start gap-1.5 text-[11px] text-emerald-300">
            <i class="ph-fill ph-check-circle mt-0.5 shrink-0"></i>{lastfmMessage}
          </p>
        {/if}
        {#if lastfmError}
          <p class="mt-2 flex items-start gap-1.5 text-[11px] text-rose-300">
            <i class="ph-fill ph-warning-circle mt-0.5 shrink-0"></i>{lastfmError}
          </p>
        {/if}
      {/if}
    </div>
  </div>
</SettingsSection>
