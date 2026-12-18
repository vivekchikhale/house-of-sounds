/**
 * Browser-local archive backup, validation, and era helpers for HOUSE OF SOUNDS.
 * Everything stays strictly on the user's own device.
 */

export const BACKUP_VERSION = 1;

export const ERA_FILTERS = [
  { id: 'all', label: 'All eras' },
  { id: '2020s', label: '2020s' },
  { id: '2010s', label: '2010s' },
  { id: '2000s', label: '2000s' },
  { id: 'classic', label: 'Before 2000' }
];

export function matchesEra(yearValue, eraId = 'all') {
  if (!eraId || eraId === 'all') return true;
  const year = Number(yearValue);
  if (!Number.isFinite(year) || year <= 0) return false;
  if (eraId === '2020s') return year >= 2020 && year <= 2029;
  if (eraId === '2010s') return year >= 2010 && year <= 2019;
  if (eraId === '2000s') return year >= 2000 && year <= 2009;
  if (eraId === 'classic') return year < 2000;
  return true;
}

export function buildArchiveBackup({
  logs = {},
  saved = {},
  picks = {},
  fav = null,
  starred = {},
  activity = []
} = {}) {
  return {
    app: 'house-of-sounds',
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    data: {
      logs: logs && typeof logs === 'object' ? logs : {},
      saved: saved && typeof saved === 'object' ? saved : {},
      picks: picks && typeof picks === 'object' ? picks : {},
      fav: fav && typeof fav === 'object' ? fav : null,
      starred: starred && typeof starred === 'object' ? starred : {},
      activity: Array.isArray(activity) ? activity.slice(0, 40) : []
    }
  };
}

export function parseArchiveBackup(rawInput) {
  let parsed;
  try {
    parsed = typeof rawInput === 'string' ? JSON.parse(rawInput) : rawInput;
  } catch {
    return { ok: false, error: 'The selected file is not valid JSON.' };
  }

  if (!parsed || typeof parsed !== 'object' || parsed.app !== 'house-of-sounds') {
    return { ok: false, error: 'This file is not a House of Sounds archive backup.' };
  }

  const payload = parsed.data;
  if (!payload || typeof payload !== 'object') {
    return { ok: false, error: 'Archive backup data is missing or malformed.' };
  }

  const safeObject = (value) =>
    value && typeof value === 'object' && !Array.isArray(value) ? value : {};

  const logs = {};
  for (const [id, entry] of Object.entries(safeObject(payload.logs))) {
    if (entry && typeof entry === 'object' && entry.album?.title) {
      logs[id] = entry;
    }
  }

  const saved = {};
  for (const [id, album] of Object.entries(safeObject(payload.saved))) {
    if (album && typeof album === 'object' && album.title) {
      saved[id] = album;
    }
  }

  const picks = {};
  for (const [artist, list] of Object.entries(safeObject(payload.picks))) {
    if (Array.isArray(list)) {
      picks[artist] = list.filter((item) => item && typeof item === 'object' && item.title).slice(0, 3);
    }
  }

  const starred = safeObject(payload.starred);
  const fav = payload.fav && typeof payload.fav === 'object' && payload.fav.name ? payload.fav : null;
  const activity = Array.isArray(payload.activity)
    ? payload.activity.filter((item) => item && typeof item === 'object' && item.ts).slice(0, 40)
    : [];

  return {
    ok: true,
    data: { logs, saved, picks, fav, starred, activity },
    counts: {
      logs: Object.keys(logs).length,
      saved: Object.keys(saved).length,
      artists: Object.keys(picks).length
    }
  };
}
