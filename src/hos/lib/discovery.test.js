import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTasteConnections,
  collaboratorsFromTracks,
  enduringRecords,
  genreFamily,
  isAlbumLogged,
  mapFeedEntry,
  findLoggedAlbum,
  rankAlbumsForQuery,
  appleGenreIdByName,
  recentReleases
} from './discovery.js';

const log = (id, title, artist, genre, year, extra = {}) => [id, { album: { id, title, artist, genre, year }, rating: 0, date: '2026-12-01', ...extra }];

test('mapFeedEntry keeps the Apple id and drops incomplete entries', () => {
  const album = mapFeedEntry({
    id: { attributes: { 'im:id': '604770232' } },
    'im:name': { label: 'The Best of Sade' },
    'im:artist': { label: 'Sade' },
    'im:releaseDate': { label: '1994-10-31T00:00:00-07:00' },
    category: { attributes: { label: 'R&B/Soul', 'im:id': '15' } },
    'im:image': [{ label: 'https://x/55x55bb.png' }, { label: 'https://x/170x170bb.png' }]
  });
  assert.equal(album.id, 'apple-album-604770232');
  assert.equal(album.year, '1994');
  assert.equal(album.cover, 'https://x/600x600bb.jpg');
  assert.equal(mapFeedEntry({ 'im:name': { label: 'No id' } }), null);
});

test('recentReleases keeps only albums inside the window, newest first', () => {
  const now = Date.parse('2026-12-16');
  const out = recentReleases(
    [{ id: 'a', releaseDate: '2026-12-01' }, { id: 'b', releaseDate: '2020-01-01' }, { id: 'c', releaseDate: '2026-12-10' }, { id: 'd' }],
    45,
    now
  );
  assert.deepEqual(out.map((x) => x.id), ['c', 'a']);
});

test('enduringRecords keeps albums at least ten years old', () => {
  const now = Date.parse('2026-12-16');
  assert.deepEqual(enduringRecords([{ year: '1994' }, { year: '2020' }, { year: '' }], 10, now).length, 1);
});

test('isAlbumLogged matches by id or by same title and artist across editions', () => {
  const logs = Object.fromEntries([log('blonde', 'Blonde', 'Frank Ocean', 'R&B', 2016)]);
  assert.equal(isAlbumLogged({ id: 'blonde' }, logs), true);
  assert.equal(isAlbumLogged({ id: 'apple-album-1', title: 'Blonde (Deluxe Edition)', artist: 'Frank Ocean' }, logs), true);
  assert.equal(isAlbumLogged({ id: 'apple-album-2', title: 'Blonde', artist: 'Cœur de pirate' }, logs), false);
});

test('collaboratorsFromTracks lists credited guests and never the album artist', () => {
  const guests = collaboratorsFromTracks(
    [
      { trackName: 'Low Life (feat. The Weeknd)', artistName: 'Future' },
      { trackName: 'Solo', artistName: 'Future' },
      { trackName: 'Duet', artistName: 'Future & Drake' },
      { trackName: 'Again', artistName: 'Future & Drake' }
    ],
    'Future'
  );
  assert.deepEqual(guests.map((g) => g.name), ['Drake', 'The Weeknd']);
});

test('genreFamily folds provider labels together', () => {
  assert.equal(genreFamily('R&B/Soul'), genreFamily('R&B'));
  assert.equal(genreFamily('Hip-Hop/Rap'), 'Hip-Hop');
});

test('buildTasteConnections reports nothing for an empty archive', () => {
  const out = buildTasteConnections({});
  assert.equal(out.level, 'empty');
  assert.deepEqual(out.signature, []);
  assert.deepEqual(out.core, []);
});

test('buildTasteConnections derives genres, eras and connections from real logs only', () => {
  const logs = Object.fromEntries([
    log('a', 'House of Balloons', 'The Weeknd', 'R&B', 2011, { rating: 5 }),
    log('b', 'Take Care', 'Drake', 'Hip-Hop', 2011, { rating: 4 }),
    log('c', 'After Hours', 'The Weeknd', 'R&B/Soul', 2020, { rating: 4 }),
    log('song-1', 'Snooze', 'SZA', 'R&B', 2022, { mediaType: 'song' })
  ]);
  const out = buildTasteConnections({ logs });
  assert.equal(out.total, 3);
  assert.equal(out.level, 'ready');
  assert.equal(out.topGenre, 'R&B / Soul');
  assert.equal(out.genres[0].count, 2);
  assert.deepEqual(out.decades.map((d) => d.name), ['2010s', '2020s']);
  assert.equal(out.core[0].title, 'House of Balloons');
  assert.equal(out.genrePairs[0].a, 'R&B / Soul');
  assert.match(out.unexpected[0].reason, /2011/);
});

