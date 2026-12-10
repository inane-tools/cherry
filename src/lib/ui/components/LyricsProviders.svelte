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
      <p class="mt-1">Community-sourced lyrics &amp; timing. Synchronized lyrics rely on LRCLIB.
        Consider supporting them.
        LRCLIB is in no way affiliated with Cherry. What they are doing is awesome.</p>
    </div>
    <div>
      <p class="text-[12px] font-semibold text-zinc-300">YouTube Music</p>
      <p class="mt-1">If LRCLIB does not have lyrics for a song, YouTube Music is used as a fallback.</p>
    </div>
  </div>
</section>
