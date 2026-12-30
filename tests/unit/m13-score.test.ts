// The score: the year as notes, within the genre's tempo, in key, with the drop on a bar line.
import { describe, expect, it } from 'vitest';
import { buildWrapped } from '../../src/core/wrapped/build';
import { GENRES, SCALES } from '../../src/core/wrapped/data/genres';
import { melodyOf } from '../../src/core/wrapped/score';
import { fixtureMetrics } from '../wrapped-data';

describe('score', () => {
  it('has six genres whose tempos span 72 to 172', () => {
    expect(GENRES).toHaveLength(6);
    expect(Math.min(...GENRES.map((g) => g.bpm[0]))).toBe(72);
    expect(Math.max(...GENRES.map((g) => g.bpm[1]))).toBe(172);
    for (const g of GENRES) for (const p of [g.kick, g.snare, g.hat]) expect(p).toHaveLength(16);
  });

  it('a busier week is a higher note and an empty week is a rest', () => {
    expect(melodyOf([0, 1, 5, 10, 0], 0, 'major')).toEqual([null, 62, 72, 84, null]);
  });

  it('writes the year in key, inside the story, with the bass held for a long streak', async () => {
    const w = buildWrapped(await fixtureMetrics('nightowl'))!;
    const { score, story } = w;
    const genre = GENRES.find((g) => g.id === score.genre)!;
    expect(score.bpm).toBe(story.bpm);
    expect(score.bpm).toBeGreaterThanOrEqual(genre.bpm[0]);
    expect(score.bpm).toBeLessThanOrEqual(genre.bpm[1]);
    expect(['minor', 'dorian']).toContain(score.scale); // every commit is late
    expect(score.melody).toHaveLength(52);
    expect(score.melody.filter((n) => n !== null)).toHaveLength(9); // 1 Feb to 12 Mar is weeks 4 to 10, 1 to 10 Aug weeks 30 and 31
    const allowed: readonly number[] = SCALES[score.scale];
    for (const n of score.notes) {
      if (n.midi !== undefined) expect(allowed).toContain((((n.midi - score.key) % 12) + 12) % 12);
      expect(n.beat).toBeLessThan(story.bars * 4);
    }
    expect(score.notes.filter((n) => n.voice === 'bass').every((n) => n.beats === 4)).toBe(true); // a 40-day streak
    const drop = story.slides.find((s) => s.drop)!;
    expect(score.notes.filter((n) => n.voice === 'crash')).toEqual([expect.objectContaining({ beat: drop.bar * 4 })]);
  });

  it('gives the same music for the same data', async () => {
    const m = await fixtureMetrics('busy');
    expect(buildWrapped(m)).toEqual(buildWrapped(m));
  });
});
