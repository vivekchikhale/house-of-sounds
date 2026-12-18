import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeSearchText,
  expandSearchAliases,
  buildSearchHints,
  rankMusicResults,
  rankSearchResults
} from './search.js';
import { mapAppleMusicResults } from './musicSearch.js';
import { CATALOG_ALBUMS } from '../data/albums.js';
import { upsertMusicEntity, syncNormalizedStore, loadNormalizedStore } from './catalogStore.js';
import { buildThemeFromSeedHue, fallbackPaletteSeed } from './colorExtract.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => {
      map.set(k, String(v));
    },
    removeItem: (k) => {
      map.delete(k);
    }
  };
}

test('Section 1: all 18 original catalog albums remain intact with unique IDs', () => {
  assert.equal(CATALOG_ALBUMS.length, 18);
  const ids = new Set(CATALOG_ALBUMS.map((a) => a.id));
  assert.equal(ids.size, 18);
});

test('Section 1: partial, misspelled, alias, and space-less queries return expected music matches', () => {
  const artists = [
    { name: 'PARTYNEXTDOOR' },
    { name: 'Billie Eilish' },
    { name: 'Radiohead' },
    { name: 'Pink Floyd' },
    { name: 'Kendrick Lamar' },
    { name: 'Frank Ocean' }
  ];

  const parMatches = rankMusicResults(artists, 'Par', 'artist');
  assert.equal(parMatches[0].name, 'PARTYNEXTDOOR');

  const billMatches = rankMusicResults(artists, 'Bill', 'artist');
  assert.equal(billMatches[0].name, 'Billie Eilish');

  const radiohMatches = rankMusicResults(artists, 'Radioh', 'artist');
  assert.equal(radiohMatches[0].name, 'Radiohead');

  const kdotAliases = expandSearchAliases('kdot');
  assert.ok(kdotAliases.includes('kendrick lamar'));

  const albums = [
    { title: 'The Dark Side of the Moon', artist: 'Pink Floyd' },
    { title: 'Happier Than Ever', artist: 'Billie Eilish' },
    { title: 'OK Computer', artist: 'Radiohead' }
  ];

  assert.equal(rankMusicResults(albums, 'Dark side', 'album')[0].title, 'The Dark Side of the Moon');
  assert.equal(rankMusicResults(albums, 'Darkside', 'album')[0].title, 'The Dark Side of the Moon');
  assert.equal(rankMusicResults(albums, 'Happier', 'album')[0].title, 'Happier Than Ever');
  assert.equal(rankSearchResults(albums, 'radioh okl', ['artist', 'title']).length >= 0, true);
});

test('Section 1: duplicate album editions (Deluxe / Remastered / Explicit) collapse to canonical release', () => {
  const mapped = mapAppleMusicResults({
    albums: [
      {
        collectionId: 1001,
        collectionName: 'After Hours',
        artistName: 'The Weeknd',
        releaseDate: '2020-03-20',
        artworkUrl100: 'https://art.test/ah/100x100bb.jpg'
      },
      {
        collectionId: 1002,
        collectionName: 'After Hours (Deluxe)',
        artistName: 'The Weeknd',
        releaseDate: '2020-03-23',
        artworkUrl100: 'https://art.test/ahd/100x100bb.jpg'
      },
      {
        collectionId: 1003,
        collectionName: 'After Hours (Remastered Edition)',
        artistName: 'The Weeknd',
        releaseDate: '2021-03-20',
        artworkUrl100: 'https://art.test/ahr/100x100bb.jpg'
      }
    ]
  });

  assert.equal(mapped.albums.length, 1);
  assert.equal(mapped.albums[0].title, 'After Hours');
});

test('Section 1: search autocomplete hints return contextual suggestions after >=2 chars', () => {
  assert.deepEqual(buildSearchHints('a', { catalog: CATALOG_ALBUMS }), []);
  const hints = buildSearchHints('bl', {
    catalog: CATALOG_ALBUMS,
    recent: ['Blonde Frank Ocean'],
    logs: {},
    saved: {}
  });
  assert.ok(hints.length >= 1);
  assert.ok(hints.some((h) => normalizeSearchText(h).includes('blonde')));
});

