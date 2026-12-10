<script lang="ts" module>
  export interface AppMenuAction {
    label: string;
    icon: string;
    avatar?: string;
    /** A local picture (e.g. the app icon) drawn in place of the icon. */
    image?: string;
    /** Draws a divider above this item. */
    separated?: boolean;
    /** Drawn on the update yellow (an available update), so it stands out. */
    highlight?: boolean;
    disabled?: boolean;
    /** Marked with a check (the current choice in a submenu). */
    checked?: boolean;
    /** Opens these choices in place of the menu, with a row back to it. */
    submenu?: AppMenuAction[];
    action?: () => void | Promise<void>;
  }
</script>

<script lang="ts">
  import { tick } from 'svelte';
  import { fly, menuReveal } from '$lib/ui/transitions';
  import { artwork } from '$lib/ui/actions/artwork';
  import logoUrl from '$lib/assets/logo.png';
  import { overlayScrollbar, scrollbarOwner } from '$lib/ui/actions/overlayScrollbar';

  export let anchor: HTMLElement;
  export let items: AppMenuAction[] = [];
  export let label = 'Menu';
  export let footer = '';
  export let branded = false;
  export let align: 'left' | 'right' = 'right';
  export let onclose: () => void;
  let menu: HTMLDivElement;
  /** The item whose submenu is showing (by label), or null for the menu. */
  let openSubmenu: string | null = null;
  $: parent = openSubmenu === null ? null : items.find(item => item.label === openSubmenu && item.submenu) ?? null;
  $: shown = parent?.submenu ?? items;
  // A submenu of choices (one checked) is a radio group; one of actions is not.
  $: radio = !!parent?.submenu?.some(item => item.checked !== undefined);

  function focusFirst(): void {
    queueMicrotask(() => menu?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus({ preventScroll: true }));
  }
  /** 1 going into a submenu, -1 coming back: the rows slide in from that side. */
  let direction = 1;
  let heightEnd: (() => void) | null = null;
  /**
   * Swap the rows (into a submenu or back) and ease the menu's height from
   * the old size to the new one, so it grows or shrinks to fit instead of
   * jumping. The position follows each frame (its ResizeObserver), so a
   * menu opened upwards keeps its bottom edge on the anchor.
   */
  async function swapRows(change: () => void): Promise<void> {
    const node = menu;
    if (!node) { change(); return; }
    heightEnd?.();
    const from = node.offsetHeight;
    change();
    await tick();
    // Choosing an action closes the menu: nothing left to resize.
    if (!node.isConnected) return;
    const to = node.offsetHeight;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (!from || !to || from === to || reduce) return;
    node.style.overflow = 'hidden';
    node.style.height = `${from}px`;
    void node.offsetHeight; // start from the old height
    node.style.transition = 'height 180ms cubic-bezier(0.2, 0.8, 0.2, 1)';
    node.style.height = `${to}px`;
    const done = () => {
      clearTimeout(timer);
      node.removeEventListener('transitionend', onEnd);
      node.style.removeProperty('height');
      node.style.removeProperty('transition');
      node.style.removeProperty('overflow');
      heightEnd = null;
    };
    const onEnd = (event: TransitionEvent) => { if (event.target === node && event.propertyName === 'height') done(); };
    const timer = setTimeout(done, 260);
    node.addEventListener('transitionend', onEnd);
    heightEnd = done;
  }
  function choose(item: AppMenuAction): void {
    if (item.submenu) { direction = 1; void swapRows(() => { openSubmenu = item.label; }); focusFirst(); return; }
    close(true);
    void item.action?.();
  }
  function back(): void {
    direction = -1;
    void swapRows(() => { openSubmenu = null; });
    focusFirst();
  }

  function close(restore = false) {
    if (restore && anchor.isConnected) anchor.focus({ preventScroll: true });
    onclose();
  }

  function floating(node: HTMLDivElement) {
    (document.fullscreenElement ?? document.body).appendChild(node);
    function position() {
      if (!anchor.isConnected) { close(); return; }
      const bounds = anchor.getBoundingClientRect();
      const width = document.documentElement.clientWidth || window.innerWidth;
      const height = document.documentElement.clientHeight || window.innerHeight;
      const above = bounds.top - 14;
      const below = height - bounds.bottom - 14;
      const upwards = node.scrollHeight > below && above > below;
      node.style.setProperty('--menu-origin', `${align === 'right' ? '100%' : '0%'} ${upwards ? '100%' : '0%'}`);
      node.style.setProperty('--menu-direction', upwards ? '-1' : '1');
      node.style.maxHeight = `${Math.max(0, upwards ? above : below)}px`;
      const rect = node.getBoundingClientRect();
      node.style.left = `${Math.max(8, Math.min(align === 'right' ? bounds.right - rect.width : bounds.left, width - rect.width - 8))}px`;
      node.style.top = `${upwards ? Math.max(8, bounds.top - rect.height - 6) : bounds.bottom + 6}px`;
    }
    function outside(event: PointerEvent) {
      const target = event.target as Node;
      if (!node.contains(target) && !anchor.contains(target) && scrollbarOwner(target) !== node) close();
    }
    // Scrolling the page moves the anchor: follow it rather than close, so
    // the menu stays open and attached (it still closes if the anchor goes).
    function scroll(event: Event) {
      if (!node.contains(event.target as Node)) position();
    }
    function other(event: Event) {
      if ((event as CustomEvent).detail !== node) close();
    }
    window.dispatchEvent(new CustomEvent('cherry:app-menu', { detail: node }));
    window.addEventListener('cherry:app-menu', other);
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('scroll', scroll, true);
    window.addEventListener('resize', position);
    const observer = new ResizeObserver(position);
    observer.observe(node); observer.observe(anchor);
    position();
    queueMicrotask(() => {
      if (node.isConnected) node.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus({ preventScroll: true });
    });
    return { destroy() {
      observer.disconnect();
      window.removeEventListener('cherry:app-menu', other);
      window.removeEventListener('resize', position);
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('scroll', scroll, true);
      node.remove();
    } };
  }

  function key(event: KeyboardEvent) {
    if (parent && (event.key === 'Escape' || event.key === 'ArrowLeft')) { event.preventDefault(); event.stopPropagation(); back(); return; }
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(true); }
    if (event.key === 'Tab') { close(true); return; }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault(); event.stopPropagation();
    const buttons = [...menu.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];
    const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const index = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1
      : (current + (event.key === 'ArrowUp' ? -1 : 1) + buttons.length) % buttons.length;
    buttons[index]?.focus();
  }
