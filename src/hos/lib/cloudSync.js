/**
 * Mirrors each signed-in listener's private archive to Supabase. The browser
 * remains the working copy; account-scoped rows follow the listener between
 * devices, including private recent searches.
 */
import { supabase } from '@/integrations/supabase/client';
import { USER_KEYS, accountKey, setSyncHook } from './storage.js';

// Social actions and account identity now have normalized Supabase tables.
// Keep the listening archive in user_data, but never let stale browser copies
// overwrite the account's shared follow/like state or canonical profile.
const SYNC_KEYS = USER_KEYS.filter((key) => !['hos-social', 'hos-profile'].includes(key));
const SYNC_SET = new Set(SYNC_KEYS);
const pending = new Map();
const remoteValues = new Map();
const listeners = new Set();
let timer = null;
let owner = null;
let inFlight = null;
let realtimeChannel = null;
let state = { status: 'local', syncedAt: 0 };
let visibilityHandler = null;

export function getCloudSyncState() {
  return state;
}

export function subscribeCloudSync(listener) {
  if (typeof listener !== 'function') return () => {};
  listeners.add(listener);
  listener(state);
  return () => listeners.delete(listener);
}

function setState(status, syncedAt = state.syncedAt) {
  state = { status, syncedAt };
  for (const listener of listeners) listener(state);
}

function remoteKey(key, accountId = owner) {
  return `${accountId}:${key}`;
}

function schedule(delay = 900) {
  clearTimeout(timer);
  timer = setTimeout(() => { void flush(); }, delay);
}

async function flush() {
  clearTimeout(timer);
  timer = null;
  if (!owner || !pending.size) return;
  if (inFlight) {
    await inFlight;
    if (pending.size && owner) return flush();
    return;
  }

  const accountId = owner;
  const rows = [...pending.entries()].map(([key, value]) => ({ user_id: accountId, key, value }));
  pending.clear();
  setState('saving');

  inFlight = (async () => {
    let failed = false;
    try {
      const { error } = await supabase.from('user_data').upsert(rows, { onConflict: 'user_id,key' });
      if (error) throw error;
      if (owner === accountId) setState('synced', Date.now());
    } catch {
      failed = true;
      // Restore only into the same listener's queue. Never hand one person's
      // private archive to the next account opened in this browser.
      if (owner === accountId) {
        for (const row of rows) if (!pending.has(row.key)) pending.set(row.key, row.value);
        setState('error');
      }
    } finally {
      inFlight = null;
      if (pending.size && owner === accountId) schedule(failed ? 5000 : 900);
    }
  })();
  await inFlight;
}

function queue(key, value) {
  if (!owner || !SYNC_SET.has(key) || value === undefined) return;
  const serialized = JSON.stringify(value);
  const snapshotKey = remoteKey(key);
  if (remoteValues.get(snapshotKey) === serialized) {
    remoteValues.delete(snapshotKey);
    return;
  }
  pending.set(key, value);
  setState('saving');
  schedule();
}

function stopRealtime() {
  const channel = realtimeChannel;
  realtimeChannel = null;
  if (channel) void supabase.removeChannel(channel).catch(() => {});
}

function hydrateRow(row, account) {
  if (owner !== account.id || row?.user_id !== account.id || !SYNC_SET.has(row.key) || pending.has(row.key)) return;
  const serialized = JSON.stringify(row.value);
  try {
    localStorage.setItem(accountKey(row.key, account.username), serialized);
  } catch {
    return;
  }
  remoteValues.set(remoteKey(row.key, account.id), serialized);
  if (typeof window !== 'undefined' && typeof CustomEvent !== 'undefined') {
    window.dispatchEvent(new CustomEvent('hos:archive-sync', {
      detail: { key: row.key, value: row.value, updatedAt: row.updated_at || null }
    }));
  }
  if (!pending.size && !inFlight) setState('synced', Date.parse(row.updated_at) || Date.now());
}

function startRealtime(account) {
  if (typeof window === 'undefined') return;
  stopRealtime();
  realtimeChannel = supabase
    .channel(`hos-private-archive-${account.id}`)
    .on('postgres_changes', {
      event: '*', schema: 'public', table: 'user_data', filter: `user_id=eq.${account.id}`
    }, (payload) => hydrateRow(payload.new, account))
    .subscribe();
}

/** Load the account archive before mount, then mirror future local changes. */
export async function startCloudSync(account) {
  clearTimeout(timer);
  timer = null;
  stopRealtime();
  const nextOwner = account?.id || null;
  if (owner && owner !== nextOwner && pending.size) {
    await flush();
    // Failed values remain in the previous account's localStorage. Drop the
    // retry queue before assigning a different owner to avoid cross-account writes.
    if (owner !== nextOwner) pending.clear();
  }
  owner = nextOwner;

  if (!owner) {
    pending.clear();
    setSyncHook(null);
    setState('local', 0);
    if (typeof document !== 'undefined' && visibilityHandler) {
      document.removeEventListener('visibilitychange', visibilityHandler);
      visibilityHandler = null;
    }
    return { ok: true, local: true };
  }

  setState('loading');
  try {
    const { data, error } = await supabase.from('user_data').select('key, value').eq('user_id', owner);
    if (error) throw error;

    const remote = new Set();
    for (const row of data || []) {
      if (!SYNC_SET.has(row.key)) continue;
      remote.add(row.key);
      try {
        const serialized = JSON.stringify(row.value);
        localStorage.setItem(accountKey(row.key, account.username), serialized);
        remoteValues.set(remoteKey(row.key, owner), serialized);
      } catch {
        // Keep the remote value available to the account even when this device
        // has no room to cache it.
      }
    }
    for (const key of SYNC_KEYS) {
      if (remote.has(key)) continue;
      try {
        const raw = localStorage.getItem(accountKey(key, account.username));
        if (raw !== null) pending.set(key, JSON.parse(raw));
      } catch {
        // Skip unreadable local values rather than blocking sign-in.
      }
    }

    setSyncHook(queue);
    if (pending.size) await flush();
    else setState('synced', Date.now());

    if (typeof document !== 'undefined') {
      if (visibilityHandler) document.removeEventListener('visibilitychange', visibilityHandler);
      visibilityHandler = () => {
        if (document.visibilityState === 'hidden') void flush();
      };
      document.addEventListener('visibilitychange', visibilityHandler);
    }
    startRealtime(account);
    return { ok: true };
  } catch {
    setSyncHook(queue);
    setState('error');
    schedule(5000);
    return { ok: false, error: 'Account sync is unavailable. Your changes remain saved on this device.' };
  }
}