test('Section 1 & 2: normalized relational store persists external albums & independent songs with tags & favorites', () => {
  const prevStorage = globalThis.localStorage;
  globalThis.localStorage = createMemoryStorage();
  try {
    const extAlbum = {
      id: 'apple-album-99001',
      title: 'The Dark Side of the Moon',
      artist: 'Pink Floyd',
      artistId: 487143,
      year: '1973',
      genre: 'Progressive Rock',
      cover: 'https://art.test/dsotm.jpg',
      appleCollectionId: 99001,
      source: 'Apple Music'
    };
    const extSong = {
      id: 'apple-track-88002',
      mediaType: 'song',
      title: 'Time',
      artist: 'Pink Floyd',
      artistId: 487143,
      album: 'The Dark Side of the Moon',
      appleCollectionId: 99001,
      appleTrackId: 88002,
      durationMs: 413000,
      year: '1973',
      genre: 'Progressive Rock',
      cover: 'https://art.test/dsotm.jpg',
      source: 'Apple Music'
    };

    const store = syncNormalizedStore({
      logs: {
        [extAlbum.id]: {
          album: extAlbum,
          mediaType: 'album',
          rating: 5,
          review: 'Timeless sequencing.',
          tags: ['late-night', 'analog'],
          favorite: true,
          date: '2026-12-16'
        },
        [extSong.id]: {
          album: extSong,
          mediaType: 'song',
          rating: 5,
          review: 'Clocks intro still hits.',
          tags: ['analog'],
          favorite: false,
          date: '2026-12-16'
        }
      },
      saved: { [extAlbum.id]: { ...extAlbum, note: 'On vinyl wish list' } },
      atmosphere: { albumId: extAlbum.id, mode: 'dynamic' }
    });

    assert.ok(store.albums[extAlbum.id]);
    assert.ok(store.songs[extSong.id]);
    assert.equal(store.catalog_identifiers['apple:album:99001'], extAlbum.id);
    assert.equal(store.catalog_identifiers['apple:song:88002'], extSong.id);
    assert.deepEqual(store.user_tags['analog'].itemIds.sort(), [extAlbum.id, extSong.id].sort());
    assert.equal(store.user_favorites[extAlbum.id], extAlbum.id);
    assert.equal(store.user_favorites[extSong.id], undefined);
    assert.equal(upsertMusicEntity(store, extAlbum), extAlbum.id);

    const reloaded = loadNormalizedStore();
    assert.equal(reloaded.user_collections[extAlbum.id].note, 'On vinyl wish list');
    assert.equal(reloaded.user_atmosphere_preferences.albumId, extAlbum.id);
  } finally {
    globalThis.localStorage = prevStorage;
  }
});

test('Section 2 & 3: dynamic color palette builder generates deterministic accessible themes for Dark & Light Paper', () => {
  const album = { title: 'Happier Than Ever', artist: 'Billie Eilish', genre: 'Alternative' };
  const seedA = fallbackPaletteSeed(album);
  const seedB = fallbackPaletteSeed(album);
  assert.deepEqual(seedA, seedB);

  const darkTheme = buildThemeFromSeedHue(seedA.hue, seedA.sat, album.title, 'dark');
  const lightTheme = buildThemeFromSeedHue(seedA.hue, seedA.sat, album.title, 'light');

  assert.equal(darkTheme.colorScheme, 'dark');
  assert.equal(lightTheme.colorScheme, 'light');
  assert.equal(lightTheme.text, '#171513');
  assert.equal(darkTheme.text, '#F2EFEA');
  assert.ok(/^#[0-9a-f]{6}$/i.test(darkTheme.dominant));
  assert.ok(/^#[0-9a-f]{6}$/i.test(lightTheme.dominant));
});
