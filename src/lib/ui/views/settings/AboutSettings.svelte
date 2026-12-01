<script lang="ts">
  import SettingsSection from '$lib/ui/components/SettingsSection.svelte';
  import CommunityCredits from '$lib/ui/components/CommunityCredits.svelte';
  import UpdateSettings from '$lib/ui/components/UpdateSettings.svelte';
  import { onDestroy } from 'svelte';
  import { toggleDeveloperOptions } from '$lib/app/services/devtools';
  import { DISCLAIMER } from '$lib/app/services/gate';
  import { buildDate, majorMinor, releaseCodename } from '$lib/app/services/release';
  import { openExternal } from './openExternal';
  // Bundled (hashed) rather than `/logo.png`: an absolute public path is served
  // by the asset protocol, which can 404 in the window right after the cache is
  // cleared. A build-time import always resolves to a real, versioned URL.
  import logoUrl from '$lib/assets/logo.png';
  import inaneWordmark from '$lib/assets/inane.svg';
  import githubMark from '$lib/assets/github.svg?raw';
  import blueskyMark from '$lib/assets/bluesky.svg?raw';

  // Five quick logo clicks toggle the Developer section in either direction.
  let logoTaps = 0;
  let logoTapTimer: ReturnType<typeof setTimeout> | null = null;
  function onLogoTap(): void {
    logoTaps += 1;
    if (logoTapTimer) clearTimeout(logoTapTimer);
    logoTapTimer = setTimeout(() => (logoTaps = 0), 1200);
    if (logoTaps >= 5) {
      logoTaps = 0;
      if (logoTapTimer) clearTimeout(logoTapTimer);
      void toggleDeveloperOptions();
    }
  }

  onDestroy(() => { if (logoTapTimer) clearTimeout(logoTapTimer); });

  $: codename = releaseCodename(__APP_VERSION__);
  $: shortVersion = majorMinor(__APP_VERSION__);
  $: built = buildDate(__CHERRY_BUILD__);
</script>

<!-- Licenses, credits and third-party software -->
<SettingsSection
  id="settings-about"
  title="Open Source &amp; Contributors"
  description="The projects Cherry is built on, and the people who helped."
  collapsible
>
  <ul class="grid grid-cols-1 gap-x-6 text-[11px] text-zinc-400 sm:grid-cols-2">
    {#each [
      { name: 'electron-updater', use: 'GitHub release updates for Windows and AppImage', license: 'MIT', url: 'https://github.com/electron-userland/electron-builder' },
      { name: 'Electron', use: 'Chromium desktop shell, windowing and OS integration', license: 'MIT', url: 'https://github.com/electron/electron' },
      { name: 'libsecret', use: 'Linux credential migration (included in Flatpak)', license: 'LGPL-2.1-or-later', url: 'https://gitlab.gnome.org/GNOME/libsecret' },
      { name: 'Svelte', use: 'UI framework', license: 'MIT', url: 'https://github.com/sveltejs/svelte' },
      { name: 'svelte-check', use: 'Svelte diagnostics and type checking', license: 'MIT', url: 'https://github.com/sveltejs/language-tools' },
      { name: 'TypeScript', use: 'frontend type checking', license: 'Apache-2.0', url: 'https://github.com/microsoft/TypeScript' },
      { name: 'Vite', use: 'build tooling', license: 'MIT', url: 'https://github.com/vitejs/vite' },
      { name: 'Vitest', use: 'unit testing', license: 'MIT', url: 'https://github.com/vitest-dev/vitest' },
      { name: 'jsdom', use: 'DOM for unit tests', license: 'MIT', url: 'https://github.com/jsdom/jsdom' },
      { name: 'Tailwind CSS', use: 'styling', license: 'MIT', url: 'https://github.com/tailwindlabs/tailwindcss' },
      { name: 'youtubei.js', use: 'YouTube / YouTube Music (Innertube) API', license: 'MIT', url: 'https://github.com/LuanRT/YouTube.js' },
      { name: 'hls.js', use: 'live station playback', license: 'Apache-2.0', url: 'https://github.com/video-dev/hls.js' },
      { name: 'dash.js', use: 'adaptive HD music videos', license: 'BSD-3-Clause', url: 'https://github.com/Dash-Industry-Forum/dash.js' },
      { name: 'Marked', use: 'Markdown release notes', license: 'MIT', url: 'https://github.com/markedjs/marked' },
      { name: 'DOMPurify', use: 'safe HTML release notes', license: 'Apache-2.0 OR MPL-2.0', url: 'https://github.com/cure53/DOMPurify' },
      { name: 'Lobe Icons', use: 'Contributor brand marks (inline SVG)', license: 'MIT', url: 'https://github.com/lobehub/lobe-icons' },
      { name: 'Boxicons', use: 'GitHub brand mark (inline SVG)', license: 'MIT', url: 'https://github.com/box-icons/boxicons' },
      { name: 'Bluesky', use: 'Bluesky brand mark (inline SVG)', license: 'MIT', url: 'https://github.com/bluesky-social/social-app' },
      { name: 'Phosphor Icons', use: 'fill, duotone and regular interface icons', license: 'MIT', url: 'https://phosphoricons.com' },
      { name: 'Gabarito', use: 'typeface', license: 'OFL-1.1', url: 'https://github.com/googlefonts/gabarito' },
    ] as dep}
      <li class="flex items-baseline justify-between gap-2 py-1.5">
        <a
          class="font-medium text-zinc-300 transition-colors hover:text-white"
          href={dep.url}
          onclick={(e) => {
            e.preventDefault();
            openExternal(dep.url);
          }}>{dep.name}</a>
        <span class="truncate text-right text-[10px] text-zinc-600" title={`${dep.use} · ${dep.license}`}>{dep.license}</span>
      </li>
    {/each}
  </ul>

  <CommunityCredits {openExternal} />
