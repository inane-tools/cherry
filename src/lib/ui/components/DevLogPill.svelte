<script lang="ts">
  import { settingsStore } from '$lib/app/services/settings';
  import { devLogStore, devLogText, devLogUnseen } from '$lib/app/services/devLog';
  import DevLogDialog from './DevLogDialog.svelte';

  // New developer log entries, announced in the title bar beside the queue
  // sidebar button until the log is opened. The log only fills while
  // developer tools are on; the check here also hides a stale count.
  let open = false;
  $: count = $settingsStore.devToolsEnabled ? $devLogUnseen : 0;
  $: latest = $devLogStore.at(-1);
  $: full = latest ? devLogText([latest]) : '';
</script>

{#if count && latest}
  <button type="button" data-dev-log-pill
    class="flex h-8 min-w-0 max-w-64 shrink items-center gap-2 rounded-full bg-red-500/15 pl-1.5 pr-3 text-[12px] text-red-100 ring-1 ring-inset ring-red-500/40 transition-colors hover:bg-red-500/25"
    title={full} aria-label={`Developer log, ${count} new ${count === 1 ? 'entry' : 'entries'}: ${latest.message}`}
    onclick={() => open = true}>
    <span data-dev-log-count class="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-red-500 px-1.5 text-[11px] font-bold leading-none text-white">{count > 99 ? '99+' : count}</span>
    <span class="min-w-0 truncate">{latest.message}</span>
  </button>
{/if}

{#if open}
  <DevLogDialog onclose={() => open = false} />
{/if}
