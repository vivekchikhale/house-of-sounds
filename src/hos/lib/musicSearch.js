import { requestJSON, upgradeArtwork } from './api.js';
import { expandSearchAliases, normalizeSearchText, rankMusicResults } from './search.js';

const CACHE_TTL = 5 * 60 * 1000;
const CACHE_LIMIT = 60;
const resultCache = new Map();

function baseEditionKey(title = '', artist = '') {
  const cleanTitle = normalizeSearchText(title)
    .replace(/\b(deluxe|expanded|anniversary|remaster(?:ed)?|edition|explicit|bonus track version)\b/g, '')
    .trim();
  const cleanArtist = normalizeSearchText(artist);
  return `${cleanTitle}::${cleanArtist}`;
}

/** Map only relationships supplied together by Apple's search response, controlling duplicate editions. */
export function mapAppleMusicResults({ artists = [], albums = [], songs = [] } = {}) {
  return {
    artists: uniqueBy(artists
      .filter((item) => item?.artistId && item.artistName)
      .map((item, index) => ({
        id: `apple-artist-${item.artistId}`,
        artistId: item.artistId,
        name: item.artistName,
        genre: item.primaryGenreName || 'Artist',
        appleUrl: item.artistLinkUrl || '',
        providerRank: index + 1,
        source: 'Apple Music'
      })), (item) => String(item.artistId)),
    albums: uniqueBy(albums
      .filter((item) => item?.collectionId && item.collectionName && item.artistName)
      .map((item, index) => ({
        id: `apple-album-${item.collectionId}`,
        title: item.collectionName,
        artist: item.artistName,
        artistId: item.artistId || null,
        year: (item.releaseDate || '').slice(0, 4),
        genre: item.primaryGenreName || 'Music',
        cover: upgradeArtwork(item.artworkUrl100),
        appleUrl: item.collectionViewUrl || '',
        appleCollectionId: item.collectionId,
        providerRank: index + 1,
        source: 'Apple Music'
      })), (item) => baseEditionKey(item.title, item.artist)),
    songs: uniqueBy(songs
      .filter((item) => item?.trackId && item.trackName && item.artistName)
      .map((item, index) => ({
        id: `apple-track-${item.trackId}`,
        trackId: item.trackId,
        title: item.trackName,
        artist: item.artistName,
        artistId: item.artistId || null,
        album: item.collectionName || 'Single',
        albumId: item.collectionId || null,
        genre: item.primaryGenreName || 'Song',
        year: (item.releaseDate || '').slice(0, 4),
        cover: upgradeArtwork(item.artworkUrl100),
        durationMs: Number.isFinite(item.trackTimeMillis) ? item.trackTimeMillis : null,
        previewUrl: item.previewUrl || '',
        appleUrl: item.trackViewUrl || '',
        providerRank: index + 1,
        source: 'Apple Music'
      })), (item) => `${normalizeSearchText(item.title)}::${normalizeSearchText(item.artist)}`)
  };
}

/** Public, credential-free Apple catalog adapter. */
export async function searchAppleMusic(query, { signal, country = 'in' } = {}) {
  const q = String(query || '').trim();
  const normalized = normalizeSearchText(q);
  const region = /^[a-z]{2}$/i.test(country) ? country.toLowerCase() : 'us';
  if (normalized.length < 2) {
    return { ...mapAppleMusicResults(), errors: [], offline: false };
  }

  const cacheKey = `${region}:${normalized}`;
  const cached = resultCache.get(cacheKey);
  if (cached && Date.now() - cached.time < CACHE_TTL) {
    resultCache.delete(cacheKey);
    resultCache.set(cacheKey, cached);
    return { ...cached.results, fromCache: true };
  }

  const expandedTerms = expandSearchAliases(normalized);
  const queryTerm = expandedTerms[expandedTerms.length - 1] || q;
  const term = encodeURIComponent(queryTerm);
  const entities = [
    ['artists', `https://itunes.apple.com/search?term=${term}&entity=musicArtist&limit=15&country=${region}`],
    ['albums', `https://itunes.apple.com/search?term=${term}&entity=album&limit=60&country=${region}`],
    ['songs', `https://itunes.apple.com/search?term=${term}&entity=song&limit=60&country=${region}`]
  ];
  const responses = await Promise.allSettled(
    entities.map(([, url]) => requestJSON(url, signal))
  );
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');

  const raw = {};
  const errors = [];
  responses.forEach((response, index) => {
    const key = entities[index][0];
    if (response.status === 'fulfilled' && Array.isArray(response.value?.results)) {
      raw[key] = response.value.results;
    } else {
      raw[key] = [];
      errors.push(key);
    }
  });

  const mapped = mapAppleMusicResults(raw);
  // Apple's artist directory carries no image or popularity figure. How many of
  // the returned albums and songs belong to an artist is the catalogue signal
  // used to place the intended artist above namesakes; their own sleeve stands
  // in as the thumbnail.
  const presence = new Map();
  for (const item of [...mapped.albums, ...mapped.songs]) {
    if (!item.artistId) continue;
    const entry = presence.get(item.artistId) || { count: 0, artwork: '' };
    entry.count += 1;
    if (!entry.artwork && item.cover) entry.artwork = item.cover;
    presence.set(item.artistId, entry);
  }
  mapped.artists = mapped.artists.map((artist) => ({
    ...artist,
    catalogMatches: presence.get(artist.artistId)?.count || 0,
    artwork: presence.get(artist.artistId)?.artwork || ''
  }));
  const results = {
    artists: rankMusicResults(mapped.artists, q, 'artist').slice(0, 10),
    albums: rankMusicResults(mapped.albums, q, 'album').slice(0, 60),
    songs: rankMusicResults(mapped.songs, q, 'track').slice(0, 60),
    errors,
    offline: errors.length === entities.length
  };

  if (!signal?.aborted && !results.offline) {
    resultCache.set(cacheKey, { time: Date.now(), results });
    while (resultCache.size > CACHE_LIMIT) {
      resultCache.delete(resultCache.keys().next().value);
    }
  }
  return results;
}

function uniqueBy(items, keyOf) {
  const seen = new Set();
  return items.filter((item) => {
    const key = keyOf(item);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
