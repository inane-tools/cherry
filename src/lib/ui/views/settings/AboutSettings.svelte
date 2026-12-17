<script lang="ts">
  import SettingsSection from '$lib/ui/components/SettingsSection.svelte';
  import CommunityCredits from '$lib/ui/components/CommunityCredits.svelte';
  import LyricsProviders from '$lib/ui/components/LyricsProviders.svelte';
  import { DISCLAIMER } from '$lib/app/services/gate';
  import { buildDate, majorMinor, releaseCodename } from '$lib/app/services/release';
  import { openExternal } from './openExternal';
  // Bundled (hashed) rather than `/logo.png`: an absolute public path is served
  // by the asset protocol, which can 404 in the window right after the cache is
  // cleared. A build-time import always resolves to a real, versioned URL.
  import logoUrl from '$lib/assets/logo.png';
  // The same flower mark as the inane.tools website's header.
  import inaneLogo from '$lib/assets/inane-mark.webp';
  import githubMark from '$lib/assets/github.svg?raw';
  import InaneLinks from '$lib/ui/components/InaneLinks.svelte';
  import { cityPhotoFor } from '$lib/app/services/cityPhotos';

  /** The About page's large layout; the Settings panel keeps the compact card. */
  export let hero = false;

  /** As on the inane.tools front page. */
  const INANE_TAGLINE = 'fully automated selfish and hedonistic software development';

  $: cityPhoto = cityPhotoFor(releaseCodename(__APP_VERSION__));

  $: codename = releaseCodename(__APP_VERSION__);
  $: shortVersion = majorMinor(__APP_VERSION__);
  $: built = buildDate(__CHERRY_BUILD__);
</script>

