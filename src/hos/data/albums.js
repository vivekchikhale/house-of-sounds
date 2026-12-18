/**
 * Central catalog, featured hero albums, and art-directed contextual palettes
 * for HOUSE OF SOUNDS.
 *
 * Every album uses locally bundled artwork in `/public/images` when available,
 * with a deterministic SVG placeholder fallback if an asset is missing.
 */

import { buildThemeFromSeedHue, fallbackPaletteSeed } from '../lib/colorExtract.js';

export const LOCAL_COVERS = {
  'my-dear-melancholy': '/images/my-dear-melancholy.webp',
  damn: '/images/damn.jpg',
  'house-of-balloons': '/images/house-of-balloons.webp',
  'after-hours': '/images/after-hours.png',
  currents: '/images/currents.png',
  sos: '/images/sos.png',
  blonde: '/images/blonde.png',
  utopia: '/images/utopia.png',
  'take-care': '/images/take-care.png',
  'whole-lotta-red': '/images/whole-lotta-red.png',
  igor: '/images/igor.jpg',
  melodrama: '/images/melodrama.jpg',
  thriller: '/images/thriller.jpg',
  graduation: '/images/graduation.jpg',
  '1989': '/images/1989.jpg',
  nevermind: '/images/nevermind.jpg',
  'dark-side-of-the-moon': '/images/dark-side-of-the-moon.jpg'
};

export const COVERLESS = new Set(['back-to-black']);

export const DEFAULT_THEME = {
  dominant: '#245889',
  secondary: '#0C1C2D',
  highlight: '#7FB2D8',
  headlineColor: '#EEF3F7',
  borderColor: 'rgba(127, 178, 216, 0.28)',
  glowColor: 'rgba(36, 88, 137, 0.26)',
  tintBg: 'rgba(10, 23, 36, 0.74)',
  onAccent: '#F4F8FC',
  contrastMode: 'crisp-mist',
  moodLabel: 'Open Water'
};

/**
 * Art-directed palettes keyed by album local slug.
 */
