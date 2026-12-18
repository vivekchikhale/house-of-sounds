/**
 * Upcoming and just-released records.
 *
 * Every date here is the one Apple lists for the edition: either a chart entry
 * that is still a pre-order, or the newest entries of an artist the listener
 * has in their diary or saved shelf. Nothing is announced, guessed or rumoured
 * here, and a record without a date from Apple is never shown.
 */
import { requestJSON, upgradeArtwork } from './api.js';
import { fetchTopAlbums } from './discovery.js';
import { normalizeSearchText } from './search.js';

const DAY = 86400000;
const TTL = 6 * 60 * 60 * 1000;
export const RECENT_WINDOW_DAYS = 14;
export const MAX_ARTISTS = 5;

export const RELEASE_GROUPS = [
  { id: 'today', label: 'Out today' },
  { id: 'week', label: 'Coming this week' },
  { id: 'nextWeek', label: 'Coming next week' },
  { id: 'month', label: 'Coming this month' },
  { id: 'later', label: 'Further ahead' }
];

/** Apple marks singles and EPs in the title. Returns the clean title and the type Apple gave. */
export function releaseType(title = '') {
  const text = String(title).trim();
  if (/\s[-–]\sSingle$/i.test(text)) return { type: 'Single', title: text.replace(/\s[-–]\sSingle$/i, '') };
  if (/\s[-–]\sEP$/i.test(text)) return { type: 'EP', title: text.replace(/\s[-–]\sEP$/i, '') };
  return { type: 'Album', title: text };
}

/** Local midnight of an Apple date ("2026-10-16" or an ISO stamp). NaN when there is no date. */
export function releaseDay(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value || ''));
  if (!match) return NaN;
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])).getTime();
}

const today = (now) => {
  const date = new Date(now);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
};

/** Whole days from today to the release day. Negative when already out. */
export function daysUntil(value, now = Date.now()) {
  const day = releaseDay(value);
  return Number.isFinite(day) ? Math.round((day - today(now)) / DAY) : NaN;
}

/**
 * Sort dated records into the calendar groups. Rolling windows from today:
 * 0 days, 1–6, 7–13, 14–30, 31+. Undated records are left out.
 */
export function groupUpcoming(items = [], now = Date.now()) {
  const groups = { today: [], week: [], nextWeek: [], month: [], later: [] };
  for (const item of items) {
    const days = daysUntil(item?.releaseDate, now);
    if (!Number.isFinite(days) || days < 0) continue;
    const key = days === 0 ? 'today' : days <= 6 ? 'week' : days <= 13 ? 'nextWeek' : days <= 30 ? 'month' : 'later';
    groups[key].push(item);
  }
  for (const list of Object.values(groups)) {
    list.sort((a, b) => releaseDay(a.releaseDate) - releaseDay(b.releaseDate) || Number(b.fromYourArtists) - Number(a.fromYourArtists));
  }
  return groups;
}

/** Records that came out in the last `days` days (not today), newest first. */
export function justReleased(items = [], now = Date.now(), days = RECENT_WINDOW_DAYS) {
  return items
    .filter((item) => {
      const diff = daysUntil(item?.releaseDate, now);
      return Number.isFinite(diff) && diff < 0 && diff >= -days;
    })
    .sort((a, b) => releaseDay(b.releaseDate) - releaseDay(a.releaseDate));
}

/** Artists the listener has actually logged or saved, most present first. */
export function activityArtists({ logs = {}, saved = {} } = {}, limit = MAX_ARTISTS) {
  const tally = new Map();
  const add = (album, weight) => {
    const name = String(album?.artist || '').trim();
    const key = normalizeSearchText(name);
    if (!key || key === 'various artists') return;
    const row = tally.get(key) || { name, artistId: null, weight: 0 };
    row.weight += weight;
    if (!row.artistId && album.artistId) row.artistId = album.artistId;
    tally.set(key, row);
  };
  for (const entry of Object.values(logs || {})) add(entry?.album, 2);
  for (const album of Object.values(saved || {})) add(album, 1);
  return [...tally.values()].sort((a, b) => b.weight - a.weight || a.name.localeCompare(b.name)).slice(0, limit);
}

const memory = new Map();
const inflight = new Map();

