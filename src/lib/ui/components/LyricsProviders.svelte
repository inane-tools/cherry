<script lang="ts">
  export let openExternal: (url: string) => Promise<void>;

  function follow(event: MouseEvent, url: string) {
    event.preventDefault();
    void openExternal(url);
  }
</script>

<section class="mt-5 border-t border-white/[0.06] pt-4" aria-labelledby="lyrics-provider-heading">
  <h3 id="lyrics-provider-heading" class="text-[14px] font-semibold tracking-tight text-white">Lyrics providers</h3>
  <div class="mt-3 space-y-3 text-[11px] leading-relaxed text-zinc-400">
    <div>
      <a class="text-[12px] font-semibold text-[var(--color-accent2)] hover:underline"
        href="https://lrclib.net/" onclick={(event) => follow(event, 'https://lrclib.net/')}>LRCLIB</a>
      <p class="mt-1">Community-sourced lyrics &amp; timing. Synced lyrics come from LRCLIB first.
        Consider supporting them.
        LRCLIB is in no way affiliated with Cherry. What they are doing is awesome.</p>
    </div>
    <div>
      <p class="text-[12px] font-semibold text-zinc-300">YouTube Music</p>
      <p class="mt-1">YouTube Music's own lyrics are used when LRCLIB has no synced lyrics for a song. In video mode, lyrics timed to the album track are moved onto the music video when YouTube Music says how the two line up.</p>
    </div>
    <div>
      <p class="text-[12px] font-semibold text-zinc-300">Romaji</p>
      <p class="mt-1">Romanized lyrics are read by Cherry on this computer, with kuromoji.js and its Japanese dictionary. No lyrics are sent anywhere for this, and the reading can be wrong for some kanji.</p>
    </div>
  </div>
</section>