export const ALBUM_THEMES = {
  'my-dear-melancholy': {
    dominant: '#B84A24',
    secondary: '#281109',
    highlight: '#E08A4E',
    headlineColor: '#F4ECE2',
    borderColor: 'rgba(224, 138, 78, 0.30)',
    glowColor: 'rgba(184, 74, 36, 0.28)',
    tintBg: 'rgba(32, 14, 7, 0.74)',
    onAccent: '#FFF8F3',
    contrastMode: 'warm-ivory',
    moodLabel: 'Burnt Amber'
  },
  damn: {
    dominant: '#9E2126',
    secondary: '#2B0D0F',
    highlight: '#D85858',
    headlineColor: '#F5EFEA',
    borderColor: 'rgba(216, 88, 88, 0.30)',
    glowColor: 'rgba(158, 33, 38, 0.28)',
    tintBg: 'rgba(34, 11, 13, 0.74)',
    onAccent: '#FAF5F2',
    contrastMode: 'warm-white',
    moodLabel: 'Brick Crimson'
  },
  'house-of-balloons': {
    dominant: '#64646A',
    secondary: '#17171A',
    highlight: '#D4D4D8',
    headlineColor: '#F5F5F7',
    borderColor: 'rgba(212, 212, 216, 0.26)',
    glowColor: 'rgba(180, 180, 188, 0.16)',
    tintBg: 'rgba(18, 18, 20, 0.76)',
    onAccent: '#F5F5F7',
    contrastMode: 'monochrome',
    moodLabel: 'Silver Grain'
  },
  'after-hours': {
    dominant: '#8E1B24',
    secondary: '#230A0E',
    highlight: '#D86B6F',
    headlineColor: '#F2EAE6',
    borderColor: 'rgba(216, 107, 111, 0.28)',
    glowColor: 'rgba(142, 27, 36, 0.28)',
    tintBg: 'rgba(28, 9, 12, 0.75)',
    onAccent: '#FAF3F1',
    contrastMode: 'warm-ivory',
    moodLabel: 'Afterhours Red'
  },
  currents: {
    dominant: '#733D82',
    secondary: '#1B1124',
    highlight: '#D46C8C',
    headlineColor: '#F2EDF5',
    borderColor: 'rgba(212, 108, 140, 0.28)',
    glowColor: 'rgba(115, 61, 130, 0.26)',
    tintBg: 'rgba(22, 14, 30, 0.74)',
    onAccent: '#FAF5FC',
    contrastMode: 'cool-pearl',
    moodLabel: 'Prism Violet'
  },
  sos: {
    dominant: '#245889',
    secondary: '#0C1C2D',
    highlight: '#7FB2D8',
    headlineColor: '#EEF3F7',
    borderColor: 'rgba(127, 178, 216, 0.28)',
    glowColor: 'rgba(36, 88, 137, 0.26)',
    tintBg: 'rgba(10, 23, 36, 0.74)',
    onAccent: '#F4F8FC',
    contrastMode: 'crisp-mist',
    moodLabel: 'Open Water'
  },
  blonde: {
    dominant: '#637855',
    secondary: '#181E15',
    highlight: '#C9D2BA',
    headlineColor: '#F3F1EB',
    borderColor: 'rgba(201, 210, 186, 0.26)',
    glowColor: 'rgba(99, 120, 85, 0.22)',
    tintBg: 'rgba(20, 24, 18, 0.75)',
    onAccent: '#F7F9F2',
    contrastMode: 'bone-white',
    moodLabel: 'Alabaster & Sage'
  },
  utopia: {
    dominant: '#5E554D',
    secondary: '#141210',
    highlight: '#C4B7AA',
    headlineColor: '#F2EDE7',
    borderColor: 'rgba(196, 183, 170, 0.24)',
    glowColor: 'rgba(94, 85, 77, 0.22)',
    tintBg: 'rgba(16, 15, 14, 0.78)',
    onAccent: '#F7F3EF',
    contrastMode: 'stone',
    moodLabel: 'Obsidian Stone'
  },
  'take-care': {
    dominant: '#8F6A3B',
    secondary: '#21180D',
    highlight: '#D6B076',
    headlineColor: '#F4EFE6',
    borderColor: 'rgba(214, 176, 118, 0.28)',
    glowColor: 'rgba(143, 106, 59, 0.24)',
    tintBg: 'rgba(25, 18, 10, 0.75)',
    onAccent: '#FFF7E9',
    contrastMode: 'warm-gold',
    moodLabel: 'Gilded Nocturne'
  },
  'whole-lotta-red': {
    dominant: '#A81C24',
    secondary: '#1B0709',
    highlight: '#E04D55',
    headlineColor: '#F5F0F0',
    borderColor: 'rgba(224, 77, 85, 0.30)',
    glowColor: 'rgba(168, 28, 36, 0.28)',
    tintBg: 'rgba(20, 7, 9, 0.76)',
    onAccent: '#FFF5F5',
    contrastMode: 'warm-white',
    moodLabel: 'Vamp Crimson'
  },
  igor: {
    dominant: '#A66378',
    secondary: '#24141A',
    highlight: '#E3A4B6',
    headlineColor: '#F5EEF1',
    borderColor: 'rgba(227, 164, 182, 0.28)',
    glowColor: 'rgba(166, 99, 120, 0.24)',
    tintBg: 'rgba(28, 16, 20, 0.75)',
    onAccent: '#FFF7FA',
    contrastMode: 'warm-white',
    moodLabel: 'Dusty Rose'
  },
  melodrama: {
    dominant: '#274E8A',
    secondary: '#0C1628',
    highlight: '#7EA8DF',
    headlineColor: '#EEF2F8',
    borderColor: 'rgba(126, 168, 223, 0.28)',
    glowColor: 'rgba(39, 78, 138, 0.26)',
    tintBg: 'rgba(10, 18, 32, 0.75)',
    onAccent: '#F4F7FF',
    contrastMode: 'crisp-mist',
    moodLabel: 'Cobalt Night'
  }
};