{#snippet releases()}
  <button
    class="cherry-settings-button"
    title="Releases on GitHub"
    onclick={() => openExternal('https://github.com/inane-tools/cherry/releases')}
  >
    <span class="flex h-4 w-4 items-center justify-center [&>svg]:h-4 [&>svg]:w-4" aria-hidden="true">{@html githubMark}</span>
    Releases
  </button>
  <!-- Cherry's own repository (the footer's GitHub link is inane.tools'). -->
  <button
    class="cherry-settings-button"
    title="Cherry's source on GitHub"
    data-repo-link
    onclick={() => openExternal('https://github.com/inane-tools/cherry')}
  >
    <i class="ph ph-code text-sm leading-none" aria-hidden="true"></i>
    Source
  </button>
{/snippet}

{#if hero}
  <!-- The About page opens on the app itself, as a page header rather than a
       card: a large icon with the name, version and Releases centred below
       it, at every width (the user preferred the narrow layout). It takes
       the space the sections below leave and sits in its middle, so the
       sections line up along the bottom of the window. The icon grows on
       tall windows. -->
  <div data-about-top class="flex flex-1 flex-col justify-center py-6">
    <header data-about-hero class="relative px-1">
      <div class="flex flex-col items-center gap-4 text-center [@media(min-height:900px)]:gap-6">
        <img src={logoUrl} alt="Cherry" class="h-28 w-28 shrink-0 rounded-[28px] shadow-2xl [@media(min-height:900px)]:h-32 [@media(min-height:900px)]:w-32" />
        <div class="min-w-0">
          <h2 class="text-[30px] font-extrabold leading-tight tracking-tight text-white sm:text-[36px]">
            Cherry {shortVersion} <span class="text-[var(--color-accent2)]">{codename}</span>
          </h2>
          <p class="mt-1 text-[11px] tabular-nums text-zinc-400">v{__APP_VERSION__} · {built}</p>
          <div class="mt-4 flex flex-wrap items-center justify-center gap-2">
            {@render releases()}
          </div>
        </div>
      </div>
    </header>
  </div>
{:else}
  <section class="rounded-xl bg-gradient-to-b from-[var(--color-accent)]/25 to-[var(--color-accent2)]/15 px-5 py-4">
    <div class="flex items-start gap-3">
      <img src={logoUrl} alt="Cherry" class="h-10 w-10 shrink-0 rounded-xl shadow-lg" />
      <div class="min-w-0 flex-1">
        <h2 class="text-[18px] font-extrabold tracking-tight text-white sm:text-[20px]">
          Cherry {shortVersion} <span class="text-[var(--color-accent2)]">{codename}</span>
        </h2>
        <p class="mt-0.5 text-[10px] tabular-nums text-zinc-500">v{__APP_VERSION__} · {built}</p>
      </div>
      <div class="flex gap-2 self-center">{@render releases()}</div>
    </div>

    <div class="mt-4 flex items-center justify-between gap-3 border-t border-white/[0.06] pt-4">
      <InaneLinks />
      <!-- The website's full-colour mark (transparent), never inverted. -->
      <img src={inaneLogo} alt="inane.tools" width="192" height="177" class="h-7 w-auto shrink-0" />
    </div>
  </section>
{/if}

<!-- The sections, kept together (along the bottom of the About page). -->
<div data-about-sections class="flex flex-col gap-3">
  <!-- Disclaimer (above the credits) -->
  <SettingsSection title="Disclaimer" tone="tint">
    <p class="text-[11px] leading-relaxed text-zinc-300">{DISCLAIMER}</p>
  </SettingsSection>

  <!-- Licenses, credits and third-party software -->
  <SettingsSection
    id="settings-about"
    title="Contributors &amp; Open Source"
    description="The people who helped, and the projects Cherry is built on."
    collapsible
  >
    <CommunityCredits {openExternal} />

    <h3 class="mt-5 border-t border-white/[0.06] pt-4 text-[14px] font-semibold tracking-tight text-white">Open source software</h3>
    <ul class="mt-3 grid grid-cols-1 gap-x-6 text-[11px] text-zinc-400 sm:grid-cols-2">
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
        { name: 'mpris-service (@jellybrick)', use: 'Linux media controls (MPRIS)', license: 'MIT', url: 'https://github.com/JellyBrick/mpris-service' },
        { name: 'kuromoji.js (@patdx/kuromoji)', use: 'reading Japanese lyrics for romaji', license: 'Apache-2.0', url: 'https://github.com/patdx/kuromoji.js' },
        { name: 'IPADIC', use: 'Japanese dictionary for romaji', license: 'NAIST-2003', url: 'https://github.com/taku910/mecab/tree/master/mecab-ipadic' },
        { name: 'WanaKana', use: 'kana to romaji', license: 'MIT', url: 'https://github.com/WaniKani/WanaKana' },
        { name: 'Marked', use: 'Markdown release notes', license: 'MIT', url: 'https://github.com/markedjs/marked' },
        { name: 'DOMPurify', use: 'safe HTML release notes', license: 'Apache-2.0 OR MPL-2.0', url: 'https://github.com/cure53/DOMPurify' },
        { name: 'Lobe Icons', use: 'Contributor brand marks (inline SVG)', license: 'MIT', url: 'https://github.com/lobehub/lobe-icons' },
        { name: 'Boxicons', use: 'GitHub brand mark (inline SVG)', license: 'MIT', url: 'https://github.com/box-icons/boxicons' },
        { name: 'Phosphor Icons', use: 'fill, duotone and regular interface icons', license: 'MIT', url: 'https://phosphoricons.com' },
        { name: 'Onest', use: 'interface typeface', license: 'OFL-1.1', url: 'https://github.com/simpals/onest' },
        { name: 'M PLUS 2', use: 'Japanese text', license: 'OFL-1.1', url: 'https://github.com/coz-m/MPLUS_FONTS' },
        { name: 'Pretendard', use: 'Korean text', license: 'OFL-1.1', url: 'https://github.com/orioncactus/pretendard' },
        { name: 'Noto Sans SC', use: 'Chinese text', license: 'OFL-1.1', url: 'https://github.com/notofonts/noto-cjk' },
        { name: 'Fontsource', use: 'self-hosted font packages', license: 'MIT', url: 'https://github.com/fontsource/fontsource' },
        // The codename city's photo behind the About header (attribution required).
        ...(cityPhoto ? [{ name: `${cityPhoto.city} photo by ${cityPhoto.author}`, use: `${cityPhoto.title}, Wikimedia Commons; drawn as dots`, license: cityPhoto.license, url: cityPhoto.source }] : []),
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
    <p class="mt-2 text-[10px] leading-relaxed text-zinc-500" data-license-note>The full license texts ship with Cherry, in its licenses folder (third-party-notices.txt and ipadic.txt).</p>

    <LyricsProviders {openExternal} />
  </SettingsSection>

  {#if hero}
    <!-- The inane.tools sign-off ends the page, as a card like the sections. -->
    <footer data-about-footer class="cherry-card rounded-xl bg-[var(--color-card)] px-5 py-4">
      <div data-about-footer-row class="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div class="flex min-w-0 items-center gap-3">
          <!-- The website's full-colour mark (transparent), never inverted. -->
          <img src={inaneLogo} alt="inane.tools" width="192" height="177" class="h-7 w-auto shrink-0" />
          <!-- The tagline from the inane.tools front page. -->
          <p data-about-tagline class="text-[13px] font-bold text-white">“{INANE_TAGLINE}”</p>
        </div>
        <!-- ml-auto keeps the links at the right even when they wrap below. -->
        <div class="ml-auto"><InaneLinks /></div>
      </div>
    </footer>
  {/if}
</div>
