import test from 'node:test';
import assert from 'node:assert/strict';
import { dateInputToTimestamp, dateInputValue, matchesDiaryEntry } from './diary.js';

test('date input values use the browser local calendar date', () => {
  assert.equal(dateInputValue(new Date(2025, 2, 9, 23, 30)), '2025-03-09');
});

test('valid diary dates round trip without shifting calendar days', () => {
  const timestamp = dateInputToTimestamp('2025-03-09');
  assert.ok(timestamp);
  assert.equal(dateInputValue(timestamp), '2025-03-09');
});

test('invalid diary dates are rejected', () => {
  assert.equal(dateInputToTimestamp('2025-02-29'), null);
  assert.equal(dateInputToTimestamp('not-a-date'), null);
});

test('diary search matches album metadata, reviews, and private notes', () => {
  const entry = {
    album: { title: 'Beyoncé — Lemonade', artist: 'Beyoncé', genre: 'Pop' },
    review: 'A vivid, unforgettable listen',
    notes: 'Played it on a rainy Sunday'
  };
  assert.equal(matchesDiaryEntry(entry, 'Beyonce'), true);
  assert.equal(matchesDiaryEntry(entry, 'rainy sunday'), true);
  assert.equal(matchesDiaryEntry(entry, 'jazz'), false);
  assert.equal(matchesDiaryEntry(entry, ''), true);
});