// Tonal surfaces are authored per record rather than inferred from the loudest
// pixel in a sleeve. Each palette keeps interface copy readable while letting
// the whole archive shift with the album's mood.
const ALBUM_ENVIRONMENTS = {
  'my-dear-melancholy': { background: '#15110F', surface: '#211A17', raised: '#2B211D', text: '#F4EEE8', secondaryText: '#C1B4AA', mutedText: '#96877C' },
  damn: { background: '#150F10', surface: '#211719', raised: '#2B1D20', text: '#F5EFEC', secondaryText: '#C1B2B0', mutedText: '#93807E' },
  'house-of-balloons': { background: '#131416', surface: '#1D1E20', raised: '#28292B', text: '#F2F2F0', secondaryText: '#B8B9BB', mutedText: '#85878A' },
  'after-hours': { background: '#160D10', surface: '#221316', raised: '#2D191D', text: '#F4EDEE', secondaryText: '#C4B2B5', mutedText: '#958085' },
  currents: { background: '#15111A', surface: '#201A27', raised: '#2A2134', text: '#F3EEF6', secondaryText: '#C0B6C9', mutedText: '#8E8499' },
  sos: { background: '#0E1720', surface: '#16232E', raised: '#1E303E', text: '#EDF3F7', secondaryText: '#B5C5D0', mutedText: '#7F94A2' },
  blonde: { background: '#151812', surface: '#20251B', raised: '#2B3024', text: '#F1F1E9', secondaryText: '#BEC2B3', mutedText: '#8D9381' },
  utopia: { background: '#151311', surface: '#211D19', raised: '#2C2621', text: '#F1ECE6', secondaryText: '#BFB6AE', mutedText: '#8F857B' },
  'take-care': { background: '#18130D', surface: '#251D13', raised: '#33271A', text: '#F5EFE4', secondaryText: '#C8BAA5', mutedText: '#97866D' },
  'whole-lotta-red': { background: '#170D0E', surface: '#241416', raised: '#301A1D', text: '#F5EEEE', secondaryText: '#C7B4B6', mutedText: '#967D81' },
  igor: { background: '#190F14', surface: '#26171F', raised: '#35202B', text: '#F6EEF1', secondaryText: '#D0B9C2', mutedText: '#9A818C' },
  melodrama: { background: '#101522', surface: '#182238', raised: '#202E49', text: '#EEF2FA', secondaryText: '#B8C4D8', mutedText: '#7E8DA8' },
  thriller: { background: '#121419', surface: '#1D2028', raised: '#282C35', text: '#F1F1F2', secondaryText: '#B8BBC3', mutedText: '#858A96' },
  graduation: { background: '#17101C', surface: '#24182B', raised: '#33213B', text: '#F5EFF8', secondaryText: '#C8B9D0', mutedText: '#95849F' },
  'back-to-black': { background: '#17100F', surface: '#241916', raised: '#32221E', text: '#F4EDE8', secondaryText: '#C4B5AA', mutedText: '#958377' },
  '1989': { background: '#171319', surface: '#231C25', raised: '#302430', text: '#F5F0F2', secondaryText: '#C6B9C1', mutedText: '#948591' },
  nevermind: { background: '#111619', surface: '#192125', raised: '#242E33', text: '#EEF2F1', secondaryText: '#B5C0C1', mutedText: '#7F9093' },
  'dark-side-of-the-moon': { background: '#121315', surface: '#1C1E21', raised: '#282A2E', text: '#F1F1F0', secondaryText: '#B9B9B7', mutedText: '#858682' }
};