test('rankAlbumsForQuery puts the album the listener typed first', () => {
  const albums = [
    { title: 'Ocean Waves 3 Hours', artist: 'Frank Blonde' },
    { title: 'Colour - Single', artist: 'Blonde' },
    { title: 'Blonde', artist: 'Frank Ocean' }
  ];
  assert.equal(rankAlbumsForQuery(albums, 'Blonde Frank Ocean')[0].artist, 'Frank Ocean');
  const rainbows = [
    { title: 'Colour - Single', artist: 'In Rainbows' },
    { title: 'In Rainbows', artist: 'Radiohead' }
  ];
  assert.equal(rankAlbumsForQuery(rainbows, 'in rainbows')[0].artist, 'Radiohead');
});

test('appleGenreIdByName resolves provider labels and falls back to the family', () => {
  assert.equal(appleGenreIdByName('R&B/Soul'), '15');
  assert.equal(appleGenreIdByName('Indie Rock'), '20');
  assert.equal(appleGenreIdByName('Spoken Word'), '');
});

test('findLoggedAlbum returns the existing diary record so a second edition is not logged twice', () => {
  const logs = Object.fromEntries([log('blonde', 'Blonde', 'Frank Ocean', 'R&B', 2016)]);
  assert.equal(findLoggedAlbum({ id: 'apple-album-9', title: 'Blonde', artist: 'Frank Ocean' }, logs).id, 'blonde');
  assert.equal(findLoggedAlbum({ id: 'apple-album-9', title: 'Endless', artist: 'Frank Ocean' }, logs), null);
});

test('isArtistLedAlbum keeps studio albums and drops soundtracks, classical sets and bundles', async () => {
  const { isArtistLedAlbum } = await import('./discovery.js');
  assert.equal(isArtistLedAlbum({ title: 'Blonde', artist: 'Frank Ocean', genre: 'R&B/Soul' }), true);
  assert.equal(isArtistLedAlbum({ title: 'good kid, m.A.A.d city', artist: 'Kendrick Lamar', genre: 'Hip-Hop/Rap' }), true);
  assert.equal(isArtistLedAlbum({ title: 'Rockstar (Original Motion Picture Soundtrack)', artist: 'A.R. Rahman', genre: 'Bollywood' }), false);
  assert.equal(isArtistLedAlbum({ title: 'Beethoven: The Complete Symphony Collection', artist: 'London Symphony Orchestra', genre: 'Classical' }), false);
  assert.equal(isArtistLedAlbum({ title: 'OM Chanting at 432Hz - EP', artist: 'Meditative Mind', genre: 'New Age' }), false);
  assert.equal(isArtistLedAlbum({ title: 'Iron Man 2', artist: 'AC/DC', genre: 'Soundtrack' }), false);
  assert.equal(isArtistLedAlbum({ title: 'Greatest Hits', artist: 'Queen', genre: 'Rock' }), false);
});

test('curateEnduring returns old artist-led albums, one per artist, in chart order', async () => {
  const { curateEnduring } = await import('./discovery.js');
  const now = Date.parse('2026-12-16');
  const rows = curateEnduring([
    { id: 1, title: 'Take Care', artist: 'Drake', year: '2011', genre: 'Hip-Hop/Rap' },
    { id: 2, title: 'Take Care (Deluxe Version)', artist: 'Drake', year: '2011', genre: 'Hip-Hop/Rap' },
    { id: 3, title: 'Nothing Was the Same', artist: 'Drake', year: '2013', genre: 'Hip-Hop/Rap' },
    { id: 4, title: 'Tere Naam (Original Motion Picture Soundtrack)', artist: 'Himesh Reshammiya', year: '2003', genre: 'Bollywood' },
    { id: 5, title: 'New Album', artist: 'Someone', year: '2025', genre: 'Pop' },
    { id: 6, title: 'ANTI', artist: 'Rihanna', year: '2016', genre: 'Pop' }
  ], 10, now);
  assert.deepEqual(rows.map((row) => row.id), [1, 6]);

  // An album on more charts ranks above one that is higher on a single chart.
  const ranked = curateEnduring([
    [{ id: 'a', title: 'Blonde', artist: 'Frank Ocean', year: '2016' }, { id: 'b', title: 'ANTI', artist: 'Rihanna', year: '2016' }],
    [{ id: 'b2', title: 'ANTI', artist: 'Rihanna', year: '2016' }]
  ], 10, now);
  assert.deepEqual(ranked.map((row) => row.title), ['ANTI', 'Blonde']);
});
