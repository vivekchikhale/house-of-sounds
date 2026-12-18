/**
 * Pure listening-taste helpers.
 *
 * Everything here is derived from records already in this browser (diary logs,
 * saved albums, artist picks, the signature artist and recent searches). There
 * is no account, remote profile or hidden popularity signal: recommendations
 * should always be explainable from the listener's own archive.
 */

import { CATALOG_ALBUMS, FEATURED_ALBUMS } from '../data/albums.js';
import { LISTENING_ROOMS } from '../data/editorial.js';
import { normalizeSearchText } from './search.js';

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

const ROOM_BY_ALBUM_ID = new Map();
for (const room of LISTENING_ROOMS) {
  for (const id of room.albumIds) {
    if (!ROOM_BY_ALBUM_ID.has(id)) ROOM_BY_ALBUM_ID.set(id, room);
  }
}

function roomForAlbum(album) {
  if (!album?.id) return null;
  if (ROOM_BY_ALBUM_ID.has(album.id)) return ROOM_BY_ALBUM_ID.get(album.id);
  const genre = String(album.genre || '').toLowerCase();
  if (genre.includes('r&b')) return LISTENING_ROOMS[0];
  if (genre.includes('hip-hop')) return LISTENING_ROOMS[2];
  if (genre.includes('pop')) return LISTENING_ROOMS[1];
  if (genre.includes('alternative')) return LISTENING_ROOMS[3];
  return null;
}

function albumOf(entry) {
  return entry?.album && typeof entry.album === 'object' ? entry.album : entry;
}

function decadeOf(year) {
  const number = Number(year);
  if (!Number.isFinite(number) || number < 1900) return null;
  return `${Math.floor(number / 10) * 10}s`;
}

function dayKey(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.valueOf())) return '';
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function sortedTop(map, limit) {
  return Object.entries(map)
    .filter(([, weight]) => weight > 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([name, weight]) => ({ name, weight }));
}

function normalizeWeights(map) {
  const max = Math.max(0, ...Object.values(map));
  if (!max) return {};
  return Object.fromEntries(
    Object.entries(map).map(([key, value]) => [key, value / max])
  );
}

/**
 * Build an interpretable taste profile from local archive signals.
 */
