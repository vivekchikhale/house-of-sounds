import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ME,
  addComment,
  buildFeed,
  buildProfile,
  canPost,
  cleanText,
  emptySocial,
  normalizeSocial,
  pickMapNodes,
  ratingDistribution,
  setBlocked,
  setReaction,
  sonicNeighbours,
  tasteAxes,
  toggleFollow,
  toggleLike
} from './community.js';
import { ALBUMS_BY_ID } from '../data/albums.js';

test('a like is counted once and can be undone', () => {
  const before = buildFeed().find((post) => post.id === 'p1');
  const liked = toggleLike(emptySocial(), 'p1');
  const after = buildFeed({ social: liked }).find((post) => post.id === 'p1');
  assert.equal(after.liked, true);
  assert.equal(after.likeCount, before.likeCount + 1);
  const undone = buildFeed({ social: toggleLike(liked, 'p1') }).find((post) => post.id === 'p1');
  assert.equal(undone.likeCount, before.likeCount);
});

test('the following filter only shows followed listeners and your own logs', () => {
  const social = toggleFollow(emptySocial(), 'mara.vinyl');
  const logs = { 7: { album: ALBUMS_BY_ID[7], rating: 5, review: '', date: Date.now() } };
  const feed = buildFeed({ social, logs, filter: 'following' });
  assert.ok(feed.length > 1);
  assert.ok(feed.every((post) => post.user === 'mara.vinyl' || post.user === ME));
  assert.equal(buildFeed({ filter: 'following' }).length, 0);
});

test('you cannot follow yourself', () => {
  assert.deepEqual(toggleFollow(emptySocial(), ME).follows, {});
});

test('blocking removes a listener’s posts and comments, and unfollows them', () => {
  const social = setBlocked(toggleFollow(emptySocial(), 'tapehiss'), 'tapehiss');
  const feed = buildFeed({ social });
  assert.equal(social.follows.tapehiss, undefined);
  assert.ok(feed.every((post) => post.user !== 'tapehiss'));
  assert.ok(feed.every((post) => post.comments.every((comment) => comment.user !== 'tapehiss')));
});

test('comments are trimmed, capped and rate limited', () => {
  let social = emptySocial();
  assert.equal(addComment(social, 'p1', '   ').ok, false);
  const now = 1_000_000;
  for (let i = 0; i < 5; i += 1) {
    const result = addComment(social, 'p1', `note ${i}`, { now: now + i });
    assert.equal(result.ok, true);
    social = result.social;
  }
  assert.equal(addComment(social, 'p1', 'one more', { now: now + 10 }).ok, false);
  assert.equal(addComment(social, 'p1', 'later', { now: now + 61_000 }).ok, true);
  assert.equal(cleanText('x'.repeat(900)).length, 500);
  assert.equal(canPost([], now), true);
});

test('replies stay one level deep', () => {
  const first = addComment(emptySocial(), 'p1', 'top', { now: 1 });
  const reply = addComment(first.social, 'p1', 'reply', { now: 2, replyTo: first.comment.id, existing: [first.comment] });
  const nested = addComment(reply.social, 'p1', 'reply to reply', { now: 3, replyTo: reply.comment.id, existing: [first.comment, reply.comment] });
  assert.equal(reply.comment.replyTo, first.comment.id);
  assert.equal(nested.comment.replyTo, first.comment.id);
});

test('choosing the same quick reaction twice clears it', () => {
  const once = setReaction(emptySocial(), 'p2', 'same');
  assert.equal(once.reactions.p2, 'same');
  assert.equal(setReaction(once, 'p2', 'same').reactions.p2, undefined);
});

test('a strong disagreement is called out in the feed', () => {
  const logs = { 6: { album: ALBUMS_BY_ID[6], rating: 5, review: '', date: Date.now() } };
  const post = buildFeed({ logs }).find((item) => item.id === 'p9');
  assert.equal(post.context, 'You might disagree with this');
});

test('your profile is built only from your own diary', () => {
  const logs = {
    7: { album: ALBUMS_BY_ID[7], rating: 5, review: '', date: 2 },
    106: { album: ALBUMS_BY_ID[106], rating: 4, review: '', date: 1 }
  };
  const profile = buildProfile(ME, { logs });
  assert.equal(profile.isMe, true);
  assert.equal(profile.stats.logs, 2);
  assert.equal(profile.stats.average, 4.5);
  assert.equal(profile.stats.followers, 0);
  assert.equal(buildProfile(ME, {}).stats.logs, 0);
  assert.equal(buildProfile('nobody-here', {}), null);
});

test('taste axes stay between 0 and 1 and are empty without entries', () => {
  assert.deepEqual(tasteAxes([]), []);
  const axes = tasteAxes([{ album: ALBUMS_BY_ID[6], rating: 5 }, { album: ALBUMS_BY_ID[7], rating: 4, listens: 3 }]);
  assert.ok(axes.length >= 4);
  assert.ok(axes.every((axis) => axis.value >= 0 && axis.value <= 1));
  assert.equal(axes.find((axis) => axis.id === 'replay').value, 0.5);
});

test('rating distribution has ten half-star buckets', () => {
  const buckets = ratingDistribution([{ rating: 5 }, { rating: 5 }, { rating: 2.5 }]);
  assert.equal(buckets.length, 10);
  assert.equal(buckets[9].count, 2);
  assert.equal(buckets[4].count, 1);
});

test('sonic neighbours never include the record itself and always give a reason', () => {
  const nodes = sonicNeighbours(ALBUMS_BY_ID[7], { limit: 7 });
  assert.ok(nodes.length >= 5 && nodes.length <= 7);
  assert.ok(nodes.every((node) => node.id !== 7 && node.reason && node.relationLabel));
  assert.equal(new Set(nodes.map((node) => node.id)).size, nodes.length);
});

test('map nodes are drawn from several relationship groups', () => {
  const group = (id, n) => ({ id, note: id, items: Array.from({ length: n }, (_, i) => ({ id: `${id}${i}`, title: id })) });
  const nodes = pickMapNodes([group('artist', 6), group('guests', 4), group('era', 6)], 7);
  assert.equal(nodes.length, 7);
  assert.deepEqual([...new Set(nodes.map((node) => node.relation))].sort(), ['artist', 'era', 'guests']);
});

test('stored social state is repaired when it is malformed', () => {
  const fixed = normalizeSocial({ likes: 'nope', follows: { a: 1 }, posted: ['x', 3] });
  assert.deepEqual(fixed.likes, {});
  assert.deepEqual(fixed.follows, { a: 1 });
  assert.deepEqual(fixed.posted, [3]);
});