</SettingsSection>

<!-- Disclaimer (shown above the Cherry info) -->
<SettingsSection title="Disclaimer" tone="warn">
  <p class="text-[11px] leading-relaxed text-amber-100/80">{DISCLAIMER}</p>
</SettingsSection>

<!-- About -->
<section class="rounded-xl bg-gradient-to-b from-[var(--color-accent)]/25 to-[var(--color-accent2)]/15 px-5 py-4">
  <div class="flex items-start gap-3">
    <button type="button" class="shrink-0 cursor-default" aria-label="Cherry" onclick={onLogoTap}>
      <img src={logoUrl} alt="Cherry" class="h-10 w-10 rounded-xl shadow-lg" />
    </button>
    <div class="min-w-0 flex-1">
      <h2 class="text-[18px] font-extrabold tracking-tight text-white sm:text-[20px]">
        Cherry {shortVersion} <span class="text-[var(--color-accent2)]">{codename}</span>
      </h2>
      <p class="mt-0.5 text-[10px] tabular-nums text-zinc-500">v{__APP_VERSION__} · {built}</p>
    </div>
    <button
      class="flex h-8 shrink-0 items-center gap-1.5 self-center rounded-lg bg-white/[0.06] px-3 text-[11px] font-medium text-zinc-300 transition-colors hover:bg-white/[0.12] hover:text-white"
      title="Releases on GitHub"
      onclick={() => openExternal('https://github.com/inane-tools/cherry/releases')}
    >
      <span class="flex h-4 w-4 items-center justify-center [&>svg]:h-4 [&>svg]:w-4" aria-hidden="true">{@html githubMark}</span>
      Releases
    </button>
  </div>

  <UpdateSettings />

  <div class="mt-4 flex items-center justify-between gap-3 border-t border-white/[0.06] pt-4">
    <div class="flex items-center gap-1.5">
      <button
        class="flex h-8 w-8 items-center justify-center rounded-lg bg-white/[0.06] text-zinc-300 transition-colors hover:bg-white/[0.12] hover:text-white"
        title="@inane.tools on Bluesky"
        aria-label="Bluesky"
        onclick={() => openExternal('https://bsky.app/profile/inane.tools')}
      >
        <span class="flex h-4 w-4 items-center justify-center [&>svg]:block [&>svg]:h-full [&>svg]:w-full" aria-hidden="true">{@html blueskyMark}</span>
      </button>
      <button
        class="flex h-8 w-8 items-center justify-center rounded-lg bg-white/[0.06] text-zinc-300 transition-colors hover:bg-white/[0.12] hover:text-white"
        title="@inanetools on X"
        aria-label="X (Twitter)"
        onclick={() => openExternal('https://x.com/inanetools')}
      >
        <svg viewBox="0 0 24 24" class="block h-3.5 w-3.5" fill="currentColor" aria-hidden="true">
          <path
            d="M14.234 10.162 22.977 0h-2.072l-7.591 8.824L7.251 0H.258l9.168 13.343L.258 24H2.33l8.016-9.318L16.749 24h6.993zm-2.837 3.299-.929-1.329L3.076 1.56h3.182l5.965 8.532.929 1.329 7.754 11.09h-3.182z"
          />
        </svg>
      </button>
      <button
        class="flex h-8 w-8 items-center justify-center rounded-lg bg-white/[0.06] text-zinc-300 transition-colors hover:bg-white/[0.12] hover:text-white"
        title="inane.tools"
        aria-label="inane.tools website"
        onclick={() => openExternal('https://inane.tools')}
      >
        <i class="ph ph-globe flex h-[18px] w-[18px] items-center justify-center text-[18px] leading-none" aria-hidden="true"></i>
      </button>
      <button
        class="flex h-8 w-8 items-center justify-center rounded-lg bg-white/[0.06] text-zinc-300 transition-colors hover:bg-white/[0.12] hover:text-white"
        title="GitHub repository"
        aria-label="GitHub repository"
        onclick={() => openExternal('https://github.com/inane-tools/cherry')}
      >
        <span class="flex h-[18px] w-[18px] items-center justify-center [&>svg]:block [&>svg]:h-full [&>svg]:w-full" aria-hidden="true">{@html githubMark}</span>
      </button>
    </div>
    <img src={inaneWordmark} alt="inane.tools" class="inane-wordmark h-6 w-auto opacity-80" />
  </div>
</section>
