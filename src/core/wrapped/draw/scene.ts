// What a slide drawing gets to work with: the context, the slide's own clock, its colours, and the entrance helpers.
// Everything here is a function of the time passed in, so a frame can be drawn again, anywhere, identically.
import type { Wrapped } from '../build';
import type { SlideContent } from '../content';
import { TIMING, type ToneId } from '../data/look';
import type { Palette } from '../data/palettes';
import type { Ctx } from './text';

export interface Tone {
  bg: string;
  /** All text is `ink`, `soft`, `pop` or `pop2`: each is at least 4.5:1 on `bg` (D52, tested). */
  ink: string;
  soft: string;
  pop: string;
  pop2: string;
  /** A panel on the slide, and the text colours that are readable on it. */
  card: string;
  cardInk: string;
  cardPop: string;
}

export function toneOf(p: Palette, id: ToneId): Tone {
  if (id === 'base') return { bg: p.bg, ink: p.ink, soft: p.muted, pop: p.accent, pop2: p.accent2, card: p.surface, cardInk: p.ink, cardPop: p.accent };
  const bg = id === 'accent' ? p.accent : p.accent2;
  return { bg, ink: p.bg, soft: p.bg, pop: p.bg, pop2: p.surface, card: p.bg, cardInk: p.ink, cardPop: id === 'accent' ? p.accent : p.accent2 };
}

export interface Scene {
  ctx: Ctx;
  w: Wrapped;
  content: SlideContent;
  tone: Tone;
  /** Seconds since the story began, for motion that never stops. */
  t: number;
  /** Seconds since this slide began, and its length. */
  u: number;
  duration: number;
  /** The profile picture, when the page loaded one. */
  avatar?: CanvasImageSource;
}

export const clamp = (x: number) => Math.max(0, Math.min(1, x));
export const easeOut = (x: number) => 1 - (1 - clamp(x)) ** 3;
/** Past the target and back: for things that should pop. */
export const easeBack = (x: number) => {
  const p = clamp(x) - 1;
  return 1 + 2.4 * p ** 3 + 1.4 * p ** 2;
};

/** 0 → 1 over `length` seconds, starting `delay` seconds into the slide (both squeezed on short slides). */
export function progress(s: Scene, delay: number, length = 0.6): number {
  const k = Math.min(1, s.duration / TIMING.reference);
  return clamp((s.u - delay * k) / (length * k));
}

/** Draws with an entrance: fading in while rising into place. */
export function rise(s: Scene, delay: number, draw: () => void, distance = 70): void {
  const a = easeOut(progress(s, delay, 0.5));
  if (a <= 0) return;
  s.ctx.save();
  s.ctx.globalAlpha *= a;
  s.ctx.translate(0, (1 - a) * distance);
  draw();
  s.ctx.restore();
}

/** Draws with an entrance: growing from (x, y). */
export function popIn(s: Scene, delay: number, x: number, y: number, draw: () => void): void {
  const p = progress(s, delay, 0.55);
  if (p <= 0) return;
  const scale = easeBack(p);
  s.ctx.save();
  s.ctx.globalAlpha *= clamp(p * 3);
  s.ctx.translate(x, y);
  s.ctx.scale(scale, scale);
  s.ctx.translate(-x, -y);
  draw();
  s.ctx.restore();
}

/** A number on its way up to `value`. */
export const countUp = (s: Scene, value: number, delay = 0.2, length = 1.3) => Math.round(value * easeOut(progress(s, delay, length)));

export function box(ctx: Ctx, x: number, y: number, width: number, height: number, radius: number, color: string): void {
  if (width <= 0 || height <= 0) return;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, Math.min(radius, width / 2, height / 2));
  ctx.fill();
}

export function disc(ctx: Ctx, x: number, y: number, r: number, color: string): void {
  if (r <= 0) return;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}
