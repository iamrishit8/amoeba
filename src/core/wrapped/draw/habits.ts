// Slides 6 to 8: the clock, the week and the commit messages.
import { count } from '../content';
import { WEEKDAYS } from '../data/copy';
import { isLate } from '../metrics';
import { caption, CENTRE, giant, headline, INNER, M } from './common';
import { box, countUp, disc, easeOut, popIn, progress, rise, type Scene } from './scene';
import { layout, line, paragraph, setFont } from './text';

const TAU = Math.PI * 2;

/** Twenty-four hours round a dial, each as long as the commits made in it. */
export function clock(s: Scene): void {
  const { ctx, tone, content: c, w } = s;
  const data = w.metrics.clock.value!;
  headline(s);
  const x = CENTRE;
  const y = 830;
  const inner = 150;
  const outer = 390;
  const max = Math.max(...data.hours);
  const angle = (hour: number) => (hour / 24) * TAU - Math.PI / 2;
  data.hours.forEach((n, hour) => {
    const grow = easeOut(progress(s, 0.25 + hour * 0.035, 0.6));
    const wedge = (r: number, color: string, alpha: number) => {
      ctx.save();
      ctx.globalAlpha *= alpha;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, r, angle(hour) + 0.02, angle(hour + 1) - 0.02);
      ctx.arc(x, y, inner, angle(hour + 1) - 0.035, angle(hour) + 0.035, true);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };
    wedge(outer, tone.ink, 0.07 * progress(s, 0.1, 0.5));
    // square root, so an hour with a few commits still shows beside the busiest one
    if (n) wedge(inner + (outer - inner) * Math.sqrt(n / max) * grow, hour === data.peak ? tone.ink : isLate(hour) ? tone.pop2 : tone.pop, 1);
  });
  for (const hour of [0, 6, 12, 18]) {
    const a = angle(hour);
    line(ctx, String(hour).padStart(2, '0'), x + Math.cos(a) * 442, y + Math.sin(a) * 442 + 12, 80, { size: 34, weight: 500, family: 'mono', color: tone.soft, align: 'center' });
  }
  popIn(s, 0.4, x, y, () => {
    disc(ctx, x, y, inner - 22, tone.card);
    if (isLate(data.peak) || data.lateShare >= 0.25) {
      disc(ctx, x, y, 66, tone.cardPop);
      disc(ctx, x + 30, y - 24, 56, tone.card);
    } else {
      disc(ctx, x, y, 44, tone.cardPop);
      ctx.strokeStyle = tone.cardPop;
      ctx.lineWidth = 12;
      ctx.lineCap = 'round';
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU + s.t * 0.3;
        ctx.beginPath();
        ctx.moveTo(x + Math.cos(a) * 66, y + Math.sin(a) * 66);
        ctx.lineTo(x + Math.cos(a) * 88, y + Math.sin(a) * 88);
        ctx.stroke();
      }
    }
  });
  giant(s, c.word!, CENTRE, 1420, INNER, 150, tone.ink, 0.9);
  c.lines.forEach((text, i) => caption(s, text, 1500 + i * 64, 1.1 + i * 0.12, 42, i ? tone.soft : tone.pop, 1, i ? 500 : 700));
}

