<script lang="ts">
  import { get } from 'svelte/store';
  import { go } from '$lib/app/services/navigation';
  import { DISCLAIMER } from '$lib/app/services/gate';
  import { isDesktop } from '$lib/app/services/platform';
  import { buildDate, releaseCodename, versionName } from '$lib/app/services/release';
  import { cityPhotoFor } from '$lib/app/services/cityPhotos';
  import { cancelSignIn, gateHeld, signInState, startSignIn } from '$lib/app/services/signIn';
  import { signInPreview, stopSignInPreview } from '$lib/app/services/signInPreview';
  import { activeChannelStore, channelsStore, selectChannel } from '$lib/app/services/account';
  import { reloadAll } from '$lib/app/services/playlists';
  import type { AccountProfile } from '$lib/core/models';
  import { halftone } from '$lib/ui/actions/halftone';
  import { fly } from '$lib/ui/transitions';
  import { cubicIn, quintOut } from 'svelte/easing';
  import logoUrl from '$lib/assets/logo.png';
  import inaneMark from '$lib/assets/inane-mark.webp';
  import Spinner from './Spinner.svelte';
  import MigrationDialog from './MigrationDialog.svelte';

  /**
   * Full-window welcome gate and sign-in onboarding.
   *
   * Cherry needs a signed-in Premium account (anonymous streams are PO-token
   * gated), so while signed out `App.svelte` covers the whole window with this
   * instead of the UI. The onboarding is short: sign in to YouTube in the
   * login window, pick the brand account when there is more than one, and
   * the app opens. Settings (paste a token, other options) stays one click
   * away. The disclaimer must be accepted first; acceptance is per view and
   * never remembered, so the box always starts clear.
   */

  type Step = 'disclaimer' | 'signin' | 'waiting' | 'account' | 'done';
  let step: Step = 'disclaimer';
  let accepted = false;
  let error = '';
  let accounts: AccountProfile[] = [];
  /** The run is the sign-in preview's: nothing is switched or kept. */
  let acted = false;
  let choosing: string | null = null;
  /** The account selected on the account step (applied with Next). */
  let picked = '';
  let migrationOpen = false;
  let migrationLocked = false;
  $: if (!accepted && !migrationLocked) migrationOpen = false;

  $: canSignIn = isDesktop() || $signInPreview;
  /** Disclaimer, sign in, account, signed in: the dots at the top
   *  (waiting for the login window is still the sign-in step). */
  const STEPS: Step[] = ['disclaimer', 'signin', 'account', 'done'];
  $: stepIndex = STEPS.indexOf(step === 'waiting' ? 'signin' : step);
  const cityPhoto = cityPhotoFor(releaseCodename(__APP_VERSION__));
  const versionLine = [`v${versionName(__APP_VERSION__)}`, buildDate(__CHERRY_BUILD__)].filter(Boolean).join(' · ');

  function begin(): void {
    error = '';
    // Hold the gate from the start: finishing the sign-in sets the session,
    // and the window must not open before the account is picked.
    gateHeld.set(true);
    void startSignIn(signedIn);
    step = 'waiting';
  }

  // The attempt ended without signing in (cancelled, window closed, failed):
  // back to the start, with the reason.
  $: if (step === 'waiting' && $signInState.phase === 'idle') {
    step = 'signin';
    gateHeld.set(false);
    error = $signInState.error || ($signInState.status === 'Login window closed' ? 'The login window was closed before signing in.' : '');
  }

  async function signedIn({ preview }: { preview: boolean }): Promise<void> {
    acted = preview;
    const channels = get(channelsStore).filter(channel => channel.isChannel);
    // A preview on an account with one channel still shows the step.
    accounts = preview && channels.length < 2
      ? [channels[0] ?? { name: get(activeChannelStore)?.name || 'Your channel', pageId: '' }, { name: 'Brand account (preview)', pageId: 'preview' }]
      : channels;
    if (accounts.length > 1) {
      // Start on the channel Cherry picked by itself (the one with a library).
      const active = get(activeChannelStore)?.pageId ?? '';
      picked = accounts.some(account => (account.pageId ?? '') === active) ? active : accounts[0].pageId ?? '';
      step = 'account';
    } else finish();
  }

  async function next(): Promise<void> {
    if (choosing !== null) return;
    if (acted) { finish(); return; }
    choosing = picked;
    error = '';
    try {
      if ((get(activeChannelStore)?.pageId ?? '') !== choosing) {
        await selectChannel(choosing);
        await reloadAll();
      }
      finish();
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    } finally {
      choosing = null;
    }
  }

  // Moving forward slides steps in from the right; going back, from the left.
  const ORDER: Step[] = ['disclaimer', 'signin', 'waiting', 'account', 'done'];
  let direction = 1;
  let lastIndex = 0;
  $: {
    const index = ORDER.indexOf(step);
    if (index !== lastIndex) direction = index > lastIndex ? 1 : -1;
    lastIndex = index;
  }

  // The frame follows the newest step's height (the outgoing one is ignored),
  // including changes within a step, such as an error appearing.
  let frameHeight = 0;
  let newestPane: HTMLElement | null = null;
  function measureStep(node: HTMLElement) {
    newestPane = node;
    const measure = () => { if (newestPane === node) frameHeight = node.offsetHeight; };
    measure();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    observer?.observe(node);
    return { destroy: () => observer?.disconnect() };
  }

  /** The done card shows this long, then animates out for LEAVE_MS. */
  const LINGER_MS = 2200;
  const LEAVE_MS = 350;
  let leaving = false;

  /** A moment on "Done.", the card animates out, then the app opens. */
  function finish(): void {
    step = 'done';
    setTimeout(() => (leaving = true), LINGER_MS);
    setTimeout(() => {
      leaving = false;
      if (acted) stopSignInPreview();
      go('home');
      gateHeld.set(false);
      // Normally the gate is gone now. If it is still up (a preview with no
      // session behind it), start over rather than stay on "Opening Cherry…".
      step = 'disclaimer';
      accepted = false;
    }, LINGER_MS + LEAVE_MS);
  }
