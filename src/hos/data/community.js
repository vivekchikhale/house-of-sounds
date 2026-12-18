/**
 * Sample community for HOUSE OF SOUNDS.
 *
 * The app has no account service yet. These listeners, logs, collections and
 * paths are house-written sample content, shown so the social surfaces can be
 * explored. They are labelled as samples in the interface. Everything is shaped
 * like the rows a real API would return (see docs/community-data-model.md), so
 * `src/lib/community.js` is the only file that has to change when one exists.
 */

const HOUR = 3_600_000;
const ago = (hours) => Date.now() - Math.round(hours * HOUR);

/**
 * House-authored listening traits for catalogue records, 0–1.
 * They order and colour taste visuals; they are editorial judgement, not data
 * measured from audio.
 */
export const ALBUM_TRAITS = {
  11: { energy: 0.32, experimental: 0.4, melancholy: 0.92, moods: ['midnight', 'aching', 'cold'] },
  106: { energy: 0.86, experimental: 0.62, melancholy: 0.5, moods: ['restless', 'confrontational', 'sharp'] },
  10: { energy: 0.42, experimental: 0.7, melancholy: 0.85, moods: ['smoky', 'numb', 'after-hours'] },
  1: { energy: 0.68, experimental: 0.48, melancholy: 0.78, moods: ['neon', 'regretful', 'cinematic'] },
  2: { energy: 0.6, experimental: 0.72, melancholy: 0.55, moods: ['liquid', 'drifting', 'bright'] },
  3: { energy: 0.52, experimental: 0.5, melancholy: 0.68, moods: ['unguarded', 'restless', 'open'] },
  7: { energy: 0.24, experimental: 0.82, melancholy: 0.8, moods: ['weightless', 'nostalgic', 'midnight'] },
  4: { energy: 0.88, experimental: 0.74, melancholy: 0.35, moods: ['towering', 'dark', 'industrial'] },
  5: { energy: 0.44, experimental: 0.38, melancholy: 0.82, moods: ['late', 'confessional', 'rain'] },
  6: { energy: 0.97, experimental: 0.88, melancholy: 0.2, moods: ['abrasive', 'feral', 'loud'] },
  8: { energy: 0.66, experimental: 0.86, melancholy: 0.62, moods: ['technicolor', 'lovesick', 'warped'] },
  9: { energy: 0.7, experimental: 0.52, melancholy: 0.72, moods: ['euphoric', 'bruised', 'cobalt'] },
  101: { energy: 0.84, experimental: 0.4, melancholy: 0.18, moods: ['precise', 'electric', 'dance'] },
  102: { energy: 0.8, experimental: 0.56, melancholy: 0.3, moods: ['widescreen', 'triumphant', 'bright'] },
  103: { energy: 0.5, experimental: 0.3, melancholy: 0.84, moods: ['smoky', 'defiant', 'heartbroken'] },
  104: { energy: 0.78, experimental: 0.24, melancholy: 0.3, moods: ['polished', 'bright', 'city'] },
  105: { energy: 0.92, experimental: 0.6, melancholy: 0.66, moods: ['raw', 'loud', 'restless'] },
  107: { energy: 0.4, experimental: 0.9, melancholy: 0.6, moods: ['vast', 'slow', 'cosmic'] }
};

