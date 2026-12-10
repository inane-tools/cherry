<script lang="ts">
  import ShelfSkeleton from '$lib/ui/components/ShelfSkeleton.svelte';
  import { fade } from '$lib/ui/transitions';
  import EntityHeader from '$lib/ui/components/EntityHeader.svelte';
  import CollectionHeading from '$lib/ui/components/CollectionHeading.svelte';
  import { openContextMenu } from '$lib/app/services/contextMenu';
  import { artistMenu } from '$lib/app/services/menus';
  import {
    artistError,
    artistLoading,
    artistPageStore,
    loadArtistPage,
  } from '$lib/app/services/catalog';
  import { pageStore } from '$lib/app/services/navigation';
  import { playlistAccountRevision } from '$lib/app/services/playlistAccount';
  import { entriesOf, selectCarouselEntry, playCarouselEntry, openCarouselMenu } from '$lib/app/services/browse';
  import Carousel from '$lib/ui/components/Carousel.svelte';
  import ShelfHeading from '$lib/ui/components/ShelfHeading.svelte';

  $: page = $pageStore;
  $: artist = page.view === 'artist' ? page.entity : null;
  $: data = $artistPageStore;
  $: name = data?.title || artist?.name || '';
  $: thumbnails = data?.thumbnails?.length ? data.thumbnails : (artist?.thumbnails ?? []);
  $: sections = data?.sections ?? [];

  // Load once per artist (Back restores the entity without a reload).
  let loadedId: string | null = null;
  let loadedAccount = -1;
  $: if (artist && ((artist.browseId ?? '') !== loadedId || $playlistAccountRevision !== loadedAccount)) {
    loadedId = artist.browseId ?? '';
    loadedAccount = $playlistAccountRevision;
    void loadArtistPage(artist);
  }
</script>

<div class="mx-auto max-w-[80rem] py-6">
  {#if !artist}
    <p class="text-[13px] text-zinc-500">No artist selected.</p>
  {:else}
    <EntityHeader {thumbnails} banner={data?.banner ?? []} loading={$artistLoading} actions={false} round fallbackIcon="ph-duotone ph-user"
      onContextMenu={(event) => openContextMenu(event, artistMenu({ name, browseId: artist?.browseId, thumbnails }))}>
      <CollectionHeading kind="Artist" title={name} meta={data?.subtitle ? [data.subtitle] : []} description={data?.description ?? ''} />
    </EntityHeader>

    {#if $artistLoading && sections.length === 0}
      <ShelfSkeleton />
    {:else if $artistError}
      <p class="text-[12px] text-rose-300">{$artistError}</p>
    {:else if sections.length === 0}
      <p class="text-[12px] text-zinc-500">Nothing to show for this artist.</p>
    {:else}
      <div in:fade={{ duration: 160 }}>
      {#each sections as section}
        <section class="mb-8">
          <ShelfHeading {section} />
          <Carousel entries={entriesOf(section)} layout={section.layout ?? 'cards'} rows={section.rows ?? 3} onSelect={(entry) => selectCarouselEntry(section, entry)} onPlay={(entry) => playCarouselEntry(section, entry)} onContextMenu={(event, entry) => openCarouselMenu(section, entry, event)} />
        </section>
      {/each}
      </div>
    {/if}
  {/if}
</div>
