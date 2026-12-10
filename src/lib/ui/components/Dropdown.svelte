<script lang="ts">
  import { overlayScrollbar, scrollbarOwner } from '$lib/ui/actions/overlayScrollbar';
  import { fade, fly } from '$lib/ui/transitions';
  import { artwork } from '$lib/ui/actions/artwork';

  /** A flat, borderless select. Values are strings; callers parse as needed.
   *  An option may carry a picture (`images`: artwork URLs, best first) or an
   *  icon class, shown before its label in the menu and on the trigger. */
  type Option = { value: string; label: string; images?: string[]; icon?: string };
  export let value = '';
  export let options: Option[] = [];
  export let onchange: (value: string) => void = () => {};
  export let ariaLabel = '';
  /** Extra classes for the trigger (e.g. a max-width). */
  export let buttonClass = '';
  export let variant: 'default' | 'player' = 'default';
  /** The player variant at 32px, for the title bar. */
  export let compact = false;

  let open = false;
  let root: HTMLDivElement | undefined;
  let menu: HTMLDivElement | undefined;

  $: currentOption = options.find((option) => option.value === value);
  $: current = currentOption?.label ?? '';
  $: withPictures = options.some((option) => option.images?.length || option.icon);

  function pick(next: string): void {
    open = false;
    if (next !== value) onchange(next);
  }

  function onWindowClick(event: MouseEvent): void {
    if (!open) return;
    const target = event.target as Node;
    if (root && !root.contains(target) && !menu?.contains(target) && scrollbarOwner(target) !== menu) open = false;
  }

  // Render outside the section's animated clipping container and the overlay's
  // scroll viewport. Coordinates use CSS pixels, including renderer zoom.
  function floatingMenu(node: HTMLDivElement) {
    menu = node;
    (document.fullscreenElement ?? document.body).appendChild(node);

    function position(): void {
      if (!root) return;
      const anchor = root.getBoundingClientRect();
      const margin = 8;
      const gap = 4;
      const viewportWidth = document.documentElement.clientWidth;
      const viewportHeight = document.documentElement.clientHeight;
      node.style.maxWidth = `${Math.max(0, viewportWidth - margin * 2)}px`;
      node.style.minWidth = `${Math.min(anchor.width, viewportWidth - margin * 2)}px`;
      const below = Math.max(0, viewportHeight - anchor.bottom - gap - margin);
      const above = Math.max(0, anchor.top - gap - margin);
      const upwards = node.scrollHeight > below && above > below;
      node.style.maxHeight = `${upwards ? above : below}px`;
      const bounds = node.getBoundingClientRect();
      node.style.left = `${Math.max(margin, Math.min(anchor.right - bounds.width, viewportWidth - bounds.width - margin))}px`;
      node.style.top = `${upwards ? anchor.top - gap - bounds.height : anchor.bottom + gap}px`;
    }

    function onScroll(event: Event): void {
      // Keep scrolling inside a long menu usable; close when its anchor moves.
      if (!node.contains(event.target as Node)) open = false;
    }

    position();
    const observer = new ResizeObserver(position);
    observer.observe(node);
    if (root) observer.observe(root);
    window.addEventListener('resize', position);
    document.addEventListener('scroll', onScroll, true);
    // Capture also sees clicks inside Settings, whose dialog stops bubbling.
    document.addEventListener('click', onWindowClick, true);

    return {
      destroy() {
        observer.disconnect();
        window.removeEventListener('resize', position);
        document.removeEventListener('scroll', onScroll, true);
        document.removeEventListener('click', onWindowClick, true);
        menu = undefined;
        node.remove();
      },
    };
  }

  function onKey(event: KeyboardEvent): void {
    if (event.key === 'Escape') open = false;
  }
</script>

<svelte:window onkeydown={onKey} />

{#snippet picture(option: Option)}
  <!-- One 20px slot for artwork or an icon (empty without either), so the
       labels line up. -->
  {#if option.images?.length}
    <img use:artwork={{ urls: option.images }} alt="" draggable="false" class="h-5 w-5 shrink-0 rounded object-cover bg-[var(--color-art)]" data-option-image />
  {:else}
    <span class="flex h-5 w-5 shrink-0 items-center justify-center rounded {option.icon ? 'bg-white/[0.08]' : ''} text-[13px] text-zinc-300" aria-hidden="true">
      {#if option.icon}<i class="ph {option.icon} leading-none"></i>{/if}
    </span>
  {/if}
{/snippet}

<!-- min-w-0: in a flex row the wrapper may shrink below its label's width,
     so a long choice (a playlist title) truncates instead of pushing the
     trigger past the row and off a narrow window. -->
<div bind:this={root} class="relative inline-block min-w-0 max-w-full" data-dropdown>
  <button
    type="button"
    class="max-w-full outline-none {variant === 'player' ? `inline-flex items-center gap-1.5 text-[11px] text-zinc-200 transition-colors cherry-nav-button ${compact ? 'h-8' : 'h-9'} rounded-full pl-3 pr-2 text-xs` : 'cherry-settings-button !justify-between !pr-2.5'} {buttonClass}"
    aria-haspopup="listbox"
    aria-expanded={open}
    aria-label={ariaLabel}
    onclick={() => (open = !open)}
  >
    {#if currentOption && withPictures}{@render picture(currentOption)}{/if}
    <span class="min-w-0 flex-1 truncate text-left">{current}</span>
    <i
      class="ph ph-caret-down shrink-0 text-base {variant === 'player' ? 'text-current' : 'text-zinc-500'} transition-transform {open
        ? 'rotate-180'
        : ''}"
      aria-hidden="true"
    ></i>
  </button>

  {#if open}
    <div
      use:floatingMenu
      use:overlayScrollbar
      class="cherry-overlay-scroll fixed z-[60] rounded-xl cherry-glass p-1 shadow-[0_18px_50px_rgba(0,0,0,0.55)]"
      role="listbox"
      in:fly={{ y: -4, duration: 160 }}
      out:fade={{ duration: 110 }}
    >
      {#each options as option (option.value)}
        <button
          type="button"
          role="option"
          aria-selected={option.value === value}
          class="flex w-full items-center justify-between gap-3 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-left text-[11px] transition-colors {option.value ===
          value
            ? 'text-white'
            : 'text-zinc-300 hover:bg-white/5 hover:text-white'}"
          onclick={() => pick(option.value)}
        >
          {#if withPictures}{@render picture(option)}{/if}
          <span class="min-w-0 flex-1 truncate">{option.label}</span>
          {#if option.value === value}
            <i class="ph ph-check shrink-0 text-base text-[var(--color-accent2)]"></i>
          {/if}
        </button>
      {/each}
    </div>
  {/if}
</div>
