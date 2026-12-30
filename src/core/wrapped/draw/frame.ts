// `drawFrame(ctx, wrapped, t)`: the one renderer of the story (D52), used by the player, the video and the image
// cards. Pure: the same story and time give the same picture. No DOM, so it also runs on an OffscreenCanvas in a
// worker. The context is expected to be scaled so that the stage is 1080 × 1920 units.
import type { Wrapped } from '../build';
import { slideContent } from '../content';
import { COPY } from '../data/copy';
import { STAGE, TIMING, TONES, VEIL } from '../data/look';
import { creatureLook, drawCreature } from './creature';
import { box, clamp, easeOut, rise, toneOf, type Scene } from './scene';
import { SLIDE_DRAWINGS } from './slides';
import { layout, line, paragraph, type Ctx } from './text';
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

function footer(s: Scene): void {
  const { ctx, w, tone } = s;
  // the slides with a big creature of their own need no small one
  if (!['opening', 'persona', 'summary'].includes(s.content.id)) {
    const bob = Math.sin(s.t * 1.7) * 8;
    drawCreature(ctx, w.identity.creature, 936, 1770 + bob, 74, s.t, creatureLook(tone));
  }
  box(ctx, 84, 1778, 32, 32, 10, tone.pop);
  line(ctx, COPY.brand, 134, 1807, 600, { size: 40, color: tone.ink });
  line(ctx, `@${w.metrics.login} · ${w.metrics.year}`, 84, 1864, 720, { size: 36, weight: 500, family: 'mono', color: tone.soft });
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
  // the background painted thinly over the scenery: it stays behind the words, more so where it shares their colour
  ctx.globalAlpha = VEIL[TONES[slide.id]];
  ctx.fillStyle = tone.bg;
  ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = 1;
  ctx.save();
  SLIDE_DRAWINGS[slide.id](s);
  ctx.restore();
  footer(s);
  if (content.footnote) {
    // two lines at most, the last on the same baseline whatever the length
    const style = { size: 34, min: 28, weight: 500, color: tone.soft };
    const { lines, size } = layout(ctx, content.footnote, 720, 2, style);
    rise(s, 0.9, () => void paragraph(ctx, content.footnote!, 84, 1712 - (lines.length - 1) * size * 1.12, 720, 2, style), 20);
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
    // a rim on the circle, so the change reads as a wipe even between two slides of one colour
    ctx.strokeStyle = toneOf(w.identity.palette, TONES[slide.id]).pop;
    ctx.lineWidth = 28 * (1 - open);
    ctx.beginPath();
    ctx.arc(x, y, 40 + easeOut(open) * Math.hypot(W, H), 0, Math.PI * 2);
    ctx.stroke();
  } else {
    paint(ctx, w, index, time, options);
  }
  ctx.restore();
}
