import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTrayMenu, trayMenuKey, trayMenuTemplate } from './tray-menu.mjs';

const base = { playing: true, hasTrack: true, shuffle: false, repeat: 'all', title: 'Song', artist: 'Artist', pinned: [{ browseId: 'VLPIN', title: 'Rock & Roll', thumbnail: 'a.png' }] };
const handlers = { action: id => id, show: 'show', quit: 'quit' };

test('track metadata does not change the menu key', () => {
  assert.equal(trayMenuKey(base), trayMenuKey({ ...base, title: 'Other', artist: 'Someone', pinned: [{ ...base.pinned[0], thumbnail: 'b.png' }] }));
});

test('menu inputs change the menu key', () => {
  for (const change of [{ playing: false }, { hasTrack: false }, { shuffle: true }, { repeat: 'one' }, { pinned: [] }, { pinned: [{ browseId: 'VLPIN', title: 'Renamed' }] }]) {
    assert.notEqual(trayMenuKey(base), trayMenuKey({ ...base, ...change }), JSON.stringify(change));
  }
});

test('only the first 30 pinned playlists count', () => {
  const pinned = Array.from({ length: 31 }, (_, i) => ({ browseId: 'VL' + i, title: 'P' + i }));
  assert.equal(trayMenuKey({ ...base, pinned }), trayMenuKey({ ...base, pinned: [...pinned.slice(0, 30), { browseId: 'VLX', title: 'X' }] }));
});

test('template keeps the existing menu shape', () => {
  const menu = trayMenuTemplate(base, handlers);
  assert.deepEqual(menu.map(item => item.label ?? item.type), ['Pause', 'Previous', 'Next', 'Shuffle', 'Repeat', 'separator', 'Rock && Roll', 'separator', 'Show Cherry', 'Quit']);
  assert.deepEqual(menu[4].submenu.map(item => [item.label, item.checked]), [['off', false], ['all', true], ['one', false]]);
  assert.equal(menu[6].click, 'playlist:VLPIN');
  const empty = trayMenuTemplate({}, handlers);
  assert.equal(empty[0].label, 'Play');
  assert.equal(empty[0].enabled, false);
  assert.ok(!empty.some(item => item.click === 'playlist:VLPIN'));
});

test('update applies the menu only when it would differ', () => {
  const applied = [];
  const update = createTrayMenu({ ...handlers, apply: template => applied.push(template) });
  assert.equal(update(base), true);
  assert.equal(update({ ...base, title: 'Next song', artist: 'Another' }), false);
  assert.equal(update({ ...base, playing: false }), true);
  assert.equal(applied.length, 2);
  assert.equal(applied[1][0].label, 'Play');
});
