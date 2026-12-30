// The music as notes: genre, tempo and key from the habits, the melody from the 52 weekly totals, drum accents from
// the weekdays, bass length from the streak. The synth (phase 4) only plays what is written here.
import { GENRES, PROGRESSIONS, SCALES, type Genre, type GenreId, type ScaleId } from './data/genres';
import { pick, stream } from './identity';
import type { Metrics } from './metrics';
import type { Story } from './story';

export interface Music {
  genre: GenreId;
  genreName: string;
  bpm: number;
  /** 0 = C. */
  key: number;
  scale: ScaleId;
}

export type Voice = 'lead' | 'bass' | 'kick' | 'snare' | 'hat' | 'crash';

export interface Note {
  /** Start and length in beats. */
  beat: number;
  beats: number;
  voice: Voice;
  /** MIDI number; drums have none. */
  midi?: number;
  velocity: number;
}

export interface Score extends Music {
  /** One entry per week: the melody note, or null for a week without activity (a rest). */
  melody: (number | null)[];
  notes: Note[];
}

/** Commits per day with commits, on a 0 (one) to 1 (twenty or more) scale. */
function pace(m: Metrics): number {
  const perDay = m.commitDays ? m.commitsRead / m.commitDays : 0;
  return Math.max(0, Math.min(1, Math.log(Math.max(1, perDay)) / Math.log(20)));
}

export function chooseMusic(m: Metrics, seed: number): Music {
  const late = m.clock.value?.lateShare ?? 0;
  const early = m.clock.value?.earlyShare ?? 0;
  const speed = pace(m);
  const fit = (g: Genre) =>
    g.fits.night * late + g.fits.early * early + g.fits.day * (1 - late - early) + g.fits.calm * (1 - speed) + g.fits.busy * speed;
  const taste = stream(seed, 'genre');
  // the habits lead, the seed decides between close ones
  const genre = GENRES.map((g) => ({ g, score: fit(g) + taste() * 0.8 })).sort((a, b) => b.score - a.score)[0].g;
  const [low, high] = genre.bpm;
  const jitter = Math.round((stream(seed, 'tempo')() - 0.5) * 8);
  const bpm = Math.max(low, Math.min(high, Math.round(low + (high - low) * speed) + jitter));
  const scales: ScaleId[] = late >= 0.25 ? ['minor', 'dorian'] : ['major', 'pentatonic'];
  return {
    genre: genre.id,
    genreName: genre.name,
    bpm,
    key: Math.floor(stream(seed, 'key')() * 12),
    scale: pick(scales, stream(seed, 'scale')),
  };
}

/** The `degree`-th step of the scale above `root`, going on into higher octaves. */
export function degreeNote(root: number, scale: ScaleId, degree: number): number {
  const steps: readonly number[] = SCALES[scale];
  return root + 12 * Math.floor(degree / steps.length) + steps[degree % steps.length];
}

/** Two octaves: busier week = higher note, empty week = rest. */
export function melodyOf(weeks: number[], key: number, scale: ScaleId): (number | null)[] {
  const max = Math.max(...weeks);
  const top = SCALES[scale].length * 2;
  return weeks.map((n) => (n > 0 ? degreeNote(60 + key, scale, Math.round((n / max) * top)) : null));
}

export function compose(music: Music, m: Metrics, story: Story, seed: number): Score {
  const genre = GENRES.find((g) => g.id === music.genre)!;
  const melody = melodyOf(m.weeks, music.key, music.scale);
  const days = m.week.value?.days ?? new Array<number>(7).fill(1);
  const dayMax = Math.max(1, ...days);
  /** The seven weekdays go round the sixteen steps as accents. */
  const accent = (step: number) => 0.45 + 0.55 * (days[step % 7] / dayMax);
  const streak = m.streak.value?.length ?? 0;
  const hold = streak >= 14 ? 4 : streak >= 7 ? 2 : 1;
  const progression = pick(PROGRESSIONS, stream(seed, 'progression'));
  const drop = story.slides.find((s) => s.drop);
  const dropBar = drop?.bar ?? 0;

  const notes: Note[] = [];
  // the year, week by week in eighth notes, round again until the story ends
  for (let i = 0; i < story.bars * 8; i++) {
    const midi = melody[i % melody.length];
    if (midi !== null) notes.push({ beat: i / 2, beats: 0.5, voice: 'lead', midi, velocity: i % 2 ? 0.6 : 0.8 });
  }
  for (let bar = 0; bar < story.bars; bar++) {
    const at = bar * 4;
    const lift = bar >= dropBar ? 1 : 0.7;
    const root = degreeNote(36 + music.key, music.scale, progression[bar % progression.length]);
    for (let beat = 0; beat < 4; beat += hold) notes.push({ beat: at + beat, beats: hold, voice: 'bass', midi: root, velocity: 0.8 * lift });
    // the bar before the drop holds its breath
    if (bar === dropBar - 1) continue;
    for (const voice of ['kick', 'snare', 'hat'] as const) {
      for (let step = 0; step < 16; step++) {
        if (genre[voice][step] === 'x') notes.push({ beat: at + step / 4, beats: 0.25, voice, velocity: accent(step) * lift });
      }
    }
  }
  if (drop) notes.push({ beat: dropBar * 4, beats: 4, voice: 'crash', velocity: 1 });
  notes.sort((a, b) => a.beat - b.beat);
  return { ...music, melody, notes };
}
