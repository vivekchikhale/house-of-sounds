/**
 * Globally recognised records for Discover.
 *
 * The shelf starts from the editorial seed in data/canon.js and is ordered by
 * evidence that can be checked today: how many storefront album charts each
 * record is on right now. A record on more charts comes first; records on no
 * chart keep the order of the seed list. Nothing here invents a score.
 */
import { requestJSON } from './api.js';
import { mapCollection } from './releases.js';
import { normalizeSearchText } from './search.js';
import { CANON_SEED } from '../data/canon.js';

const TTL = 12 * 60 * 60 * 1000;
const safeRegion = (region) => (/^[a-z]{2}$/i.test(region || '') ? region.toLowerCase() : 'us');

const baseTitle = (title = '') =>
  normalizeSearchText(String(title).replace(/[([][^)\]]*[)\]]/g, ' ').split(/\s[-–:]\s/)[0]);
const leadArtist = (artist = '') => normalizeSearchText(String(artist).split(/\s*(?:,|&| and | feat\.? )\s*/i)[0]);

/** True when a chart row and a seed row are the same record, whatever the edition. Pure. */
export function sameRecord(a, b) {
  const titleA = baseTitle(a?.title);
  const titleB = baseTitle(b?.title);
  if (!titleA || !titleB || leadArtist(a?.artist) !== leadArtist(b?.artist)) return false;
  return titleA === titleB || titleA.startsWith(`${titleB} `) || titleB.startsWith(`${titleA} `);
}

/**
 * Order seed albums by how many of the given storefront charts they are on.
 * Each album gains `chartCount`. Seed order breaks ties. Pure.
 */
export function rankCanon(albums = [], charts = []) {
  return albums
    .map((album, index) => ({
      ...album,
      chartCount: charts.filter((chart) => (chart || []).some((row) => sameRecord(row, album))).length,
      seedIndex: index
    }))
    .sort((a, b) => b.chartCount - a.chartCount || a.seedIndex - b.seedIndex)
    .map(({ seedIndex, ...album }) => album);
}

/** The seed list as Apple Music lists it today in one storefront. Rows Apple does not return are dropped. */
export async function fetchCanon({ region = 'us', signal, seed = CANON_SEED } = {}) {
  const country = safeRegion(region);
  const key = `hos-canon:${country}:${seed.length}`;
  try {
    const stored = JSON.parse(globalThis.sessionStorage?.getItem(key) || 'null');
    if (stored && Date.now() - stored.time < TTL && Array.isArray(stored.value) && stored.value.length) return stored.value;
  } catch { /* unreadable cache: fetch again */ }
  const ids = seed.map((row) => row.appleId).join(',');
  const data = await requestJSON(`https://itunes.apple.com/lookup?id=${ids}&entity=album&country=${country}`, signal);
  const found = new Map(
    (Array.isArray(data?.results) ? data.results : [])
      .filter((item) => item.wrapperType === 'collection')
      .map((item) => [Number(item.collectionId), mapCollection(item)])
  );
  const value = seed.map((row) => found.get(Number(row.appleId))).filter(Boolean);
  try { globalThis.sessionStorage?.setItem(key, JSON.stringify({ time: Date.now(), value })); } catch { /* storage full */ }
  return value;
}
