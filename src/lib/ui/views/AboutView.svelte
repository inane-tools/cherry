<script lang="ts">
  import AboutSettings from './settings/AboutSettings.svelte';
  import { cityPhotoFor } from '$lib/app/services/cityPhotos';
  import { releaseCodename } from '$lib/app/services/release';
  import { halftone } from '$lib/ui/actions/halftone';

  const cityPhoto = cityPhotoFor(releaseCodename(__APP_VERSION__));
</script>

<!-- About Cherry is its own page (from the account menu, or the link at the
     end of Settings): the Cherry header, the disclaimer, the credits and the
     inane.tools sign-off are things to read rather than settings (Updates
     stays in Settings). The signed-out Settings panel still shows them inline,
     because this page sits behind the sign-in gate.

     The page fills the window exactly, so it only scrolls when the credits
     are opened and need the room: its height is the window less <main>'s top
     (48px) and bottom (24px + player clearance) padding. The sections sit
     along the bottom, and the header is centred in the space above them. -->
<div class="relative" data-about-page>
  {#if cityPhoto}
    <!-- The release's codename city as a wash from the top: the photo drawn as
         dots in the accent colour, fading out downwards. It spans <main>'s
         full width and runs up under the title bar (its offsets undo <main>'s
         padding; App.svelte), and adds nothing to the page's height. -->
    <canvas
      use:halftone={{ src: cityPhoto.url, focusY: cityPhoto.focusY }}
      data-city-wash={cityPhoto.city}
      aria-hidden="true"
      class="pointer-events-none absolute -top-12 z-0 h-[min(480px,70vh)] opacity-60 [mask-image:linear-gradient(to_bottom,black,rgba(0,0,0,0.6)_40%,transparent)]"
      style:left="calc(-24px - var(--cherry-inset-left, 0px))"
      style:width="calc(100% + 48px + var(--cherry-inset-left, 0px) + var(--cherry-inset-right, 0px))"
    ></canvas>
  {/if}
  <div
    class="relative z-[1] mx-auto flex w-full max-w-4xl flex-col"
    style:min-height="calc(100vh - 72px - var(--cherry-player-clearance, 104px))"
  >
    <!-- The title bar already says About Cherry; the hero's big icon leads. -->
    <h1 class="sr-only">About Cherry</h1>
    <AboutSettings hero />
  </div>
</div>
