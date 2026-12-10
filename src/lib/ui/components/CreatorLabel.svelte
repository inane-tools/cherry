<script lang="ts">
  import { artwork } from '$lib/ui/actions/artwork';
  // The creator of a playlist (or an album's artist) as a small label with a
  // tiny round avatar, beside the meta line in CollectionHeading. Falls back
  // to the name's initial when there is no avatar or it fails to load.
  export let name: string;
  export let avatar = '';
  /** Makes the label a button (album artist → artist page). */
  export let onclick: (() => void) | undefined = undefined;
  let failed = false;
  $: if (avatar) failed = false;
  $: initial = name.trim().charAt(0).toUpperCase();
  const base = 'inline-flex h-6 max-w-[16rem] shrink-0 items-center gap-1.5 rounded-full bg-[var(--chrome-control-background)] pl-0.5 pr-2.5 text-[12px] font-semibold text-zinc-200';
</script>

{#snippet face()}
  {#if avatar && !failed}
    <img use:artwork={{ urls: [avatar], onfailure: () => (failed = true) }} alt="" draggable="false" class="h-5 w-5 shrink-0 rounded-full object-cover" data-creator-avatar />
  {:else}
    <span class="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[var(--color-accent)] to-[var(--color-accent2)] text-[10px] font-bold text-[#181818]" aria-hidden="true">{initial}</span>
  {/if}
  <span class="truncate">{name}</span>
{/snippet}

{#if onclick}
  <button type="button" class="{base} transition-colors hover:bg-[var(--chrome-control-hover-background)] hover:text-white" title={name} {onclick} data-creator>{@render face()}</button>
{:else}
  <span class={base} title={name} data-creator>{@render face()}</span>
{/if}
