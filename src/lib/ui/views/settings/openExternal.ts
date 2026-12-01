import { isDesktop } from '$lib/app/services/platform';

/** Opens a link in the system browser (a new tab in the web build). */
export async function openExternal(url: string): Promise<void> {
  if (!isDesktop()) {
    window.open(url, '_blank', 'noopener');
    return;
  }
  const { openUrl } = await import('$lib/desktop/opener');
  await openUrl(url);
}
