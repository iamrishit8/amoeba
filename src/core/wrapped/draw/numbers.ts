// Slides 2 to 5: the total, the calendar, the streak and the biggest day.
import { count, plural, totalOf } from '../content';
import { COPY, MONTHS } from '../data/copy';
import { caption, CENTRE, giant, headline, INNER, M } from './common';
import { box, clamp, countUp, disc, popIn, progress, rise, type Scene } from './scene';
import { line, paragraph } from './text';

const DAY_MS = 86_400_000;

/** Wedges turning slowly behind a number. */
export function burst(s: Scene, x: number, y: number, radius: number, color = s.tone.ink): void {
  const { ctx } = s;
  ctx.save();
  ctx.globalAlpha *= 0.07 * progress(s, 0.1, 1);
  ctx.fillStyle = color;
  ctx.translate(x, y);
  ctx.rotate(s.t * 0.12);
  for (let i = 0; i < 14; i++) {
    ctx.rotate((Math.PI * 2) / 14);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, radius, 0, Math.PI / 14);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

export function total(s: Scene): void {
  const { ctx, tone, content: c, w } = s;
  burst(s, CENTRE, 640, 760, tone.pop);
  headline(s);
  // without the split there are no cards, so the number takes the middle
  const y = c.stats.length ? 760 : 1010;
  giant(s, count(countUp(s, totalOf(w.metrics), 0.2, 1.5)), CENTRE, y, INNER, 430);
  caption(s, c.unit!, y + 110, 0.5, 72, tone.ink, 2, 700);
  c.stats.forEach((stat, i) => {
    const top = 1020 + i * 210;
    rise(s, 0.9 + i * 0.18, () => {
      box(ctx, M, top, INNER, 182, 44, tone.card);
      line(ctx, count(countUp(s, stat.value, 0.9 + i * 0.18, 1)), M + 52, top + 126, 440, { size: 104, color: tone.cardPop });
      line(ctx, stat.label, M + INNER - 52, top + 116, 330, { size: 46, min: 32, weight: 600, color: tone.cardInk, align: 'right' });
    });
  });
}

/** A calendar of the year: twelve small months, the days lighting up in order. */
export function heatmap(s: Scene): void {
  const { ctx, tone, content: c, w } = s;
  headline(s);
  const { start, counts } = w.metrics.calendar.value;
  const jan1 = Date.parse(`${start}T00:00:00Z`);
  const year = w.metrics.year;
  const max = Math.max(1, ...counts);
  const best = counts.indexOf(Math.max(...counts));
  const cell = 36;
  const step = 40;
  let day = 0;
  for (let month = 0; month < 12; month++) {
    const x = M + (month % 3) * 316;
    const y = 370 + Math.floor(month / 3) * 298;
    const first = (new Date(Date.UTC(year, month, 1)).getUTCDay() + 6) % 7; // Monday first
    const length = Math.round((Date.UTC(year, month + 1, 1) - Date.UTC(year, month, 1)) / DAY_MS);
    rise(s, 0.1 + month * 0.04, () => line(ctx, MONTHS[month], x, y, 276, { size: 34, color: tone.ink }), 24);
    for (let d = 0; d < length; d++, day++) {
      const index = Math.round((jan1 - Date.UTC(year, 0, 1)) / DAY_MS) + day;
      const p = progress(s, 0.15 + (day / 366) * 1.5, 0.3);
      if (p <= 0) continue;
      const slot = first + d;
      const cx = x + (slot % 7) * step;
      const cy = y + 20 + Math.floor(slot / 7) * step;
      const n = counts[index];
      ctx.save();
      // a day still to come is fainter than a quiet one
      ctx.globalAlpha *= n === undefined ? 0.35 * p : p;
      ctx.save();
      ctx.globalAlpha *= 0.13;
      box(ctx, cx, cy, cell, cell, 9, tone.ink);
      ctx.restore();
      if (n) {
        ctx.globalAlpha *= 0.4 + 0.6 * clamp(Math.sqrt(n / max));
        const grow = (1 - p) * 10;
        box(ctx, cx - grow, cy - grow, cell + 2 * grow, cell + 2 * grow, 9, index === best ? tone.ink : tone.pop);
      }
      ctx.restore();
    }
  }
  if (c.number !== undefined) {
    rise(s, 1.2, () => {
      const text = `${count(countUp(s, c.number!, 1.2, 0.9))} ${c.unit}`;
      line(ctx, text, CENTRE, 1634, INNER, { size: 76, color: tone.pop, align: 'center' });
    });
  }
}

export function streak(s: Scene): void {
  const { ctx, tone, content: c } = s;
  burst(s, CENTRE, 640, 700);
  headline(s);
  giant(s, count(countUp(s, c.number!, 0.2, 1.1)), CENTRE, 800, INNER, 540, tone.ink);
  caption(s, c.unit!, 920, 0.45, 76, tone.ink, 1, 700);
  // a chain, one link per day, winding down the screen
  const links = Math.min(c.number!, 50);
  const perRow = links <= 8 ? links : 10;
  const rows = Math.ceil(links / perRow);
  const gap = 92;
  const top = 1220 - ((rows - 1) * gap) / 2;
  const at = (i: number): [number, number] => {
    const row = Math.floor(i / perRow);
    const col = row % 2 ? perRow - 1 - (i % perRow) : i % perRow;
    return [CENTRE + (col - (perRow - 1) / 2) * gap, top + row * gap + Math.sin(s.t * 2 + i * 0.6) * 6];
  };
  const shown = progress(s, 0.5, 1.4) * links;
  ctx.strokeStyle = tone.ink;
  ctx.lineWidth = 18;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i < Math.ceil(shown); i++) ctx.lineTo(...at(i));
  ctx.stroke();
  for (let i = 0; i < Math.ceil(shown); i++) {
    const [x, y] = at(i);
    const size = clamp(shown - i);
    disc(ctx, x, y, 34 * size, tone.ink);
    disc(ctx, x, y, 14 * size, i === links - 1 ? tone.pop2 : tone.bg);
  }
  c.lines.forEach((text, i) => caption(s, text, 1530 + i * 80, 1 + i * 0.15, i ? 46 : 56, tone.ink, 1, i ? 500 : 700));
}