export function week(s: Scene): void {
  const { ctx, tone, content: c, w } = s;
  const { days } = w.metrics.week.value!;
  headline(s);
  if (c.number !== undefined) giant(s, `${countUp(s, c.number, 0.2, 1.1)}%`, CENTRE, 690, INNER, 370, tone.ink);
  else giant(s, c.word!, CENTRE, 690, INNER, 240, tone.ink);
  caption(s, c.unit!, 790, 0.45, 56, tone.ink, 1, 700);
  const max = Math.max(...days);
  const base = 1440;
  [1, 2, 3, 4, 5, 6, 0].forEach((day, i) => {
    const x = M + i * 135;
    const grow = easeOut(progress(s, 0.6 + i * 0.08, 0.7));
    const height = Math.max(28, (days[day] / max) * 500) * grow;
    const weekend = day === 0 || day === 6;
    ctx.save();
    ctx.globalAlpha *= weekend ? 1 : 0.32;
    box(ctx, x, base - height, 102, height, 40, tone.ink);
    ctx.restore();
    if (days[day]) line(ctx, count(Math.round(days[day] * grow)), x + 51, base - height - 22, 110, { size: 38, color: tone.ink, align: 'center' });
    line(ctx, WEEKDAYS[day].slice(0, 3), x + 51, base + 62, 110, { size: 38, color: tone.ink, align: 'center', weight: weekend ? 700 : 500 });
  });
  if (c.lines[0]) caption(s, c.lines[0], 1615, 1.2, 66, tone.ink, 1, 700);
}

export function messages(s: Scene): void {
  const { ctx, tone, content: c } = s;
  headline(s);
  // the most used words, stacked, the most used the largest
  const sizes = [190, 138, 108, 86, 72];
  const colours = [tone.pop, tone.ink, tone.pop2, tone.ink, tone.pop];
  const stat = c.stats[0];
  const words = c.rows.slice(0, 5);
  // the stack sits in the middle of the space between the headline and the panels
  const tall = words.reduce((sum, _, i) => sum + sizes[i] * 1.04, 0);
  let y = 290 + Math.max(0, (660 - tall) / 2);
  words.forEach((word, i) => {
    y += sizes[i] * 1.04;
    const at = y;
    rise(s, 0.2 + i * 0.16, () => {
      const room = INNER - 170;
      const size = line(ctx, word.label, M, at, room, { size: sizes[i], min: Math.round(sizes[i] * 0.55), color: colours[i] });
      // the count follows its word
      setFont(ctx, size);
      const end = M + Math.min(room, ctx.measureText(word.label).width);
      line(ctx, `×${word.detail}`, end + 28, at, 140, { size: 40, weight: 500, family: 'mono', color: tone.soft });
    });
  });
  if (stat && c.rows.length) caption(s, `${count(stat.value)} ${stat.label}`, 1040, 1.1, 58, tone.ink, 1, 700);
  if (stat && !c.rows.length) {
    giant(s, count(countUp(s, stat.value)), CENTRE, 760, INNER, 380);
    caption(s, stat.label, 870, 0.5, 64);
  }
  const [shortLabel, shortest, nightLabel, night, repo] = c.lines;
  const panel = (top: number, height: number, delay: number, draw: () => void) =>
    rise(s, delay, () => {
      box(ctx, M, top, INNER, height, 44, tone.card);
      draw();
    });
  // nothing to quote: every message is private
  if (!shortest) return;
  panel(1095, 200, 1.3, () => {
    line(ctx, shortLabel, M + 48, 1162, INNER - 96, { size: 36, weight: 500, color: tone.cardInk });
    line(ctx, shortest, M + 48, 1248, INNER - 96, { size: 64, min: 42, color: tone.cardPop });
  });
  if (!night) return;
  const style = { size: 56, min: 42, color: tone.cardPop };
  const lines = layout(ctx, night, INNER - 96, 2, style).lines.length;
  panel(1325, 260 + (lines - 1) * 64, 1.55, () => {
    line(ctx, nightLabel, M + 48, 1394, INNER - 190, { size: 36, weight: 500, color: tone.cardInk });
    const end = paragraph(ctx, night, M + 48, 1478, INNER - 96, 2, style, 1.12);
    line(ctx, repo, M + 48, end + 70, INNER - 96, { size: 32, weight: 500, family: 'mono', color: tone.cardInk });
  });
  // a little moon on the card
  popIn(s, 1.7, M + INNER - 70, 1383, () => {
    disc(ctx, M + INNER - 70, 1383, 30, tone.cardPop);
    disc(ctx, M + INNER - 56, 1372, 26, tone.card);
  });
}