// Newer records receive a complete palette too, so switching albums never
// drops back to a generic accent or loses the environment treatment.
Object.assign(ALBUM_THEMES, {
  thriller: {
    dominant: '#555A64', secondary: '#15171C', highlight: '#D6D7DA',
    headlineColor: '#F1F1F2', borderColor: 'rgba(214, 215, 218, 0.25)',
    glowColor: 'rgba(130, 137, 151, 0.18)', tintBg: 'rgba(14, 16, 20, 0.78)',
    onAccent: '#F5F5F7', contrastMode: 'silver-black', moodLabel: 'Midnight Silver'
  },
  graduation: {
    dominant: '#784A90', secondary: '#211427', highlight: '#D990E8',
    headlineColor: '#F5EFF8', borderColor: 'rgba(217, 144, 232, 0.28)',
    glowColor: 'rgba(151, 88, 178, 0.23)', tintBg: 'rgba(25, 14, 31, 0.78)',
    onAccent: '#FFF6FF', contrastMode: 'orchid-night', moodLabel: 'Graduation Glow'
  },
  'back-to-black': {
    dominant: '#82432F', secondary: '#241411', highlight: '#D29272',
    headlineColor: '#F4EDE8', borderColor: 'rgba(210, 146, 114, 0.26)',
    glowColor: 'rgba(130, 67, 47, 0.22)', tintBg: 'rgba(27, 14, 12, 0.78)',
    onAccent: '#FFF6F1', contrastMode: 'smoked-copper', moodLabel: 'Smoked Copper'
  },
  '1989': {
    dominant: '#9E647E', secondary: '#241722', highlight: '#E1A6C0',
    headlineColor: '#F5F0F2', borderColor: 'rgba(225, 166, 192, 0.28)',
    glowColor: 'rgba(158, 100, 126, 0.22)', tintBg: 'rgba(26, 16, 26, 0.78)',
    onAccent: '#FFF5F8', contrastMode: 'polaroid-rose', moodLabel: 'Polaroid Rose'
  },
  nevermind: {
    dominant: '#397B86', secondary: '#102126', highlight: '#8EC6CC',
    headlineColor: '#EEF2F1', borderColor: 'rgba(142, 198, 204, 0.26)',
    glowColor: 'rgba(57, 123, 134, 0.22)', tintBg: 'rgba(13, 25, 28, 0.78)',
    onAccent: '#F4FAFA', contrastMode: 'cold-water', moodLabel: 'Cold Water'
  },
  'dark-side-of-the-moon': {
    dominant: '#7F6A50', secondary: '#1C1915', highlight: '#D5C7A4',
    headlineColor: '#F1F1F0', borderColor: 'rgba(213, 199, 164, 0.24)',
    glowColor: 'rgba(127, 106, 80, 0.2)', tintBg: 'rgba(18, 17, 15, 0.8)',
    onAccent: '#FFF9ED', contrastMode: 'prism-graphite', moodLabel: 'Prism Graphite'
  }
});

export const DARK_STUDIO_ENVIRONMENT = {
  colorScheme: 'dark',
  background: '#111113',
  surface: '#19191D',
  raised: '#222227',
  text: '#F2EFEA',
  secondaryText: '#B7B2AA',
  mutedText: '#87827A',
  border: 'rgba(242, 239, 234, 0.14)',
  borderSubtle: 'rgba(242, 239, 234, 0.08)',
  glass: 'rgba(242, 239, 234, 0.06)',
  scrim: 'rgba(12, 12, 14, 0.72)'
};

export const LIGHT_PAPER_ENVIRONMENT = {
  colorScheme: 'light',
  background: '#F4EFE6',
  surface: '#FCF9F3',
  raised: '#ECE5D8',
  text: '#171513',
  secondaryText: '#4F4840',
  mutedText: '#787066',
  border: 'rgba(23, 21, 19, 0.15)',
  borderSubtle: 'rgba(23, 21, 19, 0.09)',
  glass: 'rgba(23, 21, 19, 0.05)',
  scrim: 'rgba(244, 239, 230, 0.68)'
};

