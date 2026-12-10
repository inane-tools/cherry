import { get } from 'svelte/store';
import { expect, it } from 'vitest';
import { clearPageActions, pageActions, setPageActions } from './pageActions';

it('keeps the newest page actions when an older page is destroyed late', () => {
  const older = {}, newer = {};
  const play = () => {};
  setPageActions(older, { play });
  setPageActions(newer, { play, disabled: true });
  clearPageActions(older);
  expect(get(pageActions)).toEqual({ play, disabled: true });
  clearPageActions(newer);
  expect(get(pageActions)).toBeNull();
});
