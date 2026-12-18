import test from 'node:test';
import assert from 'node:assert/strict';
import { pushRecent, RECENT_LIMIT } from './recent.js';

const rec = (id) => ({ id, title: `Record ${id}`, artist: 'A', tracks: [{ n: 1 }] });

test('the newest opened record comes first', () => {
  const list = pushRecent(pushRecent([], rec(1)), rec(2));
  assert.deepEqual(list.map((r) => r.id), [2, 1]);
});

test('reopening a record moves it to the front without duplicating it', () => {
  const list = pushRecent([rec(3), rec(2), rec(1)], rec(1));
  assert.deepEqual(list.map((r) => r.id), [1, 3, 2]);
});

test('the shelf never holds more than the limit', () => {
  let list = [];
  for (let i = 1; i <= RECENT_LIMIT + 5; i += 1) list = pushRecent(list, rec(i));
  assert.equal(list.length, RECENT_LIMIT);
  assert.equal(list[0].id, RECENT_LIMIT + 5);
});

test('only plain details are kept and records without an id are ignored', () => {
  assert.equal('tracks' in pushRecent([], rec(1))[0], false);
  assert.deepEqual(pushRecent([rec(1)], { title: 'No id' }).map((r) => r.id), [1]);
});