const LIGHT_ALBUM_ACCENTS = {
  'my-dear-melancholy': { dominant: '#A83F1A', secondary: '#E9DCCF', highlight: '#8F3212', headlineColor: '#171513', borderColor: 'rgba(168, 63, 26, 0.34)', glowColor: 'rgba(168, 63, 26, 0.16)', onAccent: '#FFF9F4' },
  damn: { dominant: '#9A1F24', secondary: '#EBD9D8', highlight: '#85181D', headlineColor: '#171513', borderColor: 'rgba(154, 31, 36, 0.34)', glowColor: 'rgba(154, 31, 36, 0.16)', onAccent: '#FFF8F7' },
  'house-of-balloons': { dominant: '#323236', secondary: '#E6E5E2', highlight: '#222226', headlineColor: '#141416', borderColor: 'rgba(34, 34, 38, 0.30)', glowColor: 'rgba(34, 34, 38, 0.12)', onAccent: '#F8F8F7' },
  'after-hours': { dominant: '#8D1821', secondary: '#EBD7D9', highlight: '#76121A', headlineColor: '#171513', borderColor: 'rgba(141, 24, 33, 0.32)', glowColor: 'rgba(141, 24, 33, 0.16)', onAccent: '#FFF7F7' },
  currents: { dominant: '#6B347B', secondary: '#E8DFEB', highlight: '#592867', headlineColor: '#171513', borderColor: 'rgba(107, 52, 123, 0.32)', glowColor: 'rgba(107, 52, 123, 0.15)', onAccent: '#FCF8FF' },
  sos: { dominant: '#1D4D7A', secondary: '#DCE5ED', highlight: '#173E63', headlineColor: '#14171A', borderColor: 'rgba(29, 77, 122, 0.34)', glowColor: 'rgba(29, 77, 122, 0.15)', onAccent: '#F6FAFE' },
  blonde: { dominant: '#4A5F3E', secondary: '#E4E8DE', highlight: '#3B4D30', headlineColor: '#171513', borderColor: 'rgba(74, 95, 62, 0.32)', glowColor: 'rgba(74, 95, 62, 0.15)', onAccent: '#F8FAF5' },
  utopia: { dominant: '#665848', secondary: '#E8E2D9', highlight: '#524638', headlineColor: '#171513', borderColor: 'rgba(102, 88, 72, 0.32)', glowColor: 'rgba(102, 88, 72, 0.14)', onAccent: '#FCF9F5' }
};

export function getAlbumTheme(album, surfaceMode = 'auto', osPrefersLight = false) {
  const resolvedSurface =
    surfaceMode === 'auto'
      ? (osPrefersLight ? 'light' : 'auto')
      : surfaceMode;

  const local = album?.local;
  const hasCuratedPalette = Boolean(local && (ALBUM_THEMES[local] || ALBUM_ENVIRONMENTS[local]));

  if (!hasCuratedPalette && album?.title) {
    const seed = album.extractedSeed || fallbackPaletteSeed(album);
    return buildThemeFromSeedHue(
      seed.hue,
      seed.sat,
      album.title,
      resolvedSurface === 'light' ? 'light' : 'dark'
    );
  }

  const key = local || 'sos';
  const albumPalette = ALBUM_THEMES[key] || DEFAULT_THEME;

  if (resolvedSurface === 'light') {
    const lightAccent = LIGHT_ALBUM_ACCENTS[key] || {
      dominant: '#274667',
      secondary: '#E2E6EB',
      highlight: '#1E3A58',
      headlineColor: '#171513',
      borderColor: 'rgba(39, 70, 103, 0.32)',
      glowColor: 'rgba(39, 70, 103, 0.14)',
      onAccent: '#FAF8F5'
    };
    return {
      ...DEFAULT_THEME,
      ...albumPalette,
      ...LIGHT_PAPER_ENVIRONMENT,
      ...lightAccent,
      tintBg: 'rgba(244, 239, 230, 0.78)',
      contrastMode: 'gallery-paper'
    };
  }

  if (resolvedSurface === 'dark') {
    return {
      ...DEFAULT_THEME,
      ...albumPalette,
      ...DARK_STUDIO_ENVIRONMENT,
      tintBg: 'rgba(17, 17, 19, 0.78)',
      contrastMode: 'studio-obsidian'
    };
  }

  const environment = ALBUM_ENVIRONMENTS[key] || ALBUM_ENVIRONMENTS.sos || ALBUM_ENVIRONMENTS['my-dear-melancholy'];
  return {
    ...DEFAULT_THEME,
    colorScheme: 'dark',
    background: '#15110F',
    surface: '#211A17',
    raised: '#2B211D',
    text: '#F4EEE8',
    secondaryText: '#C1B4AA',
    mutedText: '#96877C',
    border: 'rgba(244, 238, 232, 0.15)',
    borderSubtle: 'rgba(244, 238, 232, 0.08)',
    glass: 'rgba(244, 238, 232, 0.07)',
    scrim: 'rgba(14, 12, 11, 0.70)',
    ...environment,
    ...albumPalette
  };
}

