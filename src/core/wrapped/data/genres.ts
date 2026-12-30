// The six music genres: tempo range, when they fit, their drum patterns and sounds. Data only: change values here.
// Drum patterns are one bar of 16 steps; `x` is a hit.

export type GenreId = 'lofi' | 'synthwave' | 'house' | 'dnb' | 'ambient' | 'chiptune';

export type Wave = 'sine' | 'triangle' | 'sawtooth' | 'square' | 'pulse';

/** A tuned instrument. Times in seconds, levels 0 to 1, cutoffs in Hz. */
export interface Tone {
  wave: Wave;
  level: number;
  cutoff: number;
  /** How far above the cutoff a note starts, as a multiple of it; it closes over `decay`. */
  bite?: number;
  attack: number;
  decay: number;
  /** The level held after the decay, as a share of the peak. */
  sustain: number;
  release: number;
  /** Cents between a note's two oscillators; 0 or missing = one oscillator. */
  detune?: number;
  /** How much of it goes to the echo and to the room. */
  echo?: number;
  room?: number;
}

export interface Sound {
  lead: Tone;
  chord: Tone;
  bass: Tone & { sub: number };
  kick: { level: number; from: number; to: number; decay: number };
  snare: { level: number; tone: number; noise: number; decay: number; clap?: boolean };
  hat: { level: number; cutoff: number; decay: number };
  /** How far the kick pushes chords, lead and bass down (side-chain). */
  duck: number;
  /** How late every second sixteenth comes, as a share of a sixteenth. */
  swing: number;
  /** Echo time in beats and how much of it comes round again. */
  echo: { beats: number; feedback: number };
  /** Length of the room's tail in seconds. */
  room: number;
  /** Trim so that the genres are about equally loud (measured with scripts/wrapped-audio.mjs). */
  level: number;
}

export interface Genre {
  id: GenreId;
  name: string;
  bpm: [number, number];
  /** How well it suits a night owl, a daytime and an early-morning person, and a calm or busy pace (0 to 1). */
  fits: { night: number; day: number; early: number; calm: number; busy: number };
  kick: string;
  snare: string;
  hat: string;
  /** One bar of chords: `x` starts one, `-` holds it, `.` is silence. */
  chords: string;
  /** `arp` plays one note of the chord at each `x`, in turn. */
  chordStyle: 'block' | 'arp';
  /** Notes in a chord: 3 (triad) or 4 (with the seventh). */
  chordSize: 3 | 4;
  /** Beats per week of the melody. */
  melodyStep: number;
  sound: Sound;
}

/** A plain starting point; each genre changes what makes it that genre. */
const PLAIN: Sound = {
  lead: { wave: 'triangle', level: 0.16, cutoff: 3200, attack: 0.008, decay: 0.12, sustain: 0.5, release: 0.12, echo: 0.25, room: 0.2 },
  chord: { wave: 'sawtooth', level: 0.05, cutoff: 1600, attack: 0.03, decay: 0.3, sustain: 0.7, release: 0.25, detune: 10, room: 0.3 },
  bass: { wave: 'triangle', level: 0.24, cutoff: 700, attack: 0.01, decay: 0.15, sustain: 0.7, release: 0.08, sub: 0.5 },
  kick: { level: 0.7, from: 130, to: 45, decay: 0.28 },
  snare: { level: 0.28, tone: 185, noise: 1800, decay: 0.16 },
  hat: { level: 0.09, cutoff: 7500, decay: 0.04 },
  duck: 0.3,
  swing: 0,
  echo: { beats: 0.75, feedback: 0.3 },
  room: 1.4,
  level: 1,
};

const LOFI: Sound = {
  ...PLAIN,
  // soft, dark, a little behind the beat
  lead: { wave: 'triangle',  level: 0.257, cutoff: 2400, bite: 0.6, attack: 0.012, decay: 0.2, sustain: 0.35, release: 0.2, echo: 0.3, room: 0.25 },
  chord: { wave: 'sawtooth',  level: 0.072, cutoff: 900, bite: 0.5, attack: 0.025, decay: 0.5, sustain: 0.5, release: 0.3, detune: 14, room: 0.35 },
  bass: { wave: 'triangle',  level: 0.198, cutoff: 500, attack: 0.02, decay: 0.3, sustain: 0.7, release: 0.12, sub: 0.6 },
  kick: {  level: 0.558, from: 110, to: 46, decay: 0.3 },
  snare: {  level: 0.253, tone: 175, noise: 1500, decay: 0.18 },
  hat: {  level: 0.126, cutoff: 6000, decay: 0.05 },
  duck: 0.35,
  swing: 0.3,
  echo: { beats: 0.75, feedback: 0.35 },
  level: 1.14,
};

