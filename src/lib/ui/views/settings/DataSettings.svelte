<script lang="ts">
  import SettingsSection from '$lib/ui/components/SettingsSection.svelte';
  import { signOut } from '$lib/app/services/auth';
  import { clearAllData, clearCache, formatCacheSize } from '$lib/app/services/maintenance';
  import { isDesktop } from '$lib/app/services/platform';

  /** "Clear everything" also signs out; Settings clears the account message. */
  export let onCleared: () => void = () => {};

  // ── Clear data and cache ────────────────────────────────────────
  let cacheLabel = 'calculating…';
  let clearing = false;
  let clearingCache = false;
  let clearNotice = '';

  export async function refreshCacheLabel() {
    cacheLabel = await formatCacheSize();
  }
  refreshCacheLabel();

  async function clearData() {
    if (clearing || clearingCache) return;
    clearing = true;
    clearNotice = '';
    try {
      const { removed, locked } = await clearAllData();
      // The session is cleared by the same action, so reflect that in the UI.
      await signOut();
      onCleared();
      const parts: string[] = [];
      if (removed.length > 0) parts.push(`removed ${removed.join(', ')}`);
      if (locked.length > 0) parts.push(`${locked.join(', ')} could not be cleared; restart Cherry and try again`);
      // Nothing on disk and nothing locked means there was nothing to do — a
      // second press must be a quiet no-op, not an error or a pointless restart.
      if (parts.length === 0) {
        clearNotice = 'Nothing left to clear.';
        return;
      }
      clearNotice = `Cleared — ${parts.join('; ')}. Restarting…`;
      // Restart so the wipe is actually observable: while the app is running it
      // re-persists settings (channel context, volume…) on the next write, which
      // would make a cleared settings file reappear. A relaunch starts clean.
      // Its failure must never look like the *clear* failed, so it is caught
      // separately.
      if (isDesktop()) {
        try {
          const { relaunch } = await import('$lib/desktop/process');
          await relaunch();
        } catch {
          clearNotice = `Cleared — ${parts.join('; ')}. Restart Cherry to finish.`;
        }
        return;
      }
      await refreshCacheLabel();
    } catch (e) {
      clearNotice = e instanceof Error ? e.message : String(e);
    } finally {
      clearing = false;
    }
  }

  async function clearCacheOnly() {
    if (clearing || clearingCache) return;
    clearingCache = true;
    clearNotice = '';
    try {
      const { locked } = await clearCache();
      clearNotice = locked.length ? `Some caches could not be cleared: ${locked.join(', ')}. Restart Cherry and try again.` : 'Cache cleared.';
      await refreshCacheLabel();
    } catch (e) {
      clearNotice = e instanceof Error ? e.message : String(e);
    } finally {
      clearingCache = false;
    }
  }
</script>

<SettingsSection
  id="settings-data"
  title="Data &amp; Cache"
  description="Everything Cherry keeps on this device."
>
  <div class="flex items-center justify-between gap-4 text-[12px]">
    <span class="text-zinc-300">Local data: settings, sign-in, playlists and browser caches</span>
    <span class="shrink-0 text-[11px] tabular-nums text-zinc-500">{cacheLabel}</span>
  </div>
  <div class="mt-3 flex flex-wrap items-center gap-2">
    <button
      class="flex items-center gap-2 rounded-lg bg-white/[0.06] h-8 px-3 text-[11px] font-semibold text-zinc-300 transition-colors hover:bg-white/[0.1] hover:text-white disabled:opacity-40"
      disabled={clearing || clearingCache}
      onclick={clearCacheOnly}
    >
      <i class="ph ph-arrow-counter-clockwise"></i>
      {clearingCache ? 'Clearing…' : 'Clear cache'}
    </button>
    <button
      class="flex items-center gap-2 rounded-lg bg-rose-500/10 h-8 px-3 text-[11px] font-semibold text-rose-300 transition-colors hover:bg-rose-500/20 disabled:opacity-40"
      disabled={clearing || clearingCache}
      onclick={clearData}
    >
      <i class="ph ph-trash"></i>
      {clearing ? 'Clearing…' : 'Clear everything'}
    </button>
  </div>
  {#if clearNotice}<p class="mt-2 text-[11px] text-emerald-300">{clearNotice}</p>{/if}
</SettingsSection>
