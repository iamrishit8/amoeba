// The six music genres: tempo range, when they fit, their drum patterns and sounds. Data only: change values here.
// Drum patterns are one bar of 16 steps; `x` is a hit.

export type GenreId = 'lofi' | 'synthwave' | 'house' | 'dnb' | 'ambient' | 'chiptune';

export interface Genre {
  id: GenreId;
  name: string;
  bpm: [number, number];
  /** How well it suits a night owl, a daytime and an early-morning person, and a calm or busy pace (0 to 1). */
  fits: { night: number; day: number; early: number; calm: number; busy: number };
  kick: string;
  snare: string;
  hat: string;
}

export const GENRES: Genre[] = [
  { id: 'lofi', name: 'Lo-fi', bpm: [72, 92], fits: { night: 0.8, day: 0.4, early: 0.6, calm: 0.9, busy: 0.2 }, kick: 'x.........x.....', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.' },
  { id: 'synthwave', name: 'Synthwave', bpm: [90, 118], fits: { night: 1, day: 0.3, early: 0.2, calm: 0.4, busy: 0.7 }, kick: 'x.......x.......', snare: '....x.......x...', hat: '..x...x...x...x.' },
  { id: 'house', name: 'House', bpm: [118, 128], fits: { night: 0.4, day: 0.9, early: 0.5, calm: 0.3, busy: 0.8 }, kick: 'x...x...x...x...', snare: '....x.......x...', hat: '..x...x...x...x.' },
  { id: 'dnb', name: 'Drum and bass', bpm: [160, 172], fits: { night: 0.6, day: 0.6, early: 0.2, calm: 0, busy: 1 }, kick: 'x.........x.....', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.' },
  { id: 'ambient', name: 'Ambient', bpm: [72, 90], fits: { night: 0.7, day: 0.2, early: 0.9, calm: 1, busy: 0 }, kick: 'x...............', snare: '................', hat: '........x.......' },
  { id: 'chiptune', name: 'Chiptune', bpm: [130, 160], fits: { night: 0.2, day: 0.8, early: 0.8, calm: 0.2, busy: 0.9 }, kick: 'x...x...x...x...', snare: '....x.......x..x', hat: 'xxxxxxxxxxxxxxxx' },
];

/** Semitones of each scale. Late nights take a minor one. */
export const SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11],
  pentatonic: [0, 2, 4, 7, 9],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
} as const;
export type ScaleId = keyof typeof SCALES;

export const KEYS = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];

/** Bass roots, one per bar, as scale degrees; the seed picks one. */
export const PROGRESSIONS = [
  [0, 4, 5, 3],
  [0, 5, 2, 4],
  [0, 3, 0, 4],
  [0, 3, 4, 3],
];
