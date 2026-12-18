/**
 * Editorial voice, listening rooms and log metadata for HOUSE OF SOUNDS.
 *
 * These are house-authored notes and groupings, not claims sourced from
 * providers. Artist lines are subjective editorial invitations, not facts.
 */

export const ARTIST_LINES = {
  'The Weeknd': 'Neon confessionals',
  'Kendrick Lamar': 'Cinema-grade narrative',
  'Tame Impala': 'Psych-pop futures',
  SZA: 'Unfiltered weather',
  'Frank Ocean': 'Memory in slow motion',
  'Travis Scott': 'Architecture in distortion',
  Drake: 'After-hours intimacy',
  'Playboi Carti': 'Vamp energy, zero rules',
  'Tyler, The Creator': 'Technicolor chaos',
  Lorde: 'Cobalt-lit coming of age',
  'Michael Jackson': 'Precision pop',
  'Kanye West': 'Widescreen ambition',
  'Amy Winehouse': 'Smoke and soul',
  'Taylor Swift': 'Polaroid storytelling',
  Nirvana: 'Quiet-loud rupture',
  'Pink Floyd': 'A continuum of sound'
};

/** Mood tags a listener can attach to a diary entry. */
export const LISTEN_MOODS = [
  { id: 'midnight', label: 'After midnight', tone: '#5d7fae' },
  { id: 'golden', label: 'Golden hour', tone: '#c98a4b' },
  { id: 'focus', label: 'Deep focus', tone: '#5f8a74' },
  { id: 'heartbreak', label: 'Heartbreak', tone: '#a34a5e' },
  { id: 'celebration', label: 'Celebration', tone: '#c2a24a' },
  { id: 'slow', label: 'Sunday slow', tone: '#8872a0' }
];

export function moodById(id) {
  return LISTEN_MOODS.find((mood) => mood.id === id) || null;
}

/** Editorial "rooms" — each one is a small, art-directed listening context. */
export const LISTENING_ROOMS = [
  {
    id: 'after-midnight',
    title: 'After Midnight',
    line: 'Low light, long drives and records that answer back.',
    note: 'For when the city is asleep but the night is still talking.',
    albumIds: [11, 10, 5],
    accent: '#9a3d2c'
  },
  {
    id: 'golden-hour',
    title: 'Golden Hour',
    line: 'Warm windows, open roads, unhurried soul.',
    note: 'Records to play while the day turns amber.',
    albumIds: [7, 3, 9],
    accent: '#b07b45'
  },
  {
    id: 'static-and-rage',
    title: 'Static & Rage',
    line: 'Distortion, adrenaline and bars that land like weather.',
    note: 'For the days that need a harder edge.',
    albumIds: [106, 6, 4],
    accent: '#8b2b33'
  },
  {
    id: 'soft-focus',
    title: 'Soft Focus',
    line: 'Sunday light, slow synths and room to think.',
    note: 'Low-volume listening for a high-volume week.',
    albumIds: [2, 103, 107],
    accent: '#5b6d74'
  }
];

/** House voice for empty states and section interludes. */
export const HOUSE_LINES = [
  'Artwork first. Context second. Volume last.',
  'A record is a room you can walk back into.',
  'Keep the listen. Keep the note. Keep the feeling.',
  'The best archives are built one evening at a time.',
  'Taste is just memory with excellent record-keeping.'
];

/** Small prompts that make an empty diary feel like an invitation. */
export const DIARY_PROMPTS = [
  'What did you play on the drive home?',
  'Which record did you repeat this month?',
  'What did you hear that you cannot unhear?',
  'Which album belongs to this season?'
];

/** Editorial picks for a first visit. */
export const STARTER_NOTES = [
  { albumId: 11, line: 'Six tracks of after-hours confession, pressed in burnt amber.' },
  { albumId: 106, line: 'A Pulitzer-winning study of tension, memory and consequence.' },
  { albumId: 7, line: 'Memory, pitched voices and emotions left unfinished on purpose.' }
];
