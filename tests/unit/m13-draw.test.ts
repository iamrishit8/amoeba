// The story renderer: it runs without a DOM, says the same thing as the page will mirror, always draws the same
// picture for the same time, and keeps its text inside the stage.
import { describe, expect, it } from 'vitest';
import { buildWrapped, type Wrapped } from '../../src/core/wrapped/build';
import { slideContent, slideText } from '../../src/core/wrapped/content';
import { PALETTES } from '../../src/core/wrapped/data/palettes';
import { WORLDS, type WorldId } from '../../src/core/wrapped/data/worlds';
import { SLIDES, type SlideId } from '../../src/core/wrapped/data/slides';
import { CARDS, drawCard, fileName, type CardShape } from '../../src/core/wrapped/draw/card';
import { drawFrame, settledTime, slideIndexAt } from '../../src/core/wrapped/draw/frame';
import { fixtureMetrics } from '../wrapped-data';
import { recorder } from '../wrapped-canvas';

const story = async (name: string) => buildWrapped(await fixtureMetrics(name))!;
const frame = (w: Wrapped, t: number, still = false) => {
  const r = recorder();
  drawFrame(r.ctx, w, t, { still });
  return r;
};
/** A story of one slide, so every slide can be drawn whether or not this person's story picked it. */
const only = (w: Wrapped, id: SlideId): Wrapped => ({ ...w, story: { ...w.story, seconds: 4, slides: [{ id, start: 0, duration: 4, bar: 0, bars: 2 }] } });

describe('drawFrame', () => {
  it('draws the same picture for the same story and time', async () => {
    const w = await story('busy');
    for (const t of [0, 0.2, 3.3, 11, w.story.seconds]) expect(frame(w, t).calls).toEqual(frame(w, t).calls);
  });

  it('draws every slide of every story, at any time, inside the stage', async () => {
    for (const name of ['busy', 'nightowl', 'onerepo', 'huge', 'quiet']) {
      const w = await story(name);
      w.story.slides.forEach((slide, i) => {
        expect(slideIndexAt(w, slide.start)).toBe(i);
        for (const t of [slide.start, slide.start + 0.2, settledTime(w, i)]) frame(w, t);
        const texts = frame(w, settledTime(w, i)).texts;
        for (const x of texts) {
          expect(x.left, `${name} ${slide.id} "${x.text}"`).toBeGreaterThanOrEqual(0);
          expect(x.right, `${name} ${slide.id} "${x.text}"`).toBeLessThanOrEqual(1080);
          expect(x.y, `${name} ${slide.id} "${x.text}"`).toBeLessThanOrEqual(1920);
        }
      });
    }
  });

  it('sets no type too small to read on a phone', async () => {
    // 28 stage units are 10 CSS px on a stage 390 px wide
    for (const name of ['busy', 'nightowl', 'onerepo', 'huge', 'quiet']) {
      const w = await story(name);
      for (const id of Object.keys(SLIDES) as SlideId[]) {
        try {
          for (const x of frame(only(w, id), 3.7).texts) expect.soft(x.size, `${name} ${id} "${x.text}"`).toBeGreaterThanOrEqual(28);
        } catch {
          /* this person has no data for the slide */
        }
      }
    }
  });

  it('has six worlds, each drawn differently and the same way every time', async () => {
    const w = await story('busy');
    const worlds = (Object.keys(WORLDS) as WorldId[]).map((world) => ({ ...w, identity: { ...w.identity, world, palette: PALETTES[0] } }));
    const drawn = worlds.map((x) => frame(x, 5).calls.join(';'));
    expect(new Set(drawn).size).toBe(6);
    worlds.forEach((x, i) => expect(frame(x, 5).calls.join(';')).toBe(drawn[i]));
    worlds.forEach((x, i) => expect(frame(x, 6).calls.join(';')).not.toBe(drawn[i]));
  });

  it('holds a slide still for reduced motion', async () => {
    const w = await story('busy');
    const s = w.story.slides[2];
    expect(frame(w, s.start, true).calls).toEqual(frame(w, s.start + s.duration / 2, true).calls);
  });

  it('cuts names that do not fit, between characters', async () => {
    const w = await story('busy');
    w.metrics.name = `👩‍👩‍👧‍👦${'很长的名字'.repeat(40)}`;
    const texts = frame(only(w, 'opening'), 3.7).texts;
    expect(texts.some((x) => x.text.endsWith('…'))).toBe(true);
    for (const x of texts) expect(x.right).toBeLessThanOrEqual(1080);
    expect(texts.map((x) => x.text).join('')).not.toContain('\uFFFD');
  });
});

describe('slide text', () => {
  it('says what every slide shows, with no zero and no hole', async () => {
    for (const name of ['busy', 'nightowl', 'onerepo', 'huge', 'quiet']) {
      const w = await story(name);
      for (const { id } of w.story.slides) {
        const c = slideContent(w, id);
        expect(c.kicker).toBeTruthy();
        const said = slideText(w, id).join(' | ');
        expect(said, `${name} ${id}`).not.toMatch(/undefined|null|NaN|\{|(^| )0 /);
        expect(c.stats.every((s) => s.value > 0)).toBe(true);
      }
    }
  });

  it('covers all sixteen slides', async () => {
    const w = await story('busy');
    const drawn = (Object.keys(SLIDES) as SlideId[]).filter((id) => {
      try {
        frame(only(w, id), 3.7);
        return slideText(w, id).length > 1;
      } catch {
        return false;
      }
    });
    expect(drawn).toHaveLength(16);
  });
});

describe('image cards', () => {
  const card = (w: Wrapped, shape: CardShape) => {
    const r = recorder();
    drawCard(r.ctx, w, shape);
    return r;
  };

  it('keeps every word inside both shapes, readable, and the same every time', async () => {
    for (const name of ['busy', 'nightowl', 'onerepo', 'huge', 'quiet']) {
      const w = await story(name);
      w.metrics.name = `${w.metrics.login} ${'long name '.repeat(12)}`;
      for (const shape of Object.keys(CARDS) as CardShape[]) {
        const drawn = card(w, shape);
        expect(drawn.calls).toEqual(card(w, shape).calls);
        const said = drawn.texts.map((x) => x.text).join(' ');
        expect(said, `${name} ${shape}`).toContain(`@${w.metrics.login}`);
        for (const x of drawn.texts) {
          expect(x.left, `${name} ${shape} "${x.text}"`).toBeGreaterThanOrEqual(0);
          expect(x.right, `${name} ${shape} "${x.text}"`).toBeLessThanOrEqual(CARDS[shape].width);
          expect(x.y, `${name} ${shape} "${x.text}"`).toBeLessThanOrEqual(CARDS[shape].height);
          expect(x.size, `${name} ${shape} "${x.text}"`).toBeGreaterThanOrEqual(28);
        }
      }
    }
  });

  it('names files after the person and the year', async () => {
    const w = await story('busy');
    expect(fileName(w, '-square.png')).toBe(`amoeba-wrapped-${w.metrics.login}-${w.metrics.year}-square.png`);
  });
});
