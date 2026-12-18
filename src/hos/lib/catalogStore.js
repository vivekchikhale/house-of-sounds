/**
 * Normalized browser-local relational catalog & archive persistence layer.
 * Mirrors canonical entities cleanly across music_items, artists, albums,
 * songs, genres, catalog_identifiers, user_logs, user_favorites,
 * user_collections, user_tags, and user_atmosphere_preferences without
 * duplicating records or breaking offline availability.
 */

import { CATALOG_ALBUMS } from '../data/albums.js';
import { loadJSON, storeJSON } from './storage.js';
import { normalizeSearchText } from './search.js';

export const DB_KEY = 'hos-normalized-store-v1';

function emptyStore() {
  return {
    version: 1,
    music_items: {},
    artists: {},
    albums: {},
    songs: {},
    genres: {},
    catalog_identifiers: {},
    user_logs: {},
    user_favorites: {},
    user_collections: {},
    user_tags: {},
    user_atmosphere_preferences: null
  };
}

function genreSlug(name) {
  return normalizeSearchText(name || 'music').replace(/\s+/g, '-') || 'music';
}

function artistSlug(name, appleArtistId = null) {
  if (appleArtistId) return `apple-artist-${appleArtistId}`;
  return `artist-${normalizeSearchText(name || 'unknown').replace(/\s+/g, '-')}`;
}

/** Upsert a canonical album or song record and its related artist/genre/external identifiers. */
export function upsertMusicEntity(store, rawItem) {
  if (!rawItem?.title || !rawItem?.artist) return null;
  const next = store || emptyStore();
  const kind = rawItem.mediaType === 'song' || rawItem.kind === 'song' ? 'song' : 'album';
  const itemId = String(
    rawItem.id ||
      (kind === 'song' && rawItem.appleTrackId
        ? `song-${rawItem.appleTrackId}`
        : rawItem.appleCollectionId
          ? `apple-album-${rawItem.appleCollectionId}`
          : `${kind}-${normalizeSearchText(rawItem.artist)}-${normalizeSearchText(rawItem.title)}`)
  );

  const gId = genreSlug(rawItem.genre);
  if (rawItem.genre && !next.genres[gId]) {
    next.genres[gId] = { id: gId, name: rawItem.genre };
  }

  const aId = artistSlug(rawItem.artist, rawItem.artistId);
  if (!next.artists[aId]) {
    next.artists[aId] = {
      id: aId,
      name: rawItem.artist,
      appleArtistId: rawItem.artistId || null
    };
  }

  const canonical = {
    id: itemId,
    kind,
    title: rawItem.title,
    artist: rawItem.artist,
    artistRefId: aId,
    genre: rawItem.genre || (kind === 'song' ? 'Song' : 'Music'),
    genreRefId: gId,
    year: String(rawItem.year || ''),
    cover: rawItem.cover || '',
    local: rawItem.local || null,
    description: rawItem.description || '',
    appleUrl: rawItem.appleUrl || '',
    appleCollectionId: rawItem.appleCollectionId || rawItem.albumId || null,
    appleTrackId: rawItem.appleTrackId || rawItem.trackId || null,
    albumTitle: rawItem.albumTitle || rawItem.album || '',
    durationMs: Number.isFinite(rawItem.durationMs) ? rawItem.durationMs : null,
    source: rawItem.source || (rawItem.local ? 'House Catalog' : 'Apple Music'),
    updatedAt: new Date().toISOString()
  };

  next.music_items[itemId] = { ...(next.music_items[itemId] || {}), ...canonical };

  if (kind === 'album') {
    next.albums[itemId] = next.music_items[itemId];
    if (canonical.appleCollectionId) {
      next.catalog_identifiers[`apple:album:${canonical.appleCollectionId}`] = itemId;
    }
  } else {
    next.songs[itemId] = next.music_items[itemId];
    if (canonical.appleTrackId) {
      next.catalog_identifiers[`apple:song:${canonical.appleTrackId}`] = itemId;
    }
  }

  return itemId;
}

/** Sync legacy state objects cleanly into the normalized browser relational store. */
export function syncNormalizedStore({ logs = {}, saved = {}, fav = null, atmosphere = null } = {}) {
  const store = loadJSON(DB_KEY, null) || emptyStore();

  for (const album of CATALOG_ALBUMS) {
    upsertMusicEntity(store, album);
  }

  store.user_logs = {};
  store.user_tags = {};
  for (const [id, entry] of Object.entries(logs || {})) {
    if (!entry?.album) continue;
    const itemId = upsertMusicEntity(store, { ...entry.album, id, mediaType: entry.mediaType || entry.album.mediaType });
    const tags = Array.isArray(entry.tags) ? entry.tags : [];
    store.user_logs[id] = {
      musicItemId: itemId,
      mediaType: entry.mediaType || entry.album.mediaType || 'album',
      rating: Number(entry.rating) || 0,
      review: entry.review || '',
      notes: entry.notes || '',
      mood: entry.mood || '',
      track: entry.track || '',
      favorite: Boolean(entry.favorite),
      tags,
      date: entry.date,
      diaryEntries: Array.isArray(entry.diaryEntries) ? entry.diaryEntries : [{ date: entry.date, rating: entry.rating, review: entry.review || '' }]
    };
    if (entry.favorite) store.user_favorites[id] = itemId;
    else delete store.user_favorites[id];
    for (const tag of tags) {
      const slug = normalizeSearchText(tag);
      if (!slug) continue;
      if (!store.user_tags[slug]) store.user_tags[slug] = { tag, itemIds: [] };
      if (!store.user_tags[slug].itemIds.includes(id)) store.user_tags[slug].itemIds.push(id);
    }
  }

  store.user_collections = {};
  for (const [id, album] of Object.entries(saved || {})) {
    if (!album) continue;
    const itemId = upsertMusicEntity(store, { ...album, id });
    store.user_collections[id] = { musicItemId: itemId, note: album.note || '' };
  }

  if (fav?.name) {
    upsertMusicEntity(store, { id: `sig-${artistSlug(fav.name)}`, title: fav.name, artist: fav.name });
  }
  store.user_atmosphere_preferences = atmosphere || null;

  storeJSON(DB_KEY, store);
  return store;
}

export function loadNormalizedStore() {
  return loadJSON(DB_KEY, null) || emptyStore();
}
