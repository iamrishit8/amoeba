// `drawFrame(ctx, wrapped, t)`: the one renderer of the story (D52), used by the player, the video and the image
// cards. Pure: the same story and time give the same picture. No DOM, so it also runs on an OffscreenCanvas in a
// worker. The context is expected to be scaled so that the stage is 1080 × 1920 units.
import type { Wrapped } from '../build';
import { slideContent } from '../content';
import { COPY } from '../data/copy';
import { STAGE, TIMING, TONES } from '../data/look';
import { drawCreature } from './creature';
import { box, clamp, easeOut, rise, toneOf, type Scene, type Tone } from './scene';
import { SLIDE_DRAWINGS } from './slides';
import { line, type Ctx } from './text';
import { drawWorld } from './worlds';

export interface FrameOptions {
  /** The loaded profile picture (same-origin or CORS-clean, so the canvas can still be exported). */
  avatar?: CanvasImageSource;
  /** Reduced motion: each slide as it looks once everything has arrived, and no wipe between slides. */
  still?: boolean;
}

const { width: W, height: H } = STAGE;

export function slideIndexAt(w: Wrapped, t: number): number {
  const slides = w.story.slides;
  let i = 0;
  while (i + 1 < slides.length && t >= slides[i + 1].start) i++;
  return i;
}

/** A moment of a slide at which its entrances are over: for still frames and image cards. */
export function settledTime(w: Wrapped, index: number): number {
  const s = w.story.slides[index];
  return s.start + s.duration * 0.93;
}

export const creatureLook = (tone: Tone) => ({ body: tone.card, rim: tone.ink, nucleus: tone.cardPop, eye: tone.card, vacuole: tone.cardInk });

function footer(s: Scene): void {
  const { ctx, w, tone } = s;
  // the slides with a big creature of their own need no small one
  if (!['opening', 'persona', 'summary'].includes(s.content.id)) {
    const bob = Math.sin(s.t * 1.7) * 8;
    drawCreature(ctx, w.identity.creature, 936, 1770 + bob, 74, s.t, creatureLook(tone));
  }
  box(ctx, 84, 1797, 26, 26, 8, tone.pop);
  line(ctx, COPY.brand, 128, 1821, 420, { size: 30, color: tone.ink });
  line(ctx, `@${w.metrics.login} · ${w.metrics.year}`, 84, 1866, 660, { size: 26, weight: 500, family: 'mono', color: tone.soft });
}

/** One slide, whole: background, scenery, content and footer. */
function paint(ctx: Ctx, w: Wrapped, index: number, t: number, options: FrameOptions): void {
  const slide = w.story.slides[index];
  const tone = toneOf(w.identity.palette, TONES[slide.id]);
  const u = Math.max(0, Math.min(slide.duration, t - slide.start));
  const content = slideContent(w, slide.id);
  const s: Scene = { ctx, w, content, tone, t: slide.start + u, u, duration: slide.duration, avatar: options.avatar };
  ctx.save();
  ctx.fillStyle = tone.bg;
  ctx.fillRect(0, 0, W, H);
  drawWorld({ ctx, w, t: s.t, tone });
  ctx.save();
  SLIDE_DRAWINGS[slide.id](s);
  ctx.restore();
  footer(s);
  if (content.footnote) {
    rise(s, 0.9, () => line(ctx, content.footnote!, 84, 1700, 720, { size: 28, min: 24, weight: 500, color: tone.soft }), 20);
  }
  ctx.restore();
}

export function drawFrame(ctx: Ctx, w: Wrapped, t: number, options: FrameOptions = {}): void {
  const time = clamp(t / w.story.seconds) * w.story.seconds;
  const index = slideIndexAt(w, time);
  const slide = w.story.slides[index];
  ctx.save();
  ctx.direction = 'ltr';
  ctx.beginPath();
  ctx.rect(0, 0, W, H);
  ctx.clip();
  if (options.still) {
    paint(ctx, w, index, settledTime(w, index), options);
  } else if (index > 0 && time - slide.start < TIMING.wipe) {
    // the next slide opens as a circle over the one before: one change of colour per slide, never a flash
    paint(ctx, w, index - 1, slide.start, options);
    const open = (time - slide.start) / TIMING.wipe;
    const [x, y] = index % 2 ? [936, 1770] : [144, 1810];
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, 40 + easeOut(open) * Math.hypot(W, H), 0, Math.PI * 2);
    ctx.clip();
    paint(ctx, w, index, time, options);
    ctx.restore();
  } else {
    paint(ctx, w, index, time, options);
  }
  ctx.restore();
}
