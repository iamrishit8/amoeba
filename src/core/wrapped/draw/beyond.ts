// Slides 12 to 14: other people's repositories, new ones, and last year.
import { count } from '../content';
import { stream } from '../identity';
import { caption, CENTRE, giant, headline, INNER, M } from './common';
import { burst } from './numbers';
import { box, countUp, disc, easeOut, popIn, progress, rise, type Scene } from './scene';
import { layout, line, paragraph } from './text';

const TAU = Math.PI * 2;

export function opensource(s: Scene): void {
  const { ctx, tone, content: c } = s;
  headline(s);
  const rows = c.rows.slice(0, 5);
  // fewer names, more room for the number
  const lift = (5 - rows.length) * 55;
  giant(s, count(countUp(s, c.number!, 0.2, 1)), CENTRE, 660 + lift, INNER, 330);
  caption(s, c.unit!, 760 + lift, 0.45, 56, tone.ink, 2, 700);
  rows.forEach((row, i) => {
    const top = 880 + lift + i * 134;
    rise(s, 0.7 + i * 0.14, () => {
      box(ctx, M, top, INNER, 112, 56, tone.card);
      disc(ctx, M + 62, top + 56, 18 + Math.sin(s.t * 2.2 + i) * 3, tone.cardPop);
      line(ctx, row.label, M + 108, top + 74, INNER - 150, { size: 50, min: 34, color: tone.cardInk });
    });
  });
  const stat = c.stats[0];
  if (stat) caption(s, `${count(stat.value)} ${stat.label}`, Math.min(1630, 990 + lift + rows.length * 134), 1.4, 56, tone.pop, 1, 700);
}

function star(s: Scene, x: number, y: number, r: number, color: string): void {
  const { ctx } = s;
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU - Math.PI / 2 + Math.sin(s.t * 0.9) * 0.18;
    const radius = i % 2 ? r * 0.46 : r;
    ctx.lineTo(x + Math.cos(a) * radius, y + Math.sin(a) * radius);
  }
  ctx.closePath();
  ctx.fill();
}

export function newrepos(s: Scene): void {
  const { ctx, tone, content: c, w } = s;
  headline(s);
  const [label, name] = c.lines;
  const lift = name ? 0 : 160;
  giant(s, count(countUp(s, c.number!, 0.2, 1)), CENTRE, 670 + lift, INNER, 340, tone.ink);
  caption(s, c.unit!, 770 + lift, 0.45, 60, tone.ink, 1, 700);
  // a little garden: one sprout for each new repository
  const sprouts = Math.min(c.number!, 24);
  const perRow = Math.min(sprouts, 8);
  const rows = Math.ceil(sprouts / perRow);
  const random = stream(w.identity.seed, 'garden');
  // a few sprouts grow large enough to fill the bed
  const size = Math.max(1, Math.min(3, 8 / sprouts));
  const step = 112 * Math.min(2.4, size);
  for (let i = 0; i < sprouts; i++) {
    const inRow = Math.min(perRow, sprouts - Math.floor(i / perRow) * perRow);
    const x = CENTRE + ((i % perRow) - (inRow - 1) / 2) * step + (random() - 0.5) * 30;
    const ground = (rows > 2 ? 920 : 990) + lift + Math.floor(i / perRow) * 112;
    const height = (45 + random() * 25) * size;
    const base = ground + 40 * size;
    const grow = easeOut(progress(s, 0.6 + i * 0.05, 0.6));
    if (grow <= 0) continue;
    const sway = Math.sin(s.t * 1.6 + i) * 9;
    ctx.strokeStyle = tone.ink;
    ctx.lineWidth = 10 * Math.sqrt(size);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, base);
    ctx.quadraticCurveTo(x, base - height * 0.5, x + sway, base - height * grow);
    ctx.stroke();
    // two leaves half way up
    ctx.fillStyle = tone.ink;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(x + side * 24 * size * grow, base - height * grow * (0.42 + side * 0.06), 26 * size * grow, 11 * size * grow, side * -0.5, 0, TAU);
      ctx.fill();
    }
    disc(ctx, x + sway, base - height * grow, 25 * size * grow, tone.ink);
    disc(ctx, x + sway, base - height * grow, 9 * size * grow, tone.pop2);
  }
  const stat = c.stats[0];
  if (!name) return;
  rise(s, 1.3, () => {
    box(ctx, M, 1250, INNER, 390, 52, tone.card);
    line(ctx, label, M + 52, 1330, 600, { size: 40, weight: 500, color: tone.cardInk });
    paragraph(ctx, name, M + 52, 1430, INNER - 104, 2, { size: 80, min: 46, color: tone.cardPop }, 1.08);
    if (stat) line(ctx, `${count(stat.value)} ${stat.label}`, M + 52, 1600, INNER - 104, { size: 44, color: tone.cardInk });
  });
  popIn(s, 1.6, M + INNER - 90, 1310, () => star(s, M + INNER - 90, 1315, 58, tone.cardPop));
}

export function compare(s: Scene): void {
  const { ctx, tone, content: c } = s;
  burst(s, CENTRE, 560, 640, tone.pop2);
  headline(s);
  const big = c.number === undefined ? c.word! : `${c.prefix}${count(countUp(s, c.number, 0.2, 1.3))}${c.suffix}`;
  giant(s, big, CENTRE, 650, INNER, 350);
  const style = { size: 60, min: 44, weight: 700, color: tone.ink, align: 'center' as const };
  const lines = layout(ctx, c.unit!, INNER, 2, style).lines.length;
  caption(s, c.unit!, 760, 0.5, 60, tone.ink, 2, 700);
  const max = Math.max(...c.rows.map((r) => r.value));
  const base = 1520;
  const tallest = 570 - (lines - 1) * 70;
  c.rows.forEach((row, i) => {
    const x = CENTRE - 340 + i * 380;
    const grow = easeOut(progress(s, 0.7 + i * 0.35, 0.9));
    const height = Math.max(36, (row.value / max) * tallest) * grow;
    const color = i ? tone.pop : tone.soft;
    ctx.save();
    ctx.globalAlpha *= i ? 1 : 0.55;
    box(ctx, x, base - height, 300, height, 44, color);
    ctx.restore();
    if (grow > 0) line(ctx, count(Math.round(row.value * grow)), x + 150, base - height - 28, 340, { size: 68, color: i ? tone.pop : tone.ink, align: 'center' });
    line(ctx, row.label, x + 150, base + 76, 300, { size: 54, color: tone.ink, align: 'center', weight: i ? 700 : 500 });
  });
}
