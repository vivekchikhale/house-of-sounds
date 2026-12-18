// Recently opened records: newest first, one entry per record, capped.
export const RECENT_LIMIT = 8;

const KEEP = ['id', 'title', 'artist', 'year', 'cover', 'genre', 'collectionId', 'artistId', 'url', 'trackCount', 'releaseDate', 'source'];

export function compactRecord(album) {
  const out = {};
  for (const key of KEEP) {
    const value = album?.[key];
    if (value !== undefined && value !== null && typeof value !== 'object') out[key] = value;
  }
  return out;
}

export function pushRecent(list, album, limit = RECENT_LIMIT) {
  if (!album || album.id === undefined || album.id === null || !album.title) return Array.isArray(list) ? list : [];
  const rest = (Array.isArray(list) ? list : []).filter((item) => String(item.id) !== String(album.id));
  return [compactRecord(album), ...rest].slice(0, limit);
}
