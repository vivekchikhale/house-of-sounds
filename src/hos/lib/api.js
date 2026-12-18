import { normalizeSearchText } from './search.js';

/**
 * Public API clients for Apple's public iTunes RSS charts, iTunes Search /
 * Lookup, and Wikipedia artist summaries.
 */

export const REGIONS = [
  { id: 'in', label: 'India' },
  { id: 'jp', label: 'Japan' },
  { id: 'us', label: 'United States' },
  { id: 'gb', label: 'United Kingdom' },
  { id: 'kr', label: 'South Korea' },
  { id: 'ca', label: 'Canada' },
  { id: 'au', label: 'Australia' },
  { id: 'de', label: 'Germany' },
  { id: 'fr', label: 'France' },
  { id: 'it', label: 'Italy' },
  { id: 'br', label: 'Brazil' },
  { id: 'mx', label: 'Mexico' },
  { id: 'id', label: 'Indonesia' },
  { id: 'ph', label: 'Philippines' },
  { id: 'se', label: 'Sweden' },
  { id: 'es', label: 'Spain' },
  { id: 'nl', label: 'Netherlands' }
];

export const upgradeArtwork = (url) => (url || '').replace('100x100', '600x600');

/** Find an exact Apple Music edition and return only metadata provided for it. */
export async function fetchAlbumExploration(album, signal, region = 'in') {
  const country = /^[a-z]{2}$/i.test(region) ? region.toLowerCase() : 'us';
  let collectionId = album?.appleCollectionId || null;
  let collection = null;

  if (!collectionId) {
    const term = `${album?.title || ''} ${album?.artist || ''}`.trim();
    const search = await requestJSON(
      `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&entity=album&limit=25&country=${country}`,
      signal
    );
    const results = Array.isArray(search?.results) ? search.results : [];
    collection = results.find((item) =>
      normalizeSearchText(item.collectionName) === normalizeSearchText(album?.title) &&
      normalizeSearchText(item.artistName) === normalizeSearchText(album?.artist)
    );
    collectionId = collection?.collectionId || null;
  }

  if (!collectionId) {
    return {
      source: 'Apple Music',
      releaseDate: '',
      genre: '',
      tracks: [],
      error: 'No exact Apple Music edition was found for this record.'
    };
  }

  const lookup = await requestJSON(
    `https://itunes.apple.com/lookup?id=${encodeURIComponent(collectionId)}&entity=song&limit=200&country=${country}`,
    signal
  );
  const results = Array.isArray(lookup?.results) ? lookup.results : [];
  const collectionResult = results.find((item) => item.wrapperType === 'collection') || collection;
  const tracks = results
    .filter((item) => item.wrapperType === 'track' && item.trackName && item.trackId)
    .map((item) => ({
      id: item.trackId,
      title: item.trackName,
      number: Number.isFinite(item.trackNumber) ? item.trackNumber : null,
      durationMs: Number.isFinite(item.trackTimeMillis) ? item.trackTimeMillis : null,
      previewUrl: item.previewUrl || '',
      appleUrl: item.trackViewUrl || ''
    }));

  return {
    source: 'Apple Music',
    releaseDate: collectionResult?.releaseDate || '',
    genre: collectionResult?.primaryGenreName || '',
    copyright: collectionResult?.copyright || '',
    trackCount: collectionResult?.trackCount || tracks.length,
    tracks,
    error: tracks.length ? '' : 'Apple Music did not provide a tracklist for this edition.'
  };
}

/**
 * Query Apple's public iTunes Search API for adjacent albums anchored to real
 * signals from the user's archive (signature artist, top-rated artist, or search).
 */
