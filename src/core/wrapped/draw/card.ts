// The image cards (D57). The story card is the summary slide, finished and still. The square card is its own layout
// for 1:1, with the same words, colours and scenery, not a piece cut out of the tall one. No DOM, like drawFrame.
import type { Wrapped } from '../build';
import { count, displayName, slideContent } from '../content';
import { COPY } from '../data/copy';
import { STAGE, VEIL } from '../data/look';
import { creatureLook, drawPortrait } from './creature';
import { drawFrame, settledTime } from './frame';
import { box, toneOf } from './scene';
import { line, paragraph, type Ctx } from './text';
import { drawWorld } from './worlds';

export const CARDS = {
  story: { width: STAGE.width, height: STAGE.height },
  square: { width: 1080, height: 1080 },
} as const;

export type CardShape = keyof typeof CARDS;

const M = 60;
const SIZE = CARDS.square.width;
const INNER = SIZE - 2 * M;

/** The summary on its own, whether or not the story is at it. */
const summaryOnly = (w: Wrapped): Wrapped => ({ ...w, story: { ...w.story, seconds: 6, slides: [{ id: 'summary', start: 0, duration: 4, bar: 0, bars: 2 }] } });

function square(ctx: Ctx, w: Wrapped, avatar?: CanvasImageSource): void {
  const c = slideContent(w, 'summary');
  const tone = toneOf(w.identity.palette, 'base');
  // a moment with everything arrived; the creature blinks, so step past a blink
  let t = settledTime(summaryOnly(w), 0);
  if ((t + w.identity.creature.phase) % 3.7 < 0.18) t += 0.2;
  ctx.save();
  ctx.direction = 'ltr';
  ctx.beginPath();
  ctx.rect(0, 0, SIZE, SIZE);
  ctx.clip();
  ctx.fillStyle = tone.bg;
  ctx.fillRect(0, 0, SIZE, SIZE);
  // the scenery is made for the tall stage: take its middle
  ctx.save();
  ctx.translate(0, (SIZE - STAGE.height) / 2);
  drawWorld({ ctx, w, t, tone });
  ctx.restore();
  ctx.globalAlpha = VEIL.base;
  ctx.fillStyle = tone.bg;
  ctx.fillRect(0, 0, SIZE, SIZE);
  ctx.globalAlpha = 1;

  line(ctx, c.kicker, SIZE / 2, 108, INNER, { size: 68, color: tone.ink, align: 'center' });
  drawPortrait(ctx, w.identity.creature, 240, 330, 145, t, creatureLook(tone), displayName(w.metrics), avatar);
  const right = 460;
  line(ctx, c.unit!, right, 272, SIZE - M - right, { size: 52, min: 32, weight: 600, color: tone.ink });
  paragraph(ctx, c.word!, right, 384, SIZE - M - right, 2, { size: 104, min: 56, color: tone.pop });

  const stats = c.stats.slice(0, 4);
  const lines = Math.ceil(stats.length / 2);
  const height = lines * 148 - 16 + (c.rows.length ? 16 + c.rows.length * 84 - 12 : 0);
  const top = 532 + Math.max(0, (460 - height) / 2);
  const half = (INNER - 16) / 2;
  stats.forEach((stat, i) => {
    const wide = stats.length % 2 === 1 && i === stats.length - 1;
    const x = M + (i % 2) * (half + 16);
    const y = top + Math.floor(i / 2) * 148;
    const width = wide ? INNER : half;
    box(ctx, x, y, width, 132, 32, tone.card);
    line(ctx, count(stat.value), x + 30, y + 78, width - 60, { size: 72, color: tone.cardPop });
    line(ctx, stat.label, x + 32, y + 116, width - 60, { size: 30, weight: 500, color: tone.cardInk });
  });
  c.rows.forEach((row, i) => {
    const y = top + lines * 148 + i * 84;
    box(ctx, M, y, INNER, 72, 24, tone.card);
    line(ctx, row.label, M + 30, y + 47, 280, { size: 30, weight: 500, color: tone.cardInk });
    line(ctx, row.detail, M + INNER - 30, y + 49, INNER - 370, { size: 40, min: 28, color: tone.cardPop, align: 'right' });
  });

  box(ctx, M, 1016, 26, 26, 8, tone.pop);
  line(ctx, COPY.brand, M + 40, 1040, 420, { size: 32, color: tone.ink });
  line(ctx, `@${w.metrics.login} · ${w.metrics.year}`, SIZE - M, 1040, 500, { size: 30, weight: 500, family: 'mono', color: tone.soft, align: 'right' });
  ctx.restore();
}

/** Draws a card on a context whose canvas is `CARDS[shape]` in size. */
export function drawCard(ctx: Ctx, w: Wrapped, shape: CardShape, avatar?: CanvasImageSource): void {
  if (shape === 'square') return square(ctx, w, avatar);
  const only = summaryOnly(w);
  drawFrame(ctx, only, settledTime(only, 0), { still: true, avatar });
}

/** The name a saved picture or video gets. */
export const fileName = (w: Wrapped, tail: string) => `amoeba-wrapped-${w.metrics.login}-${w.metrics.year}${tail}`;
