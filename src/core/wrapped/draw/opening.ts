// Slide 1: the year, the person and their creature.
import { CENTRE, giant, INNER, M } from './common';
import { drawPortrait } from './creature';
import { popIn, rise, type Scene } from './scene';
import { layout, line, paragraph } from './text';

export function opening(s: Scene): void {
  const { ctx, tone, content: c, w } = s;
  const year = String(c.number);
  rise(s, 0.05, () => line(ctx, c.kicker, M, 200, INNER, { size: 62, color: tone.ink }));
  // the year, and its echoes drifting off behind it
  ctx.save();
  for (const [i, y, alpha] of [[1, 885, 0.15], [2, 1225, 0.08]]) {
    ctx.globalAlpha = alpha;
    rise(s, 0.1 * i, () => line(ctx, year, CENTRE + Math.sin(s.t * 0.8 + i * 2) * 22, y, 1040, { size: 450, color: tone.ink, align: 'center' }));
  }
  ctx.restore();
  giant(s, year, CENTRE, 540, INNER, 450, tone.ink);
  popIn(s, 0.35, CENTRE, 1070, () =>
    drawPortrait(ctx, w.identity.creature, CENTRE, 1070, 270, s.t, { body: tone.card, rim: tone.ink, nucleus: tone.cardPop, eye: tone.card, vacuole: tone.cardInk }, c.word!, s.avatar),
  );
  const style = { size: 104, min: 60, color: tone.ink, align: 'center' as const };
  const name = layout(ctx, c.word!, INNER, 3, style);
  rise(s, 0.6, () => void paragraph(ctx, c.word!, CENTRE, 1500, INNER, 3, style, 1.08));
  rise(s, 0.8, () => line(ctx, c.unit!, CENTRE, 1500 + (name.lines.length - 1) * name.size * 1.08 + 110, INNER, { size: 38, weight: 500, family: 'mono', color: tone.soft, align: 'center' }));
}