const SYNTHWAVE: Sound = {
  ...PLAIN,
  // wide detuned saws, a long snare, dotted echoes
  lead: { wave: 'sawtooth',  level: 0.121, cutoff: 2800, bite: 1.2, attack: 0.01, decay: 0.25, sustain: 0.55, release: 0.18, detune: 12, echo: 0.45, room: 0.3 },
  chord: { wave: 'sawtooth',  level: 0.067, cutoff: 1900, attack: 0.09, decay: 0.6, sustain: 0.75, release: 0.5, detune: 18, room: 0.4 },
  bass: { wave: 'sawtooth',  level: 0.18, cutoff: 380, bite: 3, attack: 0.006, decay: 0.16, sustain: 0.6, release: 0.07, sub: 0.45 },
  kick: {  level: 0.648, from: 140, to: 46, decay: 0.3 },
  snare: {  level: 0.345, tone: 190, noise: 2000, decay: 0.3 },
  hat: {  level: 0.144, cutoff: 8000, decay: 0.05 },
  duck: 0.45,
  echo: { beats: 0.75, feedback: 0.4 },
  room: 2.2,
  level: 1.42,
};

const HOUSE: Sound = {
  ...PLAIN,
  // a round kick on every beat, a clap, short chord stabs that breathe around the kick
  lead: { wave: 'pulse',  level: 0.115, cutoff: 2600, bite: 1.5, attack: 0.005, decay: 0.1, sustain: 0.3, release: 0.1, echo: 0.35, room: 0.2 },
  chord: { wave: 'sawtooth',  level: 0.08, cutoff: 1700, bite: 1.8, attack: 0.006, decay: 0.18, sustain: 0.35, release: 0.12, detune: 9, echo: 0.15, room: 0.3 },
  bass: { wave: 'sawtooth',  level: 0.153, cutoff: 420, bite: 2, attack: 0.008, decay: 0.2, sustain: 0.65, release: 0.06, sub: 0.7 },
  kick: {  level: 0.738, from: 150, to: 47, decay: 0.34 },
  snare: {  level: 0.345, tone: 0, noise: 1600, decay: 0.15, clap: true },
  hat: {  level: 0.18, cutoff: 7500, decay: 0.09 },
  duck: 0.6,
  echo: { beats: 0.75, feedback: 0.3 },
  level: 1.15,
};

const DNB: Sound = {
  ...PLAIN,
  // a fast, tight break over a slow, growling bass and long pads
  lead: { wave: 'sawtooth', level: 0.121, cutoff: 3400, bite: 0.8, attack: 0.006, decay: 0.12, sustain: 0.4, release: 0.14, detune: 8, echo: 0.3, room: 0.25 },
  chord: { wave: 'sawtooth', level: 0.077, cutoff: 1300, attack: 0.25, decay: 0.8, sustain: 0.7, release: 0.6, detune: 14, room: 0.45 },
  bass: { wave: 'sawtooth', level: 0.128, cutoff: 320, bite: 1, attack: 0.02, decay: 0.4, sustain: 0.85, release: 0.1, detune: 24, sub: 0.75 },
  kick: { level: 0.66, from: 165, to: 50, decay: 0.2 },
  snare: { level: 0.44, tone: 205, noise: 2300, decay: 0.17 },
  hat: { level: 0.12, cutoff: 8500, decay: 0.03 },
  duck: 0.4,
  echo: { beats: 1.5, feedback: 0.3 },
  room: 1.8,
  level: 1.21,
};