export function buildTasteProfile({
  logs = {},
  saved = {},
  picks = {},
  fav = null,
  recentSearches = [],
  catalog = CATALOG_ALBUMS
} = {}) {
  const genrePoints = {};
  const artistPoints = {};
  const decadePoints = {};
  const roomPoints = {};
  const moodPoints = {};
  const albumSignals = new Map();
  const sources = { logs: 0, saved: 0, picks: 0, searches: 0, signature: 0 };

  const addSignal = (rawAlbum, weight, source) => {
    const album = albumOf(rawAlbum);
    if (!album?.id) return;
    const genre = album.genre || '';
    const artist = album.artist || '';
    const decade = decadeOf(album.year);
    const room = roomForAlbum(album);
    if (genre) genrePoints[genre] = (genrePoints[genre] || 0) + weight;
    if (artist) artistPoints[artist] = (artistPoints[artist] || 0) + weight;
    if (decade) decadePoints[decade] = (decadePoints[decade] || 0) + weight;
    if (room) roomPoints[room.id] = (roomPoints[room.id] || 0) + weight;

    // Songs shape the listener's artist, genre, mood and era profile, but they
    // are not presented as albums in the record-seed list.
    if (album.mediaType !== 'song') {
      const existing = albumSignals.get(album.id);
      if (existing) {
        existing.weight += weight;
        if (!existing.sources.includes(source)) existing.sources.push(source);
      } else {
        albumSignals.set(album.id, { album, weight, sources: [source] });
      }
    }
    if (source in sources) sources[source] += 1;
  };

  for (const entry of Object.values(logs)) {
    if (!entry?.album) continue;
    const rating = Number(entry.rating) || 0;
    // High ratings amplify affinity; 1-2 star ratings stay near-neutral so dislikes don't drive recommendations.
    const ratingFactor = rating >= 5 ? 1.85 : rating >= 4 ? 1.35 : rating === 3 ? 0.65 : 0.15;
    const ageDays = (Date.now() - new Date(entry.date || 0).valueOf()) / 86400000;
    const recency = Number.isFinite(ageDays) ? (ageDays < 45 ? 0.35 : ageDays < 180 ? 0.15 : 0) : 0;
    addSignal(entry.album, 0.45 + ratingFactor + recency, 'logs');
    if (entry.mood && rating >= 3) {
      moodPoints[entry.mood] = (moodPoints[entry.mood] || 0) + ratingFactor;
    }
  }

  for (const album of Object.values(saved)) {
    addSignal(album, 1.05, 'saved');
  }

  for (const [artist, list] of Object.entries(picks)) {
    for (const pick of Array.isArray(list) ? list : []) {
      const match = catalog.find((album) => album.id === pick?.id) ||
        catalog.find(
          (album) =>
            normalizeSearchText(album.title) === normalizeSearchText(pick?.title) &&
            normalizeSearchText(album.artist) === normalizeSearchText(artist)
        );
      if (match) addSignal(match, 0.8, 'picks');
    }
  }

  if (fav?.name) {
    sources.signature += 1;
    artistPoints[fav.name] = (artistPoints[fav.name] || 0) + 1.8;
    for (const album of catalog.filter((item) => item.artist === fav.name)) {
      if (album.genre) genrePoints[album.genre] = (genrePoints[album.genre] || 0) + 0.35;
      const decade = decadeOf(album.year);
      if (decade) decadePoints[decade] = (decadePoints[decade] || 0) + 0.25;
    }
  }

  for (const term of Array.isArray(recentSearches) ? recentSearches : []) {
    const q = normalizeSearchText(term);
    if (q.length < 2) continue;
    let matched = false;
    for (const album of catalog) {
      const artist = normalizeSearchText(album.artist);
      const title = normalizeSearchText(album.title);
      if (artist === q || artist.includes(q) || title === q) {
        addSignal(album, 0.45, 'searches');
        matched = true;
      }
    }
    if (matched) sources.searches += 1;
  }

  const genreWeights = normalizeWeights(genrePoints);
  const artistWeights = normalizeWeights(artistPoints);
  const eraWeights = normalizeWeights(decadePoints);
  const roomWeights = normalizeWeights(roomPoints);
  const signals = Object.values(sources).reduce((sum, value) => sum + value, 0);

  const seedAlbums = [...albumSignals.values()]
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 6);

  return {
    genreWeights,
    artistWeights,
    eraWeights,
    roomWeights,
    topGenres: sortedTop(genrePoints, 5),
    topArtists: sortedTop(artistPoints, 6),
    topEras: sortedTop(decadePoints, 4),
    topRooms: sortedTop(roomPoints, 4),
    topMoods: sortedTop(moodPoints, 3),
    seeds: seedAlbums,
    signals,
    sources,
    coldStart: signals === 0
  };
}

/**
 * Build a small, explainable network from this browser's archive and the
 * bundled catalogue. Connections below are exact metadata matches or a
 * listener-authored standout-track note; no inferred collaborations or
 * similarity scores are presented as facts.
 */
