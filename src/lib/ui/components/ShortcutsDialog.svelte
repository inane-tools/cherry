<script lang="ts">
  import { fly, fade } from '$lib/ui/transitions';
  import DialogHeader from './DialogHeader.svelte';
  import { overlayScrollbar } from '$lib/ui/actions/overlayScrollbar';
  import { SHORTCUT_HELP } from '$lib/app/services/shortcuts';

  /** Opened from the account menu (it used to be a Settings section). */
  export let onclose: () => void;

  // Shortcuts use ⌘ instead of Ctrl on macOS (`metaKey` is accepted too).
  const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.userAgent);

  function onKey(event: KeyboardEvent): void {
    if (event.key === 'Escape') onclose();
  }
</script>

<svelte:window onkeydown={onKey} />

<!-- svelte-ignore a11y_no_static_element_interactions a11y_click_events_have_key_events -->
<div
  class="fixed inset-0 z-[70] flex items-center justify-center bg-scrim/60 p-4 backdrop-blur-[3px]"
  role="presentation"
  onclick={onclose}
  in:fade={{ duration: 150 }}
  out:fade={{ duration: 120 }}
>
  <!-- svelte-ignore a11y_no_static_element_interactions a11y_click_events_have_key_events -->
  <div
    class="flex max-h-[82vh] w-full max-w-md flex-col overflow-hidden rounded-2xl cherry-glass shadow-[0_30px_80px_rgba(0,0,0,0.72)]"
    role="dialog"
    aria-modal="true"
    aria-label="Keyboard shortcuts"
    tabindex="-1"
    onclick={(e) => e.stopPropagation()}
    in:fly={{ y: -10, duration: 220 }}
    out:fade={{ duration: 140 }}
  >
    <DialogHeader title="Keyboard shortcuts" description="Work anywhere in the window, except while typing." onClose={onclose} />
    <div use:overlayScrollbar class="cherry-overlay-scroll min-h-0 flex-1 px-6 pb-6">
      <dl class="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 text-[12px]">
        {#each SHORTCUT_HELP as shortcut (shortcut.action)}
          <dt class="text-zinc-300">{shortcut.label}</dt>
          <dd class="text-right">
            <kbd class="rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10px] text-zinc-300"
              >{isMac ? shortcut.display.replace('Ctrl', '⌘') : shortcut.display}</kbd
            >
          </dd>
        {/each}
      </dl>
    </div>
  </div>
</div>
