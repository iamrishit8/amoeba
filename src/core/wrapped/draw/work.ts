// Slides 9 to 11: the repositories, the languages and the pull requests.
import { count } from '../content';
import { CENTRE, giant, headline, INNER, M, caption } from './common';
import { box, clamp, countUp, easeOut, progress, rise, type Scene } from './scene';
import { line } from './text';

/** The countdown: the last place arrives first, the favourite last and largest. */
export function repos(s: Scene): void {
  const { ctx, tone, content: c } = s;
  headline(s);
  const rows = c.rows.slice(0, 5);
  const first = 340;
  const other = 188;
  const gap = 22;
  let y = 980 - (first + (rows.length - 1) * (other + gap)) / 2;
  const max = Math.max(...rows.map((r) => r.value));
  rows.forEach((row, i) => {
    const top = y;
    const height = i ? other : first;
    y += height + gap;
    const delay = 0.3 + (rows.length - 1 - i) * 0.32;
    rise(s, delay, () => {
      const leader = i === 0;
      const fill = leader ? tone.pop : tone.card;
      const ink = leader ? tone.bg : tone.cardInk;
      box(ctx, M, top, INNER, height, 48, fill);
      line(ctx, String(i + 1), M + 90, top + (leader ? 232 : 128), 150, { size: leader ? 200 : 100, color: leader ? tone.bg : tone.cardPop, align: 'center' });
      const x = M + 190;
      const width = INNER - 234;
      line(ctx, row.label, x, top + (leader ? 130 : 82), width, { size: leader ? 92 : 58, min: leader ? 50 : 40, color: ink });
      line(ctx, row.detail, x, top + (leader ? 210 : 134), width, { size: leader ? 46 : 36, weight: 500, color: ink });
      const bar = width * (row.value / max) * easeOut(progress(s, delay + 0.2, 0.8));
      ctx.save();
      ctx.globalAlpha *= 0.2;
      box(ctx, x, top + height - (leader ? 72 : 36), width, leader ? 24 : 14, 12, ink);
      ctx.restore();
      box(ctx, x, top + height - (leader ? 72 : 36), bar, leader ? 24 : 14, 12, leader ? tone.bg : tone.cardPop);
    }, 120);
  });
  caption(s, c.lines[0], Math.min(1610, y + 90), 0.4 + rows.length * 0.32, 46, tone.ink, 2);
}

/** A stack of genres, each as tall as its share. */
export function languages(s: Scene): void {
  const { ctx, tone, content: c } = s;
  headline(s);
  giant(s, c.word!, CENTRE, 560, INNER, 190, tone.ink);
  const rows = c.rows;
  const gap = 18;
  const space = (c.lines.length ? 900 : 960) - gap * (rows.length - 1);
  const least = 108;
  const weights = rows.map((r) => Math.sqrt(r.value));
  const sum = weights.reduce((a, b) => a + b, 0);
  const spare = space - least * rows.length;
  const heights = weights.map((v) => Math.min(360, least + (spare * v) / sum));
  // a short stack (one or two languages) moves down to the middle
  let y = 660 + Math.max(0, space - heights.reduce((a, b) => a + b, 0)) / 2;
  rows.forEach((row, i) => {
    const height = heights[i];
    const top = y;
    y += height + gap;
    const delay = 0.5 + i * 0.15;
    const p = easeOut(progress(s, delay, 0.6));
    if (p <= 0) return;
    ctx.save();
    ctx.globalAlpha *= 1 - i * 0.04;
    // bands slide in from alternate sides
    ctx.translate((i % 2 ? 1 : -1) * (1 - p) * 1100 + Math.sin(s.t * 1.4 + i * 1.3) * 7, 0);
    box(ctx, M, top, INNER, height, 40, tone.card);
    const middle = top + height / 2 + 20;
    line(ctx, row.label, M + 44, middle, 640, { size: i ? 54 : 72, min: 38, color: i % 2 ? tone.cardInk : tone.cardPop });
    line(ctx, row.detail, M + INNER - 44, middle, 180, { size: i ? 54 : 72, color: tone.cardInk, align: 'right' });
    ctx.restore();
  });
  if (c.lines[0]) caption(s, c.lines[0], 1628, 1.3, 40, tone.ink, 1, 500);
}

export function pulls(s: Scene): void {
  const { ctx, tone, content: c, w } = s;
  headline(s);
  const stats = c.stats;
  const height = stats.length > 3 ? 280 : 340;
  const gap = 30;
  let y = 970 - (stats.length * height + (stats.length - 1) * gap) / 2;
  const opened = w.metrics.prsOpened.value ?? 0;
  const merged = w.metrics.prsMerged.value ?? 0;
  stats.forEach((stat, i) => {
    const top = y;
    y += height + gap;
    const delay = 0.3 + i * 0.3;
    // the merged card carries a ring: how many of the opened ones made it in
    const ring = merged > 0 && opened >= merged && stat.value === merged && i === (opened ? 1 : 0);
    rise(s, delay, () => {
      box(ctx, M, top, INNER, height, 52, tone.card);
      line(ctx, count(countUp(s, stat.value, delay, 1)), M + 56, top + height * 0.58, ring ? 520 : INNER - 112, { size: 210, color: tone.cardPop });
      line(ctx, stat.label, M + 60, top + height * 0.82, ring ? 540 : INNER - 120, { size: 52, min: 36, weight: 600, color: tone.cardInk });
      if (!ring) return;
      const x = M + INNER - 180;
      const cy = top + height / 2;
      const share = clamp(merged / opened);
      ctx.lineCap = 'round';
      ctx.lineWidth = 34;
      for (const [to, color, alpha] of [[1, tone.cardInk, 0.15], [share * easeOut(progress(s, delay + 0.2, 1)), tone.cardPop, 1]] as const) {
        ctx.save();
        ctx.globalAlpha *= alpha;
        ctx.strokeStyle = color;
        ctx.beginPath();
        ctx.arc(x, cy, 108, -Math.PI / 2, -Math.PI / 2 + to * Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      line(ctx, `${Math.round(share * 100)}%`, x, cy + 20, 150, { size: 60, color: tone.cardInk, align: 'center' });
    }, 110);
  });
}
