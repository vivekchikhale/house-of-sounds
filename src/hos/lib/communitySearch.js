/**
 * Search over listeners, collections, paths and posts.
 *
 * It only ever looks at what the caller hands it. Posts must come from
 * `buildFeed`, which has already dropped blocked, muted, reported and deleted
 * entries, so nothing hidden from the feed can be found here either.
 */
import { normalizeSearchText } from './search.js';

function score(query, fields) {
  const tokens = query.split(' ').filter(Boolean);
  if (!tokens.length) return 0;
  let best = 0;
  const all = fields.map(([value]) => normalizeSearchText(value)).join(' ');
  if (!tokens.every((token) => all.includes(token))) return 0;
  for (const [value, weight] of fields) {
    const text = normalizeSearchText(value);
    if (!text) continue;
    const hit = text === query ? 100 : text.startsWith(query) ? 84 : text.includes(query) ? 70 : tokens.some((token) => text.includes(token)) ? 50 : 0;
    best = Math.max(best, hit * weight);
  }
  return best || 30;
}

const rank = (items, query, fieldsOf, limit) =>
  items
    .map((item, index) => ({ item, index, score: score(query, fieldsOf(item)) }))
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, limit)
    .map((row) => row.item);

export function searchCommunity(query, { members = [], collections = [], paths = [], posts = [], blocked = {}, limit = 6 } = {}) {
  const q = normalizeSearchText(query);
  if (q.length < 2) return { people: [], collections: [], posts: [], total: 0 };
  const allowed = (username) => !blocked?.[username];
  const people = rank(
    members.filter((member) => allowed(member.username)),
    q,
    (member) => [[member.username, 1], [member.name, 1], [member.bio, 0.6]],
    limit
  );
  const shelves = rank(
    [
      ...collections.map((item) => ({ ...item, kind: 'collection' })),
      ...paths.map((item) => ({ ...item, kind: 'path' }))
    ].filter((item) => allowed(item.user)),
    q,
    (item) => [[item.title, 1], [item.description, 0.7]],
    limit
  );
  const found = rank(
    posts.filter((post) => allowed(post.user)),
    q,
    (post) => [[post.title, 1], [post.album?.title, 0.95], [post.album?.artist, 0.9], [post.track, 0.85], [post.text, 0.7], [(post.moods || []).join(' '), 0.5]],
    limit
  );
  return { people, collections: shelves, posts: found, total: people.length + shelves.length + found.length };
}
