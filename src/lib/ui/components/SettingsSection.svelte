<script lang="ts">
  /**
   * Settings section card: a consistent shell (title, optional description,
   * optional trailing action) so every section lines up instead of each one
   * re-inventing its own paddings and borders.
   */
  export let title = '';
  export let description = '';
  /** `accent` highlights the app/about card; `tint` (the disclaimer) is an
   *  opaque card tinted with the accent, so nothing behind it shows through. */
  export let tone: 'default' | 'accent' | 'tint' = 'default';
  /** Smaller title, used by the account section's username. */
  export let compact = false;
  /** Only reveal the description while hovering the header. */
  export let hoverDescription = false;
  /** Turn the header into a toggle that shows/hides the body. */
  export let collapsible = false;
  /** Whether a collapsible section is open (defaults to collapsed); bindable
   *  so Settings can open a section it jumps to. */
  export let open = false;
  /** Anchor for the section chips at the top of Settings. */
  export let id: string | undefined = undefined;
  /** Makes the header a toggle for something inside the body while the body
   *  itself stays visible (Account uses it for the brand account list). */
  export let onToggle: (() => void) | undefined = undefined;
  /** Whether what `onToggle` controls is shown. */
  export let expanded = false;

  $: toggles = collapsible || !!onToggle;

  /** Buttons in the header (the action slot) do their own thing; their clicks
   *  and Enter/Space keys bubble here and must not also toggle the section. */
  function fromControl(event: Event): boolean {
    const target = event.target as Element | null;
    return target !== event.currentTarget && !!target?.closest('button, a, input, select, textarea');
  }

  function toggle(event: Event): void {
    if (!toggles || fromControl(event)) return;
    if (collapsible) open = !open;
    else onToggle?.();
  }

  function onHeaderKey(event: KeyboardEvent): void {
    if (!toggles || fromControl(event)) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      toggle(event);
    }
  }

  $: shell =
    tone === 'accent'
      ? 'bg-gradient-to-br from-[var(--color-accent)]/10 to-transparent'
      : tone === 'tint'
        ? 'bg-[color-mix(in_srgb,var(--color-accent)_14%,var(--color-card))]'
        : 'bg-[var(--color-card)]';

  $: titleClass = tone === 'tint' ? 'text-[var(--color-accent2)]' : 'text-white';
  $: titleSize = compact
    ? 'text-[13px] font-semibold'
    : 'text-[18px] font-extrabold tracking-tight sm:text-[20px]';
</script>

<section {id} data-settings-section={id ? '' : undefined} class="cherry-card rounded-xl p-5 {shell}">
  <!-- svelte-ignore a11y_no_noninteractive_tabindex : role is `button` whenever the tabindex is set -->
  <div
    class="group flex items-center gap-3 {toggles ? 'cursor-pointer select-none' : ''}"
    role={toggles ? 'button' : undefined}
    tabindex={toggles ? 0 : undefined}
    aria-expanded={collapsible ? open : onToggle ? expanded : undefined}
    onclick={toggle}
    onkeydown={onHeaderKey}
  >
    <slot name="leading" />
    <div class="min-w-0 flex-1">
      <h2 class="{titleSize} leading-tight {titleClass}">{title}{#if onToggle && !collapsible}<i
          class="{expanded ? 'ph ph-caret-up' : 'ph ph-caret-down'} ml-1.5 align-middle text-sm text-zinc-500"
          aria-hidden="true"
        ></i>{/if}</h2>
      {#if description}
        <p
          class="mt-0.5 text-[11px] leading-relaxed text-zinc-500 {hoverDescription
            ? 'opacity-0 transition-opacity duration-150 group-hover:opacity-100'
            : ''}">{description}</p>
      {/if}
    </div>
    <slot name="action" />
    {#if collapsible}
      <i
        class="{open ? 'ph ph-caret-up' : 'ph ph-caret-down'} shrink-0 text-xl text-zinc-500"
        aria-hidden="true"
      ></i>
    {/if}
  </div>
  {#if collapsible}
    <!-- Height slide via `grid-template-rows` (0fr → 1fr): animates the open/
         close without setting an explicit pixel height, which kept the overlay's
         scroll geometry sane. -->
    <div
      class="grid transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none {open
        ? 'grid-rows-[1fr]'
        : 'grid-rows-[0fr]'}"
      inert={!open}
    >
      <div class="min-h-0 overflow-hidden">
        <div class="mt-4"><slot /></div>
      </div>
    </div>
  {:else}
    <div class="mt-4"><slot /></div>
  {/if}
</section>
