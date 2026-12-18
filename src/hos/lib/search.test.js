import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeSearchText, pickTopMatch, rankMusicResults, rankSearchResults } from './search.js';
import { mapAppleMusicResults } from './musicSearch.js';

test('normalizes accents, punctuation, and repeated whitespace', () => {
  assert.equal(normalizeSearchText('  Beyoncé — Déjà Vu! '), 'beyonce deja vu');
});

test('ranks exact and prefix title matches before partial matches', () => {
  const records = [
    { title: 'After Hours (Deluxe)', artist: 'The Weeknd' },
    { title: 'After Hours', artist: 'The Weeknd' },
    { title: 'Hours', artist: 'The Weeknd' }
  ];
  assert.deepEqual(rankSearchResults(records, 'after hours'), [records[1], records[0]]);
});

test('supports accent-insensitive multi-field matches', () => {
  const records = [
    { title: 'Melodrama', artist: 'Lorde' },
    { title: 'AM', artist: 'Arctic Monkeys' }
  ];
  assert.deepEqual(rankSearchResults(records, 'lorde'), [records[0]]);
});

test('finds a close single-token typo while preserving stable ties', () => {
  const records = [
    { title: 'After Hours' },
    { title: 'After Hours (Live)' },
    { title: 'Currents' }
  ];
  assert.deepEqual(rankSearchResults(records, 'curents'), [records[2]]);
});

test('returns no irrelevant matches', () => {
  assert.deepEqual(rankSearchResults([{ title: 'Blonde' }], 'metallica'), []);
});

test('exact artist matches stay ahead of similarly named artists', () => {
  const artists = [
    { name: 'Nick Drake' },
    { name: 'Drake' },
    { name: 'Ervin Drake' }
  ];
  const ranked = rankMusicResults(artists, 'Drake', 'artist');
  assert.equal(ranked[0].name, 'Drake');
  assert.equal(ranked.length, 3);
});

test('artist intent ranks that artist’s tracks before coincidental title matches', () => {
  const tracks = [
    { title: 'Drake', artist: 'Still Woozy', album: 'If This Isn’t Nice' },
    { title: 'One Dance', artist: 'Drake', album: 'Views' },
    { title: 'God’s Plan', artist: 'Drake', album: 'Scorpion' }
  ];
  const ranked = rankMusicResults(tracks, 'Drake', 'track');
  assert.equal(ranked[0].artist, 'Drake');
  assert.equal(ranked[1].artist, 'Drake');
  assert.equal(ranked[2].artist, 'Still Woozy');
});

test('catalog result ranking handles the requested artist, album, and track queries', () => {
  const artists = [
    { name: 'Tyler, The Creator' }, { name: 'Billie Eilish' },
    { name: 'Radiohead' }, { name: '21 Savage' }, { name: 'The Weeknd' }
  ];
  for (const query of ['Tyler, The Creator', 'Billie Eilish', 'Radiohead', '21', 'The Weeknd']) {
    assert.equal(rankMusicResults(artists, query, 'artist')[0].name, query === '21' ? '21 Savage' : query);
  }

  const albums = [{ title: 'IGOR', artist: 'Tyler, The Creator' }, { title: 'Blonde', artist: 'Frank Ocean' }];
  assert.equal(rankMusicResults(albums, 'IGOR', 'album')[0].title, 'IGOR');
  assert.equal(rankMusicResults(albums, 'Blonde', 'album')[0].title, 'Blonde');

  const tracks = [{ title: 'One Dance', artist: 'Drake', album: 'Views' }, { title: 'Dance', artist: 'Other Artist' }];
  assert.equal(rankMusicResults(tracks, 'One Dance', 'track')[0].title, 'One Dance');
});

test('Apple track mapping preserves the provider’s artist and album associations', () => {
  const mapped = mapAppleMusicResults({
    songs: [
      {
        trackId: 1, trackName: 'One Dance', artistId: 7, artistName: 'Drake',
        collectionId: 11, collectionName: 'Views', artworkUrl100: 'https://art.test/views/100x100bb.jpg'
      },
      {
        trackId: 2, trackName: 'Drake', artistId: 9, artistName: 'Still Woozy',
        collectionId: 12, collectionName: 'If This Isn’t Nice', artworkUrl100: 'https://art.test/other/100x100bb.jpg'
      }
    ]
  });
  assert.deepEqual(mapped.songs.map(({ title, artist, album }) => [title, artist, album]), [
    ['One Dance', 'Drake', 'Views'],
    ['Drake', 'Still Woozy', 'If This Isn’t Nice']
  ]);
  assert.equal(mapped.songs[0].cover, 'https://art.test/views/600x600bb.jpg');
});

test('the artist who owns the returned catalogue outranks same-name artists', () => {
  const artists = [
    { name: 'Drake', artistId: 2, providerRank: 1, catalogMatches: 0 },
    { name: 'Drake', artistId: 1, providerRank: 2, catalogMatches: 30 },
    { name: 'Nick Drake', artistId: 3, providerRank: 3, catalogMatches: 4 }
  ];
  assert.deepEqual(
    rankMusicResults(artists, 'Drake', 'artist').map((item) => item.artistId),
    [1, 2, 3]
  );
});

test('top match is the result that covers the most words of the query', () => {
  const options = [
    { kind: 'artist', item: { name: 'Donna Summer' } },
    { kind: 'album', item: { title: 'Blonde', artist: 'Frank Ocean' } },
    { kind: 'track', item: { title: 'Ocean Eyes', artist: 'Billie Eilish' } }
  ];
  assert.equal(pickTopMatch('blonde frank ocean', options).item.title, 'Blonde');
  // With nothing to separate them, the first result stays on top.
  assert.equal(pickTopMatch('zzz', options).item.name, 'Donna Summer');
  assert.equal(pickTopMatch('anything', []), null);
});
