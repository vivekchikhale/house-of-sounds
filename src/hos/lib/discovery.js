import { requestJSON, upgradeArtwork } from './api.js';
import { normalizeSearchText } from './search.js';
import { searchAppleMusic } from './musicSearch.js';

/**
 * Catalogue discovery helpers.
 *
 * Everything here reads Apple's public, credential-free catalogue endpoints
 * (iTunes top-album feeds and iTunes Lookup). Nothing is invented: a row or
 * a match only exists when the provider returned it, and every "reason"
 * string is built from fields the provider supplied. Personal records stay
 * in the diary/saved stores; these results are never written there unless
 * the listener logs or saves one.
 */

/** Apple storefront genre ids accepted by the top-album feed. */
export const APPLE_GENRES = [
  { id: '15', label: 'R&B / Soul' },
  { id: '18', label: 'Hip-Hop / Rap' },
  { id: '20', label: 'Alternative' },
  { id: '14', label: 'Pop' },
  { id: '21', label: 'Rock' },
  { id: '7', label: 'Electronic' },
  { id: '11', label: 'Jazz' },
  { id: '5', label: 'Classical' },
  { id: '10', label: 'Singer/Songwriter' },
  { id: '12', label: 'Latin' },
  { id: '24', label: 'Reggae' },
  { id: '19', label: 'Worldwide' },
  { id: '6', label: 'Country' },
  { id: '2', label: 'Blues' },
  { id: '16', label: 'Soundtrack' }
];

/** Storefronts used for the "Around the world" row. */
export const WORLD_STOREFRONTS = [
  { id: 'us', label: 'the United States' },
  { id: 'gb', label: 'the United Kingdom' },
  { id: 'jp', label: 'Japan' },
  { id: 'br', label: 'Brazil' },
  { id: 'ng', label: 'Nigeria' },
  { id: 'kr', label: 'South Korea' },
  { id: 'fr', label: 'France' },
  { id: 'mx', label: 'Mexico' },
  { id: 'za', label: 'South Africa' },
  { id: 'de', label: 'Germany' },
  { id: 'au', label: 'Australia' },
  { id: 'es', label: 'Spain' },
  { id: 'in', label: 'India' },
  { id: 'it', label: 'Italy' }
];

const FEED_TTL = 30 * 60 * 1000;
const memory = new Map();
const inflight = new Map();

function readSession(key) {
  try {
    const raw = globalThis.sessionStorage?.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && Date.now() - parsed.time < FEED_TTL ? parsed.value : null;
  } catch {
    return null;
  }
}

function writeSession(key, value) {
  try {
    globalThis.sessionStorage?.setItem(key, JSON.stringify({ time: Date.now(), value }));
  } catch {
    /* storage full or unavailable: the in-memory cache still applies */
  }
}

/** Cache + in-flight de-duplication so switching sections never refetches. */
async function cached(key, loader) {
  const hit = memory.get(key);
  if (hit && Date.now() - hit.time < FEED_TTL) return hit.value;
  const stored = readSession(key);
  if (stored) {
    memory.set(key, { time: Date.now(), value: stored });
    return stored;
  }
  if (inflight.has(key)) return inflight.get(key);
  const pending = loader()
    .then((value) => {
      memory.set(key, { time: Date.now(), value });
      writeSession(key, value);
      return value;
    })
    .finally(() => inflight.delete(key));
  inflight.set(key, pending);
  return pending;
}

const safeRegion = (region) => (/^[a-z]{2}$/i.test(region || '') ? region.toLowerCase() : 'us');

/** Map one iTunes RSS entry to the app's album shape. Returns null when incomplete. */
export function mapFeedEntry(entry) {
  const appleId = entry?.id?.attributes?.['im:id'] || '';
  const title = entry?.['im:name']?.label || '';
  const artist = entry?.['im:artist']?.label || '';
  if (!appleId || !title || !artist) return null;
  const images = Array.isArray(entry?.['im:image']) ? entry['im:image'] : [];
  const links = Array.isArray(entry?.link) ? entry.link : entry?.link ? [entry.link] : [];
  const page = links.find((link) => link?.attributes?.rel === 'alternate') || links[0];
  const releaseDate = String(entry?.['im:releaseDate']?.label || '');
  return {
    id: `apple-album-${appleId}`,
    appleCollectionId: Number(appleId) || appleId,
    title,
    artist,
    artistId: Number(/\/(\d+)(?:\?|$)/.exec(entry?.['im:artist']?.attributes?.href || '')?.[1]) || null,
    year: releaseDate.slice(0, 4),
    releaseDate: releaseDate.slice(0, 10),
    genre: entry?.category?.attributes?.label || 'Music',
    genreId: entry?.category?.attributes?.['im:id'] || '',
    cover: String(images[images.length - 1]?.label || '').replace(/\/\d+x\d+bb\.(png|jpg)$/, '/600x600bb.jpg'),
    appleUrl: page?.attributes?.href || entry?.id?.label || '',
    source: 'Apple Music'
  };
}

