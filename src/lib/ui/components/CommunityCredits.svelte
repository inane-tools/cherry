<script lang="ts">
  import claudeMark from '$lib/assets/claude.svg?raw';
  import opencodeMark from '$lib/assets/opencode.svg?raw';
  import openaiMark from '$lib/assets/openai.svg?raw';
  import codexMark from '$lib/assets/codex.svg?raw';
  import deepseekMark from '$lib/assets/deepseek.svg?raw';
  import anthropicMark from '$lib/assets/anthropic.svg?raw';
  // Bundled, so showing it never asks GitHub for anything.
  import jannuaryAvatar from '$lib/assets/jannuary.jpg';

  export let openExternal: (url: string) => Promise<void>;

  function follow(event: MouseEvent, url: string) {
    event.preventDefault();
    void openExternal(url);
  }
</script>

{#snippet contributorMarks(first: string, second: string)}
  <span class="relative h-7 w-8 shrink-0 text-base text-zinc-300" aria-hidden="true">
    <span class="absolute left-0 top-0 flex h-4 w-4 items-center justify-center [&>svg]:h-4 [&>svg]:w-4">{@html first}</span>
    <span class="absolute bottom-0 right-0 flex h-4 w-4 items-center justify-center [&>svg]:h-4 [&>svg]:w-4">{@html second}</span>
  </span>
{/snippet}

<!-- First in About's credits, above the open source projects. -->
<section aria-labelledby="contributors-heading">
  <h3 id="contributors-heading" class="text-[14px] font-semibold tracking-tight text-white">Contributors</h3>
  <ul class="mt-3 space-y-4 text-[11px] leading-relaxed text-zinc-400">
    <li class="flex items-center gap-2.5">
      {@render contributorMarks(anthropicMark, claudeMark)}
      <div class="min-w-0">
        <p class="text-[12px] font-semibold text-zinc-300">Claude Code <span class="font-normal text-zinc-400">(Claude Opus 5.5)</span></p>
        <p class="mt-0.5">Programming since v2.2.1.</p>
      </div>
    </li>
    <li class="flex items-center gap-2.5">
      {@render contributorMarks(openaiMark, codexMark)}
      <div class="min-w-0">
        <p class="text-[12px] font-semibold text-zinc-300">OpenAI Codex <span class="font-normal text-zinc-400">(GPT-6.1 Sol)</span></p>
        <p class="mt-0.5">Programming from v1.5 to v2.2.</p>
      </div>
    </li>
    <li class="flex items-center gap-2.5">
      {@render contributorMarks(opencodeMark, deepseekMark)}
      <div class="min-w-0">
        <p class="text-[12px] font-semibold text-zinc-300">OpenCode <span class="font-normal text-zinc-400">(DeepSeek v4.1 Flash)</span></p>
        <p class="mt-0.5">Initial scaffolding, programming from v0 to v1.5.</p>
      </div>
    </li>
    <li class="flex items-center gap-2.5">
      <span class="relative h-7 w-8 shrink-0 text-base text-zinc-300" aria-hidden="true">
        <img src={jannuaryAvatar} alt="" data-contributor-avatar="jannuary" class="absolute left-0 top-0 h-6 w-6 rounded-full" />
        <span class="absolute bottom-0 right-0 flex h-4 w-4 items-center justify-center [&>svg]:h-4 [&>svg]:w-4">{@html claudeMark}</span>
      </span>
      <div class="min-w-0">
        <a class="text-[12px] font-semibold text-zinc-300 transition-colors hover:text-white"
          href="https://github.com/jannuary/cherry" onclick={(event) => follow(event, 'https://github.com/jannuary/cherry')}>Jannuary &amp; Claude</a>
        <p class="mt-0.5">Audited the original Tauri build of Cherry, fixed the bugs it found, and added the test harness, the sleep timer, repeat button and keyboard shortcuts (6 commits, October 2026).</p>
      </div>
    </li>
  </ul>
</section>
