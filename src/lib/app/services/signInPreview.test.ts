import { expect, it, vi } from 'vitest';
import { get } from 'svelte/store';

vi.mock('./auth', async () => ({ authStore: (await import('svelte/store')).writable(null) }));
vi.mock('./navigation', () => ({ go: vi.fn() }));

import { authStore } from './auth';
import { go } from './navigation';
import { shownAuth, signInPreview, startSignInPreview, stopSignInPreview } from './signInPreview';

it('hides the session from the UI while previewing sign-in, without touching it', () => {
  const session = { accountLabel: 'me' } as never;
  authStore.set(session);
  expect(get(shownAuth)).toBe(session);

  startSignInPreview();
  expect(go).toHaveBeenCalledWith('home');
  expect(get(signInPreview)).toBe(true);
  expect(get(shownAuth)).toBeNull();
  expect(get(authStore)).toBe(session);

  stopSignInPreview();
  expect(get(shownAuth)).toBe(session);
});