/** Top albums for a storefront, optionally narrowed to one Apple genre. */
export async function fetchTopAlbums({ region = 'us', genreId = '', limit = 50, signal } = {}) {
  const country = safeRegion(region);
  const size = Math.max(1, Math.min(100, limit));
  const genrePart = genreId ? `/genre=${encodeURIComponent(genreId)}` : '';
  const key = `hos-feed:${country}:${genreId || 'all'}:${size}`;
  return cached(key, async () => {
    const data = await requestJSON(
      `https://itunes.apple.com/${country}/rss/topalbums/limit=${size}${genrePart}/json`,
      signal
    );
    const raw = data?.feed?.entry;
    const entries = Array.isArray(raw) ? raw : raw ? [raw] : [];
    const seen = new Set();
    return entries
      .map(mapFeedEntry)
      .filter((album) => album && !seen.has(album.id) && seen.add(album.id));
  });
}

/** Albums released within `days`, newest first. Pure. */
export function recentReleases(albums = [], days = 45, now = Date.now()) {
  const floor = now - days * 86400000;
  return albums
    .filter((album) => {
      const time = Date.parse(album?.releaseDate || '');
      return Number.isFinite(time) && time >= floor && time <= now + 86400000;
    })
    .sort((a, b) => Date.parse(b.releaseDate) - Date.parse(a.releaseDate));
}

/** Albums released at least `years` ago that still chart: long-standing records. Pure. */
export function enduringRecords(albums = [], years = 10, now = Date.now()) {
  const ceiling = new Date(now).getFullYear() - years;
  return albums.filter((album) => Number(album?.year) > 0 && Number(album.year) <= ceiling);
}

const NON_STUDIO_TITLE = /\b(soundtrack|motion picture|original score|original series|music from|ost|symphon(?:y|ies)|concertos?|sonatas?|greatest hits|best of|essentials?|anthology|collection|complete|hits|compilation|karaoke|tribute|chanting|mantras?|meditation|lullab(?:y|ies)|sleep|nursery|workout|live (?:at|in|from)|unplugged|vol|volume|ep|single|instrumentals?|jukebox|mashup|mixtape vol)\b/;
const NON_STUDIO_GENRE = /\b(soundtrack|classical|children|kids|spoken|comedy|karaoke|fitness|new age|devotional|instrumental|holiday|christmas|opera|easy listening)\b/;
const NON_STUDIO_ARTIST = /\b(various artists|orchestra|philharmonic|ensemble|choir|cast|karaoke)\b/;

/**
 * True for an album released under a recording artist or group's own name.
 * Soundtracks, classical sets, compilations, EPs and similar bundles return false.
 * Used only to curate editorial shelves; catalogue search never applies it. Pure.
 */
export function isArtistLedAlbum(album) {
  if (!album?.title || !album?.artist) return false;
  const title = normalizeSearchText(album.title);
  const artist = normalizeSearchText(album.artist);
  const genre = normalizeSearchText(album.genre || '');
  if (NON_STUDIO_TITLE.test(title)) return false;
  if (NON_STUDIO_GENRE.test(genre)) return false;
  if (NON_STUDIO_ARTIST.test(artist)) return false;
  return true;
}

/**
 * Long-standing records for the "Some records stay" shelf. Takes one or more
 * chart lists (one per storefront). Keeps albums at least `years` old that are
 * artist-led, one per artist, and orders them by how many of those charts they
 * are on today, then by their best position. Nothing is scored by hand. Pure.
 */
