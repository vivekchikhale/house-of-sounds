import { getAlbumTheme, resolveCoverUrl } from '../data/albums.js';
import { ARTIST_LINES } from '../data/editorial.js';

/**
 * Build editorial artist flashcards from the curated catalog. No provider
 * request is involved: a card only exists because the artist has records here.
 */
export function buildArtistCards(catalog = []) {
  const byArtist = new Map();

  for (const album of catalog) {
    if (!album?.artist) continue;
    if (!byArtist.has(album.artist)) byArtist.set(album.artist, []);
    byArtist.get(album.artist).push(album);
  }

  return [...byArtist.entries()]
    .map(([name, albums]) => {
      const ordered = [...albums].sort(
        (a, b) => Number(b.year || 0) - Number(a.year || 0)
      );
      const years = ordered
        .map((album) => Number(album.year))
        .filter((year) => Number.isFinite(year));
      const genres = [...new Set(ordered.map((album) => album.genre).filter(Boolean))];
      const theme = getAlbumTheme(ordered[0]);
      return {
        name,
        line: ARTIST_LINES[name] || 'In the house',
        albums: ordered,
        count: ordered.length,
        genre: genres[0] || 'Music',
        genres,
        span: years.length
          ? years.length === 1
            ? String(years[0])
            : `${Math.min(...years)}–${Math.max(...years)}`
          : '',
        cover: resolveCoverUrl(ordered[0]),
        covers: ordered.slice(0, 3).map((album) => resolveCoverUrl(album)),
        accent: theme.dominant,
        glow: theme.glowColor,
        mood: theme.moodLabel
      };
    })
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}
