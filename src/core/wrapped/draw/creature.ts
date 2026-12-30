// The person's amoeba: twelve lobes (one per month), a nucleus sized by the share of the top repository, and one
// vacuole per language. It is on every slide, and stands in for the profile picture when there is none.
import type { Creature } from '../identity';
import { EYES } from '../data/look';
import { disc, type Tone } from './scene';
import { graphemes, line, type Ctx } from './text';

export interface CreatureLook {
  body: string;
  rim: string;
  nucleus: string;
  eye: string;
  vacuole: string;
}

const TAU = Math.PI * 2;

export const creatureLook = (tone: Tone): CreatureLook => ({ body: tone.card, rim: tone.ink, nucleus: tone.cardPop, eye: tone.card, vacuole: tone.cardInk });

/** The membrane as a closed curve. `r` is the average radius. */
export function membrane(ctx: Ctx, c: Creature, x: number, y: number, r: number, t: number): void {
  const n = 48;
  const points: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU - Math.PI / 2;
    const at = (i / n) * 12;
    const low = Math.floor(at) % 12;
    const blend = (1 - Math.cos((at - Math.floor(at)) * Math.PI)) / 2;
    const month = c.lobes[low] * (1 - blend) + c.lobes[(low + 1) % 12] * blend;
    const wave = Math.sin(a * 3 + t * (1.1 + c.wobble) + c.phase) * 0.035 + Math.sin(a * 5 - t * 0.8 + c.phase * 2) * 0.02;
    const radius = r * (0.82 + 0.34 * month + wave);
    points.push([x + Math.cos(a) * radius, y + Math.sin(a) * radius]);
  }
  const mid = (i: number): [number, number] => [(points[i % n][0] + points[(i + 1) % n][0]) / 2, (points[i % n][1] + points[(i + 1) % n][1]) / 2];
  ctx.beginPath();
  ctx.moveTo(...mid(n - 1));
  for (let i = 0; i < n; i++) ctx.quadraticCurveTo(points[i][0], points[i][1], ...mid(i));
  ctx.closePath();
}

function body(ctx: Ctx, c: Creature, x: number, y: number, r: number, t: number, look: CreatureLook): void {
  ctx.save();
  membrane(ctx, c, x, y, r * 1.13, t - 0.5);
  ctx.globalAlpha *= 0.35;
  ctx.strokeStyle = look.rim;
  ctx.lineWidth = Math.max(3, r * 0.035);
  ctx.stroke();
  ctx.restore();
  membrane(ctx, c, x, y, r, t);
  ctx.fillStyle = look.body;
  ctx.fill();
}

/** Where the nucleus sits: off centre (D50), drifting a little. */
function core(c: Creature, x: number, y: number, r: number, t: number): { x: number; y: number; r: number } {
  return {
    x: x + Math.cos(c.phase) * r * 0.1 + Math.sin(t * 0.9 + c.phase) * r * 0.035,
    y: y + Math.sin(c.phase) * r * 0.08 + Math.cos(t * 0.7) * r * 0.03,
    r: r * (0.34 + 0.14 * c.nucleus),
  };
}

export function drawCreature(ctx: Ctx, c: Creature, x: number, y: number, r: number, t: number, look: CreatureLook): void {
  if (r <= 0) return;
  body(ctx, c, x, y, r, t, look);
  const n = core(c, x, y, r, t);
  // one vacuole per language, bigger for a bigger share
  ctx.save();
  ctx.globalAlpha *= 0.55;
  c.texture.forEach((lang, i) => {
    const a = c.phase + Math.PI + (i - (c.texture.length - 1) / 2) * 0.85 + Math.sin(t * 0.5 + i) * 0.08;
    disc(ctx, x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, r * (0.045 + 0.09 * lang.share), look.vacuole);
  });
  ctx.restore();
  disc(ctx, n.x, n.y, n.r, look.nucleus);
  if (!EYES) return;
  // a slow blink every few seconds
  const cycle = (t + c.phase) % 3.7;
  const open = cycle < 0.18 ? Math.abs(cycle - 0.09) / 0.09 : 1;
  const gap = n.r * 0.4;
  ctx.fillStyle = look.eye;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(n.x + side * gap, n.y - n.r * 0.08, n.r * 0.17, n.r * 0.24 * Math.max(0.12, open), 0, 0, TAU);
    ctx.fill();
  }
}

/** Up to two first letters, in any script. */
export function initials(name: string): string {
  const words = name.split(/[\s._-]+/u).filter(Boolean);
  return (words.length > 1 ? [words[0], words[words.length - 1]] : words).map((w) => graphemes(w)[0] ?? '').join('').toUpperCase();
}

/** The creature holding the profile picture, or the initials when there is none (a reopened story). */
export function drawPortrait(ctx: Ctx, c: Creature, x: number, y: number, r: number, t: number, look: CreatureLook, name: string, avatar?: CanvasImageSource): void {
  if (r <= 0) return;
  body(ctx, c, x, y, r, t, look);
  const inner = r * 0.66;
  disc(ctx, x, y, inner, look.nucleus);
  if (avatar) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, inner * 0.94, 0, TAU);
    ctx.clip();
    ctx.drawImage(avatar, x - inner * 0.94, y - inner * 0.94, inner * 1.88, inner * 1.88);
    ctx.restore();
    return;
  }
  line(ctx, initials(name), x, y + inner * 0.3, inner * 1.6, { size: Math.round(inner * 0.85), color: look.eye, align: 'center' });
}