export function curateEnduring(charts = [], years = 10, now = Date.now()) {
  const lists = Array.isArray(charts[0]) ? charts : [charts];
  const found = new Map();
  lists.forEach((list) => {
    const seenHere = new Set();
    (list || []).forEach((album, index) => {
      if (!isArtistLedAlbum(album)) return;
      const key = editionKey(album.title, album.artist);
      if (seenHere.has(key)) return;
      seenHere.add(key);
      const entry = found.get(key) || { album, charts: 0, best: index };
      entry.charts += 1;
      entry.best = Math.min(entry.best, index);
      found.set(key, entry);
    });
  });
  const old = new Set(enduringRecords([...found.values()].map((entry) => entry.album), years, now));
  const seenArtists = new Set();
  return [...found.values()]
    .filter((entry) => old.has(entry.album))
    .sort((a, b) => b.charts - a.charts || a.best - b.best)
    .filter((entry) => {
      const artist = normalizeSearchText(entry.album.artist);
      if (seenArtists.has(artist)) return false;
      seenArtists.add(artist);
      return true;
    })
    .map((entry) => entry.album);
}

/**
 * Major records of the moment: artist-led albums released in the last `years`
 * years (and already out) that are on at least `minCharts` of the given
 * storefront charts. Ordered by chart count, then best position, one per
 * artist. Each album gains `chartCount`. Pure.
 */
export function curateContemporary(charts = [], { years = 3, minCharts = 2, now = Date.now() } = {}) {
  const lists = Array.isArray(charts[0]) ? charts : [charts];
  const floor = now - years * 365.25 * 86400000;
  const found = new Map();
  lists.forEach((list) => {
    const seenHere = new Set();
    (list || []).forEach((album, index) => {
      if (!isArtistLedAlbum(album)) return;
      const time = Date.parse(album.releaseDate || '');
      if (!Number.isFinite(time) || time < floor || time > now) return;
      const key = editionKey(album.title, album.artist);
      if (seenHere.has(key)) return;
      seenHere.add(key);
      const entry = found.get(key) || { album, charts: 0, best: index };
      entry.charts += 1;
      entry.best = Math.min(entry.best, index);
      found.set(key, entry);
    });
  });
  const need = Math.min(minCharts, lists.filter((list) => list?.length).length || 1);
  const seenArtists = new Set();
  return [...found.values()]
    .filter((entry) => entry.charts >= need)
    .sort((a, b) => b.charts - a.charts || a.best - b.best)
    .filter((entry) => {
      const artist = normalizeSearchText(entry.album.artist);
      if (seenArtists.has(artist)) return false;
      seenArtists.add(artist);
      return true;
    })
    .map((entry) => ({ ...entry.album, chartCount: entry.charts }));
}

const editionKey = (title = '', artist = '') =>
  `${normalizeSearchText(title).replace(/\b(deluxe|expanded|anniversary|remaster(?:ed)?|edition|explicit|bonus track version|version)\b/g, '').replace(/\s+/g, ' ').trim()}::${normalizeSearchText(artist)}`;

/** The diary's own copy of an album when it is already logged under another id or edition. */
export function findLoggedAlbum(album, logs = {}) {
  if (!album || album.mediaType === 'song') return null;
  if (logs[album.id]) return logs[album.id].album || null;
  const key = editionKey(album.title, album.artist);
  for (const entry of Object.values(logs)) {
    const record = entry?.album || entry?.record;
    if (record && record.mediaType !== 'song' && entry.mediaType !== 'song' && editionKey(record.title, record.artist) === key) return record;
  }
  return null;
}

/** True when a catalogue album already has a diary entry (by id or same title/artist). */
export function isAlbumLogged(album, logs = {}) {
  if (!album) return false;
  if (logs[album.id]) return true;
  const key = editionKey(album.title, album.artist);
  return Object.values(logs).some((entry) => {
    const record = entry?.album || entry?.record;
    return record && record.mediaType !== 'song' && editionKey(record.title, record.artist) === key;
  });
}

function mapCollection(item) {
  if (!item?.collectionId || !item.collectionName || !item.artistName) return null;
  return {
    id: `apple-album-${item.collectionId}`,
    appleCollectionId: item.collectionId,
    title: item.collectionName,
    artist: item.artistName,
    artistId: item.artistId || null,
    year: String(item.releaseDate || '').slice(0, 4),
    releaseDate: String(item.releaseDate || '').slice(0, 10),
    genre: item.primaryGenreName || 'Music',
    trackCount: item.trackCount || 0,
    cover: upgradeArtwork(item.artworkUrl100),
    appleUrl: item.collectionViewUrl || '',
    source: 'Apple Music'
  };
}