function remember(key, loader) {
  const hit = memory.get(key);
  if (hit && Date.now() - hit.time < TTL) return Promise.resolve(hit.value);
  try {
    const stored = JSON.parse(globalThis.sessionStorage?.getItem(key) || 'null');
    if (stored && Date.now() - stored.time < TTL) {
      memory.set(key, stored);
      return Promise.resolve(stored.value);
    }
  } catch { /* unreadable cache: fetch again */ }
  if (inflight.has(key)) return inflight.get(key);
  const pending = loader()
    .then((value) => {
      const record = { time: Date.now(), value };
      memory.set(key, record);
      try { globalThis.sessionStorage?.setItem(key, JSON.stringify(record)); } catch { /* storage full */ }
      return value;
    })
    .finally(() => inflight.delete(key));
  inflight.set(key, pending);
  return pending;
}

const safeRegion = (region) => (/^[a-z]{2}$/i.test(region || '') ? region.toLowerCase() : 'us');

/** Map one iTunes lookup collection to a release row. Null when Apple gave no date. */
export function mapCollection(item) {
  if (!item?.collectionId || !item.collectionName || !item.artistName || !item.releaseDate) return null;
  const { type, title } = releaseType(item.collectionName);
  return {
    id: `apple-album-${item.collectionId}`,
    appleCollectionId: item.collectionId,
    title,
    type,
    artist: item.artistName,
    artistId: item.artistId || null,
    year: String(item.releaseDate).slice(0, 4),
    releaseDate: String(item.releaseDate).slice(0, 10),
    genre: item.primaryGenreName || 'Music',
    trackCount: item.trackCount || 0,
    cover: upgradeArtwork(item.artworkUrl100),
    appleUrl: item.collectionViewUrl || '',
    source: 'Apple Music'
  };
}

/** Newest listed editions for one artist. An artist Apple cannot match exactly returns nothing. */
export async function fetchArtistReleases(artist, { region = 'us', signal } = {}) {
  const country = safeRegion(region);
  const nameKey = normalizeSearchText(artist?.name);
  if (!nameKey) return [];
  return remember(`hos-rel:${country}:${nameKey}`, async () => {
    let artistId = artist.artistId || null;
    if (!artistId) {
      const found = await requestJSON(
        `https://itunes.apple.com/search?term=${encodeURIComponent(artist.name)}&entity=musicArtist&limit=5&country=${country}`,
        signal
      );
      const exact = (Array.isArray(found?.results) ? found.results : []).find(
        (item) => normalizeSearchText(item.artistName) === nameKey
      );
      artistId = exact?.artistId || null;
    }
    if (!artistId) return [];
    const lookup = await requestJSON(
      `https://itunes.apple.com/lookup?id=${encodeURIComponent(artistId)}&entity=album&limit=25&sort=recent&country=${country}`,
      signal
    );
    return (Array.isArray(lookup?.results) ? lookup.results : [])
      .filter((item) => item.wrapperType === 'collection' && normalizeSearchText(item.artistName).includes(nameKey))
      .map(mapCollection)
      .filter(Boolean);
  });
}

/** Merge chart rows and artist rows, one row per edition, keeping only the window that matters. */
export function mergeReleases(chart = [], artistRows = [], now = Date.now()) {
  const seen = new Map();
  const keep = (item, fromYourArtists) => {
    const days = daysUntil(item?.releaseDate, now);
    if (!Number.isFinite(days) || days < -RECENT_WINDOW_DAYS) return;
    const typed = item.type ? item : { ...item, ...releaseType(item.title) };
    // Two listings of the same record (clean and explicit) count once.
    const key = `${normalizeSearchText(typed.title)}::${normalizeSearchText(typed.artist)}`;
    const prior = seen.get(key);
    if (prior) prior.fromYourArtists = prior.fromYourArtists || fromYourArtists;
    else seen.set(key, { ...typed, fromYourArtists, onChart: !fromYourArtists });
  };
  for (const item of artistRows) keep(item, true);
  for (const item of chart) keep(item, false);
  return [...seen.values()];
}

/**
 * The storefront chart plus the listener's own artists.
 * Returns { items, artists, failed, checkedAt }. `failed` counts sources that did not answer.
 */
