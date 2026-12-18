import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTasteProfile,
  recommendAlbums,
  buildTasteGraph,
  similarAlbums,
  listeningStats,
  groupActivityByDay,
  tasteLabel
} from './taste.js';
import { CATALOG_ALBUMS } from '../data/albums.js';

const album = {
  id: 106,
  title: 'DAMN.',
  artist: 'Kendrick Lamar',
  year: 2017,
  genre: 'Hip-Hop'
};
const second = {
  id: 102,
  title: 'Graduation',
  artist: 'Kanye West',
  year: 2007,
  genre: 'Hip-Hop'
};
const third = {
  id: 2,
  title: 'Currents',
  artist: 'Tame Impala',
  year: 2015,
  genre: 'Alternative'
};

function daysAgo(days) {
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() - days);
  return date.toISOString();
}

test('cold-start profile is explicit and recommendations still fill the rail', () => {
  const profile = buildTasteProfile();
  assert.equal(profile.coldStart, true);
  assert.equal(profile.signals, 0);

  const result = recommendAlbums({ limit: 6 });
  assert.equal(result.coldStart, true);
  assert.equal(result.items.length, 6);
  assert.ok(result.items.every((item) => item.album && item.reasons.length > 0));
  assert.match(result.items[0].reasons[0], /House opening pick/);
});

test('logs and ratings shape genre, artist and era weights', () => {
  const profile = buildTasteProfile({
    logs: {
      106: { album, rating: 5, date: daysAgo(2) },
      102: { album: second, rating: 4, date: daysAgo(9) }
    }
  });
  assert.equal(profile.coldStart, false);
  assert.equal(profile.topGenres[0].name, 'Hip-Hop');
  assert.equal(profile.topArtists[0].name, 'Kendrick Lamar');
  assert.equal(profile.topEras[0].name, '2010s');
  assert.ok(profile.genreWeights['Hip-Hop'] > (profile.genreWeights.Alternative || 0));
});

test('recommendations prefer unseen records but can fill with revisits', () => {
  const result = recommendAlbums({
    logs: { 106: { album, rating: 5, date: daysAgo(1) } },
    saved: { 102: second },
    limit: 8
  });
  assert.equal(result.coldStart, false);
  assert.equal(result.items.length, 8);
  assert.ok(!result.items.some((item) => item.album.id === 106));
  assert.ok(
    result.items.some((item) =>
      item.reasons.some((reason) => /Hip-Hop|More from/.test(reason))
    )
  );
  assert.ok(result.items.every((item) => item.affinity >= 24 && item.affinity <= 99));
});

test('signature artist and searches count as taste signals', () => {
  const profile = buildTasteProfile({
    fav: { name: 'Tame Impala' },
    recentSearches: ['Tame Impala', 'Currents']
  });
  assert.ok(profile.artistWeights['Tame Impala'] > 0);
  assert.ok(profile.signals >= 2);
  assert.match(tasteLabel(profile), /Alternative|Open/);
});

test('similar albums exclude the source and explain the relationship', () => {
  const items = similarAlbums(third, CATALOG_ALBUMS, {}, 4);
  assert.ok(items.length > 0);
  assert.ok(items.every((item) => item.album.id !== third.id));
  assert.ok(items.some((item) => /Alternative|room|nearby/.test(item.reason)));
});

test('low ratings do not override high ratings and room filter pivots recommendations', () => {
  const result = recommendAlbums({
    logs: {
      106: { album, rating: 1, date: daysAgo(1) },
      2: { album: third, rating: 5, date: daysAgo(0) }
    },
    limit: 4
  });
  assert.ok(result.profile.genreWeights.Alternative > result.profile.genreWeights['Hip-Hop']);

  const midnight = recommendAlbums({
    logs: { 2: { album: third, rating: 5, date: daysAgo(0) } },
    roomId: 'after-midnight',
    limit: 3
  });
  assert.equal(midnight.items.length, 3);
  assert.ok(midnight.items.every((item) => item.album.id !== 2));
});

test('listening stats calculate streak, averages and heatmap', () => {
  const stats = listeningStats({
    logs: {
      106: { album, rating: 5, date: daysAgo(0) },
      102: { album: second, rating: 3, date: daysAgo(1) },
      2: { album: third, rating: 4, date: daysAgo(1) }
    }
  });
  assert.equal(stats.count, 3);
  assert.equal(stats.avg, '4.0');
  assert.equal(stats.streak, 2);
  assert.equal(stats.topGenre, 'Hip-Hop');
  assert.equal(stats.heatmap.length, 91);
  assert.ok(stats.heatmap.some((day) => day.level > 0));
  assert.ok(stats.ratings.find((rating) => rating.n === 5).count === 1);
  assert.equal(stats.savedCount, 0);
});

test('empty stats stay safe and non-throwing', () => {
  const stats = listeningStats({});
  assert.equal(stats.count, 0);
  assert.equal(stats.streak, 0);
  assert.equal(stats.heatmap.length, 91);
  assert.deepEqual(stats.genres, []);
});

test('Taste DNA connects personal records through catalog metadata and listener notes', () => {
  const graph = buildTasteGraph({
    logs: { 106: { album, rating: 5, track: 'DNA.', date: daysAgo(1) } },
    saved: { 102: second }
  });
  const personalAlbum = graph.nodes.find((node) => node.id === 'album:106');
  const standout = graph.nodes.find((node) => node.type === 'track' && node.label === 'DNA.');
  assert.equal(personalAlbum?.scope, 'archive');
  assert.ok(standout);
  assert.ok(graph.edges.some((edge) => edge.from === standout.id && edge.to === personalAlbum.id));
  assert.ok(graph.edges.some((edge) => edge.label === 'Same artist'));
  assert.ok(graph.edges.some((edge) => edge.label.startsWith('Shared genre')));
  assert.ok(graph.nodes.filter((node) => node.scope === 'catalogue').length <= 6);
});

test('Taste DNA leaves an empty archive empty instead of inventing connections', () => {
  const graph = buildTasteGraph();
  assert.equal(graph.hasPersonalData, false);
  assert.deepEqual(graph.nodes, []);
  assert.deepEqual(graph.edges, []);
});

test('Taste DNA connects a signature artist to real catalog context even beside unrelated logs', () => {
  const graph = buildTasteGraph({
    logs: { 106: { album, rating: 5, date: daysAgo(1) } },
    fav: { name: 'Tame Impala' }
  });
  const signature = graph.nodes.find((node) => node.id === 'artist:tame-impala');
  const contextAlbums = graph.nodes.filter((node) => node.scope === 'catalogue' && node.artist === 'Tame Impala');
  assert.ok(signature);
  assert.ok(contextAlbums.length > 0);
  assert.ok(contextAlbums.every((node) => graph.edges.some((edge) => edge.from === node.id && edge.to === signature.id)));
  assert.equal(graph.catalogueCount, graph.nodes.filter((node) => node.type === 'album' && node.scope === 'catalogue').length);
});

test('activity groups by humane day labels', () => {
  const now = Date.now();
  const groups = groupActivityByDay([
    { id: 'a', ts: now },
    { id: 'b', ts: now - 3600_000 },
    { id: 'c', ts: now - 86400_000 * 2 }
  ]);
  assert.equal(groups.length, 2);
  assert.equal(groups[0].label, 'Today');
  assert.equal(groups[0].items.length, 2);
});