export const GENRES = ['All', 'R&B', 'Hip-Hop', 'Alternative', 'Pop'];

/**
 * Curated seven albums featured in the signature Hero 3D carousel & atmosphere
 * engine. The opening atmosphere is selected separately so the carousel order
 * remains an editorial sequence while the page opens in SZA's blue SOS palette.
 */
export const FEATURED_ALBUMS = [
  {
    id: 11,
    title: 'My Dear Melancholy,',
    artist: 'The Weeknd',
    year: 2018,
    genre: 'R&B',
    local: 'my-dear-melancholy',
    editorialTag: '6 tracks · 22 min',
    description:
      'Six stark chapters of late-night confession pressed into burnt amber and shadow.'
  },
  {
    id: 106,
    title: 'DAMN.',
    artist: 'Kendrick Lamar',
    year: 2017,
    genre: 'Hip-Hop',
    local: 'damn',
    grammy: true,
    editorialTag: 'Pulitzer Prize · 14 tracks',
    description:
      'Tightly wound storytelling, brick-wall confrontation and restless sonic tension.'
  },
  {
    id: 10,
    title: 'House of Balloons',
    artist: 'The Weeknd',
    year: 2011,
    genre: 'R&B',
    local: 'house-of-balloons',
    editorialTag: 'Debut mixtape · 9 tracks',
    description:
      'Monochrome Polaroid atmospheres that turned after-hours excess into its own world.'
  },
  {
    id: 1,
    title: 'After Hours',
    artist: 'The Weeknd',
    year: 2020,
    genre: 'R&B',
    local: 'after-hours',
    editorialTag: 'Synth-noir · 14 tracks',
    description:
      'A nocturnal study of regret, neon solitude and the memories that follow you home.'
  },
  {
    id: 2,
    title: 'Currents',
    artist: 'Tame Impala',
    year: 2015,
    genre: 'Alternative',
    local: 'currents',
    editorialTag: 'Psychedelic pop · 13 tracks',
    description:
      'Liquid synthesizers about personal transformation, distance and letting go.'
  },
  {
    id: 3,
    title: 'SOS',
    artist: 'SZA',
    year: 2022,
    genre: 'R&B',
    local: 'sos',
    editorialTag: 'Open ocean · 23 tracks',
    description:
      'Restless, unguarded songwriting balanced on the edge of quiet devastation.'
  },
  {
    id: 7,
    title: 'Blonde',
    artist: 'Frank Ocean',
    year: 2016,
    genre: 'R&B',
    local: 'blonde',
    editorialTag: 'Minimalist soul · 17 tracks',
    description:
      'Fragments of memory, pitched voices and emotions left deliberately unfinished.'
  }
];

/**
 * Full House of Sounds curated catalog (every album appears once).
 */