export async function loadReleases({ region = 'us', logs = {}, saved = {}, signal } = {}) {
  const artists = activityArtists({ logs, saved });
  const [chartResult, ...artistResults] = await Promise.allSettled([
    fetchTopAlbums({ region, limit: 100, signal }),
    ...artists.map((artist) => fetchArtistReleases(artist, { region, signal }))
  ]);
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  const failed = [chartResult, ...artistResults].filter((result) => result.status === 'rejected').length;
  if (failed === artistResults.length + 1) throw new Error('Apple Music could not be reached.');
  const chart = chartResult.status === 'fulfilled' ? chartResult.value : [];
  const artistRows = artistResults.flatMap((result) => (result.status === 'fulfilled' ? result.value : []));
  return { items: mergeReleases(chart, artistRows), artists: artists.map((artist) => artist.name), failed, checkedAt: Date.now() };
}

/* ---------- Release Radar ---------- */

/** The windows the Release Radar offers. `days` counts from today. */
export const RADAR_WINDOWS = [
  { id: '24h', label: '24 hours', days: 1 },
  { id: '7d', label: '7 days', days: 7 },
  { id: '30d', label: '30 days', days: 30 }
];

/** Storefronts whose album charts the Radar reads, besides the listener's own. */
export const RADAR_STOREFRONTS = ['us', 'gb', 'ca', 'au', 'de', 'fr', 'jp', 'br'];

/**
 * How much chart evidence a release needs before the Radar shows it.
 * One point per storefront chart the release itself is on, one more when it is
 * in a top 25, and one when the artist has another album charting anywhere.
 */
export const RADAR_MIN_EVIDENCE = 2;

/** How many widely charting artists the Radar asks Apple about, and how many charts make one "widely charting". */
export const RADAR_ARTIST_LIMIT = 12;
export const RADAR_ARTIST_MIN_CHARTS = 2;

const artistKeys = (artist = '') =>
  String(artist)
    .split(/\s*(?:,|&| x | feat\.? | with )\s*/i)
    .map(normalizeSearchText)
    .filter((key) => key && key !== 'various artists');

/**
 * Artists with a released album on at least `minCharts` storefront charts
 * today, most widely charting first. `charts` is [{ region, items }]. Pure.
 */
export function radarArtists(charts = [], { limit = RADAR_ARTIST_LIMIT, minCharts = RADAR_ARTIST_MIN_CHARTS, now = Date.now() } = {}) {
  const tally = new Map();
  for (const chart of charts) {
    (chart?.items || []).forEach((item, index) => {
      const key = normalizeSearchText(item?.artist);
      if (!key || key === 'various artists' || !(daysUntil(item.releaseDate, now) < 0)) return;
      const row = tally.get(key) || { name: item.artist, artistId: null, regions: new Set(), best: index };
      row.regions.add(chart.region);
      row.best = Math.min(row.best, index);
      if (!row.artistId && item.artistId) row.artistId = item.artistId;
      tally.set(key, row);
    });
  }
  return [...tally.values()]
    .filter((row) => row.regions.size >= minCharts)
    .sort((a, b) => b.regions.size - a.regions.size || a.best - b.best)
    .slice(0, limit)
    .map((row) => ({ name: row.name, artistId: row.artistId, regions: [...row.regions] }));
}

/**
 * Add dated, upcoming listings from widely charting artists to the candidates.
 * `artistRows` is [{ artist: { name, regions }, items }]. A release already
 * found on a chart keeps its chart evidence and gains the artist's. Pure.
 */
export function addArtistCandidates(candidates = [], artistRows = [], now = Date.now()) {
  const byKey = new Map(candidates.map((item) => [`${normalizeSearchText(item.title)}::${normalizeSearchText(item.artist)}`, item]));
  for (const { artist, items } of artistRows) {
    const reach = artist?.regions?.length || 0;
    for (const item of items || []) {
      const days = daysUntil(item?.releaseDate, now);
      if (!Number.isFinite(days) || days < 0) continue;
      const typed = item.type ? item : { ...item, ...releaseType(item.title) };
      const key = `${normalizeSearchText(typed.title)}::${normalizeSearchText(typed.artist)}`;
      const prior = byKey.get(key);
      if (prior) {
        prior.artistRegions = Math.max(prior.artistRegions || 0, reach);
        prior.evidence = Math.max(prior.evidence, prior.regions.length + reach);
      } else {
        byKey.set(key, { ...typed, regions: [], bestRank: Infinity, artistAlsoCharting: true, artistRegions: reach, evidence: reach });
      }
    }
  }
  return [...byKey.values()];
}

/**
 * Dated, not-yet-released records across several storefront charts, each with
 * the evidence found for it. `charts` is [{ region, items }]. Pure.
 */
