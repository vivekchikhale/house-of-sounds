/**
 * Accessible dynamic color palette extraction for any album cover artwork.
 * Uses canvas pixel clustering when CORS permits and falls back cleanly to a
 * deterministic hash palette derived from the record's title & artist.
 */

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function hslToRgb(h, s, l) {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0, g = 0, b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return [
    Math.round((r + m) * 255),
    Math.round((g + m) * 255),
    Math.round((b + m) * 255)
  ];
}

function rgbToHex(r, g, b) {
  return (
    '#' +
    [r, g, b]
      .map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0'))
      .join('')
  );
}

function rgbToHsl(r, g, b) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) * 60;
    else if (max === gn) h = ((bn - rn) / d + 2) * 60;
    else h = ((rn - gn) / d + 4) * 60;
  }
  return [h, s, l];
}

export function buildThemeFromSeedHue(hue, sat = 0.45, moodName = 'Custom Room', surfaceMode = 'dark') {
  const safeHue = ((Number(hue) % 360) + 360) % 360;
  const safeSat = clamp(Number(sat) || 0.45, 0.14, 0.68);
  const isLight = surfaceMode === 'light';

  if (isLight) {
    const domRgb = hslToRgb(safeHue, clamp(safeSat * 1.05, 0.22, 0.62), 0.34);
    const highRgb = hslToRgb(safeHue, clamp(safeSat * 1.1, 0.24, 0.66), 0.27);
    const secRgb = hslToRgb(safeHue, clamp(safeSat * 0.35, 0.08, 0.22), 0.88);
    const bgRgb = hslToRgb(safeHue, 0.14, 0.94);
    const surfRgb = hslToRgb(safeHue, 0.14, 0.98);
    const raisedRgb = hslToRgb(safeHue, 0.16, 0.89);

    return {
      colorScheme: 'light',
      background: rgbToHex(...bgRgb),
      surface: rgbToHex(...surfRgb),
      raised: rgbToHex(...raisedRgb),
      text: '#171513',
      secondaryText: '#4F4840',
      mutedText: '#766E64',
      border: 'rgba(23, 21, 19, 0.15)',
      borderSubtle: 'rgba(23, 21, 19, 0.09)',
      glass: 'rgba(23, 21, 19, 0.05)',
      scrim: 'rgba(244, 239, 230, 0.72)',
      dominant: rgbToHex(...domRgb),
      secondary: rgbToHex(...secRgb),
      highlight: rgbToHex(...highRgb),
      headlineColor: '#161412',
      borderColor: `rgba(${domRgb[0]}, ${domRgb[1]}, ${domRgb[2]}, 0.34)`,
      glowColor: `rgba(${domRgb[0]}, ${domRgb[1]}, ${domRgb[2]}, 0.16)`,
      tintBg: `rgba(${bgRgb[0]}, ${bgRgb[1]}, ${bgRgb[2]}, 0.78)`,
      onAccent: '#FAF8F5',
      contrastMode: 'gallery-paper',
      moodLabel: moodName
    };
  }

  const domRgb = hslToRgb(safeHue, safeSat, 0.40);
  const highRgb = hslToRgb(safeHue, clamp(safeSat + 0.12, 0.22, 0.74), 0.68);
  const secRgb = hslToRgb(safeHue, clamp(safeSat * 0.7, 0.12, 0.45), 0.11);
  const bgRgb = hslToRgb(safeHue, clamp(safeSat * 0.55, 0.08, 0.32), 0.08);
  const surfRgb = hslToRgb(safeHue, clamp(safeSat * 0.5, 0.08, 0.30), 0.12);
  const raisedRgb = hslToRgb(safeHue, clamp(safeSat * 0.48, 0.08, 0.28), 0.16);

  return {
    colorScheme: 'dark',
    background: rgbToHex(...bgRgb),
    surface: rgbToHex(...surfRgb),
    raised: rgbToHex(...raisedRgb),
    text: '#F2EFEA',
    secondaryText: '#BEB8B0',
    mutedText: '#8C857D',
    border: 'rgba(242, 239, 234, 0.15)',
    borderSubtle: 'rgba(242, 239, 234, 0.08)',
    glass: 'rgba(242, 239, 234, 0.07)',
    scrim: `rgba(${bgRgb[0]}, ${bgRgb[1]}, ${bgRgb[2]}, 0.72)`,
    dominant: rgbToHex(...domRgb),
    secondary: rgbToHex(...secRgb),
    highlight: rgbToHex(...highRgb),
    headlineColor: '#F4F1EC',
    borderColor: `rgba(${highRgb[0]}, ${highRgb[1]}, ${highRgb[2]}, 0.30)`,
    glowColor: `rgba(${domRgb[0]}, ${domRgb[1]}, ${domRgb[2]}, 0.26)`,
    tintBg: `rgba(${bgRgb[0]}, ${bgRgb[1]}, ${bgRgb[2]}, 0.76)`,
    onAccent: '#FAF8F5',
    contrastMode: 'dynamic-room',
    moodLabel: moodName
  };
}

export function fallbackPaletteSeed(album) {
  const key = `${album?.title || ''}:${album?.artist || ''}:${album?.genre || ''}`;
  let hash = 2166136261;
  for (let i = 0; i < key.length; i += 1) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const hue = Math.abs(hash) % 360;
  const sat = 0.34 + (Math.abs(hash >> 8) % 24) / 100;
  return { hue, sat };
}

/**
 * Sample representative hue & saturation from an album cover image URL.
 * Always resolves safely — never throws if an external image blocks CORS.
 */
export async function extractPaletteSeedFromCover(url, album = null) {
  if (!url || typeof document === 'undefined' || typeof Image === 'undefined') {
    return fallbackPaletteSeed(album);
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const done = (seed) => {
      img.onload = null;
      img.onerror = null;
      resolve(seed);
    };
    const timer = setTimeout(() => done(fallbackPaletteSeed(album)), 2500);

    img.onload = () => {
      clearTimeout(timer);
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 24;
        canvas.height = 24;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return done(fallbackPaletteSeed(album));
        ctx.drawImage(img, 0, 0, 24, 24);
        const { data } = ctx.getImageData(0, 0, 24, 24);
        const buckets = new Array(12).fill(null).map(() => ({ weight: 0, hueSum: 0, satSum: 0 }));

        for (let i = 0; i < data.length; i += 4) {
          const r = data[i], g = data[i + 1], b = data[i + 2], a = data[i + 3];
          if (a < 180) continue;
          const [h, s, l] = rgbToHsl(r, g, b);
          if (l < 0.08 || l > 0.92) continue;
          const bIdx = Math.floor(h / 30) % 12;
          const weight = 0.25 + s * 1.4 + (1 - Math.abs(l - 0.5)) * 0.4;
          buckets[bIdx].weight += weight;
          buckets[bIdx].hueSum += h * weight;
          buckets[bIdx].satSum += s * weight;
        }

        const best = buckets.reduce((top, cur) => (cur.weight > top.weight ? cur : top), buckets[0]);
        if (!best || best.weight <= 0) return done(fallbackPaletteSeed(album));
        return done({
          hue: best.hueSum / best.weight,
          sat: clamp((best.satSum / best.weight) * 0.85, 0.16, 0.64)
        });
      } catch {
        return done(fallbackPaletteSeed(album));
      }
    };

    img.onerror = () => {
      clearTimeout(timer);
      done(fallbackPaletteSeed(album));
    };

    img.src = url;
  });
}
