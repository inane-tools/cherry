<script lang="ts">
  import { thumbnailSources, type Thumbnail } from '$lib/core/models';
  import { artwork } from '$lib/ui/actions/artwork';
  import { fade } from '$lib/ui/transitions';

  export let thumbnails: Thumbnail[] = [];
  export let banner: Thumbnail[] = [];
  export let round = false;
  export let loading = false;
  /** Whether the loading placeholder reserves room for buttons. */
  export let actions = true;
  export let aside = false;
  export let fallbackIcon = 'ph-duotone ph-music-notes';
  export let onContextMenu: ((event: MouseEvent) => void) | undefined = undefined;

  $: coverUrls = thumbnailSources(thumbnails, 512);
  $: bannerUrls = thumbnailSources(banner, 1440);
  let coverReady = false;
  let coverFailed = false;
  let bannerReady = false;
  let previousCover = '', previousBanner = '';
  $: coverKey = coverUrls.join('\n');
  $: bannerKey = bannerUrls.join('\n');
  $: if (coverKey !== previousCover) { previousCover = coverKey; coverReady = coverFailed = false; }
  $: if (bannerKey !== previousBanner) { previousBanner = bannerKey; bannerReady = false; }
  let wasLoading = false, loadingSince = 0, revealDuration = 0;
  $: if (loading !== wasLoading) {
    if (loading) loadingSince = performance.now();
    else revealDuration = performance.now() - loadingSince >= 100 ? 180 : 0;
    wasLoading = loading;
  }
</script>

<!-- Compact header on the plain window (playlists, albums, mixes, artists,
     profiles): the art beside the heading (CollectionHeading). A banner, when
     there is one, is a rounded card above it instead of a window wash, with
     the round avatar overlapping its bottom edge and the text below it. -->
<!-- svelte-ignore a11y_no_static_element_interactions : supplemental entity context menu -->
<header class="entity-header relative isolate mb-8 pt-2"
  data-entity-compact aria-busy={loading} oncontextmenu={onContextMenu}>
  {#if banner.length}
    <div data-entity-banner class="relative h-44 overflow-hidden rounded-2xl bg-white/5 sm:h-56">
      <img use:artwork={{ urls: bannerUrls }} alt="" onload={() => (bannerReady = true)}
        class="h-full w-full object-cover object-[center_30%] transition-opacity duration-300 motion-reduce:transition-none {bannerReady ? 'opacity-100' : 'opacity-0'}" />
    </div>
  {/if}
  <div class="flex items-stretch gap-5 {banner.length ? '-mt-14 px-5' : ''}">
  <div data-entity-cover class="relative h-36 w-36 shrink-0 overflow-hidden bg-white/5 {round ? 'rounded-full' : 'rounded-xl'} {banner.length ? 'ring-4 ring-[var(--color-surface)]' : ''}">
      {#if (loading || coverUrls.length) && !coverReady && !coverFailed}
        <div class="cherry-loading-skeleton absolute inset-0 bg-white/5" aria-hidden="true"></div>
      {/if}
      {#if coverUrls.length}
        <img use:artwork={{ urls: coverUrls, onfailure: () => (coverFailed = true) }} alt="" onload={() => { coverReady = true; coverFailed = false; }} class="absolute inset-0 h-full w-full object-cover transition-opacity duration-200 motion-reduce:transition-none {coverReady ? 'opacity-100' : 'opacity-0'}" />
      {/if}
      {#if (!coverUrls.length && !loading) || coverFailed}
        <div class="flex h-full w-full items-center justify-center text-zinc-600"><i class="{fallbackIcon} text-4xl" aria-hidden="true"></i></div>
      {/if}
  </div>
  <div class="flex min-w-0 flex-1 {banner.length ? 'pt-16' : ''}">
    {#if loading}
      <div class="cherry-loading-skeleton flex w-full max-w-md flex-col justify-between" role="status" aria-label="Loading details">
        <div class="flex flex-col gap-2.5 pt-1">
          <div class="h-6 w-40 rounded-full bg-white/5"></div>
          <div class="h-7 w-2/3 rounded-lg bg-white/10"></div>
        </div>
        {#if actions}<div class="flex gap-2"><div class="h-10 w-24 rounded-full bg-white/5"></div><div class="h-10 w-10 rounded-full bg-white/5"></div></div>{/if}
      </div>
    {:else}
      <div class="flex min-w-0 flex-1" in:fade={{ duration: revealDuration }}>
        <slot />
      </div>
    {/if}
  </div>
  {#if aside && !loading}
    <div class="w-60 shrink-0 self-end" data-entity-aside><slot name="aside" /></div>
  {/if}
  </div>
</header>
