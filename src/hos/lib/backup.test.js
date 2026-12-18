import test from 'node:test';
import assert from 'node:assert/strict';
import { BACKUP_VERSION, buildArchiveBackup, parseArchiveBackup, matchesEra } from './backup.js';

test('era filters classify albums cleanly by decade', () => {
  assert.equal(matchesEra(2023, '2020s'), true);
  assert.equal(matchesEra(2016, '2010s'), true);
  assert.equal(matchesEra(2007, '2000s'), true);
  assert.equal(matchesEra(1991, 'classic'), true);
  assert.equal(matchesEra(1973, 'classic'), true);
  assert.equal(matchesEra(2016, '2020s'), false);
  assert.equal(matchesEra(1982, 'all'), true);
});

test('backup export and import round-trip local listening archive safely', () => {
  const sample = {
    logs: {
      '11': {
        album: { id: 11, title: 'My Dear Melancholy,', artist: 'The Weeknd' },
        rating: 5,
        date: '2026-12-10'
      }
    },
    saved: {
      '3': { id: 3, title: 'SOS', artist: 'SZA' }
    },
    picks: {
      'The Weeknd': [{ id: 11, title: 'My Dear Melancholy,' }]
    },
    fav: { name: 'The Weeknd' },
    activity: [{ ts: 1700000000000, type: 'log', label: 'Logged My Dear Melancholy,' }]
  };

  const exported = buildArchiveBackup(sample);
  assert.equal(exported.app, 'house-of-sounds');
  assert.equal(exported.version, BACKUP_VERSION);

  const parsed = parseArchiveBackup(JSON.stringify(exported));
  assert.equal(parsed.ok, true);
  assert.equal(parsed.counts.logs, 1);
  assert.equal(parsed.counts.saved, 1);
  assert.equal(parsed.data.fav.name, 'The Weeknd');
});

test('invalid backup files fail cleanly with readable messages', () => {
  assert.equal(parseArchiveBackup('{bad json').ok, false);
  assert.equal(parseArchiveBackup('{"app":"other"}').ok, false);
});
