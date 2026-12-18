import test from 'node:test';
import assert from 'node:assert/strict';
import { activityArtists, daysUntil, groupUpcoming, justReleased, mapCollection, mergeReleases, releaseType } from './releases.js';
import { markRead, releaseNotifications, unreadCount, emptyNotifyState } from './notifications.js';
import { searchCommunity } from './communitySearch.js';
import { buildFeed, emptySocial, listCollections, listMembers, listPaths, setBlocked } from './community.js';

const NOW = new Date(2026, 11, 17, 15, 0).getTime();
const on = (offset) => {
  const d = new Date(2026, 11, 17 + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const rec = (id, offset, extra = {}) => ({ id: `apple-album-${id}`, title: `Record ${id}`, artist: 'Artist', releaseDate: on(offset), ...extra });

test('releases fall into the calendar groups by days from today', () => {
  const groups = groupUpcoming([rec(1, 0), rec(2, 3), rec(3, 6), rec(4, 7), rec(5, 13), rec(6, 20), rec(7, 45), rec(8, -2)], NOW);
  assert.deepEqual(groups.today.map((r) => r.id), ['apple-album-1']);
  assert.deepEqual(groups.week.map((r) => r.id), ['apple-album-2', 'apple-album-3']);
  assert.deepEqual(groups.nextWeek.map((r) => r.id), ['apple-album-4', 'apple-album-5']);
  assert.deepEqual(groups.month.map((r) => r.id), ['apple-album-6']);
  assert.deepEqual(groups.later.map((r) => r.id), ['apple-album-7']);
});

test('a record without a date from Apple is never listed', () => {
  const undated = [{ id: 'x', title: 'Rumoured', artist: 'A', releaseDate: '' }, { id: 'y', title: 'TBA', artist: 'A' }];
  assert.equal(Object.values(groupUpcoming(undated, NOW)).flat().length, 0);
  assert.equal(justReleased(undated, NOW).length, 0);
  assert.equal(mergeReleases(undated, undated, NOW).length, 0);
  assert.equal(mapCollection({ collectionId: 1, collectionName: 'No date', artistName: 'A' }), null);
});

test('just released covers the last two weeks and not today or older', () => {
  const out = justReleased([rec(1, 0), rec(2, -1), rec(3, -14), rec(4, -15), rec(5, 2)], NOW);
  assert.deepEqual(out.map((r) => r.id), ['apple-album-2', 'apple-album-3']);
});

test('the release type is the one Apple puts in the title', () => {
  assert.deepEqual(releaseType('Patient Zero - Single'), { type: 'Single', title: 'Patient Zero' });
  assert.deepEqual(releaseType('Night Shift - EP'), { type: 'EP', title: 'Night Shift' });
  assert.deepEqual(releaseType('Blonde'), { type: 'Album', title: 'Blonde' });
});

test('an Apple time stamp is read as its calendar day', () => {
  assert.equal(daysUntil(`${on(2)}T07:00:00Z`, NOW), 2);
  assert.ok(Number.isNaN(daysUntil('soon', NOW)));
});

test('your artists come from your diary and saved shelf only, diary first', () => {
  const logs = { a: { album: { artist: 'SZA' } }, b: { album: { artist: 'sza' } }, c: { album: { artist: 'Frank Ocean', artistId: 9 } } };
  const saved = { d: { artist: 'Lorde' }, e: { artist: 'Various Artists' } };
  assert.deepEqual(activityArtists({ logs, saved }).map((a) => a.name), ['SZA', 'Frank Ocean', 'Lorde']);
  assert.deepEqual(activityArtists({}), []);
});

test('one record listed twice is merged and keeps the “your artists” mark', () => {
  const merged = mergeReleases([rec(1, 4, { title: 'Same' })], [rec(2, 4, { title: 'Same' }), rec(3, -30)], NOW);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].fromYourArtists, true);
});

test('updates are raised only for your own artists, and reading clears the count', () => {
  const items = mergeReleases([rec(1, 2, { title: 'Chart only' })], [rec(2, 0, { title: 'Yours' }), rec(3, 9, { title: 'Yours later' })], NOW);
  const list = releaseNotifications(items, NOW);
  assert.equal(list.length, 2);
  assert.ok(list.every((n) => n.album.fromYourArtists));
  assert.match(list[0].text, /released Yours today/);
  let state = emptyNotifyState();
  assert.equal(unreadCount(list, state), 2);
  state = markRead(state, [list[0].id]);
  assert.equal(unreadCount(list, state), 1);
  state = markRead(state, list.map((n) => n.id));
  assert.equal(unreadCount(list, state), 0);
});

test('a dated record is announced again on the day it comes out', () => {
  const before = releaseNotifications(mergeReleases([], [rec(2, 3)], NOW), NOW);
  const after = releaseNotifications(mergeReleases([], [rec(2, 0)], NOW), NOW);
  assert.notEqual(before[0].id, after[0].id);
});

test('community search finds listeners, collections and posts', () => {
  const data = { members: listMembers(), collections: listCollections(), paths: listPaths(), posts: buildFeed() };
  assert.equal(searchCommunity('mara', data).people[0].username, 'mara.vinyl');
  assert.ok(searchCommunity('rainy', data).collections.some((c) => c.id === 'col-rain'));
  assert.ok(searchCommunity('lie down', data).posts.some((p) => p.id === 'p9'));
  assert.equal(searchCommunity('m', data).total, 0);
  assert.equal(searchCommunity('zzzzqqq', data).total, 0);
});

test('a blocked listener cannot be found through search', () => {
  const social = setBlocked(emptySocial(), 'kiko.fm');
  const data = { members: listMembers(), collections: listCollections(), paths: listPaths(), posts: buildFeed({ social }), blocked: social.blocked };
  const hit = searchCommunity('kiko', data);
  assert.equal(hit.people.length, 0);
  assert.equal(searchCommunity('lie down', data).posts.length, 0);
  assert.equal(searchCommunity('nothing out of place', data).collections.length, 0);
});
