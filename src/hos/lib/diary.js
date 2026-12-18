import { normalizeSearchText } from './search.js';

export function dateInputValue(value = new Date()) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.valueOf())) return '';
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function dateInputToTimestamp(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value ?? '')) return null;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day, 12, 0, 0, 0);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) return null;
  return date.toISOString();
}

export function matchesDiaryEntry(entry, query) {
  const tokens = normalizeSearchText(query).split(' ').filter(Boolean);
  if (!tokens.length) return true;
  const album = entry?.album ?? {};
  const content = normalizeSearchText([
    album.title,
    album.albumTitle,
    album.artist,
    album.genre,
    entry?.mediaType,
    entry?.review,
    entry?.notes,
    entry?.date
  ].filter(Boolean).join(' '));
  return tokens.every((token) => content.includes(token));
}
