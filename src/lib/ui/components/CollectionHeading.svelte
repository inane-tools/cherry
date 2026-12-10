<script lang="ts">
  import CreatorLabel from './CreatorLabel.svelte';
  // Shared header text for playlist, album and mix pages: the title, one
  // dot-separated meta line led by the kind, an optional one-line description
  // and the action buttons (default slot).
  export let kind: string;
  export let title: string;
  /** Meta parts after the byline, e.g. "42 songs", "2 hr 10 min". */
  export let meta: string[] = [];
  /** Shows a placeholder for the song count while the list loads. */
  export let metaLoading = false;
  export let description = '';
  /** Owner or album artist, shown as its own label with a tiny avatar. */
  export let creator = '';
  export let creatorAvatar = '';
  export let onCreator: (() => void) | undefined = undefined;
</script>

<!-- Beside the 144px art (EntityHeader), filling its height: chips for the
     kind, the counts and the creator above the title, and a one-line description
     at the top, the buttons along the cover's bottom edge. Text truncates. -->
<!-- Without buttons (artists) the text centres against the art instead. -->
<div class="flex min-w-0 flex-1 flex-col gap-3 {$$slots.default ? 'justify-between' : 'justify-center'}">
  <div class="min-w-0">
    <!-- Chips, bold: the kind, the counts (song count, length; only this one
         shortens when space runs out), then the creator. -->
    <div class="flex min-w-0 items-center gap-1.5">
      <span class="inline-flex h-6 shrink-0 items-center rounded-full bg-[var(--chrome-control-background)] px-2.5 text-[12px] font-semibold text-zinc-200" data-collection-kind>{kind}</span>
      {#if meta.length || metaLoading}
        <div class="inline-flex h-6 min-w-0 items-center rounded-full bg-[var(--chrome-control-background)] px-2.5 text-[12px] font-semibold text-zinc-300" data-collection-meta-chip>
          <span class="min-w-0 truncate" data-collection-meta>
            {#if metaLoading}
              <span class="inline-block h-2.5 w-14 rounded-full bg-white/10 align-middle motion-safe:animate-pulse" aria-label="Loading song count"></span>
            {/if}
            {#each meta as part, index (index)}
              {#if index > 0 || metaLoading}<span class="mx-1 text-zinc-500" aria-hidden="true">·</span>{/if}
              <span>{part}</span>
            {/each}
          </span>
        </div>
      {/if}
      {#if creator}<CreatorLabel name={creator} avatar={creatorAvatar} onclick={onCreator} />{/if}
    </div>
    <h1 class="mt-2 truncate text-[28px] font-extrabold leading-9 tracking-tight text-white" title={title}>{title}</h1>
    {#if description}
      <p class="mt-1 truncate text-[12px] leading-[18px] text-zinc-500" title={description}>{description.replace(/\s+/g, ' ')}</p>
    {/if}
  </div>
  {#if $$slots.default}
    <div class="flex items-center gap-2">
      <slot />
    </div>
  {/if}
</div>