/** Split "A, B & C" / "A feat. B" artist credits into individual names. Pure. */
export function splitCredits(credit = '') {
  return String(credit)
    .split(/\s*(?:,|&| feat\. | featuring | with | x )\s*/i)
    .map((name) => name.trim())
    .filter(Boolean);
}

/** Guest artists credited on a tracklist, most-credited first. Pure. */
export function collaboratorsFromTracks(tracks = [], albumArtist = '') {
  const own = new Set(splitCredits(albumArtist).map(normalizeSearchText));
  own.add(normalizeSearchText(albumArtist));
  const counts = new Map();
  for (const track of tracks) {
    const names = new Set(splitCredits(track?.artistName || ''));
    const featured = /\((?:feat\.|featuring|with)\s+([^)]+)\)/i.exec(track?.trackName || '');
    if (featured) splitCredits(featured[1]).forEach((name) => names.add(name));
    for (const name of names) {
      const key = normalizeSearchText(name);
      if (!key || own.has(key)) continue;
      const entry = counts.get(key) || { name, tracks: [] };
      entry.tracks.push(track.trackName);
      counts.set(key, entry);
    }
  }
  return [...counts.values()].sort((a, b) => b.tracks.length - a.tracks.length);
}

const isFullAlbum = (album) => !/\b(single|- ep)\b/i.test(album.title) && (album.trackCount || 0) >= 5;

/**
 * Related records for one seed album. Each group states the provider fact it
 * rests on. No audio analysis is performed or implied.
 */
