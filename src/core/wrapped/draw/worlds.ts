// The six visual worlds: the moving scenery behind a slide. Each is a pure function of time and the seed, drawn in
// faint colour and kept towards the edges so the text stays the loudest thing.
import type { Wrapped } from '../build';
import { WORLDS, type WorldId } from '../data/worlds';
import { STAGE } from '../data/look';
import { stream } from '../identity';
import { membrane } from './creature';
import { disc, type Tone } from './scene';
import type { Ctx } from './text';

export interface WorldScene {
  ctx: Ctx;
  w: Wrapped;
  t: number;
  tone: Tone;
}

const TAU = Math.PI * 2;
const { width: W, height: H } = STAGE;

function orbits({ ctx, w, t, tone }: WorldScene): void {
  const set = WORLDS.orbits;
  const random = stream(w.identity.seed, 'orbits');
  const cx = W * (random() < 0.5 ? 0.06 : 0.94);
  const cy = H * (0.6 + random() * 0.2);
  for (let i = 0; i < set.rings; i++) {
    const rx = 220 + i * set.gap;
    const ry = rx * 0.62;
    const tilt = -0.45 + random() * 0.2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(tilt);
    ctx.globalAlpha = set.alpha;
    ctx.strokeStyle = tone.ink;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, TAU);
    ctx.stroke();
    const at = random() * TAU + (t * set.speed) / (1 + i * 0.35);
    ctx.globalAlpha = set.alpha * 1.7;
    disc(ctx, Math.cos(at) * rx, Math.sin(at) * ry, 14 + random() * 30, i % 2 ? tone.pop : tone.pop2);
    ctx.restore();
  }
}

/** The year as a skyline: each tower is two weeks, as tall as they were busy, its windows lit. */
function city({ ctx, w, t, tone }: WorldScene): void {
  const set = WORLDS.city;
  const random = stream(w.identity.seed, 'city');
  const max = Math.max(1, ...w.metrics.weeks);
  disc(ctx, W * (0.1 + random() * 0.8), H - set.height - 90, 190, fade(ctx, set.alpha * 0.8, tone.pop2));
  // a far row, then the near one
  for (const [alpha, lift, width] of [[set.alpha * 0.55, 130, 90], [set.alpha, 0, W / 26]]) {
    for (let i = 0; i * width < W; i++) {
      const busy = lift ? random() : (w.metrics.weeks[i * 2] + (w.metrics.weeks[i * 2 + 1] ?? 0)) / (2 * max);
      const height = 90 + lift + Math.sqrt(busy) * set.height * (lift ? 0.6 : 1);
      const x = i * width;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = tone.ink;
      ctx.fillRect(x + 2, H - height, width - 4, height);
      if (lift) continue;
      for (let row = 0; row * 44 < height - 40; row++) {
        const offset = random() * TAU;
        // none behind the footer's small print
        if (H - height + 18 + row * 44 > H - 170) continue;
        // windows breathe over several seconds, far below any flashing rate
        ctx.globalAlpha = alpha * 2.2 * Math.max(0, Math.sin(t * 0.7 * set.speed + offset));
        ctx.fillStyle = tone.pop;
        ctx.fillRect(x + width / 2 - 7, H - height + 18 + row * 44, 14, 20);
      }
    }
  }
}

/** Swells rolling along the bottom and, fainter, along the top. */
function waves({ ctx, w, t, tone }: WorldScene): void {
  const set = WORLDS.waves;
  const random = stream(w.identity.seed, 'waves');
  for (let layer = 0; layer < set.layers; layer++) {
    const phase = random() * TAU;
    const length = 420 + random() * 420;
    const top = layer === set.layers - 1;
    const level = top ? 150 : H - 640 + layer * 210;
    ctx.globalAlpha = set.alpha * (top ? 0.7 : 1);
    ctx.fillStyle = [tone.pop, tone.pop2, tone.ink][layer % 3];
    ctx.beginPath();
    ctx.moveTo(0, top ? 0 : H);
    for (let x = 0; x <= W + 40; x += 40) {
      const move = t * set.speed * (layer % 2 ? -1 : 1) * (1 + layer * 0.25);
      ctx.lineTo(x, level + Math.sin((x / length) * TAU + phase + move) * (46 + layer * 10));
    }
    ctx.lineTo(W, top ? 0 : H);
    ctx.closePath();
    ctx.fill();
  }
}

