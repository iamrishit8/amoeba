// The six visual worlds: the moving scenery behind a slide. Each is a pure function of time and the seed, drawn in
// faint colour and kept towards the edges so the text stays the loudest thing.
import type { Wrapped } from '../build';
import { WORLDS, type WorldId } from '../data/worlds';
import { STAGE } from '../data/look';
import { stream } from '../identity';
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
    ctx.globalAlpha = set.alpha * 2.4;
    disc(ctx, Math.cos(at) * rx, Math.sin(at) * ry, 14 + random() * 30, i % 2 ? tone.pop : tone.pop2);
    ctx.restore();
  }
}

const DRAW: Record<WorldId, (scene: WorldScene) => void> = {
  orbits,
  city: orbits,
  waves: orbits,
  constellation: orbits,
  cells: orbits,
  weave: orbits,
};

export function drawWorld(scene: WorldScene): void {
  scene.ctx.save();
  DRAW[scene.w.identity.world](scene);
  scene.ctx.restore();
}