export async function fetchRelatedToSeed(seed, { signal, region = 'us', logs = {} } = {}) {
  const country = safeRegion(region);
  const groups = [];
  const errors = [];
  let collectionId = seed?.appleCollectionId || null;
  let artistId = seed?.artistId || null;
  let genre = seed?.genre || '';
  let genreId = seed?.genreId || '';
  let year = Number(seed?.year) || 0;
  let tracks = [];

  if (!collectionId && seed?.title) {
    try {
      const term = encodeURIComponent(`${seed.title} ${seed.artist || ''}`.trim());
      const search = await requestJSON(
        `https://itunes.apple.com/search?term=${term}&entity=album&limit=15&country=${country}`,
        signal
      );
      const match = (search?.results || []).find(
        (item) => editionKey(item.collectionName, item.artistName) === editionKey(seed.title, seed.artist)
      );
      if (match) {
        collectionId = match.collectionId;
        artistId = artistId || match.artistId;
      }
    } catch (error) {
      if (error?.name === 'AbortError') throw error;
      errors.push('edition');
    }
  }

  if (collectionId) {
    try {
      const lookup = await requestJSON(
        `https://itunes.apple.com/lookup?id=${encodeURIComponent(collectionId)}&entity=song&limit=200&country=${country}`,
        signal
      );
      const results = lookup?.results || [];
      const collection = results.find((item) => item.wrapperType === 'collection');
      tracks = results.filter((item) => item.wrapperType === 'track');
      artistId = artistId || collection?.artistId || null;
      genre = collection?.primaryGenreName || genre;
      genreId = genreId || appleGenreIdByName(genre);
      year = Number(String(collection?.releaseDate || '').slice(0, 4)) || year;
    } catch (error) {
      if (error?.name === 'AbortError') throw error;
      errors.push('tracks');
    }
  }

  genreId = genreId || appleGenreIdByName(genre);
  const seedKey = editionKey(seed?.title, seed?.artist);
  const used = new Set([seedKey]);
  const take = (albums, limit) => {
    const out = [];
    for (const album of albums) {
      const key = editionKey(album.title, album.artist);
      if (used.has(key)) continue;
      used.add(key);
      out.push({ ...album, logged: isAlbumLogged(album, logs) });
      if (out.length >= limit) break;
    }
    return out;
  };

  // 1. Same artist, nearest in time to the seed.
  if (artistId) {
    try {
      const lookup = await requestJSON(
        `https://itunes.apple.com/lookup?id=${encodeURIComponent(artistId)}&entity=album&limit=60&country=${country}`,
        signal
      );
      const albums = (lookup?.results || [])
        .filter((item) => item.wrapperType === 'collection')
        .map(mapCollection)
        .filter((album) => album && isFullAlbum(album))
        .sort((a, b) => Math.abs((Number(a.year) || 0) - year) - Math.abs((Number(b.year) || 0) - year));
      const items = take(albums, 6).map((album) => {
        const gap = year && Number(album.year) ? Number(album.year) - year : null;
        const when = gap === null ? '' : gap === 0 ? ', released the same year' : `, ${Math.abs(gap)} ${Math.abs(gap) === 1 ? 'year' : 'years'} ${gap > 0 ? 'later' : 'earlier'}`;
        return { ...album, reason: `Also by ${seed.artist}${when}${album.genre === genre ? ` · ${genre}` : album.genre ? ` · filed under ${album.genre}` : ''}` };
      });
      if (items.length) groups.push({ id: 'artist', title: 'Closest matches', note: `Other records by ${seed.artist}, nearest in time first.`, items });
    } catch (error) {
      if (error?.name === 'AbortError') throw error;
      errors.push('artist');
    }
  }

  // 2. Guests credited on the seed's own tracklist.
  const guests = collaboratorsFromTracks(tracks, seed?.artist).slice(0, 4);
  if (guests.length) {
    const settled = await Promise.allSettled(
      guests.map((guest) =>
        requestJSON(
          `https://itunes.apple.com/search?term=${encodeURIComponent(guest.name)}&entity=album&attribute=artistTerm&limit=12&country=${country}`,
          signal
        )
      )
    );
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const items = [];
    settled.forEach((result, index) => {
      if (result.status !== 'fulfilled') return;
      const guest = guests[index];
      const albums = (result.value?.results || [])
        .map(mapCollection)
        .filter((album) => album && isFullAlbum(album) && normalizeSearchText(album.artist) === normalizeSearchText(guest.name));
      take(albums, 2).forEach((album) =>
        items.push({ ...album, reason: `${guest.name} is credited on “${guest.tracks[0]}”${guest.tracks.length > 1 ? ` and ${guest.tracks.length - 1} more` : ''}` })
      );
    });
    if (items.length) groups.push({ id: 'guests', title: 'Related artists', note: 'Records by artists credited on this tracklist.', items });
  }

  // 3. Same Apple genre, currently charting — split by era.
  if (genreId) {
    try {
      const chart = await fetchTopAlbums({ region: country, genreId, limit: 60, signal });
      const sameEra = chart.filter((album) => year && Math.abs((Number(album.year) || 0) - year) <= 4);
      const eraItems = take(sameEra, 6).map((album) => ({
        ...album,
        reason: `${album.genre} · released ${album.year}`
      }));
      if (eraItems.length) groups.push({ id: 'era', title: 'Same shelf, same years', note: `${genre || 'Same genre'} records released within four years of this one.`, items: eraItems });
      const further = take(chart, 8).map((album) => ({
        ...album,
        reason: `On the ${album.genre} album chart now`
      }));
      if (further.length) groups.push({ id: 'genre', title: 'Explore further', note: `More from the ${genre || 'same'} shelf, across eras.`, items: further });
    } catch (error) {
      if (error?.name === 'AbortError') throw error;
      errors.push('genre');
    }
  }

  return { seed: { ...seed, genre, year: year ? String(year) : seed?.year || '' }, groups, errors };
}

/* ------------------------------------------------------------------ */
/* Taste Connections — derived only from the listener's own archive.   */
/* ------------------------------------------------------------------ */

/** Collapse provider genre labels into comparable families. Pure. */
export function genreFamily(genre = '') {
  const g = normalizeSearchText(genre);
  if (!g) return '';
  if (/r b|soul|funk/.test(g)) return 'R&B / Soul';
  if (/hip hop|rap/.test(g)) return 'Hip-Hop';
  if (/alternative|indie/.test(g)) return 'Alternative';
  if (/electro|dance|house|techno/.test(g)) return 'Electronic';
  if (/rock|metal|punk/.test(g)) return 'Rock';
  if (/pop/.test(g)) return 'Pop';
  if (/jazz/.test(g)) return 'Jazz';
  if (/classical/.test(g)) return 'Classical';
  return genre;
}

