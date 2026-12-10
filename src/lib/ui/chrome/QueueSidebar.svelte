<script lang="ts">
  import { get } from 'svelte/store';
  import { onDestroy } from 'svelte';
  import QueueHeader from './QueueHeader.svelte';
  import QueueList from './QueueList.svelte';
  import LyricsView from '$lib/ui/components/LyricsView.svelte';
  import QueueSongInfo from './QueueSongInfo.svelte';
  import { overlayScrollbar } from '$lib/ui/actions/overlayScrollbar';
  import { queuePanelTab, queueResizeWidth, queueSidebarWidth, queueWidthLimit, clampQueueWidth } from '$lib/app/services/queueSidebar';
  import { layoutWidth } from '$lib/app/services/layout';
  import { settingsStore, updateSettings } from '$lib/app/services/settings';

  // Dragging the page-side edge resizes the queue like the sidebar's handle:
  // the width is live in queueResizeWidth (App insets follow it) and saved on
  // release. Held so a drag in progress is torn down if the rail unmounts.
  let resizeCleanup: (() => void) | null = null;
  onDestroy(() => resizeCleanup?.());

  // In video mode the Lyrics tab shows only lyrics timed to the video (lyrics.ts).
  $: tab = $queuePanelTab;

  function startResize(event: MouseEvent): void {
    if (event.button !== 0) return;
    event.preventDefault();
    const startX = event.clientX;
    const startWidth = get(queueSidebarWidth);
    const limit = queueWidthLimit(get(layoutWidth), get(settingsStore));
    queueResizeWidth.set(startWidth);
    // The queue sits on the right, so dragging left widens it.
    const onMove = (e: MouseEvent) => queueResizeWidth.set(Math.min(limit, clampQueueWidth(startWidth + startX - e.clientX)));
    const cleanup = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      queueResizeWidth.set(null);
      resizeCleanup = null;
    };
    const onUp = () => {
      const queueWidth = get(queueResizeWidth) ?? startWidth;
      // Save first so the derived width does not jump back for a frame.
      settingsStore.update(settings => ({ ...settings, queueWidth }));
      cleanup();
      void updateSettings({ queueWidth });
    };
    resizeCleanup = cleanup;
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }
</script>

<!-- Right edge of the content column, left of a right-side sidebar. Flush
     like the inline sidebar (app.css): square, against the window edge or the
     sidebar, from under the title bar (or the window top, when no window
     controls are on the right) down to the full-width player bar. -->
<aside aria-label="Playback queue" class="cherry-queue-rail cherry-queue-rail-full pointer-events-none absolute inset-y-0 z-10 flex min-h-0 flex-col" style:right="var(--cherry-inset-right, 0px)" style:width={`${$queueSidebarWidth}px`}>
  <!-- svelte-ignore a11y_no_static_element_interactions a11y_no_noninteractive_element_interactions -->
  <div
    class="pointer-events-auto absolute inset-y-0 -left-1 z-10 w-2 cursor-col-resize transition-colors hover:bg-[var(--color-accent)]/50"
    role="separator"
    aria-orientation="vertical"
    aria-label="Resize queue"
    data-queue-resize
    onmousedown={startResize}
  ></div>
  <div class="cherry-sidebar pointer-events-auto flex min-h-0 flex-1 flex-col overflow-hidden">
  <QueueHeader {tab} onTab={(tab) => queuePanelTab.set(tab)} />
  {#if tab === 'song'}
    <div class="flex min-h-0 flex-1 flex-col" role="tabpanel" aria-label="Song">
      <QueueSongInfo />
    </div>
  {:else if tab === 'lyrics'}
    <!-- The big player's lyrics view (same highlight and scroll), smaller. -->
    <div class="flex min-h-0 flex-1 flex-col" role="tabpanel" aria-label="Lyrics" data-queue-lyrics>
      <LyricsView expanded transparent compact />
    </div>
  {:else}
    <div use:overlayScrollbar class="cherry-overlay-scroll min-h-0 flex-1 px-2 pb-2">
      <QueueList />
    </div>
  {/if}
  </div>
</aside>
