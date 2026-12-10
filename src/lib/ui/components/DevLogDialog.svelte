<script lang="ts">
  import { fly, fade } from '$lib/ui/transitions';
  import DialogHeader from './DialogHeader.svelte';
  import { overlayScrollbar } from '$lib/ui/actions/overlayScrollbar';
  import { clearDevLog, devLogStore, devLogText, markDevLogSeen } from '$lib/app/services/devLog';
  import { copyText } from '$lib/app/services/links';

  /** Opened from the account menu's Developer submenu, like the shortcuts pop-up. */
  export let onclose: () => void;
  let copied: 'idle' | 'done' | 'failed' = 'idle';

  async function copy(): Promise<void> {
    copied = (await copyText(devLogText($devLogStore))) ? 'done' : 'failed';
  }

  function onKey(event: KeyboardEvent): void {
    if (event.key === 'Escape') onclose();
  }
  const time = (ms: number) => new Date(ms).toLocaleTimeString();
  // Everything shown here is seen, including entries that arrive while open.
  $: $devLogStore, markDevLogSeen();
</script>

<svelte:window onkeydown={onKey} />

<!-- svelte-ignore a11y_no_static_element_interactions a11y_click_events_have_key_events -->
<div
  class="fixed inset-0 z-[70] flex items-center justify-center bg-scrim/60 p-4 backdrop-blur-[3px]"
  role="presentation"
  onclick={onclose}
  in:fade={{ duration: 150 }}
  out:fade={{ duration: 120 }}
>
  <!-- svelte-ignore a11y_no_static_element_interactions a11y_click_events_have_key_events -->
  <div
    class="flex max-h-[82vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl cherry-glass shadow-[0_30px_80px_rgba(0,0,0,0.72)]"
    role="dialog"
    aria-modal="true"
    aria-label="Developer log"
    tabindex="-1"
    onclick={(e) => e.stopPropagation()}
    in:fly={{ y: -10, duration: 220 }}
    out:fade={{ duration: 140 }}
  >
    <DialogHeader title="Developer log" description="Playback and stream failures since developer tools were turned on. Kept in memory only." onClose={onclose} />
    <div class="flex shrink-0 items-center gap-2 px-6 pb-3">
      <button type="button" data-dev-log-copy disabled={!$devLogStore.length}
        class="cherry-nav-button rounded-full px-3.5 py-1.5 text-[12px] font-semibold text-zinc-200 disabled:opacity-40"
        onclick={copy}>
        <i class="ph ph-copy mr-1" aria-hidden="true"></i>Copy
      </button>
      <button type="button" data-dev-log-clear disabled={!$devLogStore.length}
        class="cherry-nav-button rounded-full px-3.5 py-1.5 text-[12px] font-semibold text-zinc-200 disabled:opacity-40"
        onclick={() => { clearDevLog(); copied = 'idle'; }}>
        <i class="ph ph-trash mr-1" aria-hidden="true"></i>Clear
      </button>
      <span class="text-[11px] text-zinc-500" role="status">
        {copied === 'done' ? 'Copied to the clipboard' : copied === 'failed' ? 'Could not copy to the clipboard' : `${$devLogStore.length} entries`}
      </span>
    </div>
    <div use:overlayScrollbar class="cherry-overlay-scroll min-h-0 flex-1 px-6 pb-6">
      {#if $devLogStore.length}
        <ol class="flex flex-col gap-1 font-mono text-[11px]" data-dev-log>
          {#each $devLogStore as entry}
            <li class="rounded-md bg-white/[0.03] px-2 py-1.5 text-zinc-300">
              <span class="text-zinc-500">{time(entry.time)}</span>
              <span class="text-[var(--color-accent2)]">[{entry.kind}]</span>
              <span class="break-words">{entry.message}</span>
              {#if entry.track}<span class="block truncate text-zinc-500">{entry.track}</span>{/if}
            </li>
          {/each}
        </ol>
      {:else}
        <p class="text-[12px] text-zinc-500">Nothing logged yet.</p>
      {/if}
    </div>
  </div>
</div>
