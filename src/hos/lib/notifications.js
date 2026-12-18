/**
 * The updates a listener is told about.
 *
 * Without a shared account service nobody else can follow, like or reply to
 * this listener, so none of those are generated. What can be reported truthfully
 * today is a dated release from an artist in their own diary or saved shelf.
 * `kind` is kept open so a hosted service can add follower, like and reply
 * updates through the same list.
 */
import { daysUntil, formatReleaseDay, releaseDay } from './releases.js';

export const NOTIFY_KEY = 'hos-notify';
const MAX_READ = 300;

export const emptyNotifyState = () => ({ read: {} });

export function normalizeNotifyState(raw) {
  const read = raw && typeof raw.read === 'object' && raw.read ? raw.read : {};
  return { read: { ...read } };
}

/** One update per dated release from the listener's own artists, newest news first. */
export function releaseNotifications(items = [], now = Date.now()) {
  return items
    .filter((item) => item?.fromYourArtists && Number.isFinite(daysUntil(item.releaseDate, now)))
    .map((item) => {
      const days = daysUntil(item.releaseDate, now);
      const what = item.type === 'Album' ? item.title : `${item.title} (${item.type})`;
      const text = days === 0
        ? `${item.artist} released ${what} today.`
        : days < 0
          ? `${item.artist} released ${what} on ${formatReleaseDay(item.releaseDate)}.`
          : `${item.artist} has ${what} dated for ${formatReleaseDay(item.releaseDate)}.`;
      // The id carries the state, so a pre-order announces itself again on release day.
      return { id: `release:${item.id}:${days > 0 ? 'dated' : 'out'}`, kind: 'release', text, days, when: releaseDay(item.releaseDate), album: item };
    })
    .sort((a, b) => Math.abs(a.days) - Math.abs(b.days) || b.when - a.when);
}

export const isUnread = (state, id) => !state?.read?.[id];

export function unreadCount(list = [], state = emptyNotifyState()) {
  return list.filter((item) => isUnread(state, item.id)).length;
}

export function markRead(state, ids = [], now = Date.now()) {
  const read = { ...(state?.read || {}) };
  for (const id of ids) if (!read[id]) read[id] = now;
  const entries = Object.entries(read).sort((a, b) => b[1] - a[1]).slice(0, MAX_READ);
  return { read: Object.fromEntries(entries) };
}
