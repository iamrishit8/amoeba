// What each slide says: its words and the numbers behind its picture. One source for the canvas and for the text
// mirrored in the page (D52), so the two cannot disagree. A part with nothing to say is left out, never zero.
import { COPY, MONTHS, WEEKDAYS } from './data/copy';
import type { SlideId } from './data/slides';
import type { Wrapped } from './build';
import type { Metrics } from './metrics';

export interface Stat {
  value: number;
  label: string;
}
export interface Row {
  label: string;
  value: number;
  detail: string;
}

export interface SlideContent {
  id: SlideId;
  kicker: string;
  /** The one big thing: a number (counted up) or a word. */
  number?: number;
  suffix?: string;
  prefix?: string;
  word?: string;
  /** What the big thing is. */
  unit?: string;
  lines: string[];
  stats: Stat[];
  rows: Row[];
  footnote?: string;
}

export const count = (n: number) => n.toLocaleString('en-US');
export const plural = (n: number, forms: readonly string[]) => forms[n === 1 ? 0 : 1];
const counted = (n: number, forms: readonly string[]) => `${count(n)} ${plural(n, forms)}`;
const fill = (text: string, values: Record<string, string | number>) => text.replace(/\{(\w+)\}/g, (_, k: string) => String(values[k] ?? ''));
/** `2025-03-04` → `4 March`. */
export const dayName = (date: string) => `${Number(date.slice(8, 10))} ${MONTHS[Number(date.slice(5, 7)) - 1]}`;
const percent = (share: number) => Math.round(share * 100);
const partial = (m: Metrics) => (m.sampled || m.stopped ? COPY.partial : undefined);
export const totalOf = (m: Metrics) => m.contributions.value ?? m.commits.value ?? m.commitsRead;
export const displayName = (m: Metrics) => m.name?.trim() || m.login;
export const topDay = (days: number[]) => days.indexOf(Math.max(...days));

export function clockTitle(late: number, early: number, peak: number): string {
  if (late >= 0.25 && late >= early) return COPY.clock.night;
  if (early >= 0.2) return COPY.clock.early;
  return peak < 12 ? COPY.clock.morning : peak < 18 ? COPY.clock.afternoon : COPY.clock.evening;
}

type Body = Partial<Omit<SlideContent, 'id'>> & { kicker: string };

