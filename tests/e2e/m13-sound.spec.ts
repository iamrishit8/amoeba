// M13 4.5: the music rendered offline in a real browser and measured. The page comes from a Vite dev server, so that
// the test can call the synth itself (tests/audio-measure.ts).
import { expect, test } from '@playwright/test';
import { createServer, type ViteDevServer } from 'vite';
import type { GenreId } from '../../src/core/wrapped/data/genres';
import type { Metrics } from '../../src/core/wrapped/metrics';
import type { Measure } from '../audio-measure';
import { fixtureMetrics } from '../wrapped-data';

test.describe.configure({ mode: 'serial' });

const GENRES: GenreId[] = ['lofi', 'synthwave', 'house', 'dnb', 'ambient', 'chiptune'];
let server: ViteDevServer;
let metrics: Metrics;

test.beforeAll(async () => {
  metrics = await fixtureMetrics('busy');
  server = await createServer({ server: { port: 0 }, logLevel: 'error' });
  await server.listen();
});
test.afterAll(() => server.close());

test('every genre: as long as the story, loud enough and alike, never clipping, no offset, clean ends', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto(server.resolvedUrls!.local[0]);
  const results: Measure[] = [];
  for (const id of GENRES) {
    results.push(
      await page.evaluate(
        async ({ metrics, id }) => {
          const path = '/tests/audio-measure.ts';
          const { renderGenre } = (await import(/* @vite-ignore */ path)) as typeof import('../audio-measure');
          return (await renderGenre(metrics, id)).measure;
        },
        { metrics, id },
      ),
    );
  }
  for (const [i, m] of results.entries()) {
    const genre = GENRES[i];
    expect(Math.abs(m.seconds - m.storySeconds), genre).toBeLessThan(0.001);
    expect(m.peak, genre).toBeLessThanOrEqual(-1); // the ceiling
    expect(m.rms, genre).toBeGreaterThan(-19);
    expect(m.rms, genre).toBeLessThan(-13);
    expect(m.dropRms, `${genre}: the drop is louder than the opening`).toBeGreaterThan(m.introRms + 3);
    expect(Math.abs(m.dc), genre).toBeLessThan(0.001);
    expect(m.head, genre).toBeLessThan(0.02);
    expect(m.tail, genre).toBeLessThan(0.02);
    expect(m.step, `${genre}: no jumps between samples`).toBeLessThan(1);
    // neither all bass nor all hiss
    const [low, mid, high, top] = m.bands;
    expect(low, genre).toBeLessThan(75);
    expect(mid, genre).toBeGreaterThan(20);
    expect(high + top, genre).toBeGreaterThan(0.5);
    expect(high + top, genre).toBeLessThan(25);
  }
  const levels = results.map((m) => m.rms);
  expect(Math.max(...levels) - Math.min(...levels), 'genres about equally loud').toBeLessThan(2.5);
});

test('starting in the middle and stopping do not click, and the same story renders the same', async ({ page }) => {
  await page.goto(server.resolvedUrls!.local[0]);
  const found = await page.evaluate(
    async ({ metrics }) => {
      const paths = ['/tests/audio-measure.ts', '/src/ui/wrapped/synth.ts', '/src/ui/wrapped/render.ts'];
      const [{ inGenre }, { perform }, { renderScore }] = (await Promise.all(paths.map((p) => import(/* @vite-ignore */ p)))) as [
        typeof import('../audio-measure'),
        typeof import('../../src/ui/wrapped/synth'),
        typeof import('../../src/ui/wrapped/render'),
      ];
      const w = inGenre(metrics, 'house');
      // two seconds from the middle of the story, stopped after one
      const rate = 48_000;
      const ctx = new OfflineAudioContext(2, rate * 2, rate);
      const music = perform(ctx, w.score, w.story, ctx.destination, w.story.seconds / 2, 0);
      music.scheduleUntil(2);
      // Firefox cannot pause an offline render, so only the start of a mid-story entry is measured there
      const canStop = typeof ctx.suspend === 'function';
      if (canStop) {
        void ctx.suspend(1).then(() => {
          music.stop();
          return ctx.resume();
        });
      }
      const part = (await ctx.startRendering()).getChannelData(0);
      const most = (from: number, to: number) => part.slice(from * rate, to * rate).reduce((a, x) => Math.max(a, Math.abs(x)), 0);
      const [one, two] = [await renderScore(w), await renderScore(w)];
      const a = one.getChannelData(0);
      const b = two.getChannelData(0);
      let apart = 0;
      for (let i = 0; i < a.length; i++) apart = Math.max(apart, Math.abs(a[i] - b[i]));
      return { first: most(0, 0.001), playing: most(0.1, 0.9), after: canStop ? most(1.1, 2) : 0, apart };
    },
    { metrics },
  );
  expect(found.first).toBeLessThan(0.05);
  expect(found.playing).toBeGreaterThan(0.1);
  expect(found.after).toBeLessThan(0.001);
  expect(found.apart).toBeLessThan(0.02);
});