</script>

<div bind:this={menu} use:floating use:overlayScrollbar role="menu" aria-label={label}
  onkeydown={key} tabindex="-1" data-app-menu
  class="cherry-overlay-scroll fixed z-[90] w-60 max-w-[calc(100vw-1rem)] rounded-2xl cherry-glass p-1.5 text-zinc-200 shadow-[0_12px_36px_rgba(0,0,0,0.3)] outline-none"
  style="-webkit-app-region: no-drag"
  in:menuReveal out:menuReveal={{ duration: 100, distance: 2, scale: 0.99 }}>
  <!-- Every row shares one layout: a 20px icon slot, the label, and a 20px
       trailing slot for a caret or check (kept empty in a list of choices,
       so a check never moves the label). The rows slide in from the side
       they are entered from while the menu eases to their height. -->
  {#key openSubmenu}
    <div class="flex flex-col" in:fly={{ x: 10 * direction, duration: 160 }} data-app-menu-rows>
      {#if parent}
        <!-- Submenu: a row back to the menu, then the choices. -->
        <button role="menuitem" data-app-submenu-back
          class="menu-row font-semibold text-zinc-400 hover:bg-white/5 hover:text-white focus-visible:bg-white/10"
          onclick={back}>
          <span class="menu-slot text-lg" aria-hidden="true"><i class="ph ph-caret-left"></i></span>
          <span class="min-w-0 flex-1 -translate-y-px truncate leading-5">{parent.label}</span>
        </button>
        <div class="menu-separator" role="separator"></div>
      {/if}
      {#each shown as item}
        {#if item.separated}<div class="menu-separator" role="separator"></div>{/if}
        <button role={radio ? 'menuitemradio' : 'menuitem'} disabled={item.disabled}
          aria-checked={radio ? !!item.checked : undefined}
          aria-haspopup={item.submenu ? 'menu' : undefined}
          data-highlight={item.highlight ? '' : undefined}
          class="menu-row disabled:cursor-default disabled:text-zinc-600 {item.highlight
            ? 'bg-amber-400/15 font-semibold text-amber-200 hover:bg-amber-400/25 focus-visible:bg-amber-400/25'
            : 'hover:bg-white/5 hover:text-white focus-visible:bg-white/10'}"
          onclick={() => choose(item)}
          onkeydown={(event) => { if (item.submenu && event.key === 'ArrowRight') { event.preventDefault(); choose(item); } }}>
          <span class="menu-slot relative text-xl" aria-hidden="true">
            {#if item.image}<img src={item.image} alt="" draggable="false" class="h-5 w-5" />{:else}<i class={item.icon}></i>{/if}
            {#if item.avatar}<img use:artwork={{ urls: [item.avatar] }} alt="" draggable="false" class="absolute inset-0 h-5 w-5 rounded-full bg-[var(--color-avatar)] object-cover" />{/if}
          </span>
          <span class="min-w-0 flex-1 -translate-y-px truncate leading-5">{item.label}</span>
          {#if item.submenu}
            <span class="menu-slot text-lg text-zinc-500" aria-hidden="true"><i class="ph ph-caret-right"></i></span>
          {:else if radio}
            <span class="menu-slot text-lg text-[var(--color-accent2)]" aria-hidden="true">{#if item.checked}<i class="ph ph-check"></i>{/if}</span>
          {/if}
        </button>
      {/each}
    </div>
  {/key}
  {#if footer}
    <div class="mx-2.5 mt-1 flex items-center gap-2 border-t border-white/10 pb-1 pt-2 text-[11px] text-zinc-500">
      {#if branded}<img src={logoUrl} alt="Cherry" draggable="false" class="h-5 w-5 shrink-0" />{/if}
      <span class="min-w-0 flex-1 truncate text-right">{footer}</span>
    </div>
  {/if}
</div>

<style>
  .menu-row {
    display: flex; width: 100%; min-height: 40px; align-items: center; gap: 12px;
    border-radius: 12px; padding: 8px 10px; text-align: left; font-size: 13px;
    transition: color 150ms, background-color 150ms;
  }
  .menu-row:focus-visible { outline: none; }
  .menu-slot { display: flex; height: 20px; width: 20px; flex-shrink: 0; align-items: center; justify-content: center; line-height: 1; }
  .menu-separator { margin: 4px 10px; border-top: 1px solid color-mix(in srgb, var(--color-white) 10%, transparent); }
</style>