const MAKE: Record<SlideId, (w: Wrapped) => Body> = {
  opening: ({ metrics: m }) => ({
    kicker: m.soFar ? COPY.opening.soFar : COPY.opening.kicker,
    number: m.year,
    word: displayName(m),
    unit: `@${m.login}`,
  }),
  total: ({ metrics: m }) => {
    const t = COPY.total;
    const n = totalOf(m);
    const parts: [number | null, readonly string[]][] = [[m.commits.value, t.commits], [m.prsOpened.value, t.pulls], [m.issues.value, t.issues]];
    const whole = m.contributions.value !== null;
    return {
      kicker: t.kicker,
      number: n,
      unit: plural(n, whole ? t.contributions : t.commits) + (m.soFar ? ` ${COPY.soFar}` : ''),
      stats: whole ? parts.filter((p): p is [number, readonly string[]] => !!p[0]).map(([value, forms]) => ({ value, label: plural(value, forms) })) : [],
      footnote: partial(m) ?? (m.exact ? COPY.exact : m.token ? COPY.visible : COPY.publicOnly),
    };
  },
  heatmap: ({ metrics: m }) => {
    const days = m.activeDays.value;
    return { kicker: COPY.heatmap.kicker, number: days || undefined, unit: days ? plural(days, COPY.heatmap.unit) : undefined, footnote: partial(m) };
  },
  streak: ({ metrics: m }) => {
    const s = m.streak.value!;
    const gap = m.gap.value?.length ?? 0;
    return {
      kicker: COPY.streak.kicker,
      number: s.length,
      unit: plural(s.length, COPY.streak.unit),
      lines: [`${dayName(s.from)} – ${dayName(s.to)}`, ...(gap > 1 ? [fill(COPY.streak.gap, { n: counted(gap, COPY.streak.days) })] : [])],
      footnote: partial(m),
    };
  },
  busiest: ({ metrics: m }) => {
    const d = m.busiestDay.value!;
    const month = m.busiestMonth.value;
    return {
      kicker: COPY.busiest.kicker,
      word: dayName(d.date),
      number: d.count,
      unit: plural(d.count, COPY.busiest.unit),
      lines: month ? [fill(COPY.busiest.month, { month: MONTHS[month.month - 1] })] : [],
      footnote: partial(m),
    };
  },
  clock: ({ metrics: m }) => {
    const c = m.clock.value!;
    const late = percent(c.lateShare);
    const early = percent(c.earlyShare);
    return {
      kicker: COPY.clock.kicker,
      word: clockTitle(c.lateShare, c.earlyShare, c.peak),
      lines: [
        ...(late ? [fill(COPY.clock.late, { p: late })] : []),
        ...(early ? [fill(COPY.clock.dawn, { p: early })] : []),
        fill(COPY.clock.peak, { hour: `${String(c.peak).padStart(2, '0')}:00` }),
      ],
      footnote: partial(m) ?? (m.clock.note?.includes('time zone') ? COPY.clock.zone : undefined),
    };
  },
  week: ({ metrics: m }) => {
    const w = m.week.value!;
    const weekend = percent(w.weekendShare);
    const day = WEEKDAYS[topDay(w.days)];
    return {
      kicker: COPY.week.kicker,
      ...(weekend ? { number: weekend, suffix: '%', unit: COPY.week.weekend, lines: [fill(COPY.week.top, { day })] } : { word: day, unit: COPY.week.only }),
      footnote: partial(m),
    };
  },
  messages: ({ metrics: m }) => {
    const c = m.messages.value!;
    const t = COPY.messages;
    const night = c.latestNight;
    return {
      kicker: t.kicker,
      rows: c.words.map(([label, value]) => ({ label, value, detail: count(value) })),
      stats: [
        ...(c.fixes ? [{ value: c.fixes, label: plural(c.fixes, t.fixes) }] : []),
        ...(c.words.length ? [] : [{ value: c.count, label: plural(c.count, t.written) }]),
      ],
      lines: [...(c.shortest ? [t.shortest, `“${c.shortest}”`] : []), ...(night ? [fill(t.night, { time: night.time, date: dayName(night.date) }), `“${night.message}”`, night.repo] : [])],
      footnote: partial(m) ?? (m.privateMessages ? t.private : undefined),
    };
  },
  repos: ({ metrics: m }) => {
    const top = m.topRepos.value;
    return {
      kicker: top.length === 1 ? COPY.repos.one : fill(COPY.repos.many, { n: top.length }),
      rows: top.map((r) => ({ label: r.name, value: r.commits, detail: counted(r.commits, COPY.repos.commits) })),
      lines: [fill(COPY.repos.share, { p: percent(m.topRepoShare), name: top[0].name })],
      footnote: partial(m),
    };
  },
  languages: ({ metrics: m }) => {
    const all = m.languages.value;
    return {
      kicker: COPY.languages.kicker,
      word: all[0].name,
      rows: all.slice(0, 5).map((l) => ({ label: l.name, value: l.share, detail: percent(l.share) ? `${percent(l.share)}%` : '<1%' })),
      lines: all.length > 5 ? [fill(COPY.languages.more, { n: all.length - 5 })] : [],
      footnote: m.languagesBySize ? COPY.languages.sized : COPY.languages.note,
    };
  },
  pulls: ({ metrics: m }) => {
    const t = COPY.pulls;
    const all: [number | null, readonly string[]][] = [[m.prsOpened.value, t.opened], [m.prsMerged.value, t.merged], [m.issues.value, t.issues], [m.reviews.value, t.reviews]];
    return { kicker: t.kicker, stats: all.filter((p): p is [number, readonly string[]] => !!p[0]).map(([value, forms]) => ({ value, label: plural(value, forms) })) };
  },
  opensource: ({ metrics: m }) => {
    const o = m.openSource.value!;
    return {
      kicker: COPY.opensource.kicker,
      number: o.count,
      unit: plural(o.count, COPY.opensource.unit),
      rows: o.repos.map((name) => ({ label: name, value: 0, detail: '' })),
      stats: o.commits ? [{ value: o.commits, label: plural(o.commits, COPY.opensource.commits) }] : [],
      footnote: partial(m),
    };
  },
  newrepos: ({ metrics: m }) => {
    const n = m.newRepos.value!;
    const star = n.mostStarred;
    return {
      kicker: COPY.newrepos.kicker,
      number: n.count,
      unit: plural(n.count, COPY.newrepos.unit),
      lines: star ? [COPY.newrepos.star, star.name] : [],
      stats: star ? [{ value: star.stars, label: plural(star.stars, COPY.newrepos.stars) }] : [],
    };
  },
  compare: ({ metrics: m }) => {
    const p = m.previous.value!;
    const change = percent(Math.abs(p.change));
    const t = COPY.compare;
    const same = change === 0;
    return {
      kicker: fill(t.kicker, p),
      number: same ? undefined : change,
      prefix: same ? undefined : p.change > 0 ? '+' : '−',
      suffix: same ? undefined : '%',
      word: same ? '=' : undefined,
      unit: fill(same ? t.same : p.change > 0 ? t.up : t.down, p) + (m.soFar ? ` ${COPY.soFar}` : ''),
      rows: [{ label: String(p.year), value: p.total, detail: count(p.total) }, { label: String(m.year), value: p.now, detail: count(p.now) }],
      footnote: m.exact ? t.exact : m.token ? t.token : t.note,
    };
  },
  persona: ({ persona }) => ({ kicker: COPY.persona.kicker, word: persona.name, lines: [persona.line, persona.evidence.charAt(0).toUpperCase() + persona.evidence.slice(1)] }),
  summary: ({ metrics: m, persona }) => {
    const t = COPY.summary;
    const stats: Stat[] = [{ value: totalOf(m), label: m.contributions.value !== null ? t.contributions : t.commits }];
    if (m.activeDays.value) stats.push({ value: m.activeDays.value, label: t.days });
    if ((m.streak.value?.length ?? 0) > 1) stats.push({ value: m.streak.value!.length, label: t.streak });
    if (m.repoCount > 1) stats.push({ value: m.repoCount, label: t.repos });
    const language = m.languages.value[0]?.name;
    const repo = m.topRepos.value[0]?.name;
    return {
      kicker: fill(t.kicker, { year: m.year }),
      word: persona.name,
      unit: displayName(m),
      stats,
      rows: [...(language ? [{ label: t.language, value: 0, detail: language }] : []), ...(repo ? [{ label: t.repo, value: 0, detail: repo }] : [])],
    };
  },
};

export function slideContent(w: Wrapped, id: SlideId): SlideContent {
  return { id, lines: [], stats: [], rows: [], ...MAKE[id](w) };
}

/** The slide as sentences, in reading order: what the page mirrors for screen readers and the list view. */
export function slideText(w: Wrapped, id: SlideId): string[] {
  const c = slideContent(w, id);
  const big = c.number === undefined ? undefined : `${c.prefix ?? ''}${id === 'opening' ? c.number : count(c.number)}${c.suffix ?? ''}`;
  const headline = id === 'busiest' ? [c.word, `${big} ${c.unit}`] : [c.word, [big, c.unit].filter(Boolean).join(' ')];
  const rows = c.rows.map((r) => (r.detail ? `${r.label}: ${r.detail}` : r.label));
  return [c.kicker, ...headline, ...rows, ...c.stats.map((s) => `${count(s.value)} ${s.label}`), ...c.lines, c.footnote].filter((s): s is string => !!s);
}