export async function fetchAdjacentRecords(
  seeds = [],
  { signal, region = 'in', excludeKeys = new Set(), limit = 4 } = {}
) {
  const country = /^[a-z]{2}$/i.test(region) ? region.toLowerCase() : 'us';
  const cleanSeeds = seeds
    .filter((seed) => seed?.term && String(seed.term).trim().length >= 2)
    .slice(0, 2);

  if (!cleanSeeds.length) return [];

  const responses = await Promise.allSettled(
    cleanSeeds.map((seed) =>
      requestJSON(
        `https://itunes.apple.com/search?term=${encodeURIComponent(seed.term)}&entity=album&limit=10&country=${country}`,
        signal
      ).then((payload) => ({ seed, results: Array.isArray(payload?.results) ? payload.results : [] }))
    )
  );

  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  if (responses.every((response) => response.status === 'rejected')) {
    throw new Error('Apple Music could not be reached for adjacent records.');
  }

  const seen = new Set(excludeKeys);
  const out = [];

  for (const response of responses) {
    if (response.status !== 'fulfilled') continue;
    const { seed, results } = response.value;
    for (const item of results) {
      if (!item?.collectionId || !item.collectionName || !item.artistName) continue;
      const key = `${normalizeSearchText(item.collectionName)}::${normalizeSearchText(item.artistName)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        id: `adj-${item.collectionId}`,
        title: item.collectionName,
        artist: item.artistName,
        artistId: item.artistId || null,
        year: (item.releaseDate || '').slice(0, 4),
        genre: item.primaryGenreName || 'Music',
        cover: upgradeArtwork(item.artworkUrl100),
        appleUrl: item.collectionViewUrl || '',
        appleCollectionId: item.collectionId,
        reason: seed.reason,
        source: 'Apple Music'
      });
      if (out.length >= limit) return out;
    }
  }

  return out;
}

const APPLE_HOST = 'https://itunes.apple.com/';
let jsonpCounter = 0;

/**
 * Apple's catalogue endpoints refuse cross-origin fetches from a page opened
 * straight from disk, but they do answer script requests with a callback. This
 * is the fallback for that case, so the single-file build stays live.
 */
function requestJSONP(url, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    // Letters and digits only: the chart feed rejects underscores in the name.
    const name = `hosJsonp${Date.now().toString(36)}${jsonpCounter++}`;
    const script = document.createElement('script');
    let timerId;
    const finish = (settle, value) => {
      clearTimeout(timerId);
      signal?.removeEventListener('abort', onAbort);
      script.remove();
      // A late response must still find a function to call.
      window[name] = () => { delete window[name]; };
      settle(value);
    };
    const onAbort = () => finish(reject, new DOMException('Aborted', 'AbortError'));
    window[name] = (data) => {
      finish(resolve, data);
      delete window[name];
    };
    script.onerror = () => finish(reject, new Error('Request failed'));
    timerId = setTimeout(() => finish(reject, new Error('Request timed out')), 12000);
    signal?.addEventListener('abort', onAbort, { once: true });
    script.src = `${url}${url.includes('?') ? '&' : '?'}callback=${name}`;
    document.head.append(script);
  });
}

const canUseJSONP = (url) => typeof document !== 'undefined' && String(url).startsWith(APPLE_HOST);

export async function requestJSON(url, signal) {
  if (canUseJSONP(url) && globalThis.location?.protocol === 'file:') return requestJSONP(url, signal);
  try {
    return await fetchJSON(url, signal);
  } catch (error) {
    // A TypeError here is a blocked or failed network request, not a bad reply.
    if (error instanceof TypeError && !signal?.aborted && canUseJSONP(url)) return requestJSONP(url, signal);
    throw error;
  }
}

async function fetchJSON(url, signal) {
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch(url, { signal });
      if (!response.ok) {
        const error = new Error(`Request failed (${response.status})`);
        error.status = response.status;
        throw error;
      }
      return await response.json();
    } catch (error) {
      if (signal?.aborted || attempt >= 2 || !(error.status === 429 || error.status >= 500)) {
        throw error;
      }
      await new Promise((resolve, reject) => {
        let timerId;
        const onAbort = () => {
          clearTimeout(timerId);
          signal?.removeEventListener('abort', onAbort);
          reject(new DOMException('Aborted', 'AbortError'));
        };
        timerId = setTimeout(() => {
          signal?.removeEventListener('abort', onAbort);
          resolve();
        }, 300 * 2 ** attempt);
        signal?.addEventListener('abort', onAbort, { once: true });
      });
    }
  }
}

export async function fetchWikipediaInfo(name, signal) {
  const out = { bio: '', images: [], source: '' };
  try {
    const summary = await requestJSON(
      `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(name.replace(/ /g, '_'))}`,
      signal
    );
    if (summary.type !== 'standard') return out;
    out.bio = summary.extract || '';
    out.source = summary.content_urls?.desktop?.page || '';
    const primaryImg = summary.thumbnail?.source
      ? summary.thumbnail.source.replace(/\/\d+px-/, '/1000px-')
      : summary.originalimage?.source;
    if (primaryImg) out.images.push(primaryImg);

    const gallery = await requestJSON(
      `https://en.wikipedia.org/w/api.php?action=query&generator=images&titles=${encodeURIComponent(summary.title)}&gimlimit=30&prop=imageinfo&iiprop=url&iiurlwidth=1000&format=json&origin=*`,
      signal
    );
    for (const page of Object.values(gallery.query?.pages ?? {})) {
      const url = page.imageinfo?.[0]?.thumburl;
      if (
        url &&
        /\.jpe?g$/i.test(page.title || '') &&
        !/logo|flag|icon|signature|commons|symbol|map|poster|cover|album/i.test(page.title)
      ) {
        out.images.push(url);
      }
    }
  } catch {
    // Graceful fallback when Wikipedia has no matching summary
  }
  out.images = [...new Set(out.images)].slice(0, 6);
  return out;
}
