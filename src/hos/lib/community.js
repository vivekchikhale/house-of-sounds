/**
 * Community data boundary for HOUSE OF SOUNDS.
 *
 * Components never read sample data or storage directly: they call these pure
 * functions with the listener's local state (`social`, `logs`, `profile`).
 * Replacing the sample rows with API responses means changing `sources()` and
 * the mutation helpers here, and nothing in the interface.
 *
 * Mutations return a new `social` object and never touch storage; App.svelte
 * persists the result. There is no realtime transport, and none is simulated.
 */
import { ALBUMS_BY_ID, CATALOG_ALBUMS } from '../data/albums.js';
import {
  ALBUM_TRAITS,
  RELATION_LABELS,
  SAMPLE_COLLECTIONS,
  SAMPLE_MEMBERS,
  SAMPLE_PATHS,
  SAMPLE_POSTS,
  SONIC_LINKS
} from '../data/community.js';

export const ME = 'you';
export const REVIEW_LENGTH = 280;
const MAX_COMMENT = 500;
const MAX_REPLY_DEPTH = 1;

export function defaultProfile() {
  return { username: ME, name: 'You', bio: '', hue: 210 };
}

export function emptySocial() {
  return {
    likes: {},
    saves: {},
    follows: {},
    followPending: {},
    reactions: {},
    comments: {},
    muted: {},
    blocked: {},
    followRequests: {},
    reports: {},
    removed: {},
    followedPaths: {},
    likedCollections: {},
    posted: []
  };
}

/** Accept anything from storage and return a safe, complete social object. */
export function normalizeSocial(raw) {
  const base = emptySocial();
  if (!raw || typeof raw !== 'object') return base;
  for (const key of Object.keys(base)) {
    if (key === 'posted') {
      base.posted = Array.isArray(raw.posted) ? raw.posted.filter((n) => Number.isFinite(n)).slice(-20) : [];
    } else if (raw[key] && typeof raw[key] === 'object' && !Array.isArray(raw[key])) {
      base[key] = { ...raw[key] };
    }
  }
  return base;
}

/** Trim, collapse whitespace runs and cap length. Text is always rendered as text, never HTML. */
export function cleanText(text, max = MAX_COMMENT) {
  return String(text ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/[ \t]{3,}/g, '  ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, max);
}

/**
 * Client-side throttle: at most `limit` posts inside `windowMs`.
 * A real service must enforce this on the server; this keeps the interface honest
 * about the rule and stops accidental double submits.
 */
export function canPost(history = [], now = Date.now(), limit = 5, windowMs = 60_000) {
  return history.filter((ts) => now - ts < windowMs).length < limit;
}

function sources() {
  return {
    members: SAMPLE_MEMBERS,
    posts: SAMPLE_POSTS,
    collections: SAMPLE_COLLECTIONS,
    paths: SAMPLE_PATHS
  };
}

export function memberFor(username, profile = defaultProfile(), communityData = null) {
  if (username === ME || username === profile?.username || username === profile?.handle) {
    const own = communityData?.members?.find((member) => member.id && member.isMe);
    return { ...defaultProfile(), ...own, ...profile, username: ME, isMe: true };
  }
  if (communityData?.connected) return communityData.members?.find((member) => member.username === username) || null;
  return sources().members.find((member) => member.username === username) || null;
}

export function listMembers(communityData = null) {
  if (communityData?.connected) return communityData.members || [];
  return sources().members;
}

export function albumById(id) {
  return ALBUMS_BY_ID[id] || null;
}

/** The listener's diary, expressed as feed posts. Only ever shown to them. */
export function ownPosts(logs = {}) {
  return Object.values(logs || {})
    .filter((entry) => entry?.album?.title)
    .map((entry) => {
      const isSong = entry.mediaType === 'song' || entry.album.mediaType === 'song';
      const review = String(entry.review || '');
      const listens = Array.isArray(entry.diaryEntries) ? entry.diaryEntries.length : 1;
      const type = isSong ? 'song' : review.length > REVIEW_LENGTH ? 'review' : listens > 1 ? 'relisten' : 'album';
      return {
        id: `me-${entry.album.id}`,
        type,
        user: ME,
        album: entry.album,
        albumId: entry.album.id,
        rating: entry.rating || 0,
        ts: Number(entry.date) || Date.now(),
        text: review,
        favoriteTrack: entry.track || '',
        moods: [entry.mood, ...(Array.isArray(entry.tags) ? entry.tags : [])].filter(Boolean).slice(0, 4),
        listens,
        likes: 0,
        comments: [],
        own: true
      };
    });
}

export function listCollections(userCollections = [], communityData = null) {
  const mine = (Array.isArray(userCollections) ? userCollections : []).map((item) => ({ ...item, user: ME, own: true }));
  if (communityData?.connected) return [...mine, ...(communityData.collections || [])];
  return [...mine, ...sources().collections];
}

export function listPaths(userPaths = [], communityData = null) {
  const mine = (Array.isArray(userPaths) ? userPaths : []).map((item) => ({ ...item, user: ME, own: true }));
  if (communityData?.connected) return [...mine, ...(communityData.paths || [])];
  return [...mine, ...sources().paths];
}

function resolveAlbums(ids = [], lookup = {}) {
  return ids.map((id) => lookup[id] || albumById(id)).filter(Boolean);
}

/** Records a collection or path holds, including ones the listener added from live search. */
export function albumsIn(item) {
  return resolveAlbums(item?.albumIds || [], item?.albums || {});
}

/* ------------------------------------------------------------------ */
/* Taste maths — pure, derived only from the entries passed in.        */
/* ------------------------------------------------------------------ */

const average = (values) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0);

