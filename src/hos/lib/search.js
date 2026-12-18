const combiningMarks = /\p{M}+/gu;
const nonWord = /[^\p{L}\p{N}]+/gu;

const QUERY_ALIASES = new Map([
  ['pnd', 'partynextdoor'],
  ['kdot', 'kendrick lamar'],
  ['abel', 'the weeknd'],
  ['dsotm', 'dark side of the moon'],
  ['hob', 'house of balloons'],
  ['mdm', 'my dear melancholy'],
  ['wlr', 'whole lotta red'],
  ['bill', 'billie eilish']
]);

/** Normalize user queries and metadata for accent- and punctuation-insensitive matching. */
export function normalizeSearchText(value) {
  return String(value ?? '')
    .normalize('NFKD')
    .replace(combiningMarks, '')
    .toLocaleLowerCase()
    .replace(nonWord, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

function squashSpaces(value) {
  return String(value ?? '').replace(/\s+/g, '');
}

export function expandSearchAliases(normalizedQuery) {
  if (!normalizedQuery) return [];
  const out = [normalizedQuery];
  const mapped = QUERY_ALIASES.get(normalizedQuery);
  if (mapped && mapped !== normalizedQuery) out.push(mapped);
  return out;
}

function editDistance(left, right) {
  if (left === right) return 0;
  if (!left.length) return right.length;
  if (!right.length) return left.length;

  let previous = Array.from({ length: right.length + 1 }, (_, i) => i);
  for (let row = 1; row <= left.length; row++) {
    const current = [row];
    for (let col = 1; col <= right.length; col++) {
      const substitution = previous[col - 1] + (left[row - 1] === right[col - 1] ? 0 : 1);
      current[col] = Math.min(previous[col] + 1, current[col - 1] + 1, substitution);
    }
    previous = current;
  }
  return previous[right.length];
}

function fuzzyTokenMatch(queryToken, candidate) {
  if (queryToken.length < 3) return false;
  const candidateSquashed = squashSpaces(candidate);
  if (candidateSquashed.startsWith(queryToken)) return true;
  return candidate.split(' ').some((token) => {
    if (token.startsWith(queryToken)) return true;
    if (token.length < 4 || Math.abs(token.length - queryToken.length) > 2) return false;
    return editDistance(queryToken, token) <= (queryToken.length >= 6 ? 2 : 1);
  });
}

function textScore(query, candidate) {
  if (!candidate || !query) return 0;
  if (candidate === query) return 100;
  if (candidate.startsWith(query)) return 82;

  const qSquashed = squashSpaces(query);
  const cSquashed = squashSpaces(candidate);
  if (cSquashed === qSquashed) return 96;
  if (cSquashed.startsWith(qSquashed)) return 80;
  if (cSquashed.includes(qSquashed) && qSquashed.length >= 3) return 68;

  if (candidate.includes(query)) return 72 - Math.min(candidate.indexOf(query), 20) / 4;

  const queryTokens = query.split(' ');
  const candidateTokens = candidate.split(' ');
  if (queryTokens.every((token) => candidateTokens.some((word) => word.startsWith(token)))) {
    return 64;
  }
  if (queryTokens.every((token) => candidate.includes(token))) return 56;
  if (queryTokens.every((token) => fuzzyTokenMatch(token, candidate))) return 42;
  return 0;
}

/**
 * Generate quick local autocomplete suggestions from catalog + archive + aliases.
 */
export function buildSearchHints(query, { catalog = [], recent = [], logs = {}, saved = {} } = {}) {
  const q = normalizeSearchText(query);
  if (q.length < 2) return [];
  const terms = new Set();
  const add = (label) => {
    if (label) terms.add(String(label).trim());
  };

  for (const r of recent) add(r);
  for (const a of catalog) {
    add(a.artist);
    add(a.title);
  }
  for (const entry of Object.values(logs)) {
    add(entry?.album?.artist);
    add(entry?.album?.title);
  }
  for (const item of Object.values(saved)) {
    add(item?.artist);
    add(item?.title);
  }
  for (const [alias, expansion] of QUERY_ALIASES) {
    if (alias.startsWith(q) || q.startsWith(alias)) add(expansion);
  }

  const ranked = [...terms]
    .map((text, index) => ({ text, index, score: textScore(q, normalizeSearchText(text)) }))
    .filter((entry) => entry.score >= 42)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, 6)
    .map((entry) => entry.text);
  return ranked;
}

/**
 * Return matching records in stable relevance order. Field weights keep title/name
 * matches ahead of artist, album, and supporting metadata matches.
 */
export function rankSearchResults(items, query, fields = ['title', 'name', 'artist', 'album', 'genre', 'year']) {
  const normalizedQuery = normalizeSearchText(query);
  if (!normalizedQuery) return [...items];

  const weights = { title: 1, name: 1, artist: 0.9, album: 0.74, genre: 0.52, year: 0.5 };
  const aliases = expandSearchAliases(normalizedQuery);
  return items
    .map((item, index) => {
      const score = fields.reduce((best, field) => {
        const value = Array.isArray(item?.[field]) ? item[field].join(' ') : item?.[field];
        const norm = normalizeSearchText(value);
        const s = Math.max(...aliases.map((qVariant) => textScore(qVariant, norm)));
        return Math.max(best, s * (weights[field] ?? 0.7));
      }, 0);
      return { item, index, score };
    })
    .filter((result) => result.score > 0)
    .sort((left, right) => right.score - left.score || left.index - right.index)
    .map((result) => result.item);
}

/**
 * Music-specific ranking keeps direct artist matches ahead of coincidental
 * track-title matches, while exact album and track titles still lead their
 * own category.
 */
export function rankMusicResults(items, query, kind = 'album') {
  const q = normalizeSearchText(query);
  if (!q) return [...items];
  const variants = expandSearchAliases(q);

  return items
    .map((item, index) => {
      const name = normalizeSearchText(item?.name);
      const title = normalizeSearchText(item?.title);
      const artist = normalizeSearchText(item?.artist);
      const album = normalizeSearchText(item?.album);
      const combo = `${artist} ${title}`.trim();
      let score = 0;

      for (const qv of variants) {
        if (kind === 'artist') {
          let s = textScore(qv, name);
          if (name === qv) s = Math.max(s, 160);
          else if (name.startsWith(qv)) s = Math.max(s, 96);
          score = Math.max(score, s);
        } else {
          const titleScore = textScore(qv, title);
          const artistScore = textScore(qv, artist);
          const comboScore = textScore(qv, combo) * 0.95;
          const albumScore = kind === 'track' ? textScore(qv, album) : 0;
          let s = Math.max(titleScore, artistScore * 0.92, comboScore, albumScore * 0.78);

          if (artist && artist === qv) s = Math.max(s, 146);
          if (title && title === qv) s = Math.max(s, kind === 'track' ? 142 : 140);
          score = Math.max(score, s);
        }
      }

      const providerRank = Number(item?.providerRank);
      if (Number.isFinite(providerRank) && providerRank > 0) {
        score += Math.max(0, 12 - providerRank) * 0.14;
      }
      const catalogMatches = Number(item?.catalogMatches);
      if (kind === 'artist' && Number.isFinite(catalogMatches) && catalogMatches > 0) {
        score += Math.min(12, catalogMatches) * 1.4;
      }
      const popularity = Number(item?.popularity);
      if (Number.isFinite(popularity)) score += Math.max(0, Math.min(12, popularity / 10));
      return { item, index, score };
    })
    .filter((result) => result.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((result) => result.item);
}

/**
 * The search option that covers most of the query's words in its name, or in
 * its title and artist together. Ties keep the earlier option. Pure.
 */
export function pickTopMatch(query, options = []) {
  const words = normalizeSearchText(query).split(' ').filter(Boolean);
  let best = null;
  let bestScore = -1;
  for (const option of options) {
    const item = option?.item || {};
    const text = ` ${normalizeSearchText(`${item.name || ''} ${item.title || ''} ${item.artist || ''}`)} `;
    const score = words.filter((word) => text.includes(` ${word} `)).length;
    if (score > bestScore) {
      best = option;
      bestScore = score;
    }
  }
  return best;
}