export function buildTasteGraph({
  logs = {},
  saved = {},
  picks = {},
  fav = null,
  catalog = CATALOG_ALBUMS,
  maxDiscoveries = 6
} = {}) {
  const archive = new Map();
  const userTracks = [];

  const canonicalAlbum = (raw) => {
    if (!raw || typeof raw !== 'object') return null;
    const match = catalog.find((item) => String(item.id) === String(raw.id)) ||
      catalog.find((item) =>
        normalizeSearchText(item.title) === normalizeSearchText(raw.title) &&
        normalizeSearchText(item.artist) === normalizeSearchText(raw.artist)
      );
    const album = match ? { ...raw, ...match } : raw;
    return album.title && album.artist ? album : null;
  };

  const addArchiveRecord = (raw, source, entry = null) => {
    const album = canonicalAlbum(raw);
    if (!album) return;
    const key = String(album.id || `${album.artist}:${album.title}`);
    const record = archive.get(key) || { album, sources: [], rating: 0, date: '' };
    if (!record.sources.includes(source)) record.sources.push(source);
    if (Number(entry?.rating) > record.rating) record.rating = Number(entry.rating);
    if (entry?.date && (!record.date || String(entry.date) > String(record.date))) record.date = entry.date;
    archive.set(key, record);
    if (source === 'Diary' && entry?.track?.trim()) {
      userTracks.push({ album, title: entry.track.trim(), source: 'Your diary note' });
    }
  };

  for (const entry of Object.values(logs)) {
    if (entry?.album && entry.album.mediaType !== 'song') addArchiveRecord(entry.album, 'Diary', entry);
  }
  for (const album of Object.values(saved)) addArchiveRecord(album, 'Saved');
  for (const [artist, list] of Object.entries(picks)) {
    for (const item of Array.isArray(list) ? list : []) {
      const match = catalog.find((album) => String(album.id) === String(item?.id)) ||
        catalog.find((album) =>
          normalizeSearchText(album.title) === normalizeSearchText(item?.title) &&
          normalizeSearchText(album.artist) === normalizeSearchText(artist)
        );
      if (match) addArchiveRecord(match, 'Artist pick');
    }
  }

  const favName = String(fav?.name || '').trim();
  const seedRecords = [...archive.values()];
  const albumArtist = (album) => normalizeSearchText(album?.artist);
  const albumGenre = (album) => normalizeSearchText(album?.genre);
  const albumDecade = (album) => decadeOf(album?.year) || '';
  const candidates = new Map();

  for (const seed of seedRecords) {
    for (const album of catalog) {
      if (archive.has(String(album.id))) continue;
      const sameArtist = albumArtist(seed.album) && albumArtist(seed.album) === albumArtist(album);
      const sameGenre = albumGenre(seed.album) && albumGenre(seed.album) === albumGenre(album);
      if (!sameArtist && !sameGenre) continue;
      const key = String(album.id);
      const score = (sameArtist ? 4 : 0) + (sameGenre ? 2 : 0) +
        (albumDecade(seed.album) && albumDecade(seed.album) === albumDecade(album) ? 0.5 : 0);
      const reason = sameArtist ? 'Same artist' : `Shared genre · ${seed.album.genre}`;
      const existing = candidates.get(key);
      if (!existing || score > existing.score) {
        candidates.set(key, { album, score, reason, anchorId: String(seed.album.id) });
      }
    }
  }

  const discoveryRecords = [...candidates.values()]
    .sort((a, b) => b.score - a.score || a.album.title.localeCompare(b.album.title))
    .slice(0, Math.max(0, maxDiscoveries));

  const nodes = new Map();
  const edges = new Map();
  const idPart = (value) => normalizeSearchText(value).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'unknown';
  const addNode = (node) => nodes.set(node.id, node);
  const addEdge = (from, to, type, label) => {
    if (!from || !to || from === to || !nodes.has(from) || !nodes.has(to)) return;
    const id = `${from}|${type}|${to}`;
    if (!edges.has(id)) edges.set(id, { id, from, to, type, label });
  };

  const albumRecords = [
    ...seedRecords.map((record) => ({ ...record, scope: 'archive', reason: '' })),
    ...discoveryRecords.map((record) => ({ ...record, sources: ['House catalogue'], scope: 'catalogue' }))
  ];
  const albumNodeId = (album) => `album:${String(album.id || idPart(`${album.artist}-${album.title}`))}`;

  for (const record of albumRecords) {
    const { album } = record;
    const albumId = albumNodeId(album);
    addNode({
      id: albumId,
      type: 'album',
      label: album.title,
      album,
      scope: record.scope,
      sources: record.sources || [],
      rating: record.rating || 0,
      date: record.date || '',
      reason: record.reason || '',
      artist: album.artist,
      genre: album.genre || '',
      year: album.year || ''
    });

    const artistId = `artist:${idPart(album.artist)}`;
    if (!nodes.has(artistId)) {
      addNode({ id: artistId, type: 'artist', label: album.artist, scope: 'metadata' });
    }
    addEdge(albumId, artistId, 'by-artist', 'Same artist');

    if (album.genre) {
      const genreId = `genre:${idPart(album.genre)}`;
      if (!nodes.has(genreId)) addNode({ id: genreId, type: 'genre', label: album.genre, scope: 'metadata' });
      addEdge(albumId, genreId, 'catalog-genre', `Shared genre · ${album.genre}`);
    }

    const decade = albumDecade(album);
    if (decade) {
      const decadeId = `decade:${idPart(decade)}`;
      if (!nodes.has(decadeId)) addNode({ id: decadeId, type: 'decade', label: decade, scope: 'metadata' });
      addEdge(albumId, decadeId, 'release-decade', `Release decade · ${decade}`);
    }

    if (record.scope === 'catalogue' && record.anchorId) {
      addEdge(albumId, albumNodeId({ id: record.anchorId }), 'catalogue-match', record.reason);
    }
  }

  for (const item of userTracks) {
    const trackId = `track:${albumNodeId(item.album).slice(6)}:${idPart(item.title)}`;
    addNode({ id: trackId, type: 'track', label: item.title, scope: 'listener-note', album: item.album, note: item.source });
    addEdge(trackId, albumNodeId(item.album), 'standout-track', 'Standout track from your diary note');
  }

  if (favName) {
    const id = `artist:${idPart(favName)}`;
    if (!nodes.has(id)) addNode({ id, type: 'artist', label: favName, scope: 'signature' });
    let hasPersonalSignatureRecord = false;
    for (const seed of seedRecords) {
      if (normalizeSearchText(seed.album.artist) === normalizeSearchText(favName)) {
        hasPersonalSignatureRecord = true;
        addEdge(albumNodeId(seed.album), id, 'signature-artist', 'Your signature artist');
      }
    }
    // A chosen signature artist is an explicit user signal. Show at most two
    // actual in-catalog records as context, without implying they were heard.
    if (!hasPersonalSignatureRecord) {
      const context = catalog.filter((album) => albumArtist(album) === normalizeSearchText(favName)).slice(0, 2);
      for (const album of context) {
        const albumId = albumNodeId(album);
        if (!nodes.has(albumId)) {
          addNode({ id: albumId, type: 'album', label: album.title, album, scope: 'catalogue', sources: ['House catalogue'], reason: 'Your signature artist', artist: album.artist, genre: album.genre || '', year: album.year || '' });
        }
        addEdge(albumId, id, 'signature-artist', 'Your signature artist');
        if (album.genre) {
          const genreId = `genre:${idPart(album.genre)}`;
          if (!nodes.has(genreId)) addNode({ id: genreId, type: 'genre', label: album.genre, scope: 'metadata' });
          addEdge(albumId, genreId, 'catalog-genre', `Shared genre · ${album.genre}`);
        }
        const decade = albumDecade(album);
        if (decade) {
          const decadeId = `decade:${idPart(decade)}`;
          if (!nodes.has(decadeId)) addNode({ id: decadeId, type: 'decade', label: decade, scope: 'metadata' });
          addEdge(albumId, decadeId, 'release-decade', `Release decade · ${decade}`);
        }
      }
    }
  }

  return {
    nodes: [...nodes.values()],
    edges: [...edges.values()],
    archiveCount: seedRecords.length,
    catalogueCount: [...nodes.values()].filter((node) => node.type === 'album' && node.scope === 'catalogue').length,
    hasPersonalData: seedRecords.length > 0 || Boolean(favName)
  };
}