const AMBIENT: Sound = {
  ...PLAIN,
  // slow swells in a big room, hardly any beat
  lead: { wave: 'triangle', level: 0.22, cutoff: 2600, attack: 0.09, decay: 0.6, sustain: 0.45, release: 1.1, echo: 0.5, room: 0.7 },
  chord: { wave: 'sawtooth', level: 0.06, cutoff: 850, bite: 0.8, attack: 0.7, decay: 1.5, sustain: 0.8, release: 1.6, detune: 16, room: 0.6 },
  bass: { wave: 'sine', level: 0.15, cutoff: 400, attack: 0.18, decay: 0.6, sustain: 0.85, release: 0.5, sub: 0.4 },
  kick: { level: 0.3, from: 90, to: 44, decay: 0.4 },
  snare: { level: 0.2, tone: 0, noise: 1200, decay: 0.3 },
  hat: { level: 0.05, cutoff: 6500, decay: 0.25 },
  duck: 0.12,
  echo: { beats: 1.5, feedback: 0.45 },
  room: 3.5,
  level: 1.12,
};

const CHIPTUNE: Sound = {
  ...PLAIN,
  // thin pulses, a triangle bass, noise drums, almost dry
  lead: { wave: 'pulse', level: 0.11, cutoff: 9000, attack: 0.003, decay: 0.08, sustain: 0.7, release: 0.03, echo: 0.2 },
  chord: { wave: 'square', level: 0.088, cutoff: 6000, attack: 0.003, decay: 0.1, sustain: 0.5, release: 0.03, echo: 0.1 },
  bass: { wave: 'triangle', level: 0.188, cutoff: 5000, attack: 0.003, decay: 0.05, sustain: 0.9, release: 0.02, sub: 0 },
  kick: { level: 0.62, from: 200, to: 50, decay: 0.14 },
  snare: { level: 0.26, tone: 0, noise: 3200, decay: 0.09 },
  hat: { level: 0.08, cutoff: 9500, decay: 0.025 },
  duck: 0,
  echo: { beats: 0.5, feedback: 0.2 },
  room: 0.4,
  level: 1.38,
};

export const GENRES: Genre[] = [
  { id: 'lofi', name: 'Lo-fi', bpm: [72, 92], fits: { night: 0.8, day: 0.4, early: 0.6, calm: 0.9, busy: 0.2 }, kick: 'x.........x.....', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.',
    chords: 'x-------x-------', chordStyle: 'block', chordSize: 4, melodyStep: 0.5, sound: LOFI },
  { id: 'synthwave', name: 'Synthwave', bpm: [90, 118], fits: { night: 1, day: 0.3, early: 0.2, calm: 0.4, busy: 0.7 }, kick: 'x.......x.......', snare: '....x.......x...', hat: '..x...x...x...x.',
    chords: 'x---------------', chordStyle: 'block', chordSize: 3, melodyStep: 0.5, sound: SYNTHWAVE },
  { id: 'house', name: 'House', bpm: [118, 128], fits: { night: 0.4, day: 0.9, early: 0.5, calm: 0.3, busy: 0.8 }, kick: 'x...x...x...x...', snare: '....x.......x...', hat: '..x...x...x...x.',
    chords: '..x-..x-..x-..x-', chordStyle: 'block', chordSize: 4, melodyStep: 0.5, sound: HOUSE },
  { id: 'dnb', name: 'Drum and bass', bpm: [160, 172], fits: { night: 0.6, day: 0.6, early: 0.2, calm: 0, busy: 1 }, kick: 'x.........x.....', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.',
    chords: 'x---------------', chordStyle: 'block', chordSize: 4, melodyStep: 0.5, sound: DNB },
  { id: 'ambient', name: 'Ambient', bpm: [72, 90], fits: { night: 0.7, day: 0.2, early: 0.9, calm: 1, busy: 0 }, kick: 'x...............', snare: '................', hat: '........x.......',
    chords: 'x---------------', chordStyle: 'block', chordSize: 4, melodyStep: 1, sound: AMBIENT },
  { id: 'chiptune', name: 'Chiptune', bpm: [130, 160], fits: { night: 0.2, day: 0.8, early: 0.8, calm: 0.2, busy: 0.9 }, kick: 'x...x...x...x...', snare: '....x.......x..x', hat: 'xxxxxxxxxxxxxxxx',
    chords: 'x.x.x.x.x.x.x.x.', chordStyle: 'arp', chordSize: 3, melodyStep: 0.5, sound: CHIPTUNE },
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