/** Why two catalogue records sit near each other. House-authored. */
export const SONIC_LINKS = [
  [11, 10, 'scene', 'Same artist, the earlier and colder room'],
  [11, 1, 'successor', 'The heartbreak here becomes the film of After Hours'],
  [11, 5, 'mood', 'Late-night confession at the same low volume'],
  [11, 7, 'mood', 'Grief told quietly, almost in passing'],
  [10, 1, 'predecessor', 'Where the after-hours world was first drawn'],
  [10, 5, 'scene', 'Toronto at 4 a.m., a few months apart'],
  [10, 103, 'lyrics', 'Self-destruction sung without flinching'],
  [1, 101, 'predecessor', 'Thriller-era pop precision, turned noir'],
  [1, 9, 'energy', 'Synth euphoria with a bruise underneath'],
  [1, 2, 'production', 'Glossy synth layers and long, liquid fades'],
  [3, 7, 'instrumentation', 'Bare guitars and voices left close to the mic'],
  [3, 5, 'lyrics', 'Unguarded, talking-to-yourself writing'],
  [3, 9, 'mood', 'Restless coming-of-age, told in colour'],
  [3, 8, 'fans', 'Shared listeners who want feelings left messy'],
  [7, 8, 'production', 'Pitched voices and songs that refuse to resolve'],
  [7, 107, 'predecessor', 'An album built as one continuous drift'],
  [7, 2, 'era', 'Mid-2010s records about becoming someone else'],
  [106, 102, 'predecessor', 'Widescreen ambition, a decade on'],
  [106, 4, 'energy', 'Dense, percussive, built to hit hard'],
  [106, 6, 'tempo', 'Fast, clipped, no room to breathe'],
  [106, 8, 'era', 'Late-2010s rap reaching past its own genre'],
  [4, 6, 'energy', 'Distortion pushed until it becomes texture'],
  [4, 102, 'adjacent', 'A direct line through producers and guests'],
  [4, 107, 'production', 'Architecture first: long builds, big rooms'],
  [6, 105, 'energy', 'Punk volume in a different decade'],
  [8, 102, 'adjacent', 'A student of the same colourful maximalism'],
  [8, 2, 'instrumentation', 'Warped synths doing the work of guitars'],
  [9, 104, 'genre', 'Pop written with a novelist’s eye'],
  [9, 2, 'production', 'Bright synth-pop with real weight to it'],
  [104, 101, 'genre', 'Pop built to be immaculate'],
  [105, 107, 'adjacent', 'Rock records that redrew the map'],
  [103, 7, 'mood', 'Soul records that sound like 2 a.m.'],
  [103, 101, 'instrumentation', 'Live rhythm sections with real swing'],
  [5, 102, 'adjacent', 'The sing-rap template, traced back'],
  [2, 107, 'predecessor', 'Psychedelia handed down two generations']
];

/** Relationship vocabulary used by the Sonic map. */
export const RELATION_LABELS = {
  artist: 'Same artist',
  guests: 'Credited guest',
  era: 'Same era',
  genre: 'Same shelf',
  energy: 'Similar energy',
  mood: 'Similar mood',
  production: 'Similar production',
  scene: 'Same scene',
  predecessor: 'Influential predecessor',
  successor: 'Spiritual successor',
  instrumentation: 'Similar instrumentation',
  tempo: 'Similar tempo',
  lyrics: 'Lyrical kinship',
  fans: 'Fan overlap',
  adjacent: 'Adjacent artist',
  origin: 'Where you came from'
};

export const SAMPLE_MEMBERS = [
  { username: 'mara.vinyl', name: 'Mara Okafor', hue: 18, bio: 'Night-shift listener. Mostly R&B that sounds like weather.', joined: '2024', followers: 1284, following: 212, verified: true },
  { username: 'tapehiss', name: 'Jonas Lind', hue: 204, bio: 'Hi-fi repair, lo-fi taste. I rate bridges, not albums.', joined: '2023', followers: 842, following: 390, verified: false },
  { username: 'sundayloud', name: 'Priya Raman', hue: 46, bio: 'Loud records on quiet mornings.', joined: '2025', followers: 367, following: 158, verified: false },
  { username: 'deepcut.dee', name: 'Dee Alvarez', hue: 286, bio: 'Track 7 defender. Sequencing matters.', joined: '2022', followers: 2310, following: 501, verified: true },
  { username: 'lowlight', name: 'Theo Marsh', hue: 152, bio: 'Albums for driving nowhere in particular.', joined: '2024', followers: 512, following: 97, verified: false },
  { username: 'kiko.fm', name: 'Kiko Tanaka', hue: 338, bio: 'Pop maximalist. No guilty pleasures, only pleasures.', joined: '2025', followers: 198, following: 240, verified: false }
];