function reasonFor(album, profile) {
  const reasons = [];
  const artistWeight = profile.artistWeights[album.artist] || 0;
  const genreWeight = profile.genreWeights[album.genre] || 0;
  const eraWeight = profile.eraWeights[decadeOf(album.year)] || 0;
  const room = roomForAlbum(album);
  const roomWeight = room ? profile.roomWeights?.[room.id] || 0 : 0;

  if (artistWeight > 0.4) reasons.push(`More from ${album.artist}`);
  if (room && roomWeight > 0.42) reasons.push(`${room.title} mood`);
  if (genreWeight > 0.35) reasons.push(`${album.genre} thread`);
  if (eraWeight > 0.45) reasons.push(`${decadeOf(album.year)} streak`);
  if (reasons.length < 2) reasons.push(`Inside the ${room?.title || album.genre || 'house'} room`);
  return reasons.slice(0, 2);
}

/**
 * Explainable catalog recommendations. Unseen records lead; logged and saved
 * records only fill the tail so the rail never feels like a repeat shelf.
 */
export function recommendAlbums({
  catalog = CATALOG_ALBUMS,
  featured = FEATURED_ALBUMS,
  logs = {},
  saved = {},
  picks = {},
  fav = null,
  recentSearches = [],
  roomId = 'all',
  limit = 8
} = {}) {
  const profile = buildTasteProfile({ logs, saved, picks, fav, recentSearches, catalog });
  const loggedIds = new Set(Object.keys(logs).map(String));
  const savedIds = new Set(Object.keys(saved).map(String));
  const pool =
    roomId && roomId !== 'all'
      ? catalog.filter((album) => roomForAlbum(album)?.id === roomId)
      : catalog;

  if (profile.coldStart && (!roomId || roomId === 'all')) {
    const opening = [
      ...featured.slice(0, Math.min(4, limit)).map((album) => ({
        album,
        score: 100 - featured.findIndex((item) => item.id === album.id),
        affinity: 100,
        reasons: ['House opening pick']
      })),
      ...pool
        .filter((album) => !featured.some((item) => item.id === album.id))
        .slice(0, Math.max(0, limit - 4))
        .map((album) => ({
          album,
          score: 10,
          affinity: 68,
          reasons: [`${roomForAlbum(album)?.title || 'Archive'} · place to start`]
        }))
    ].slice(0, limit);
    return { items: opening, profile, coldStart: true };
  }

  const scored = pool
    .filter((album) => !loggedIds.has(String(album.id)) && !savedIds.has(String(album.id)))
    .map((album) => {
      const artistScore = (profile.artistWeights[album.artist] || 0) * 4.0;
      const genreScore = (profile.genreWeights[album.genre] || 0) * 2.8;
      const room = roomForAlbum(album);
      const roomScore = room ? (profile.roomWeights?.[room.id] || 0) * 1.9 : 0;
      const eraScore = (profile.eraWeights[decadeOf(album.year)] || 0) * 1.35;
      const featureBonus = featured.some((item) => item.id === album.id) ? 0.45 : 0;
      const roomFilterBonus = roomId && roomId !== 'all' ? 1.5 : 0;
      const score = artistScore + genreScore + roomScore + eraScore + featureBonus + roomFilterBonus;
      const reasons = profile.coldStart && room
        ? [`${room.title} room`, `${album.genre} · ${album.year}`]
        : reasonFor(album, profile);
      return {
        album,
        score,
        reasons
      };
    })
    .filter((item) => item.score > 0.25)
    .sort((a, b) => b.score - a.score || a.album.id - b.album.id);

  let items = scored.slice(0, limit);

  if (items.length < limit) {
    const seen = new Set(items.map((item) => item.album.id));
    const revisit = pool
      .filter((album) => loggedIds.has(String(album.id)) || savedIds.has(String(album.id)))
      .map((album) => {
        const entry = logs[album.id];
        return {
          album,
          score: entry ? 1 + Number(entry.rating) / 10 : 0.8,
          reasons: [entry ? 'A record you rated highly' : 'Already in your saved shelf'],
          revisit: true
        };
      })
      .filter((item) => !seen.has(item.album.id))
      .sort((a, b) => b.score - a.score);
    items = [...items, ...revisit].slice(0, limit);
  }

  const maxScore = Math.max(0.0001, ...items.map((item) => item.score));
  items = items.map((item) => ({
    ...item,
    affinity: clamp(Math.round((item.score / maxScore) * 96), 24, 99)
  }));

  return { items, profile, coldStart: profile.coldStart };
}

