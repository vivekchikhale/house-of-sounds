import test from 'node:test';
import assert from 'node:assert/strict';
import { RADAR_MIN_EVIDENCE, RADAR_WINDOWS, addArtistCandidates, radarArtists, radarCandidates, radarReason, radarWindow } from './releases.js';
import { curateContemporary } from './discovery.js';
import { rankCanon, sameRecord } from './canon.js';
import { CANON_SEED } from '../data/canon.js';

const NOW = new Date(2026, 11, 17, 10).getTime();
const day = (offset) => {
  const d = new Date(2026, 11, 17 + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const row = (title, artist, offset) => ({ id: `apple-album-${title}`, title, artist, releaseDate: day(offset), genre: 'Pop' });
const filler = (n) => Array.from({ length: n }, (_, i) => row(`Out ${i}`, `Someone ${i}`, -400 - i));

test('the Radar offers 24 hours, 7 days and 30 days', () => {
  assert.deepEqual(RADAR_WINDOWS.map((w) => [w.label, w.days]), [['24 hours', 1], ['7 days', 7], ['30 days', 30]]);
});

test('a release needs real chart evidence to reach the Radar', () => {
  const charts = [
    { region: 'us', items: [row('Big One', 'Star', 5), ...filler(40), row('Tiny', 'Nobody', 5)] },
    { region: 'gb', items: [row('Big One', 'Star', 5), row('Old Hit', 'Star', -900)] }
  ];
  const candidates = radarCandidates(charts, NOW);
  const big = candidates.find((c) => c.title === 'Big One');
  const tiny = candidates.find((c) => c.title === 'Tiny');
  assert.deepEqual(big.regions, ['us', 'gb']);
  assert.equal(big.bestRank, 1);
  assert.equal(big.artistAlsoCharting, true);
  assert.equal(big.evidence, 4);
  assert.equal(tiny.evidence, 1);
  assert.ok(tiny.evidence < RADAR_MIN_EVIDENCE);
  const shown = radarWindow(candidates, { days: 7, now: NOW });
  assert.deepEqual(shown.map((c) => c.title), ['Big One']);
  assert.match(radarReason(big), /2 countries, as high as No\. 1/);
});

test('each Radar window only holds releases due inside it, soonest first', () => {
  const charts = [{ region: 'us', items: [row('Month', 'A', 20), row('Week', 'B', 4), row('Tomorrow', 'C', 1), row('Today', 'D', 0), row('Far', 'E', 45), row('Out', 'F', -1)] }];
  const candidates = radarCandidates(charts, NOW);
  const titles = (days) => radarWindow(candidates, { days, now: NOW }).map((c) => c.title);
  assert.deepEqual(titles(1), ['Today', 'Tomorrow']);
  assert.deepEqual(titles(7), ['Today', 'Tomorrow', 'Week']);
  assert.deepEqual(titles(30), ['Today', 'Tomorrow', 'Week', 'Month']);
});

test('an empty chart gives an empty Radar, never invented releases', () => {
  assert.deepEqual(radarWindow(radarCandidates([], NOW), { days: 30, now: NOW }), []);
  assert.deepEqual(radarCandidates([{ region: 'us', items: [{ title: 'No date', artist: 'X' }] }], NOW), []);
});

test('major contemporary records are recent, released, and on more than one chart', () => {
  const us = [row('Now', 'Big Act', -200), row('Local Only', 'Small Act', -100), row('Classic', 'Legend', -9000), row('Preorder', 'Big Act', 9), row('Film (Original Motion Picture Soundtrack)', 'Composer', -50)];
  const gb = [row('Other', 'Else', -30), row('Now (Deluxe)', 'Big Act', -200), row('Film (Original Motion Picture Soundtrack)', 'Composer', -50)];
  const picked = curateContemporary([us, gb], { now: NOW });
  assert.deepEqual(picked.map((a) => a.title), ['Now']);
  assert.equal(picked[0].chartCount, 2);
});

test('landmark records on more charts today come first; the rest keep the list order', () => {
  const seed = [{ title: 'Thriller', artist: 'Michael Jackson' }, { title: 'Views', artist: 'Drake' }, { title: 'Rumours', artist: 'Fleetwood Mac' }];
  const charts = [[{ title: 'Rumours (Deluxe Edition)', artist: 'Fleetwood Mac' }], [{ title: 'Rumours', artist: 'Fleetwood Mac' }, { title: 'Views', artist: 'Drake' }]];
  const ranked = rankCanon(seed, charts);
  assert.deepEqual(ranked.map((a) => [a.title, a.chartCount]), [['Rumours', 2], ['Views', 1], ['Thriller', 0]]);
  assert.equal(sameRecord({ title: 'Views', artist: 'Drake' }, { title: 'Scary Hours', artist: 'Drake' }), false);
});

test('the landmark list includes the records it was asked to recognise', () => {
  const has = (title, artist) => CANON_SEED.some((r) => r.title === title && r.artist === artist && Number(r.appleId) > 0);
  assert.ok(has('Thriller', 'Michael Jackson'));
  assert.ok(has('Views', 'Drake'));
  assert.equal(new Set(CANON_SEED.map((r) => r.appleId)).size, CANON_SEED.length);
});

test('only artists charting in more than one country are asked about, and compilations never count', () => {
  const charts = [
    { region: 'us', items: [row('A', 'Wide Star', -30), row('B', 'Local Hero', -30), row('Hits', 'Various Artists', -30), row('Soon', 'Not Out Yet', 5)] },
    { region: 'gb', items: [row('A', 'Wide Star', -30), row('Hits', 'Various Artists', -30), row('Soon', 'Not Out Yet', 5)] }
  ];
  assert.deepEqual(radarArtists(charts, { now: NOW }).map((a) => [a.name, a.regions.length]), [['Wide Star', 2]]);
  assert.deepEqual(radarCandidates([{ region: 'us', items: [row('Comp', 'Various Artists', 3)] }], NOW), []);
});

test('a dated listing from a widely charting artist reaches the Radar; released ones do not', () => {
  const artist = { name: 'Wide Star', regions: ['us', 'gb', 'de'] };
  const merged = addArtistCandidates([], [{ artist, items: [row('Next Album', 'Wide Star', 6), row('Last Album', 'Wide Star', -40), { title: 'Undated', artist: 'Wide Star' }] }], NOW);
  assert.deepEqual(merged.map((c) => c.title), ['Next Album']);
  assert.equal(merged[0].evidence, 3);
  assert.deepEqual(radarWindow(merged, { days: 7, now: NOW }).map((c) => c.title), ['Next Album']);
  assert.deepEqual(radarWindow(merged, { days: 1, now: NOW }), []);
  assert.match(radarReason(merged[0]), /artist on the album chart in 3 countries/);
});
