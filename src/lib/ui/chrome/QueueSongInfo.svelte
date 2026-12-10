<script lang="ts">
  // The pinned queue's Song tab: big cover, title and artists, then a Credits
  // card listing each person once with their roles ("Show all" opens the
  // full credits dialog).
  import { playerStore } from '$lib/app/services/player';
  import { openArtist, openTrackAlbum } from '$lib/app/services/catalog';
  import { artistAvatars, loadArtistAvatar } from '$lib/app/services/artistAvatar';
  import { loadTrackCredits, openSongCredits, trackCreditsStore } from '$lib/app/services/songCredits';
  import { hiResThumbnail, thumbnailSources } from '$lib/core/models';
  import { creditPeople } from '$lib/core/credits';
  import { artwork } from '$lib/ui/actions/artwork';
  import { overlayScrollbar } from '$lib/ui/actions/overlayScrollbar';
  import ArtistsLine from '$lib/ui/components/ArtistsLine.svelte';

  const SHOWN = 4;
  /** The queue popup closes itself after a link opens a page. */
  export let onNavigate: () => void = () => {};
  function go(open: () => void): void { open(); onNavigate(); }
  $: track = $playerStore.track;
  // The cover fills the rail (up to 480px wide, so ~960 device pixels): ask
  // for the large variant first and fall back to what the API supplied.
  $: supplied = track ? thumbnailSources(track.thumbnails, 544) : [];
  $: art = [...new Set([supplied[0] ? hiResThumbnail(supplied[0], 960) : '', ...supplied].filter(Boolean))];
  $: if (track) void loadTrackCredits(track);
  $: credits = track && $trackCreditsStore?.videoId === track.videoId ? $trackCreditsStore : null;
  $: people = track ? creditPeople(credits?.sections ?? [], track.artists) : [];
  /** The first linked artist, for "More from …". */
  $: leadArtist = track?.artists.find(artist => artist.browseId);
  $: if (leadArtist) void loadArtistAvatar(leadArtist);
  $: artistArt = leadArtist?.browseId ? thumbnailSources($artistAvatars[leadArtist.browseId] ?? [], 64) : [];
  $: albumArt = track ? thumbnailSources(track.thumbnails, 64) : [];
  // Each button leads with its own art in a circle: the artist's picture and
  // the album's cover (the song art, which is the album's for album songs).
  const pill = 'flex h-8 min-w-0 items-center gap-2 rounded-full bg-[var(--chrome-control-background)] pl-1 pr-3 text-[12px] font-semibold text-zinc-200 transition-colors hover:bg-[var(--chrome-control-hover-background)] hover:text-white';
</script>

<div use:overlayScrollbar class="cherry-overlay-scroll min-h-0 flex-1 px-4 pb-4" data-queue-song>
  {#if !track}
    <p class="py-6 text-center text-[12px] text-zinc-500">Nothing is playing.</p>
  {:else}
    <div class="relative mt-1 aspect-square w-full overflow-hidden rounded-xl bg-[var(--color-art)]">
      {#if art.length}
        <img use:artwork={{ urls: art }} alt="" class="h-full w-full object-cover" />
      {:else}
        <span class="flex h-full w-full items-center justify-center text-zinc-600"><i class="ph-duotone ph-music-notes text-5xl" aria-hidden="true"></i></span>
      {/if}
    </div>
    <h3 class="mt-4 truncate text-[22px] font-extrabold leading-7 tracking-tight text-white" title={track.title}>{track.title}</h3>
    <ArtistsLine artists={track.artists} {onNavigate} textClass="mt-0.5 block truncate text-[13px] text-zinc-400" />
    <!-- Jump to more of this music: the lead artist's page, and the album
         when the song has one (looked up if only its name is known). -->
    {#if leadArtist || track.album?.name}
      <div class="mt-3 flex flex-wrap gap-2" data-queue-song-links>
        {#if leadArtist}
          {@const artist = leadArtist}
          <button class={pill} title={`More from ${artist.name}`} aria-label={`More from ${artist.name}`} onclick={() => go(() => openArtist(artist))} data-song-artist>
            <span class="flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--color-art)] text-zinc-500" aria-hidden="true">
              {#if artistArt.length}<img use:artwork={{ urls: artistArt }} alt="" class="h-full w-full object-cover" />{:else}<i class="ph ph-user text-xs"></i>{/if}
            </span>
            <span class="truncate">{artist.name}</span>
          </button>
        {/if}
        {#if track.album?.name}
          {@const current = track}
          <button class={pill} title={`Go to album ${current.album?.name}`} aria-label={`Go to album ${current.album?.name}`} onclick={() => go(() => openTrackAlbum(current))} data-song-album>
            <span class="flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--color-art)] text-zinc-500" aria-hidden="true">
              {#if albumArt.length}<img use:artwork={{ urls: albumArt }} alt="" class="h-full w-full object-cover" />{:else}<i class="ph ph-vinyl-record text-xs"></i>{/if}
            </span>
            <span class="truncate">{current.album?.name}</span>
          </button>
        {/if}
      </div>
    {/if}

    <section class="mt-5 rounded-xl bg-[var(--chrome-control-background)] p-4" aria-labelledby="queue-song-credits">
      <div class="mb-3 flex items-center justify-between gap-2">
        <h4 id="queue-song-credits" class="text-[14px] font-bold text-white">Credits</h4>
        {#if credits && !credits.loading && credits.sections.length}
          <button class="text-[12px] font-semibold text-zinc-400 transition-colors hover:text-white hover:underline" onclick={() => go(() => openSongCredits(track))}>Show all</button>
        {/if}
      </div>
      <ul class="flex flex-col gap-3">
        {#each people.slice(0, SHOWN) as person (person.name)}
          <li class="min-w-0">
            {#if person.artist?.browseId}
              {@const artist = person.artist}
              <button class="block max-w-full truncate text-left text-[13px] font-semibold text-white hover:underline" onclick={() => go(() => openArtist(artist))}>{person.name}</button>
            {:else}
              <span class="block truncate text-[13px] font-semibold text-white">{person.name}</span>
            {/if}
            <span class="block truncate text-[12px] text-zinc-400">{person.roles.join(' • ')}</span>
          </li>
        {/each}
      </ul>
      {#if credits?.loading}
        <p class="mt-3 text-[12px] text-zinc-500">Loading credits…</p>
      {:else if credits?.error}
        <p class="mt-3 text-[12px] text-zinc-500">Couldn’t load the full credits.</p>
      {/if}
    </section>
  {/if}
</div>