/**
 * Neighbouring records for an album dialog (Sonic Neighbourhoods). Same artist,
 * listening room, genre and nearby years win; the listener's own rating gives a nudge.
 */
export function similarAlbums(album, catalog = CATALOG_ALBUMS, logs = {}, limit = 4) {
  if (!album?.id) return [];
  const year = Number(album.year) || 0;
  const sourceRoom = roomForAlbum(album);

  return catalog
    .filter((item) => item.id !== album.id)
    .map((item) => {
      let score = 0;
      const itemRoom = roomForAlbum(item);
      const sameArtist = item.artist === album.artist;
      const sameGenre = item.genre === album.genre;
      const sameRoom = Boolean(sourceRoom && itemRoom && sourceRoom.id === itemRoom.id);

      if (sameArtist) score += 4;
      if (sameGenre) score += 2.6;
      if (sameRoom) score += 1.75;
      if (year && item.year) score += Math.max(0, 2.2 - Math.abs(Number(item.year) - year) / 6);
      if (logs[item.id]?.rating >= 4) score += 0.4;

      const reason = sameArtist
        ? 'Same artist'
        : sameRoom && sourceRoom
          ? `${sourceRoom.title} room`
          : sameGenre
            ? `Same thread · ${item.genre}`
            : `${item.year} nearby`;

      return {
        album: item,
        score,
        reason,
        roomTitle: itemRoom?.title || ''
      };
    })
    .filter((item) => item.score > 2)
    .sort((a, b) => b.score - a.score || a.album.title.localeCompare(b.album.title))
    .slice(0, limit);
}