export const SAMPLE_POSTS = [
  { id: 'p1', type: 'album', user: 'mara.vinyl', albumId: 7, rating: 5, ts: ago(3), text: 'Still feels like summer at 2AM.', favoriteTrack: 'Self Control', moods: ['midnight', 'nostalgic', 'weightless'], replay: 'Absolutely', likes: 24, comments: [
    { id: 'c1', user: 'tapehiss', text: 'The last minute of Self Control is the whole album.', ts: ago(2.4) },
    { id: 'c2', user: 'lowlight', text: 'Adding this to tonight.', ts: ago(1.1) }
  ] },
  { id: 'p2', type: 'review', user: 'deepcut.dee', albumId: 106, rating: 4.5, ts: ago(6), title: 'It plays differently backwards, and that is the point', text: 'I used to hear DAMN. as the tidy one after the sprawl of the record before it. Tighter songs, bigger hooks, less to argue with. Then you notice how often it doubles back on itself: the same voices returning, the same question asked from the other side. FEAR. is the centre. Seven minutes that walk through three ages of being afraid, each verse quieter and worse than the last.\n\nWhat keeps me coming back is the sequencing. It works front to back as a descent and back to front as a recovery, and neither reading cancels the other. Very few records are built to be argued with by their own track order.', favoriteTrack: 'FEAR.', leastFavoriteTrack: 'LOVE.', moods: ['restless', 'sharp'], replay: 'Every few months', likes: 61, comments: [
    { id: 'c3', user: 'sundayloud', text: 'LOVE. slander will not be tolerated, but the rest of this is right.', ts: ago(5) }
  ] },
  { id: 'p3', type: 'first-listen', user: 'sundayloud', albumId: 107, rating: 4, ts: ago(9), text: 'Fifty years late to this. The heartbeat at the start made me check my own headphones.', moods: ['vast', 'slow'], replay: 'Soon, with the lights off', likes: 38, comments: [] },
  { id: 'p4', type: 'path', user: 'mara.vinyl', pathId: 'path-afterhours', ts: ago(14), text: 'One long night, in four records. Start cold, end colder.', likes: 47, comments: [
    { id: 'c4', user: 'deepcut.dee', text: 'Take Care in the second slot is exactly right.', ts: ago(12) }
  ] },
  { id: 'p5', type: 'recommendation', user: 'tapehiss', albumId: 8, likeAlbumId: 7, rating: 4.5, ts: ago(20), text: 'If Blonde is the diary, IGOR is the same heartbreak acted out in costume. Same pitched voices, far less restraint.', moods: ['technicolor', 'lovesick'], likes: 29, comments: [] },
  { id: 'p6', type: 'song', user: 'lowlight', albumId: 2, track: 'Let It Happen', rating: 5, ts: ago(26), text: 'The stuck-record section at four minutes still gets me. Best eight minutes for a motorway.', moods: ['liquid', 'drifting'], likes: 18, comments: [] },
  { id: 'p7', type: 'relisten', user: 'deepcut.dee', albumId: 9, rating: 5, listens: 14, ts: ago(31), text: 'Fourteenth time through. Supercut has moved up to second favourite.', favoriteTrack: 'The Louvre', moods: ['euphoric', 'bruised'], replay: 'Clearly', likes: 33, comments: [] },
  { id: 'p8', type: 'collection', user: 'kiko.fm', collectionId: 'col-immaculate', ts: ago(40), text: 'Pop records where nothing is out of place.', likes: 22, comments: [] },
  { id: 'p9', type: 'album', user: 'kiko.fm', albumId: 6, rating: 2.5, ts: ago(49), text: 'I understand it. I respect it. I had to lie down afterwards.', moods: ['abrasive', 'loud'], replay: 'In a different mood', likes: 54, comments: [
    { id: 'c5', user: 'sundayloud', text: 'Disagree, but “I had to lie down” is fair.', ts: ago(47) }
  ] },
  { id: 'p10', type: 'album', user: 'tapehiss', albumId: 103, rating: 4.5, ts: ago(58), text: 'The band is playing behind the beat on purpose and it makes every line land harder.', favoriteTrack: 'Love Is a Losing Game', moods: ['smoky', 'heartbroken'], replay: 'Sundays', likes: 41, comments: [] },
  { id: 'p11', type: 'path', user: 'lowlight', pathId: 'path-drift', ts: ago(70), text: 'For when you want the songs to stop having edges.', likes: 19, comments: [] },
  { id: 'p12', type: 'review', user: 'mara.vinyl', albumId: 10, rating: 5, ts: ago(82), title: 'A mixtape that sounds like the room after everyone leaves', text: 'Everything on House of Balloons is slightly too slow, slightly too bright, and held a few seconds past comfort. That is the trick. The samples are familiar, and they have been left out in the sun until the colour ran.\n\nWhat I hear now, years on, is how little is in each song. A drum machine, one pad, a voice a long way down a corridor. Records that copied it added more. This one keeps taking things away.', favoriteTrack: 'The Morning', moods: ['smoky', 'numb'], replay: 'Only at night', likes: 72, comments: [] },
  { id: 'p13', type: 'first-listen', user: 'sundayloud', albumId: 105, rating: 4.5, ts: ago(96), text: 'Louder than I expected and much sadder.', moods: ['raw', 'loud'], replay: 'Yes', likes: 27, comments: [] },
  { id: 'p14', type: 'album', user: 'lowlight', albumId: 3, rating: 4, ts: ago(120), text: 'Too long by three songs and I would not cut any of them.', favoriteTrack: 'Snooze', moods: ['unguarded', 'open'], replay: 'Often', likes: 36, comments: [] }
];

