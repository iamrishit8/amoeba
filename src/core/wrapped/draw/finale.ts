// Slides 15 and 16: the personality, and everything on one card (also the image to save).
import { count, displayName } from '../content';
import { CENTRE, headline, INNER, M } from './common';
import { creatureLook, drawCreature, drawPortrait } from './creature';
import { burst } from './numbers';
import { box, countUp, disc, popIn, rise, type Scene } from './scene';
import { layout, line, paragraph } from './text';

const TAU = Math.PI * 2;

export function persona(s: Scene): void {
  const { ctx, tone, content: c, w } = s;
  burst(s, CENTRE, 690, 1000);
  headline(s);
  popIn(s, 0.3, CENTRE, 690, () => {
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU + s.t * 0.35;
      disc(ctx, CENTRE + Math.cos(a) * 360, 690 + Math.sin(a) * 350, 14 + (i % 3) * 8, tone.ink);
    }
    drawCreature(ctx, w.identity.creature, CENTRE, 690, 270, s.t, creatureLook(tone));
  });
  const style = { size: 172, min: 96, color: tone.ink, align: 'center' as const };
  const name = layout(ctx, c.word!, INNER, 2, style);
  const top = 1210;
  popIn(s, 0.9, CENTRE, top, () => void paragraph(ctx, c.word!, CENTRE, top, INNER, 2, style, 1));
  const after = top + (name.lines.length - 1) * name.size;
  const [motto, evidence] = c.lines;
  rise(s, 1.3, () => void paragraph(ctx, motto, CENTRE, after + 96, INNER - 40, 2, { size: 50, color: tone.ink, align: 'center', weight: 600 }));
  rise(s, 1.6, () => {
    box(ctx, M, 1580, INNER, 150, 56, tone.card);
    const small = { size: 40, min: 30, weight: 500, color: tone.cardInk, align: 'center' as const };
    const laid = layout(ctx, evidence, INNER - 96, 2, small);
    paragraph(ctx, evidence, CENTRE, laid.lines.length > 1 ? 1645 : 1669, INNER - 96, 2, small);
  });
}

export function summary(s: Scene): void {
  const { ctx, tone, content: c, w } = s;
  rise(s, 0.05, () => line(ctx, c.kicker, CENTRE, 210, INNER, { size: 72, color: tone.ink, align: 'center' }));
  popIn(s, 0.2, CENTRE, 480, () =>
    drawPortrait(ctx, w.identity.creature, CENTRE, 480, 180, s.t, creatureLook(tone), displayName(w.metrics), s.avatar),
  );
  rise(s, 0.4, () => line(ctx, c.unit!, CENTRE, 770, INNER, { size: 58, min: 36, weight: 600, color: tone.ink, align: 'center' }));
  rise(s, 0.55, () => line(ctx, c.word!, CENTRE, 900, INNER, { size: 130, min: 70, color: tone.pop, align: 'center' }));
  const stats = c.stats.slice(0, 4);
  const half = (INNER - 24) / 2;
  stats.forEach((stat, i) => {
    // an odd one out takes the whole row
    const wide = stats.length % 2 === 1 && i === stats.length - 1;
    const x = M + (i % 2) * (half + 24);
    const y = 970 + Math.floor(i / 2) * 244;
    const width = wide ? INNER : half;
    rise(s, 0.7 + i * 0.12, () => {
      box(ctx, x, y, width, 220, 44, tone.card);
      line(ctx, count(countUp(s, stat.value, 0.7 + i * 0.12, 0.9)), x + 40, y + 128, width - 80, { size: 108, color: tone.cardPop });
      line(ctx, stat.label, x + 42, y + 184, width - 80, { size: 36, weight: 500, color: tone.cardInk });
    });
  });
  const top = 970 + Math.ceil(stats.length / 2) * 244;
  c.rows.forEach((row, i) => {
    const y = top + i * 116;
    rise(s, 1.2 + i * 0.12, () => {
      box(ctx, M, y, INNER, 96, 32, tone.card);
      line(ctx, row.label, M + 40, y + 61, 300, { size: 34, weight: 500, color: tone.cardInk });
      line(ctx, row.detail, M + INNER - 40, y + 63, INNER - 420, { size: 46, min: 30, color: tone.cardPop, align: 'right' });
    });
  });
}