/**
 * Diary analytics: streaks, genre split, rating distribution and a compact
 * activity heatmap for the diary header.
 */
export function listeningStats({ logs = {}, saved = {}, picks = {}, fav = null } = {}) {
  const entries = Object.values(logs)
    .filter((entry) => entry?.album && Number.isFinite(Number(entry.rating)))
    .sort((a, b) => String(b.date).localeCompare(String(a.date)));

  const count = entries.length;
  if (!count) {
    return {
      count: 0,
      avg: '0.0',
      topArtist: null,
      topGenre: null,
      streak: 0,
      longestStreak: 0,
      heatmap: buildHeatmap(new Map()),
      genres: [],
      decades: [],
      topArtists: [],
      ratings: [5, 4, 3, 2, 1].map((n) => ({ n, count: 0, percent: 0 })),
      months: [],
      firstLog: '',
      lastLog: '',
      savedCount: Object.keys(saved).length,
      pickCount: Object.values(picks).reduce((sum, list) => sum + (Array.isArray(list) ? list.length : 0), 0),
      signature: fav?.name || ''
    };
  }

  const byDay = new Map();
  const genreCount = {};
  const artistCount = {};
  const decadeCount = {};
  const monthCount = {};
  let ratingTotal = 0;
  const ratingCount = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };

  for (const entry of entries) {
    const rating = Math.round(clamp(Number(entry.rating), 1, 5));
    ratingTotal += rating;
    ratingCount[rating] += 1;

    const key = dayKey(entry.date);
    if (key) byDay.set(key, (byDay.get(key) || 0) + 1);

    if (entry.album.genre) genreCount[entry.album.genre] = (genreCount[entry.album.genre] || 0) + 1;
    if (entry.album.artist) artistCount[entry.album.artist] = (artistCount[entry.album.artist] || 0) + 1;
    const decade = decadeOf(entry.album.year);
    if (decade) decadeCount[decade] = (decadeCount[decade] || 0) + 1;
    const month = String(entry.date).slice(0, 7);
    if (/^\d{4}-\d{2}$/.test(month)) monthCount[month] = (monthCount[month] || 0) + 1;
  }

  const dayKeys = [...byDay.keys()].sort();
  let longestStreak = 1;
  let running = 1;
  for (let i = 1; i < dayKeys.length; i += 1) {
    const previous = new Date(`${dayKeys[i - 1]}T12:00:00`);
    const current = new Date(`${dayKeys[i]}T12:00:00`);
    if (Math.round((current - previous) / 86400000) === 1) {
      running += 1;
      longestStreak = Math.max(longestStreak, running);
    } else {
      running = 1;
    }
  }

  // Current streak: today, or yesterday when today has not been logged yet.
  let streak = 0;
  const cursor = new Date();
  cursor.setHours(12, 0, 0, 0);
  if (!byDay.has(dayKey(cursor))) cursor.setDate(cursor.getDate() - 1);
  while (byDay.has(dayKey(cursor)) && streak < 400) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  const genreTotal = Object.values(genreCount).reduce((sum, value) => sum + value, 0) || 1;
  const maxGenre = Math.max(1, ...Object.values(genreCount));

  return {
    count,
    avg: (ratingTotal / count).toFixed(1),
    topArtist: sortedTop(artistCount, 1)[0]?.name || null,
    topGenre: sortedTop(genreCount, 1)[0]?.name || null,
    streak,
    longestStreak,
    heatmap: buildHeatmap(byDay),
    genres: Object.entries(genreCount)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([name, value]) => ({
        name,
        count: value,
        percent: Math.round((value / genreTotal) * 100),
        bar: Math.round((value / maxGenre) * 100)
      })),
    decades: sortedTop(decadeCount, 4).map((item) => ({
      name: item.name,
      count: item.weight
    })),
    topArtists: sortedTop(artistCount, 5).map((item) => ({
      name: item.name,
      count: item.weight
    })),
    ratings: [5, 4, 3, 2, 1].map((n) => ({
      n,
      count: ratingCount[n],
      percent: Math.round((ratingCount[n] / count) * 100)
    })),
    months: Object.entries(monthCount)
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([key, value]) => ({ key, count: value })),
    firstLog: entries[entries.length - 1]?.date || '',
    lastLog: entries[0]?.date || '',
    savedCount: Object.keys(saved).length,
    pickCount: Object.values(picks).reduce((sum, list) => sum + (Array.isArray(list) ? list.length : 0), 0),
    signature: fav?.name || ''
  };
}

