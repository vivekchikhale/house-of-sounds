import { loadJSON, storeJSON } from './storage.js';
import { pushRecent } from './recent.js';

const KEY = 'hos-recent-opened';
const initial = loadJSON(KEY, []);

export const recentShelf = $state({ items: Array.isArray(initial) ? initial : [] });

export function rememberRecord(album) {
  recentShelf.items = pushRecent(recentShelf.items, album);
  storeJSON(KEY, recentShelf.items);
}

export function clearRecent() {
  recentShelf.items = [];
  storeJSON(KEY, []);
}
