// The story: which slides, in what order, on which bars.
import { describe, expect, it } from 'vitest';
import { buildStory } from '../../src/core/wrapped/story';
import { fixtureMetrics } from '../wrapped-data';

const ids = async (name: string) => buildStory(await fixtureMetrics(name), 1, 120)!.slides.map((s) => s.id);

describe('story', () => {
  it('starts and ends the same way for everyone, with the unusual numbers first between', async () => {
    const busy = await ids('busy');
    expect(busy.slice(0, 3)).toEqual(['opening', 'total', 'heatmap']);
    expect(busy.slice(-2)).toEqual(['persona', 'summary']);
    expect(busy).toContain('repos');
    expect(busy.length).toBeGreaterThanOrEqual(10);
    expect(busy.length).toBeLessThanOrEqual(14);
    // 121/56 more than last year is the most unusual number; 5 late commits in 130 are the most ordinary, so out
    expect(busy[3]).toBe('compare');
    expect(busy[4]).toBe('streak');
    expect(busy).not.toContain('clock');
  });

  it('leaves out what has no data', async () => {
    const one = await ids('onerepo');
    for (const gone of ['pulls', 'opensource', 'newrepos', 'compare']) expect(one).not.toContain(gone);
    const night = await ids('nightowl');
    expect(night).not.toContain('compare');
    expect(night.indexOf('clock')).toBe(3); // every commit at night: the most unusual number
  });

  it('has no story for an empty year', async () => {
    expect(buildStory(await fixtureMetrics('empty'), 1, 120)).toBeNull();
  });

  it('changes slides on bar lines, lasts 35 to 50 seconds and drops at the busiest day', async () => {
    for (const name of ['busy', 'nightowl', 'onerepo', 'huge']) {
      const m = await fixtureMetrics(name);
      for (const bpm of [72, 100, 124, 150, 172]) {
        const story = buildStory(m, 7, bpm)!;
        let bar = 0;
        for (const s of story.slides) {
          expect(s.bar).toBe(bar);
          expect(s.start).toBeCloseTo((s.bar * 240) / bpm);
          expect(s.duration).toBeGreaterThanOrEqual(1.7);
          bar += s.bars;
        }
        expect(story.bars).toBe(bar);
        expect(story.seconds, `${name} at ${bpm}`).toBeGreaterThanOrEqual(35);
        expect(story.seconds, `${name} at ${bpm}`).toBeLessThanOrEqual(50);
        expect(story.slides.filter((s) => s.drop).map((s) => s.id)).toEqual([story.slides.some((s) => s.id === 'busiest') ? 'busiest' : 'heatmap']);
      }
    }
  });
});