/** entries: [{ album, rating, listens }] */
export function tasteAxes(entries = []) {
  const list = entries.filter((entry) => entry?.album);
  if (!list.length) return [];
  const traits = list.map((entry) => ALBUM_TRAITS[entry.album.id]).filter(Boolean);
  const artists = new Set(list.map((entry) => entry.album.artist));
  const decades = new Set(list.map((entry) => Math.floor((Number(entry.album.year) || 0) / 10)).filter(Boolean));
  const replays = list.filter((entry) => (entry.listens || 1) > 1).length;
  const axes = [
    { id: 'energy', label: 'Energy', low: 'Hushed', high: 'Loud', value: traits.length ? average(traits.map((t) => t.energy)) : null },
    { id: 'experimental', label: 'Experiment', low: 'Classic forms', high: 'Left-field', value: traits.length ? average(traits.map((t) => t.experimental)) : null },
    { id: 'melancholy', label: 'Mood', low: 'Bright', high: 'Blue', value: traits.length ? average(traits.map((t) => t.melancholy)) : null },
    { id: 'replay', label: 'Replay', low: 'Once through', high: 'On repeat', value: replays / list.length },
    { id: 'diversity', label: 'Range', low: 'A few artists', high: 'Many artists', value: Math.min(1, artists.size / Math.max(3, list.length)) },
    { id: 'eras', label: 'Eras', low: 'One decade', high: 'Across decades', value: Math.min(1, (decades.size - 1) / 4) }
  ];
  return axes.filter((axis) => axis.value !== null).map((axis) => ({ ...axis, value: Math.max(0, Math.min(1, axis.value)) }));
}

export function genreAffinity(entries = []) {
  const counts = new Map();
  for (const entry of entries) {
    const genre = entry?.album?.genre;
    if (!genre || genre === 'Music' || genre === 'Song') continue;
    const weight = 0.5 + (Number(entry.rating) || 3) / 5;
    counts.set(genre, (counts.get(genre) || 0) + weight);
  }
  const max = Math.max(0, ...counts.values());
  return [...counts.entries()]
    .map(([name, weight]) => ({ name, weight, share: max ? weight / max : 0, count: entries.filter((e) => e.album?.genre === name).length }))
    .sort((a, b) => b.weight - a.weight || a.name.localeCompare(b.name));
}