function buildHeatmap(byDay) {
  const days = [];
  const cursor = new Date();
  cursor.setHours(12, 0, 0, 0);
  cursor.setDate(cursor.getDate() - 90);

  for (let i = 0; i < 91; i += 1) {
    const key = dayKey(cursor);
    const count = byDay.get(key) || 0;
    days.push({
      key,
      count,
      level: count === 0 ? 0 : count === 1 ? 1 : count === 2 ? 2 : count === 3 ? 3 : 4,
      label: cursor.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
    });
    cursor.setDate(cursor.getDate() + 1);
  }
  return days;
}

/**
 * Group activity into humane day buckets for the feed timeline.
 */
export function groupActivityByDay(activity = [], maxGroups = 9) {
  const sorted = [...activity].sort((a, b) => Number(b.ts) - Number(a.ts));
  const groups = [];
  const todayKey = dayKey(new Date());
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayKey = dayKey(yesterday);

  for (const item of sorted) {
    const key = dayKey(item.ts);
    let group = groups[groups.length - 1];
    if (!group || group.key !== key) {
      group = {
        key,
        label:
          key === todayKey
            ? 'Today'
            : key === yesterdayKey
              ? 'Yesterday'
              : new Date(item.ts).toLocaleDateString(undefined, {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'long'
                }),
        items: []
      };
      groups.push(group);
    }
    group.items.push(item);
    if (groups.length >= maxGroups) break;
  }
  return groups;
}

export function tasteLabel(profile) {
  if (!profile || profile.coldStart) return 'Open archive';
  const genre = profile.topGenres[0]?.name;
  const era = profile.topEras[0]?.name;
  if (genre && era) return `${genre} · ${era}`;
  return genre || 'Open archive';
}

export { dayKey, decadeOf };