/** Documented neighbouring families, used only to label an overlap the archive already contains. */
const NEIGHBOURS = {
  'R&B / Soul': ['Hip-Hop', 'Pop', 'Electronic', 'Jazz'],
  'Hip-Hop': ['R&B / Soul', 'Electronic', 'Pop', 'Jazz'],
  Alternative: ['Rock', 'Electronic', 'Pop'],
  Rock: ['Alternative', 'Pop'],
  Pop: ['R&B / Soul', 'Electronic', 'Alternative', 'Hip-Hop', 'Rock'],
  Electronic: ['Pop', 'Alternative', 'Hip-Hop', 'R&B / Soul'],
  Jazz: ['R&B / Soul', 'Hip-Hop', 'Classical'],
  Classical: ['Jazz']
};

function archiveRecords(logs = {}, saved = {}) {
  const records = new Map();
  for (const [id, entry] of Object.entries(logs || {})) {
    const album = entry?.album || entry?.record;
    if (!album?.title || !album?.artist || album.mediaType === 'song' || entry?.mediaType === 'song') continue;
    records.set(String(album.id || id), {
      ...album,
      id: album.id || id,
      logged: true,
      rating: Number(entry.rating) || 0,
      date: entry.date || '',
      mood: entry.mood || '',
      favorite: Boolean(entry.favorite),
      family: genreFamily(album.genre)
    });
  }
  for (const [id, album] of Object.entries(saved || {})) {
    if (!album?.title || !album?.artist || album.mediaType === 'song') continue;
    const key = String(album.id || id);
    if (!records.has(key)) records.set(key, { ...album, id: album.id || id, logged: false, rating: 0, family: genreFamily(album.genre) });
  }
  return [...records.values()];
}