export const CATALOG_ALBUMS = [
  ...FEATURED_ALBUMS,
  {
    id: 4,
    title: 'UTOPIA',
    artist: 'Travis Scott',
    year: 2023,
    genre: 'Hip-Hop',
    local: 'utopia',
    description: 'An expansive, architectural trip through stark percussion and shadow.'
  },
  {
    id: 5,
    title: 'Take Care',
    artist: 'Drake',
    year: 2011,
    genre: 'Hip-Hop',
    local: 'take-care',
    description: 'Intimate late-night production and the emotional weight of arrival.'
  },
  {
    id: 6,
    title: 'Whole Lotta Red',
    artist: 'Playboi Carti',
    year: 2020,
    genre: 'Hip-Hop',
    local: 'whole-lotta-red',
    description: 'Unpredictable, distorted and unapologetically raw.'
  },
  {
    id: 8,
    title: 'IGOR',
    artist: 'Tyler, The Creator',
    year: 2019,
    genre: 'Alternative',
    local: 'igor',
    grammy: true,
    description: 'A warped, saturated arc through obsession, heartbreak and release.'
  },
  {
    id: 9,
    title: 'Melodrama',
    artist: 'Lorde',
    year: 2017,
    genre: 'Pop',
    local: 'melodrama',
    description: 'Sharp, cobalt-lit songwriting about house parties, solitude and the morning after.'
  },
  {
    id: 101,
    title: 'Thriller',
    artist: 'Michael Jackson',
    year: 1982,
    genre: 'Pop',
    local: 'thriller',
    grammy: true,
    description: 'Precision studio craft that defined modern pop architecture.'
  },
  {
    id: 102,
    title: 'Graduation',
    artist: 'Kanye West',
    year: 2007,
    genre: 'Hip-Hop',
    local: 'graduation',
    grammy: true,
    description: 'Widescreen synth anthems built for arena-scale clarity.'
  },
  {
    id: 103,
    title: 'Back to Black',
    artist: 'Amy Winehouse',
    year: 2006,
    genre: 'R&B',
    local: 'back-to-black',
    grammy: true,
    description: 'Classic horn arrangements paired with unsparingly honest soul songwriting.'
  },
  {
    id: 104,
    title: '1989',
    artist: 'Taylor Swift',
    year: 2014,
    genre: 'Pop',
    local: '1989',
    grammy: true,
    description: 'Sleek, Polaroid-framed synth pop driven by kinetic hooks.'
  },
  {
    id: 105,
    title: 'Nevermind',
    artist: 'Nirvana',
    year: 1991,
    genre: 'Alternative',
    local: 'nevermind',
    description: 'Quiet-loud tension that permanently reshaped alternative rock.'
  },
  {
    id: 107,
    title: 'The Dark Side of the Moon',
    artist: 'Pink Floyd',
    year: 1973,
    genre: 'Alternative',
    local: 'dark-side-of-the-moon',
    description: 'An uninterrupted sonic continuum about time, pressure and perception.'
  }
];

export const ALBUMS_BY_ID = Object.fromEntries(CATALOG_ALBUMS.map((a) => [a.id, a]));
export const ARTIST_NAMES = [...new Set(CATALOG_ALBUMS.map((a) => a.artist))];

/**
 * Curated shelf groupings for Section F (Personal collections).
 */
export const CURATED_SHELVES = [
  {
    id: 'late-nights',
    title: 'Albums for late nights',
    note: 'Records built for empty streets, low amber light and headphones after midnight.',
    albumIds: [11, 10, 5]
  },
  {
    id: 'changed-everything',
    title: 'Records that changed everything',
    note: 'Turning points in sound design, sequencing and cultural memory.',
    albumIds: [106, 107, 105]
  },
  {
    id: 'sunday-morning',
    title: 'Sunday morning listening',
    note: 'Open space, unhurried textures and melodies that breathe.',
    albumIds: [7, 2, 3]
  },
  {
    id: 'essential-debuts',
    title: 'Essential statements',
    note: 'Artists arriving fully formed with a distinct visual and sonic language.',
    albumIds: [8, 9, 101]
  }
];

export function albumPlaceholder(album) {
  const title = (album?.title || 'House of Sounds').slice(0, 24).replace(/[<>&"']/g, '');
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='600' height='600'>
    <defs>
      <linearGradient id='g' x1='0' y1='0' x2='1' y2='1'>
        <stop offset='0' stop-color='#222226'/>
        <stop offset='1' stop-color='#101012'/>
      </linearGradient>
    </defs>
    <rect width='600' height='600' fill='url(#g)'/>
    <rect x='24' y='24' width='552' height='552' fill='none' stroke='rgba(242,239,234,0.14)'/>
    <text x='300' y='286' fill='#F2EFEA' font-family='Georgia,serif' font-size='36' text-anchor='middle'>${title}</text>
    <text x='300' y='336' fill='#A5A19D' font-family='Arial,sans-serif' font-size='13' letter-spacing='3' text-anchor='middle'>ARTWORK PLACEHOLDER</text>
  </svg>`;
  return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
}

export function resolveCoverUrl(album) {
  if (!album) return albumPlaceholder({});
  if (album.local && !COVERLESS.has(album.local) && LOCAL_COVERS[album.local]) {
    return LOCAL_COVERS[album.local];
  }
  return album.cover || albumPlaceholder(album);
}
