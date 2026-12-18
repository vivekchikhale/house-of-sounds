/**
 * Safe storage utilities with seamless fallback migration from legacy `afterhours-*` keys.
 */

// Listening data belongs to whoever is signed in on this device. These keys
// are stored once per account; everything else (appearance, caches, hints)
// is shared by the device. A guest uses the plain keys.
export const SESSION_KEY = 'hos-session';
export const USER_KEYS = [
  'hos-logs', 'hos-wish', 'hos-saved', 'hos-activity', 'hos-picks', 'hos-fav', 'hos-starred',
  'hos-search-recent', 'hos-social', 'hos-profile', 'hos-collections', 'hos-paths', 'hos-notify'
];
const USER_KEY_SET = new Set(USER_KEYS);

// Set by cloudSync.js once someone is signed in; null for guests and tests.
let syncHook = null;
export function setSyncHook(hook) {
  syncHook = typeof hook === 'function' ? hook : null;
}

export function accountKey(key, username) {
  return username && USER_KEY_SET.has(key) ? `${key}::${username}` : key;
}

function sessionUser() {
  try {
    return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null')?.username || null;
  } catch {
    return null;
  }
}

export function loadJSON(key, fallback, legacyKey = null) {
  try {
    const user = sessionUser();
    if (user && USER_KEY_SET.has(key)) {
      const own = localStorage.getItem(accountKey(key, user));
      return own !== null ? JSON.parse(own) : fallback;
    }
    const raw = localStorage.getItem(key);
    if (raw !== null) return JSON.parse(raw);
    if (legacyKey) {
      const legacyRaw = localStorage.getItem(legacyKey);
      if (legacyRaw !== null) return JSON.parse(legacyRaw);
    }
    return fallback;
  } catch {
    return fallback;
  }
}

export function storeJSON(key, value) {
  try {
    const user = sessionUser();
    localStorage.setItem(accountKey(key, user), JSON.stringify(value));
    if (user && syncHook && USER_KEY_SET.has(key)) syncHook(key, value);
    return true;
  } catch {
    return false;
  }
}

export function loadSessionJSON(key, fallback) {
  try {
    const raw = sessionStorage.getItem(key);
    return raw !== null ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export function storeSessionJSON(key, value) {
  try {
    sessionStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function removeSessionKey(key) {
  try {
    sessionStorage.removeItem(key);
  } catch {
    // ignore storage restrictions
  }
}