const tally = (items, keyOf) => {
  const counts = new Map();
  for (const item of items) {
    const key = keyOf(item);
    if (!key) continue;
    const entry = counts.get(key) || { name: key, count: 0, albums: [] };
    entry.count += 1;
    entry.albums.push(item);
    counts.set(key, entry);
  }
  return [...counts.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
};

/**
 * Everything the Taste Connections view shows. Each field is empty when the
 * archive cannot support it; `level` tells the UI how much to render.
 */
export function buildTasteConnections({ logs = {}, saved = {} } = {}) {
  const records = archiveRecords(logs, saved);
  const logged = records.filter((record) => record.logged);
  const genres = tally(records, (record) => record.family);
  const artists = tally(records, (record) => record.artist);
  const decades = tally(records, (record) => {
    const year = Number(record.year);
    return year > 0 ? `${Math.floor(year / 10) * 10}s` : '';
  }).sort((a, b) => a.name.localeCompare(b.name));
  const years = records.map((record) => Number(record.year)).filter((year) => year > 0);
  const rated = logged.filter((record) => record.rating > 0);

  // Core albums: highest-rated / favourited first, then artists who recur.
  const artistCount = new Map(artists.map((artist) => [artist.name, artist.count]));
  const core = [...logged]
    .map((record) => ({
      ...record,
      weight: record.rating * 2 + (record.favorite ? 3 : 0) + ((artistCount.get(record.artist) || 1) - 1),
      why: [
        record.rating ? `Rated ${record.rating}/5` : '',
        record.favorite ? 'marked a favourite' : '',
        (artistCount.get(record.artist) || 0) > 1 ? `one of ${artistCount.get(record.artist)} by ${record.artist}` : ''
      ].filter(Boolean).join(' · ')
    }))
    .filter((record) => record.weight > 0)
    .sort((a, b) => b.weight - a.weight || String(b.date).localeCompare(String(a.date)))
    .slice(0, 5);

  // Genre relationships present in the archive.
  const genrePairs = [];
  for (let i = 0; i < genres.length; i += 1) {
    for (let j = i + 1; j < genres.length; j += 1) {
      const a = genres[i];
      const b = genres[j];
      const sharedArtists = [...new Set(a.albums.map((x) => x.artist))].filter((name) => b.albums.some((x) => x.artist === name));
      const neighbours = NEIGHBOURS[a.name]?.includes(b.name);
      if (!sharedArtists.length && !neighbours) continue;
      genrePairs.push({
        a: a.name,
        b: b.name,
        strength: sharedArtists.length * 3 + Math.min(a.count, b.count),
        reason: sharedArtists.length
          ? `${sharedArtists.slice(0, 2).join(' and ')} ${sharedArtists.length === 1 ? 'sits' : 'sit'} in both`
          : 'Neighbouring styles, both on your shelf',
        covers: [a.albums[0], b.albums[0]]
      });
    }
  }
  genrePairs.sort((x, y) => y.strength - x.strength);

  // Unexpected connections: different families, one concrete shared fact.
  const unexpected = [];
  const usedRecords = new Set();
  const passes = [
    (a, b) => (a.year && String(a.year) === String(b.year) ? `Different shelves, same year: both came out in ${a.year}.` : ''),
    (a, b) => (a.mood && a.mood === b.mood ? 'You logged both under the same mood.' : ''),
    (a, b) => (a.rating === 5 && b.rating === 5 ? 'The only thing they share is your five stars.' : '')
  ];
  passes.forEach((reasonFor, pass) => {
    for (let i = 0; i < records.length && unexpected.length < 4; i += 1) {
      for (let j = i + 1; j < records.length && unexpected.length < 4; j += 1) {
        const a = records[i];
        const b = records[j];
        if (!a.family || !b.family || a.family === b.family || a.artist === b.artist) continue;
        if (usedRecords.has(a.id) || usedRecords.has(b.id)) continue;
        const reason = reasonFor(a, b);
        if (!reason) continue;
        usedRecords.add(a.id);
        usedRecords.add(b.id);
        unexpected.push({ a, b, reason });
        if (pass === 2) return; // one ratings-only link at most
      }
    }
  });

  const level = records.length === 0 ? 'empty' : records.length < 3 ? 'starting' : 'ready';
  const top = genres[0];
  const signature = [];
  if (top) signature.push(top.count === records.length && records.length > 1 ? `Everything here sits under ${top.name}.` : `${top.name} leads with ${top.count} of ${records.length} ${records.length === 1 ? 'record' : 'records'}.`);
  if (artists[0]?.count > 1) signature.push(`${artists[0].name} appears ${artists[0].count} times.`);
  if (years.length > 1 && Math.min(...years) !== Math.max(...years)) signature.push(`Releases run from ${Math.min(...years)} to ${Math.max(...years)}.`);
  if (rated.length >= 2) signature.push(`Average rating ${(rated.reduce((sum, r) => sum + r.rating, 0) / rated.length).toFixed(1)} across ${rated.length} rated listens.`);

  return {
    level,
    total: records.length,
    loggedCount: logged.length,
    records,
    genres,
    artists,
    decades,
    yearSpan: years.length ? [Math.min(...years), Math.max(...years)] : null,
    core,
    genrePairs: genrePairs.slice(0, 5),
    unexpected,
    signature,
    topGenre: top?.name || '',
    topArtist: artists[0]?.name || ''
  };
}

/** Apple genre id that best matches a genre family, for "next discovery" lookups. */
export function appleGenreIdFor(family = '') {
  const map = { 'R&B / Soul': '15', 'Hip-Hop': '18', Alternative: '20', Pop: '14', Rock: '21', Electronic: '7', Jazz: '11', Classical: '5' };
  return map[family] || '';
}

const GENRE_NAME_IDS = {
  'r b soul': '15', 'hip hop rap': '18', 'hip hop': '18', rap: '18', alternative: '20', pop: '14', rock: '21',
  electronic: '7', dance: '17', jazz: '11', classical: '5', country: '6', latin: '12', reggae: '24',
  worldwide: '19', world: '19', soundtrack: '16', 'singer songwriter': '10', blues: '2', 'new age': '13',
  'k pop': '51', 'j pop': '27', bollywood: '1263'
};

/** Apple genre id for a provider genre label; empty when the label has no chart of its own. */
export function appleGenreIdByName(name = '') {
  const key = normalizeSearchText(name).replace(/\s+/g, ' ').trim();
  return GENRE_NAME_IDS[key] || appleGenreIdFor(genreFamily(name));
}

/**
 * Order catalogue albums for a typed query such as "blonde frank ocean":
 * results whose title and artist together contain every word come first,
 * exact titles ahead of partial ones, then the provider's own order. Pure.
 */
export function rankAlbumsForQuery(albums = [], query = '') {
  const words = normalizeSearchText(query).split(/\s+/).filter(Boolean);
  if (!words.length) return albums;
  const scored = albums.map((album, index) => {
    const title = normalizeSearchText(album.title);
    const artist = normalizeSearchText(album.artist);
    const both = `${title} ${artist}`;
    const covered = words.filter((word) => both.includes(word)).length;
    const inTitle = words.filter((word) => title.includes(word)).length;
    const inArtist = words.filter((word) => artist.includes(word)).length;
    const q = words.join(' ');
    let score = covered === words.length ? 100 : covered * 10;
    // "blonde frank ocean" → title "blonde" + artist "frank ocean": the cleanest split wins.
    const cleanSplit = [...words.keys()].some((cut) => {
      const head = words.slice(0, cut + 1).join(' ');
      const tail = words.slice(cut + 1).join(' ');
      return tail && ((title === head && artist.includes(tail)) || (title === tail && artist.includes(head)));
    });
    if (cleanSplit) score += 80;
    else if (title === q) score += 40;
    else if (inTitle && inArtist && covered === words.length) score += 30;
    else if (title.startsWith(q)) score += 20;
    if (/\b(single|ep|karaoke|tribute|instrumental)\b/.test(title) && !/\b(single|ep|karaoke|tribute|instrumental)\b/.test(q)) score -= 15;
    return { album, score, index };
  });
  return scored.sort((a, b) => b.score - a.score || a.index - b.index).map((entry) => entry.album);
}

const hasCleanSplit = (albums, words) =>
  albums.some((album) => {
    const title = normalizeSearchText(album.title);
    const artist = normalizeSearchText(album.artist);
    return words.some((_, cut) => {
      const head = words.slice(0, cut + 1).join(' ');
      const tail = words.slice(cut + 1).join(' ');
      return tail && ((title === head && artist.includes(tail)) || (title === tail && artist.includes(head)));
    });
  });

/**
 * Catalogue search used by Discover and Sonic Explorer. Apple's keyword
 * search often misses "album + artist" queries (it returns the artist's
 * singles instead), so when no result splits cleanly into title and artist
 * this also asks for each possible artist's albums and keeps the ones whose
 * title matches the rest of the query. Results are ranked for the typed query.
 */
export async function searchCatalogue(query, { signal, region = 'us' } = {}) {
  const country = safeRegion(region);
  const base = await searchAppleMusic(query, { signal, country });
  const words = normalizeSearchText(query).split(/\s+/).filter(Boolean);
  let albums = base.albums;
  if (words.length >= 2 && words.length <= 5 && !base.offline && !hasCleanSplit(albums, words)) {
    const attempts = [];
    for (let cut = 0; cut < words.length - 1; cut += 1) {
      const head = words.slice(0, cut + 1).join(' ');
      const tail = words.slice(cut + 1).join(' ');
      attempts.push({ artist: tail, title: head }, { artist: head, title: tail });
    }
    // Resolve each candidate artist name to a catalogue artist id, then read
    // that artist's own album list, which is complete where keyword search is not.
    const settled = await Promise.allSettled(
      attempts.slice(0, 6).map(({ artist }) =>
        cached(`hos-artist-albums:${country}:${artist}`, async () => {
          let artistId = base.artists.find((item) => normalizeSearchText(item.name) === artist)?.artistId;
          if (!artistId) {
            const found = await requestJSON(
              `https://itunes.apple.com/search?term=${encodeURIComponent(artist)}&entity=musicArtist&attribute=artistTerm&limit=5&country=${country}`,
              signal
            );
            artistId = (found?.results || []).find((item) => normalizeSearchText(item.artistName) === artist)?.artistId;
          }
          if (!artistId) return [];
          const data = await requestJSON(
            `https://itunes.apple.com/lookup?id=${encodeURIComponent(artistId)}&entity=album&limit=100&country=${country}`,
            signal
          );
          return (data?.results || []).filter((item) => item.wrapperType === 'collection').map(mapCollection).filter(Boolean);
        })
      )
    );
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const known = new Set(albums.map((album) => album.id));
    settled.forEach((result, index) => {
      if (result.status !== 'fulfilled') return;
      const want = attempts[index];
      for (const album of result.value) {
        if (known.has(album.id)) continue;
        if (normalizeSearchText(album.title).includes(want.title)) {
          known.add(album.id);
          albums = [...albums, album];
        }
      }
    });
  }
  return { ...base, albums: rankAlbumsForQuery(albums, query) };
}
