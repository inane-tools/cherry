<script lang="ts">
  import { onMount } from 'svelte';
  import ReleaseNotes from './ReleaseNotes.svelte';
  import { updateStore, updateSpoofed, initializeUpdates, checkUpdates, downloadUpdate, installUpdate } from '$lib/app/services/updates';
  import { releaseCodename } from '$lib/app/services/release';
  import logoUrl from '$lib/assets/logo.png';
  onMount(() => { void initializeUpdates().catch(() => {}); });
  $: supported = ['windows', 'appimage'].includes($updateStore.environment);
  $: busy = ['checking', 'downloading', 'installing'].includes($updateStore.phase);
  $: percent = $updateStore.total ? Math.min(100, Math.round($updateStore.received / $updateStore.total * 100)) : null;
  /** A new version is on its way: the row names it rather than this one. */
  $: incoming = !!$updateStore.version && ['available', 'downloading', 'ready', 'installing'].includes($updateStore.phase);
  $: shownVersion = incoming ? $updateStore.version : __APP_VERSION__;
  $: codename = releaseCodename(shownVersion);
  let notesOpen = false;
</script>

<!-- One release row, like the About link: the Cherry mark, the version (the
     new one once found) with its codename, its status, and the actions. The
     Settings section around it carries the "Updates" header. -->
<div id="cherry-updates">
  <div class="flex flex-wrap items-center gap-x-4 gap-y-3">
    <div class="flex min-w-0 flex-1 items-center gap-3">
      <span class="relative h-10 w-10 shrink-0">
        <img src={logoUrl} alt="" draggable="false" class="h-10 w-10" data-update-logo />
        {#if incoming}
          <!-- The app menu's update mark, on the logo. -->
          <i class="ph-fill ph-arrow-circle-up absolute -bottom-1 -right-1 text-[18px] leading-none text-amber-400" aria-hidden="true"></i>
        {/if}
      </span>
      <div class="min-w-0" aria-live="polite">
        <p class="truncate text-[14px] font-semibold text-white" data-update-name>
          Cherry {shownVersion}{#if codename}{' '}<span class="font-bold text-[var(--color-accent2)]" data-update-codename>{codename}</span>{/if}
        </p>
        <p class="text-[11px] leading-snug text-zinc-400">
          {#if !$updateStore.initialized}Loading update support…
          {:else if $updateStore.environment === 'flatpak'}Update through your software manager or Flatpak repository. GitHub bundles can be installed manually.
          {:else if !supported}Updates are available in installed Windows and AppImage releases; development builds do not install updates.
          {:else if $updateStore.phase === 'checking'}Checking for updates…
          {:else if $updateStore.phase === 'current'}You’re up to date.
          {:else if $updateStore.phase === 'available'}A new version is available.
          {:else if $updateStore.phase === 'downloading'}Downloading{percent === null ? '…' : ` · ${percent}%`}
          {:else if $updateStore.phase === 'ready'}Ready. Installing will close and restart Cherry.
          {:else if $updateStore.phase === 'installing'}Installing and restarting…
          {:else}Downloads and installs only when you choose.{/if}
        </p>
        {#if $updateSpoofed}
          <!-- Experimental → DevTools: say so, so a fake update is never taken for a real one. -->
          <p data-update-spoofed class="mt-0.5 text-[11px] font-medium text-amber-300">Spoofed update · nothing is downloaded or installed</p>
        {/if}
      </div>
    </div>
    {#if supported}
      <div class="flex flex-wrap items-center gap-2">
        {#if $updateStore.phase === 'ready'}
          <button class="cherry-settings-button" data-tone="accent" onclick={() => installUpdate()}>Install and restart</button>
        {:else if $updateStore.phase === 'available' || ($updateStore.phase === 'error' && $updateStore.version)}
          <button class="cherry-settings-button" data-tone="accent" onclick={() => downloadUpdate()}>Download</button>
        {/if}
        <button class="cherry-settings-button" disabled={busy} onclick={() => checkUpdates()}>{busy ? 'Please wait…' : 'Check for updates'}</button>
      </div>
    {/if}
  </div>
  {#if $updateStore.phase === 'downloading'}
    <progress class="update-progress mt-4" aria-label="Update download" max="100" value={percent ?? undefined}></progress>
  {/if}
  {#if $updateStore.error}<p class="mt-3 break-words text-xs text-red-400" role="alert">{$updateStore.error}</p>{/if}
  {#if $updateStore.notes}
    <details class="update-notes mt-4 border-t border-white/10 pt-3 text-xs text-zinc-400" ontoggle={(event) => notesOpen = event.currentTarget.open}>
      <summary class="flex cursor-pointer list-none items-center gap-1.5 font-semibold text-zinc-300 hover:text-white">
        <i class="ph ph-caret-right text-sm transition-transform" aria-hidden="true"></i>Release notes
      </summary>
      {#if notesOpen}<ReleaseNotes notes={$updateStore.notes} />{/if}
    </details>
  {/if}
</div>

<style>
  .update-progress { appearance: none; display: block; width: 100%; height: 6px; overflow: hidden; border: 0; border-radius: 999px; background: var(--color-avatar); accent-color: var(--color-accent); }
  .update-progress::-webkit-progress-bar { background: var(--color-avatar); border-radius: 999px; }
  .update-progress::-webkit-progress-value { background: var(--color-accent); border-radius: 999px; }
  .update-progress::-moz-progress-bar { background: var(--color-accent); border-radius: 999px; }
  .update-progress:indeterminate { background: linear-gradient(to right, var(--color-accent) 40%, var(--color-avatar) 40%); }
  .update-progress:indeterminate::-webkit-progress-bar { background: transparent; }
  .update-notes summary::-webkit-details-marker { display: none; }
  .update-notes[open] summary i { transform: rotate(90deg); }
</style>