export function decadeSpread(entries = []) {
  const counts = new Map();
  for (const entry of entries) {
    const year = Number(entry?.album?.year);
    if (!year) continue;
    const decade = Math.floor(year / 10) * 10;
    counts.set(decade, (counts.get(decade) || 0) + 1);
  }
  const max = Math.max(0, ...counts.values());
  return [...counts.entries()].sort((a, b) => a[0] - b[0]).map(([decade, count]) => ({ decade, label: `${decade}s`, count, share: max ? count / max : 0 }));
}

/** Half-star buckets from 0.5 to 5. */
export function ratingDistribution(entries = []) {
  const buckets = Array.from({ length: 10 }, (_, index) => ({ rating: (index + 1) / 2, count: 0 }));
  for (const entry of entries) {
    const rating = Number(entry?.rating);
    if (!rating) continue;
    const index = Math.min(9, Math.max(0, Math.round(rating * 2) - 1));
    buckets[index].count += 1;
  }
  const max = Math.max(0, ...buckets.map((bucket) => bucket.count));
  return buckets.map((bucket) => ({ ...bucket, share: max ? bucket.count / max : 0 }));
}

export function topArtists(entries = [], limit = 5) {
  const counts = new Map();
  for (const entry of entries) {
    const artist = entry?.album?.artist;
    if (artist) counts.set(artist, (counts.get(artist) || 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, limit).map(([name, count]) => ({ name, count }));
}

/* ------------------------------------------------------------------ */
/* Feed                                                                */
/* ------------------------------------------------------------------ */

function hydrate(post, { profile, collections, paths, communityData }) {
  const member = memberFor(post.user, profile, communityData);
  if (!member) return null;
  const out = { ...post, member };
  if (post.type === 'collection') {
    out.collection = collections.find((item) => item.id === post.collectionId) || null;
    if (!out.collection) return null;
    out.albums = albumsIn(out.collection);
  } else if (post.type === 'path') {
    out.path = paths.find((item) => item.id === post.pathId) || null;
    if (!out.path) return null;
    out.albums = albumsIn(out.path);
  } else {
    out.album = post.album || albumById(post.albumId);
    if (!out.album) return null;
    if (post.likeAlbumId) out.likeAlbum = albumById(post.likeAlbumId);
  }
  return out;
}

function entriesOf(posts, username) {
  return posts
    .filter((post) => post.user === username && post.album && post.rating)
    .map((post) => ({ album: post.album, rating: post.rating, listens: post.listens || (post.type === 'relisten' ? 2 : 1) }));
}

/** A human reason this post is in front of the listener, or ''. */
export function contextLine(post, { social, logs = {}, posts = [] } = {}) {
  if (post.own) return '';
  const mine = Object.values(logs || {}).filter((entry) => entry?.album);
  if (post.type === 'path' && post.albums?.length > 1) {
    const hit = mine.find((entry) => post.albums.some((album) => album.id === entry.album.id));
    return hit ? `A path that runs through ${hit.album.title}, from your diary` : '';
  }
  if (!post.album) return '';
  const myLog = mine.find((entry) => entry.album.id === post.album.id);
  if (myLog && post.rating && Math.abs(myLog.rating - post.rating) >= 2) return 'You might disagree with this';
  const lovers = posts.filter(
    (other) => other.id !== post.id && other.album?.id === post.album.id && other.rating >= 4.5 && social?.follows?.[other.user]
  );
  const followedLovers = new Set(lovers.map((other) => other.user));
  if (social?.follows?.[post.user] && post.rating >= 4.5) followedLovers.add(post.user);
  if (followedLovers.size >= 2) return `${followedLovers.size} people you follow loved this`;
  if (myLog) return `You logged this too, at ${myLog.rating}★`;
  const sameArtist = mine.find((entry) => entry.album.artist === post.album.artist);
  if (sameArtist) return `Because you logged ${sameArtist.album.title}`;
  const theirAlbums = new Set(posts.filter((other) => other.user === post.user && other.album).map((other) => other.album.id));
  const overlap = mine.filter((entry) => theirAlbums.has(entry.album.id) && entry.rating >= 4).length;
  if (overlap >= 2) return 'From someone whose taste overlaps with yours';
  return '';
}

/**
 * filter: 'all' | 'following' | 'reviews' | 'paths' | 'mine'
 * Returns decorated posts, newest first, with blocked/muted/removed posts left out.
 */
export function buildFeed({ logs = {}, profile = defaultProfile(), social = emptySocial(), userCollections = [], userPaths = [], filter = 'all', user = null, communityData = null } = {}) {
  const data = communityData?.connected
    ? { members: communityData.members || [], posts: communityData.posts || [], collections: communityData.collections || [], paths: communityData.paths || [] }
    : sources();
  const collections = listCollections(userCollections, communityData);
  const paths = listPaths(userPaths, communityData);
  const sharedSourceKeys = new Set(data.posts.map((post) => post.sourceKey).filter(Boolean));
  const localPosts = ownPosts(logs).filter((post) => !sharedSourceKeys.has(post.id));
  const mineShared = [
    ...collections.filter((item) => item.own).map((item) => ({ id: `mc-${item.id}`, type: 'collection', user: ME, collectionId: item.id, ts: item.createdAt || Date.now(), text: item.description || '', likes: 0, comments: [], own: true })),
    ...paths.filter((item) => item.own).map((item) => ({ id: `mp-${item.id}`, type: 'path', user: ME, pathId: item.id, ts: item.createdAt || Date.now(), text: item.description || '', likes: 0, comments: [], own: true }))
  ];
  const raw = [...data.posts, ...localPosts, ...mineShared];
  const hydrated = raw
    .map((post) => hydrate(post, { profile, collections, paths, communityData }))
    .filter(Boolean)
    .filter((post) => !social.removed?.[post.id] && !social.blocked?.[post.user] && (user || !social.muted?.[post.user]));

  const visible = hydrated.filter((post) => {
    if (user) return post.user === user;
    if (filter === 'following') return post.own || Boolean(social.follows?.[post.user]);
    if (filter === 'reviews') return post.type === 'review';
    if (filter === 'paths') return post.type === 'path' || post.type === 'collection';
    if (filter === 'mine') return post.own;
    return true;
  });

  return visible
    .map((post) => {
      const liked = Boolean(social.likes?.[post.id]);
      const localComments = Array.isArray(social.comments?.[post.id]) ? social.comments[post.id] : [];
      const comments = [...(post.comments || []), ...localComments]
        .filter((comment) => !social.blocked?.[comment.user] && !social.removed?.[comment.id])
        .map((comment) => ({ ...comment, member: memberFor(comment.user, profile, communityData), own: comment.user === ME }))
        .filter((comment) => comment.member)
        .sort((a, b) => a.ts - b.ts);
      return {
        ...post,
        liked,
        likeCount: (post.likes || 0) + (liked ? 1 : 0),
        saved: Boolean(social.saves?.[post.id]),
        reaction: social.reactions?.[post.id] || '',
        reported: Boolean(social.reports?.[post.id]),
        following: Boolean(social.follows?.[post.user]),
        comments,
        isReview: post.type === 'review' || String(post.text || '').length > REVIEW_LENGTH,
        context: contextLine(post, { social, logs, posts: hydrated })
      };
    })
    .sort((a, b) => b.ts - a.ts);
}

/* ------------------------------------------------------------------ */
/* Mutations — pure                                                    */
/* ------------------------------------------------------------------ */

function toggleIn(social, key, id) {
  const next = { ...social, [key]: { ...social[key] } };
  if (next[key][id]) delete next[key][id];
  else next[key][id] = Date.now();
  return next;
}

export const toggleLike = (social, postId) => toggleIn(social, 'likes', postId);
export const toggleSave = (social, postId) => toggleIn(social, 'saves', postId);
export const toggleFollowPath = (social, pathId) => toggleIn(social, 'followedPaths', pathId);
export const toggleLikeCollection = (social, id) => toggleIn(social, 'likedCollections', id);
export const reportPost = (social, postId) => ({ ...social, reports: { ...social.reports, [postId]: Date.now() }, removed: { ...social.removed, [postId]: 'reported' } });
export const removePost = (social, postId) => ({ ...social, removed: { ...social.removed, [postId]: 'deleted' } });

export function toggleFollow(social, username) {
  if (!username || username === ME) return social;
  return toggleIn(social, 'follows', username);
}

export function setMuted(social, username, muted = true) {
  const next = { ...social, muted: { ...social.muted } };
  if (muted) next.muted[username] = Date.now();
  else delete next.muted[username];
  return next;
}

export function setBlocked(social, username, blocked = true) {
  const next = { ...social, blocked: { ...social.blocked }, follows: { ...social.follows } };
  if (blocked) {
    next.blocked[username] = Date.now();
    delete next.follows[username];
  } else delete next.blocked[username];
  return next;
}

export function setReaction(social, postId, reactionId) {
  const next = { ...social, reactions: { ...social.reactions } };
  if (!reactionId || next.reactions[postId] === reactionId) delete next.reactions[postId];
  else next.reactions[postId] = reactionId;
  return next;
}

/**
 * Add a comment. `replyTo` may point at a top-level comment only: replies to
 * replies are flattened onto their parent so threads stay one level deep.
 * Returns { social, ok, error }.
 */
export function addComment(social, postId, text, { replyTo = null, existing = [], now = Date.now() } = {}) {
  const body = cleanText(text);
  if (!body) return { social, ok: false, error: 'Write something first.' };
  if (!canPost(social.posted, now)) return { social, ok: false, error: 'Slow down a little. Try again in a minute.' };
  let parent = replyTo ? existing.find((comment) => comment.id === replyTo) : null;
  let depth = 0;
  while (parent?.replyTo && depth < 8) {
    parent = existing.find((comment) => comment.id === parent.replyTo) || null;
    depth += 1;
  }
  const comment = { id: `mc-${now}-${Math.random().toString(36).slice(2, 7)}`, user: ME, text: body, ts: now, replyTo: parent && MAX_REPLY_DEPTH ? parent.id : null };
  return {
    ok: true,
    error: '',
    comment,
    social: {
      ...social,
      posted: [...social.posted, now].slice(-20),
      comments: { ...social.comments, [postId]: [...(social.comments[postId] || []), comment] }
    }
  };
}

export function deleteComment(social, postId, commentId) {
  return { ...social, comments: { ...social.comments, [postId]: (social.comments[postId] || []).filter((comment) => comment.id !== commentId) } };
}

/* ------------------------------------------------------------------ */
/* Profiles                                                            */
/* ------------------------------------------------------------------ */

export function buildProfile(username, { logs = {}, profile = defaultProfile(), social = emptySocial(), userCollections = [], userPaths = [], communityData = null } = {}) {
  const member = memberFor(username, profile, communityData);
  if (!member) return null;
  const posts = buildFeed({ logs, profile, social, userCollections, userPaths, user: member.isMe ? ME : member.username, communityData });
  const entries = entriesOf(posts, member.username);
  const ratings = entries.map((entry) => entry.rating).filter(Boolean);
  const collections = listCollections(userCollections, communityData).filter((item) => item.user === (member.isMe ? ME : member.username));
  const paths = listPaths(userPaths, communityData).filter((item) => item.user === (member.isMe ? ME : member.username));
  const followingCount = member.isMe ? Object.keys(social.follows || {}).length : member.following;
  const followers = member.followers || (member.isMe ? 0 : 0);
  return {
    member,
    isMe: Boolean(member.isMe),
    following: Boolean(social.follows?.[member.username]),
    privateLocked: Boolean(member.isPrivate && !member.isMe && !social.follows?.[member.username]),
    blocked: Boolean(social.blocked?.[member.username]),
    muted: Boolean(social.muted?.[member.username]),
    posts,
    entries,
    collections,
    paths,
    stats: {
      logs: posts.filter((post) => post.album).length,
      reviews: posts.filter((post) => post.type === 'review').length,
      followers,
      following: followingCount,
      collections: collections.length,
      average: ratings.length ? Math.round(average(ratings) * 10) / 10 : 0
    },
    genres: genreAffinity(entries),
    artists: topArtists(entries),
    axes: tasteAxes(entries),
    decades: decadeSpread(entries),
    ratings: ratingDistribution(entries)
  };
}

/** Listeners worth following: not followed, not blocked, most shared records first. */
export function suggestedMembers({ logs = {}, social = emptySocial(), limit = 4, communityData = null } = {}) {
  const mine = new Set(Object.values(logs || {}).map((entry) => entry?.album?.id));
  const data = communityData?.connected
    ? { members: communityData.members || [], posts: communityData.posts || [] }
    : sources();
  return data
    .members.filter((member) => !member.isMe && !social.follows?.[member.username] && !social.followPending?.[member.username] && !social.followRequests?.[member.username] && !social.blocked?.[member.username])
    .map((member) => {
      const theirs = data.posts.filter((post) => post.user === member.username && post.albumId);
      const shared = theirs.filter((post) => mine.has(post.albumId)).length;
      const lead = albumById(theirs[0]?.albumId);
      return { ...member, shared, reason: shared ? `${shared} ${shared === 1 ? 'record' : 'records'} in common` : lead ? `Recently logged ${lead.title}` : member.bio };
    })
    .sort((a, b) => b.shared - a.shared || b.followers - a.followers)
    .slice(0, limit);
}

/* ------------------------------------------------------------------ */
/* Sonic map — house catalogue neighbours with a stated reason         */
/* ------------------------------------------------------------------ */

/**
 * Related records from the house catalogue for the Sonic map.
 * Authored links first; shared artist, shelf and decade fill the remainder.
 */
export function sonicNeighbours(album, { limit = 7, exclude = [] } = {}) {
  if (!album) return [];
  const local = CATALOG_ALBUMS.find(
    (item) => item.id === album.id || (item.title === album.title && item.artist === album.artist)
  );
  const skip = new Set([album.id, local?.id, ...exclude]);
  const out = [];
  const push = (item, relation, reason) => {
    if (!item || skip.has(item.id) || out.length >= limit) return;
    skip.add(item.id);
    out.push({ ...item, relation, relationLabel: RELATION_LABELS[relation] || relation, reason });
  };
  if (local) {
    for (const [a, b, relation, reason] of SONIC_LINKS) {
      if (a === local.id) push(albumById(b), relation, reason);
      else if (b === local.id) {
        const flipped = relation === 'predecessor' ? 'successor' : relation === 'successor' ? 'predecessor' : relation;
        push(albumById(a), flipped, reason);
      }
    }
  }
  const artist = album.artist;
  const genre = album.genre;
  const year = Number(album.year) || 0;
  for (const item of CATALOG_ALBUMS) if (item.artist === artist) push(item, 'artist', `Also by ${artist}`);
  for (const item of CATALOG_ALBUMS) {
    if (genre && item.genre === genre && year && Math.abs(Number(item.year) - year) <= 5) push(item, 'era', `${genre}, released ${item.year}`);
  }
  for (const item of CATALOG_ALBUMS) if (genre && item.genre === genre) push(item, 'genre', `From the ${genre} shelf`);
  return out;
}

/** Pick a balanced set of map nodes from live related groups. */
export function pickMapNodes(groups = [], limit = 7) {
  const relationOf = { artist: 'artist', guests: 'guests', era: 'era', genre: 'genre' };
  const quota = { artist: 3, guests: 2, era: 2, genre: 2 };
  const out = [];
  const seen = new Set();
  const take = (group, count) => {
    for (const item of group.items || []) {
      if (out.length >= limit || count <= 0) break;
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      const relation = relationOf[group.id] || 'genre';
      out.push({ ...item, relation, relationLabel: RELATION_LABELS[relation], reason: item.reason || group.note });
      count -= 1;
    }
  };
  for (const group of groups) take(group, quota[group.id] ?? 1);
  for (const group of groups) take(group, limit);
  return out.slice(0, limit);
}