export function radarCandidates(charts = [], now = Date.now()) {
  const found = new Map();
  const artistCharting = new Map();
  for (const chart of charts) {
    (chart?.items || []).forEach((item, index) => {
      const days = daysUntil(item?.releaseDate, now);
      if (!Number.isFinite(days)) return;
      if (days < 0) {
        for (const key of artistKeys(item.artist)) {
          if (!artistCharting.has(key)) artistCharting.set(key, new Set());
          artistCharting.get(key).add(chart.region);
        }
        return;
      }
      // A compilation has no artist to follow, so it is never Radar material.
      if (normalizeSearchText(item.artist) === 'various artists') return;
      const typed = item.type ? item : { ...item, ...releaseType(item.title) };
      const key = `${normalizeSearchText(typed.title)}::${normalizeSearchText(typed.artist)}`;
      const row = found.get(key) || { ...typed, regions: [], bestRank: Infinity };
      if (!row.regions.includes(chart.region)) row.regions.push(chart.region);
      row.bestRank = Math.min(row.bestRank, index + 1);
      // The earliest date any storefront lists is the first chance to hear it.
      if (releaseDay(typed.releaseDate) < releaseDay(row.releaseDate)) row.releaseDate = typed.releaseDate;
      found.set(key, row);
    });
  }
  return [...found.values()].map((row) => {
    const artistAlsoCharting = artistKeys(row.artist).some((key) => artistCharting.has(key));
    return {
      ...row,
      artistAlsoCharting,
      evidence: row.regions.length + (row.bestRank <= 25 ? 1 : 0) + (artistAlsoCharting ? 1 : 0)
    };
  });
}

/** Candidates due within `days` from today that meet the evidence bar, soonest first. Pure. */
export function radarWindow(candidates = [], { days = 7, minEvidence = RADAR_MIN_EVIDENCE, now = Date.now() } = {}) {
  return candidates
    .filter((item) => {
      const until = daysUntil(item?.releaseDate, now);
      return Number.isFinite(until) && until >= 0 && until <= days && item.evidence >= minEvidence;
    })
    .sort((a, b) => releaseDay(a.releaseDate) - releaseDay(b.releaseDate) || b.evidence - a.evidence || a.bestRank - b.bestRank);
}

/** One plain sentence saying why a release is on the Radar. Pure. */
export function radarReason(item) {
  const count = item?.regions?.length || 0;
  const places = (n) => `${n} ${n === 1 ? 'country' : 'countries'}`;
  if (!count) return `Listed by an artist on the album chart in ${places(item?.artistRegions || 0)} today`;
  const parts = [`Pre-order on the album chart in ${places(count)}`];
  if (Number.isFinite(item?.bestRank)) parts.push(`as high as No. ${item.bestRank}`);
  return parts.join(', ');
}

/**
 * Read the album charts of the listener's storefront and the Radar storefronts.
 * Returns { candidates, storefronts, failed, checkedAt }; throws when none answer.
 */
export async function loadRadar({ region = 'us', signal } = {}) {
  const regions = [...new Set([safeRegion(region), ...RADAR_STOREFRONTS])];
  const settled = await Promise.allSettled(regions.map((id) => fetchTopAlbums({ region: id, limit: 100, signal })));
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  const charts = settled
    .map((result, index) => (result.status === 'fulfilled' ? { region: regions[index], items: result.value } : null))
    .filter(Boolean);
  if (!charts.length) throw new Error('Apple Music could not be reached.');
  // Then ask Apple what the most widely charting artists have listed next.
  const artists = radarArtists(charts);
  const listings = await Promise.allSettled(artists.map((artist) => fetchArtistReleases(artist, { region: safeRegion(region), signal })));
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  const artistRows = listings
    .map((result, index) => (result.status === 'fulfilled' ? { artist: artists[index], items: result.value } : null))
    .filter(Boolean);
  return {
    candidates: addArtistCandidates(radarCandidates(charts), artistRows),
    storefronts: charts.length,
    artistsChecked: artistRows.length,
    failed: regions.length - charts.length + (artists.length - artistRows.length),
    checkedAt: Date.now()
  };
}

const dayFormat = typeof Intl !== 'undefined' ? new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short' }) : null;

/** "Fri 18 Dec" for a release date; empty when undated. */
export function formatReleaseDay(value) {
  const day = releaseDay(value);
  if (!Number.isFinite(day)) return '';
  return dayFormat ? dayFormat.format(new Date(day)) : new Date(day).toDateString();
}