/** Slowly drifting stars, joined to their neighbours. */
function constellation({ ctx, w, t, tone }: WorldScene): void {
  const set = WORLDS.constellation;
  const random = stream(w.identity.seed, 'constellation');
  const stars = Array.from({ length: set.stars }, () => {
    const x = random() * W;
    const y = random() * H;
    const a = random() * TAU;
    return {
      x: x + Math.sin(t * set.speed + a) * 36,
      y: y + Math.cos(t * set.speed * 0.8 + a) * 36,
      r: 3 + random() ** 3 * 13,
      shine: 0.7 + 0.3 * Math.sin(t * 1.1 + a * 3),
    };
  });
  ctx.strokeStyle = tone.pop;
  ctx.lineWidth = 3;
  stars.forEach((a, i) => {
    for (const b of stars.slice(i + 1)) {
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (d > set.link) continue;
      ctx.globalAlpha = set.alpha * (1 - d / set.link) * 1.6;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  });
  for (const star of stars) {
    ctx.globalAlpha = Math.min(1, set.alpha * 2.4) * star.shine;
    disc(ctx, star.x, star.y, star.r, tone.ink);
  }
}

/** Relatives of the person's amoeba floating by, some of them in the middle of dividing. */
function cells({ ctx, w, t, tone }: WorldScene): void {
  const set = WORLDS.cells;
  const random = stream(w.identity.seed, 'cells');
  for (let i = 0; i < set.cells; i++) {
    // alternately left and right of the middle, where the words are
    const side = i % 2 ? 0.86 + random() * 0.2 : -0.06 + random() * 0.2;
    const a = random() * TAU;
    const x = W * side + Math.sin(t * set.speed + a) * 50;
    const y = (i / set.cells) * H + random() * 160 + Math.cos(t * set.speed * 1.3 + a) * 60;
    const r = 60 + random() * 110;
    const shape = { lobes: Array.from({ length: 12 }, random), nucleus: 0, texture: [], phase: a, wobble: random() };
    const apart = i % 4 === 1 ? (0.5 + 0.5 * Math.sin(t * set.speed * 2 + a)) * r * 0.9 : 0;
    ctx.fillStyle = i % 3 ? tone.ink : tone.pop2;
    for (const sign of apart ? [-1, 1] : [0]) {
      ctx.globalAlpha = set.alpha;
      membrane(ctx, shape, x + sign * apart, y + sign * apart * 0.4, r, t);
      ctx.fill();
      ctx.globalAlpha = set.alpha * 1.8;
      disc(ctx, x + sign * apart + r * 0.12, y + sign * apart * 0.4 - r * 0.08, r * 0.3, tone.pop);
    }
  }
}

/** Ribbons woven over and under each other on the diagonal. */
function weave({ ctx, w, t, tone }: WorldScene): void {
  const set = WORLDS.weave;
  const random = stream(w.identity.seed, 'weave');
  const reach = Math.hypot(W, H) / 2;
  const gap = (reach * 2) / set.ribbons;
  const width = gap * 0.34;
  const drift = (t * set.speed) % (gap * 2);
  ctx.translate(W / 2, H / 2);
  ctx.rotate(Math.PI / 4 + (random() - 0.5) * 0.25);
  const at = (i: number, move: number) => -reach - gap * 2 + i * gap + move;
  const count = set.ribbons + 4;
  const colour = (i: number) => (i % 2 ? tone.pop : tone.pop2);
  for (let i = 0; i < count; i++) {
    ctx.globalAlpha = set.alpha;
    ctx.fillStyle = colour(i);
    ctx.fillRect(at(i, drift), -reach, width, reach * 2);
    ctx.fillStyle = tone.ink;
    ctx.fillRect(-reach, at(i, 0), reach * 2, width);
  }
  // every other crossing has the upright ribbon on top
  ctx.globalAlpha = set.alpha * 1.4;
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = colour(i);
    for (let j = i % 2; j < count; j += 2) ctx.fillRect(at(i, drift), at(j, 0), width, width);
  }
}

/** Sets the strength of what is drawn next and hands the colour back. */
function fade(ctx: Ctx, alpha: number, color: string): string {
  ctx.globalAlpha = alpha;
  return color;
}

const DRAW: Record<WorldId, (scene: WorldScene) => void> = { orbits, city, waves, constellation, cells, weave };

export function drawWorld(scene: WorldScene): void {
  scene.ctx.save();
  DRAW[scene.w.identity.world](scene);
  scene.ctx.restore();
}