</script>

<div class="relative flex h-full w-full items-center justify-center overflow-hidden px-6 py-16" data-auth-gate>
  {#if cityPhoto}
    <!-- The About page's background: the release's codename city drawn as
         dots in the accent colour, fading out downwards. -->
    <canvas
      use:halftone={{ src: cityPhoto.url, focusY: cityPhoto.focusY }}
      data-city-wash={cityPhoto.city}
      aria-hidden="true"
      class="pointer-events-none absolute inset-x-0 top-0 h-[min(480px,70vh)] w-full opacity-60 [mask-image:linear-gradient(to_bottom,black,rgba(0,0,0,0.6)_40%,transparent)]"
    ></canvas>
  {/if}

  <div class="gate-card relative w-full max-w-md rounded-2xl cherry-glass p-8 text-left" class:leaving data-onboarding-step={step}>
    <div class="flex items-start justify-between gap-4">
      <img src={logoUrl} alt="Cherry" class="h-16 w-16 rounded-2xl shadow-lg" />
      <!-- Sign in, account, done. -->
      <div class="mt-2 flex gap-1.5" aria-hidden="true">
        {#each STEPS as _, index}
          <span class="h-1.5 rounded-full transition-all duration-300 {index === stepIndex ? 'w-6 bg-[var(--color-accent)]' : index < stepIndex ? 'w-1.5 bg-[var(--color-accent)]/60' : 'w-1.5 bg-white/15'}"></span>
        {/each}
      </div>
    </div>

    <!-- Steps cross over in one grid cell (the old slides out as the new
         slides in, the way the flow is going) while the frame eases its
         height from one step to the next. -->
    <div class="step-frame" style:height={frameHeight > 0 ? `${frameHeight}px` : undefined}>
    {#key step}
      <div class="step-pane" use:measureStep
        in:fly={{ x: 24 * direction, duration: 320, delay: 80, easing: quintOut }}
        out:fly={{ x: -24 * direction, duration: 160, easing: cubicIn }}>
        {#if step === 'disclaimer'}
          <h2 class="mt-4 text-lg font-bold text-white">Disclaimer</h2>
          <p class="mt-2 text-[13px] leading-relaxed text-zinc-400">{DISCLAIMER}</p>
          <label class="mt-4 flex items-center gap-2 text-[13px] text-zinc-200">
            <input type="checkbox" checked={accepted} disabled={migrationLocked}
              onchange={(e) => (accepted = (e.currentTarget as HTMLInputElement).checked)}
              class="h-4 w-4 accent-[var(--color-accent)]" />
            I have read and accept this
          </label>
          <div class="mt-6 flex justify-end">
            <button class="cherry-settings-button !h-10 !px-5" data-tone="accent" data-onboarding-accept
              disabled={!accepted} onclick={() => (step = 'signin')}>
              Next<i class="ph ph-arrow-right text-base" aria-hidden="true"></i>
            </button>
          </div>
        {:else if step === 'signin'}
          <h2 class="mt-4 text-lg font-bold text-white">Sign in with YouTube</h2>
          <p class="mt-2 text-[13px] leading-relaxed text-zinc-400">
            Cherry will open YouTube Music’s sign-in in a separate window, sign in there and we’ll continue here.
          </p>

          {#if error}
            <p class="mt-4 flex items-start gap-2 text-[11px] text-rose-300" role="alert"><i class="ph-fill ph-warning-circle mt-0.5 shrink-0"></i>{error}</p>
          {/if}

          {#if !canSignIn}
            <!-- Settings (Ctrl + ,) still opens over the gate, with the token field. -->
            <p class="mt-3 text-[11px] text-zinc-500">In-app sign-in needs the desktop app. Paste a session token in Settings (Ctrl + ,) instead.</p>
          {/if}
          {#if isDesktop()}
            <button class="mt-3 inline-flex items-center gap-1.5 text-[12px] text-zinc-400 transition-colors hover:text-white disabled:opacity-50" disabled={!accepted || migrationLocked} onclick={() => (migrationOpen = true)}>
              <i class="ph ph-download-simple text-sm" aria-hidden="true"></i>Migrate from 1.x
            </button>
          {/if}
          <div class="mt-6 flex items-center justify-between gap-2">
            <button class="cherry-settings-button !h-10 !px-4" disabled={migrationLocked} data-onboarding-back onclick={() => { step = 'disclaimer'; error = ''; }}>
              <i class="ph ph-arrow-left text-base" aria-hidden="true"></i>Back
            </button>
            <button class="cherry-settings-button !h-10 !px-5" data-tone="accent" data-onboarding-sign-in
              disabled={!accepted || migrationLocked || !canSignIn} onclick={begin}>
              Sign in<i class="ph ph-arrow-right text-base" aria-hidden="true"></i>
            </button>
          </div>
        {:else if step === 'waiting'}
          <h2 class="mt-4 text-lg font-bold text-white">Signing in</h2>
          <p class="mt-2 text-[13px] leading-relaxed text-zinc-400">
            Finish signing in, in the window that just opened.
          </p>
          <div class="mt-6 flex flex-col items-center gap-4 py-2 text-center" aria-live="polite" data-onboarding-progress>
            <!-- Ring spinner: an accent arc sweeping a faint track. -->
            <span class="sign-in-ring relative flex h-16 w-16 items-center justify-center" data-onboarding-spinner aria-hidden="true">
              <svg class="sign-in-arc absolute inset-0 h-full w-full" viewBox="0 0 64 64">
                <defs>
                  <linearGradient id="sign-in-arc" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0" stop-color="var(--color-accent2)" />
                    <stop offset="1" stop-color="var(--color-accent)" />
                  </linearGradient>
                </defs>
                <circle cx="32" cy="32" r="28" fill="none" stroke="currentColor" stroke-width="3" class="text-white/10" />
                <circle cx="32" cy="32" r="28" fill="none" stroke="url(#sign-in-arc)" stroke-width="3" stroke-linecap="round" pathLength="100" stroke-dasharray="28 72" />
              </svg>
            </span>
            <span class="text-[13px] font-medium text-white">{$signInState.phase === 'starting' ? 'Opening the login window…' : $signInState.status || 'Waiting for sign-in…'}</span>
          </div>
          <div class="mt-6 flex justify-end">
            <button class="cherry-settings-button !h-10 !px-5" data-onboarding-cancel onclick={cancelSignIn}>Cancel</button>
          </div>
        {:else if step === 'account'}
          <h2 class="mt-4 text-lg font-bold text-white">Brand account</h2>
          <p class="mt-2 text-[13px] leading-relaxed text-zinc-500">
            Select the account that has all your music.
          </p>
          <div class="mt-5 flex max-h-64 flex-col gap-1 overflow-y-auto" role="radiogroup" aria-label="Accounts" data-onboarding-accounts>
            {#each accounts as account (account.pageId ?? account.name)}
              {@const selected = picked === (account.pageId ?? '')}
              <button role="radio" aria-checked={selected} disabled={choosing !== null}
                class="flex items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors disabled:opacity-60 {selected ? 'bg-[var(--color-accent)]/15' : 'hover:bg-white/5'}"
                onclick={() => (picked = account.pageId ?? '')}>
                <span class="h-9 w-9 shrink-0 overflow-hidden rounded-full bg-[var(--color-avatar)]">
                  {#if account.avatarUrl}
                    <img src={account.avatarUrl} alt="" class="h-full w-full object-cover" />
                  {:else}
                    <span class="flex h-full w-full items-center justify-center text-sm font-semibold text-[var(--color-accent2)]">{account.name.charAt(0).toUpperCase()}</span>
                  {/if}
                </span>
                <span class="min-w-0 flex-1">
                  <span class="block truncate text-[13px] font-semibold text-white">{account.name}</span>
                  {#if account.handle}<span class="block truncate text-[11px] text-zinc-500">{account.handle}</span>{/if}
                </span>
                {#if selected}<i class="ph ph-check text-base text-[var(--color-accent2)]" aria-hidden="true"></i>{/if}
              </button>
            {/each}
          </div>
          <div class="mt-6 flex justify-end">
            <button class="cherry-settings-button !h-10 !px-5" data-tone="accent" data-onboarding-next disabled={choosing !== null} onclick={next}>
              {#if choosing !== null}<Spinner size={16} />{/if}Next<i class="ph ph-arrow-right text-base" aria-hidden="true"></i>
            </button>
          </div>
          {#if error}
            <p class="mt-3 flex items-start gap-2 text-[11px] text-rose-300" role="alert"><i class="ph-fill ph-warning-circle mt-0.5 shrink-0"></i>{error}</p>
          {/if}
        {:else}
          <div data-onboarding-done>
            <h2 class="mt-4 text-lg font-bold text-white">Done.</h2>
            <p class="mt-2 text-[13px] leading-relaxed text-zinc-400">Welcome to Cherry :3</p>
          </div>
        {/if}
      </div>
    {/key}
    </div>
  </div>

  <span class="absolute bottom-5 left-6 text-[11px] tabular-nums text-zinc-500" data-gate-version>{versionLine}</span>
  <img src={inaneMark} alt="inane.tools" width="192" height="177" class="absolute bottom-5 right-6 h-7 w-auto opacity-80" />
</div>

{#if migrationOpen}
  <MigrationDialog {accepted} onClose={() => (migrationOpen = false)} onLocked={(locked) => (migrationLocked = locked)} />
{/if}

<style>
  .gate-card {
    animation: gate-card-in 520ms cubic-bezier(0.16, 1, 0.3, 1) both;
    transition: opacity 350ms ease, transform 350ms cubic-bezier(0.4, 0, 0.2, 1), filter 350ms ease;
  }
  /* Leaving after "Done.": the card lifts away and the gate fades (App). */
  .gate-card.leaving {
    opacity: 0;
    transform: translateY(-8px) scale(0.96);
    filter: blur(4px);
  }
  .sign-in-arc {
    animation: sign-in-spin 1.1s cubic-bezier(0.5, 0.15, 0.5, 0.85) infinite;
  }
  @keyframes gate-card-in {
    from { opacity: 0; transform: translateY(14px) scale(0.98); }
  }
  .step-frame {
    display: grid;
    transition: height 340ms cubic-bezier(0.22, 1, 0.36, 1);
    /* Clip the panes sliding past, but not the buttons' focus rings. */
    overflow: clip;
    overflow-clip-margin: 8px;
  }
  .step-pane {
    grid-area: 1 / 1;
    min-width: 0;
    /* Its own height, not the frame's (which is what is being measured). */
    align-self: start;
  }
  @keyframes sign-in-spin {
    to { transform: rotate(360deg); }
  }
  @media (prefers-reduced-motion: reduce) {
    .gate-card { animation: none; transition: opacity 200ms ease; }
    .step-frame { transition: none; }
    .gate-card.leaving { transform: none; filter: none; }
    /* Still show it is working, without spinning. */
    .sign-in-arc { animation: sign-in-pulse 1.6s ease-in-out infinite; }
    @keyframes sign-in-pulse { 50% { opacity: 0.45; } }
  }
</style>