export const SAMPLE_COLLECTIONS = [
  { id: 'col-immaculate', user: 'kiko.fm', title: 'Nothing out of place', description: 'Pop built like a watch. Play any track; it will be good.', albumIds: [101, 104, 9, 1], likes: 88, saves: 31 },
  { id: 'col-brain', user: 'deepcut.dee', title: 'Albums that changed my brain', description: 'I heard each of these once and was a slightly different person after.', albumIds: [107, 7, 106, 105, 8], likes: 214, saves: 96 },
  { id: 'col-rain', user: 'mara.vinyl', title: 'Rainy day records', description: 'Windows shut, kettle on.', albumIds: [5, 103, 11, 3], likes: 140, saves: 77 },
  { id: 'col-gym', user: 'sundayloud', title: 'Gym aggression', description: 'For the last set, not the first.', albumIds: [6, 4, 106, 105], likes: 59, saves: 24 }
];

export const SAMPLE_PATHS = [
  { id: 'path-afterhours', user: 'mara.vinyl', title: 'One long night', description: 'Start cold, end colder.', albumIds: [10, 5, 11, 1], followers: 62 },
  { id: 'path-drift', user: 'lowlight', title: 'Losing the edges', description: 'Each record a little softer than the last.', albumIds: [105, 2, 7, 107], followers: 28 },
  { id: 'path-loud', user: 'sundayloud', title: 'Louder each time', description: 'A staircase. Mind your ears on the last step.', albumIds: [102, 106, 4, 6], followers: 17 }
];

/** Lightweight replies a listener can leave without writing a comment. */
export const QUICK_REACTIONS = [
  { id: 'same', label: 'Same' },
  { id: 'take', label: 'Interesting take' },
  { id: 'adding', label: 'Adding this' },
  { id: 'disagree', label: 'Disagree' },
  { id: 'getit', label: 'You get it' }
];

export const POST_VERBS = {
  album: 'logged an album',
  song: 'logged a song',
  review: 'wrote a review',
  'first-listen': 'heard this for the first time',
  relisten: 'came back to',
  recommendation: 'recommends',
  collection: 'made a collection',
  path: 'mapped a sonic path'
};