export function busiest(s: Scene): void {
  const { ctx, tone, content: c, w } = s;
  headline(s);
  const [day, ...month] = c.word!.split(' ');
  giant(s, day, CENTRE, 790, INNER, 540, tone.ink);
  giant(s, month.join(' '), CENTRE, 950, INNER, 170, tone.ink, 0.4);
  popIn(s, 0.65, CENTRE, 1055, () => {
    box(ctx, M + 40, 1005, INNER - 80, 116, 58, tone.card);
    line(ctx, `${count(countUp(s, c.number!, 0.65, 0.8))} ${plural(c.number!, COPY.busiest.unit)}`, CENTRE, 1081, INNER - 160, { size: 52, color: tone.cardPop, align: 'center' });
  });
  const months = w.metrics.months.value;
  const top = w.metrics.busiestMonth.value;
  if (!top) return;
  const max = Math.max(...months);
  for (let i = 0; i < 12; i++) {
    const x = M + i * 77;
    const height = Math.max(10, (months[i] / max) * 290) * progress(s, 0.8 + i * 0.05, 0.5);
    const chosen = i === top.month - 1;
    ctx.save();
    ctx.globalAlpha *= chosen ? 1 : 0.35;
    box(ctx, x, 1500 - height, 64, height, 18, tone.ink);
    ctx.restore();
    line(ctx, MONTHS[i].slice(0, 1), x + 32, 1548, 64, { size: 30, color: tone.ink, align: 'center', weight: chosen ? 700 : 500 });
  }
  rise(s, 1.3, () => void paragraph(ctx, c.lines[0], CENTRE, 1632, INNER, 1, { size: 48, color: tone.ink, align: 'center' }));
}
