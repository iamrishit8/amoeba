// Every number of the story, each with its confidence and where it came from. Pure: the same data and the same
// `now` always give the same result. Days and hours are the author's own (the UTC offset GitHub kept).
import type { Confidence } from '../types';
import { commitCalendar } from '../viz/calendar';
import { AUTOMATED, STOPWORDS } from './data/words';
import type { Commit, Repo, WrappedData } from './types';

/** Stored stories of an older shape are not reopened. */
export const METRICS_VERSION = 1;

export type Source = 'profile' | 'commit search' | 'issue search' | 'repository list' | 'commit and issue search' | 'contribution calendar';

/** `value` null = not fetched or too little to say: left out, never shown as zero. */
export interface Fact<T> {
  value: T;
  conf: Confidence;
  source: Source;
  note?: string;
}

export interface Span {
  length: number;
  from: string;
  to: string;
}
export interface RepoShare {
  name: string;
  fullName: string;
  commits: number;
  language: string | null;
  stars: number;
  own: boolean;
  private?: boolean;
}

export interface Metrics {
  version: typeof METRICS_VERSION;
  login: string;
  name: string | null;
  avatarUrl: string;
  year: number;
  /** The year is not over yet. */
  soFar: boolean;
  /** No commit, pull request or issue at all, and nothing left unfetched that could change that. */
  quiet: boolean;
  sampled: boolean;
  /** A token was used, so private work it can see is in here. */
  token?: boolean;
  /** The calendar and totals are GitHub’s own (token mode), not rebuilt. */
  exact?: boolean;
  /** Languages are weighed by the size of each repository’s code. */
  languagesBySize?: boolean;
  /** The names of private repositories have been taken out (privacy.ts): a saved story never has them. */
  redacted?: boolean;
  /** Commit messages from private repositories were left out of the words and quotes. */
  privateMessages?: boolean;
  /** Why fetching ended early. */
  stopped: string | null;
  notices: string[];

  commits: Fact<number | null>;
  /** Commits read one by one (all of them, unless sampled or stopped). */
  commitsRead: number;
  contributions: Fact<number | null>;
  /** Contributions per day, 1 January to the end of the year (or to today). */
  calendar: Fact<{ start: string; counts: number[] }>;
  /** 52 weekly totals; the last week takes the year's last day or two. */
  weeks: number[];
  /** Commits per month. */
  months: Fact<number[]>;
  activeDays: Fact<number | null>;
  commitDays: number;
  streak: Fact<Span | null>;
  /** Longest run of days without activity, between the first and the last active day. */
  gap: Fact<Span | null>;
  busiestDay: Fact<{ date: string; count: number } | null>;
  /** 1 to 12. */
  busiestMonth: Fact<{ month: number; commits: number } | null>;
  clock: Fact<{ hours: number[]; total: number; peak: number; lateShare: number; earlyShare: number } | null>;
  /** 0 = Sunday. */
  week: Fact<{ days: number[]; total: number; weekendShare: number } | null>;
  messages: Fact<{
    count: number;
    words: [string, number][];
    shortest: string;
    fixes: number;
    latestNight: { time: string; date: string; message: string; repo: string } | null;
  } | null>;
  topRepos: Fact<RepoShare[]>;
  repoCount: number;
  topRepoShare: number;
  languages: Fact<{ name: string; commits: number; share: number }[]>;
  prsOpened: Fact<number | null>;
  prsMerged: Fact<number | null>;
  issues: Fact<number | null>;
  /** Token mode only. */
  reviews: Fact<number | null>;
  openSource: Fact<{ count: number; commits: number; repos: string[]; private?: string[] } | null>;
  newRepos: Fact<{ count: number; mostStarred: { name: string; stars: number; private?: boolean } | null } | null>;
  previous: Fact<{ year: number; total: number; now: number; change: number } | null>;
}

const DAY_MS = 86_400_000;
const isoDay = (t: number) => new Date(t).toISOString().slice(0, 10);
const dayTime = (d: string) => Date.parse(`${d}T00:00:00Z`);
/** Night is 22:00 to 04:59, early morning 05:00 to 08:59. */
export const isLate = (hour: number) => hour >= 22 || hour < 5;
const isEarly = (hour: number) => hour >= 5 && hour < 9;
export const isAutomated = (message: string) => AUTOMATED.some((p) => p.test(message));
const localDay = (c: Commit) => c.at.slice(0, 10);
const hourOf = (c: Commit) => Number(c.at.slice(11, 13));
/** `Z` = GitHub did not keep the author's offset. */
const hasOffset = (c: Commit) => !c.at.endsWith('Z');

function tally(keys: string[]): [string, number][] {
  const m = new Map<string, number>();
  for (const k of keys) m.set(k, (m.get(k) ?? 0) + 1);
  return [...m].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
}

/** The longest run of consecutive days for which `wanted` holds, the first one winning a tie. */
function longestRun(start: number, counts: number[], wanted: (n: number) => boolean, from = 0, to = counts.length - 1): Span | null {
  let best: Span | null = null;
  let run = 0;
  for (let i = from; i <= to; i++) {
    run = wanted(counts[i]) ? run + 1 : 0;
    if (run > (best?.length ?? 0)) best = { length: run, from: isoDay(start + (i - run + 1) * DAY_MS), to: isoDay(start + i * DAY_MS) };
  }
  return best;
}

function shortName(full: string, login: string): string {
  return full.toLowerCase().startsWith(`${login.toLowerCase()}/`) ? full.slice(login.length + 1) : full;
}

/** Commits, pull requests and issues of a year as GitHub's search counts them. */
function rawTotal(c: WrappedData['counts']): number | null {
  return c.commitHits === null || c.prsOpened === null || c.issues === null ? null : c.commitHits + c.prsOpened + c.issues;
}

export function computeMetrics(d: WrappedData, now: number = Date.now()): Metrics {
  const year = d.year;
  const soFar = year >= new Date(now).getUTCFullYear();
  const copies = d.notices.some((n) => n.includes('copies'));
  const partial = d.sampled || d.stopped !== null;
  const basis = d.sampled ? 'from a sample of the year' : d.stopped ? 'from the commits fetched so far' : undefined;
  const detail: Confidence = partial ? 'heuristic' : 'resolved';

  const fact = <T,>(value: T, conf: Confidence, source: Source, note?: string): Fact<T> => ({ value, conf: value === null ? 'unresolved' : conf, source, note });

  const { commitHits, prsOpened, prsMerged, issues } = d.counts;
  const commitCount = partial ? commitHits : d.commits.length;
  const reach = d.token ? 'repositories the token can see' : 'public repositories';
  const commits = fact(commitCount, partial && copies ? 'heuristic' : 'resolved', 'commit search', partial && copies ? 'GitHub’s count, which includes copies' : `${reach}, default branches`);
  const exact = d.calendar ?? null;
  const totalCount = exact ? exact.total : commitCount === null || prsOpened === null || issues === null ? null : commitCount + prsOpened + issues;
  const calendarNote = 'GitHub’s own contribution calendar';
  const contributions = exact
    ? fact<number | null>(totalCount, 'resolved', 'contribution calendar', calendarNote)
    : fact(totalCount, 'heuristic', 'commit and issue search', d.token ? 'rebuilt, so it can differ from the profile page' : 'public activity only, so it is lower than or unlike the profile page');

  // ---- the calendar: rebuilt from commit dates and the days pull requests and issues were opened ----
  const inYear = (day: string) => day.startsWith(`${year}-`);
  // with GitHub's calendar, each day is repeated as often as it counted
  const activity = exact
    ? exact.days.flatMap((x) => (inYear(x.date) ? new Array<string>(x.count).fill(x.date) : []))
    : [...d.commits.map(localDay), ...d.opened].filter(inYear);
  const jan1 = Date.UTC(year, 0, 1);
  const lastActive = activity.reduce((m, day) => Math.max(m, dayTime(day)), jan1);
  const end = soFar ? Math.min(Date.UTC(year, 11, 31), Math.max(dayTime(isoDay(now)), lastActive)) : Date.UTC(year, 11, 31);
  const counts = new Array<number>(Math.max(0, Math.round((end - jan1) / DAY_MS) + 1)).fill(0);
  // noon keeps every date on its own day; 54 columns hold any year
  const cal = commitCalendar(activity.map((day) => dayTime(day) + DAY_MS / 2), { maxWeeks: 54 });
  for (const day of cal.days) if (day.count > 0) counts[Math.round((dayTime(day.date) - jan1) / DAY_MS)] = day.count;
  // where the days come from, and how sure that is
  const days: [Confidence, Source, string | undefined] = exact ? ['resolved', 'contribution calendar', calendarNote] : ['heuristic', 'commit and issue search', basis];
  const calendar = fact({ start: isoDay(jan1), counts }, days[0], days[1], exact ? calendarNote : (basis ?? 'rebuilt from commits, pull requests and issues'));
  const weeks = new Array<number>(52).fill(0);
  counts.forEach((n, i) => (weeks[Math.min(51, Math.floor(i / 7))] += n));

  const known = d.commits.length > 0 || (!partial && commitHits !== null);
  const counted = exact !== null || known;
  const activeDays = fact(counted ? cal.activeDays : null, ...days);
  const commitDays = new Set(d.commits.map(localDay).filter(inYear)).size;
  const streak = fact(longestRun(jan1, counts, (n) => n > 0), ...days);
  const first = counts.findIndex((n) => n > 0);
  let last = counts.length - 1;
  while (last > first && counts[last] === 0) last--;
  const gap = fact(first < 0 ? null : longestRun(jan1, counts, (n) => n === 0, first, last), ...days);
  const busiestIndex = cal.max > 0 ? counts.indexOf(cal.max) : -1;
  const busiestDay = fact(busiestIndex < 0 ? null : { date: isoDay(jan1 + busiestIndex * DAY_MS), count: cal.max }, ...days);

  const exactMonths = d.sampled && d.monthlyHits !== null;
  const months = exactMonths ? [...d.monthlyHits!] : new Array<number>(12).fill(0);
  if (!exactMonths) for (const c of d.commits) if (inYear(localDay(c))) months[Number(c.at.slice(5, 7)) - 1]++;
  const monthMax = Math.max(...months);
  const monthFact = exactMonths ? ([copies ? 'heuristic' : 'resolved', copies ? 'GitHub’s count, which includes copies' : undefined] as const) : ([detail, basis] as const);
  const busiestMonth = fact(monthMax > 0 ? { month: months.indexOf(monthMax) + 1, commits: monthMax } : null, monthFact[0], 'commit search', monthFact[1]);

  // ---- habits: the person's own typing, so commits made by tools are left out ----
  const own = d.commits.filter((c) => inYear(localDay(c)) && !isAutomated(c.message));
  const hours = new Array<number>(24).fill(0);
  const weekdays = new Array<number>(7).fill(0);
  for (const c of own) {
    hours[hourOf(c)]++;
    weekdays[new Date(dayTime(localDay(c))).getUTCDay()]++;
  }
  const noOffset = own.length > 0 && own.filter((c) => !hasOffset(c)).length / own.length > 0.2;
  const habitConf: Confidence = partial || noOffset ? 'heuristic' : 'resolved';
  const habitNote = noOffset ? 'many commits carry no time zone, so some hours are UTC' : basis;
  const share = (pick: (h: number) => boolean) => hours.reduce((s, n, h) => s + (pick(h) ? n : 0), 0) / own.length;
  const clock = fact(
    own.length ? { hours, total: own.length, peak: hours.indexOf(Math.max(...hours)), lateShare: share(isLate), earlyShare: share(isEarly) } : null,
    habitConf,
    'commit search',
    habitNote,
  );
  const week = fact(own.length ? { days: weekdays, total: own.length, weekendShare: (weekdays[0] + weekdays[6]) / own.length } : null, habitConf, 'commit search', habitNote);

  const written = own.filter((c) => !c.merge && c.message.trim());
  // counted with the rest, but never quoted: no word or message from a private repository is kept
  const quotable = written.filter((c) => !c.private);
  const words = tally(
    quotable.flatMap((c) =>
      c.message
        .toLowerCase()
        .replace(/^\w+(\([^)]*\))?!?:/, '')
        .split(/[^\p{L}']+/u)
        .filter((w) => w.length >= 3 && !STOPWORDS.has(w)),
    ),
  )
    .filter(([, n]) => n >= 2)
    .slice(0, 5);
  /** Minutes since 05:00, so that 04:59 is the latest a night gets. Without an offset the time means nothing. */
  const lateness = (c: Commit) => (hourOf(c) * 60 + Number(c.at.slice(14, 16)) - 300 + 1440) % 1440;
  const night = quotable.filter((c) => hasOffset(c) && isLate(hourOf(c))).reduce<Commit | null>((best, c) => (!best || lateness(c) > lateness(best) ? c : best), null);
  const messages = fact(
    written.length
      ? {
          count: written.length,
          words,
          /** Empty when every message is private. */
          shortest: quotable.reduce((best, c) => (!best || c.message.trim().length < best.length ? c.message.trim() : best), ''),
          fixes: written.filter((c) => /\b(fix|fixes|fixed|fixing|hotfix|bugfix)\b/i.test(c.message)).length,
          latestNight: night && { time: night.at.slice(11, 16), date: localDay(night), message: night.message, repo: shortName(night.repo, d.login) },
        }
      : null,
    detail,
    'commit search',
    basis,
  );

  // ---- where the work went ----
  const info = new Map<string, Repo>(d.repos.map((r) => [r.fullName, r]));
  const perRepo = tally(d.commits.map((c) => c.repo));
  const hidden = new Set([...d.repos.filter((r) => r.private).map((r) => r.fullName), ...d.commits.filter((c) => c.private).map((c) => c.repo)]);
  const secret = (full: string) => (hidden.has(full) ? { private: true } : {});
  const isOwn = (full: string) => full.toLowerCase().startsWith(`${d.login.toLowerCase()}/`);
  const topRepos = fact(
    perRepo.slice(0, 5).map(([full, n]) => ({ name: shortName(full, d.login), fullName: full, commits: n, language: info.get(full)?.language ?? null, stars: info.get(full)?.stars ?? 0, own: isOwn(full), ...secret(full) })),
    detail,
    'commit search',
    basis,
  );
  // each commit counts for its repository's main language, or, where the sizes are known, is split by them
  const bySize = d.commits.some((c) => info.get(c.repo)?.languages?.length);
  const perLanguage = new Map<string, number>();
  for (const c of d.commits) {
    const repo = info.get(c.repo);
    const sizes = repo?.languages?.filter((l) => l.size > 0) ?? [];
    const bytes = sizes.reduce((s, l) => s + l.size, 0);
    const parts: [string, number][] = bytes ? sizes.map((l) => [l.name, l.size / bytes]) : repo?.language ? [[repo.language, 1]] : [];
    for (const [name, part] of parts) perLanguage.set(name, (perLanguage.get(name) ?? 0) + part);
  }
  const withLanguage = [...perLanguage.values()].reduce((s, n) => s + n, 0);
  const languages = fact(
    [...perLanguage]
      .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
      .map(([name, n]) => ({ name, commits: Math.round(n), share: n / withLanguage })),
    'heuristic',
    'repository list',
    bySize ? 'the size of each language in each repository, weighted by commits' : 'the main language of each repository',
  );
  const others = perRepo.filter(([full]) => !isOwn(full));
  const openSource = fact(known ? { count: others.length, commits: others.reduce((s, [, n]) => s + n, 0), repos: others.slice(0, 5).map(([full]) => full), ...(d.token ? { private: others.slice(0, 5).map(([full]) => full).filter((full) => hidden.has(full)) } : {}) } : null, detail, 'commit search', basis);
  const created = d.repos.filter((r) => r.own && !r.fork && r.createdAt?.startsWith(String(year)));
  const star = created.reduce<Repo | null>((best, r) => (r.stars > (best?.stars ?? 0) ? r : best), null);
  const newRepos = fact(
    d.stopped && d.repos.length === 0 ? null : { count: created.length, mostStarred: star && { name: shortName(star.fullName, d.login), stars: star.stars, ...secret(star.fullName) } },
    d.stopped ? 'heuristic' : 'resolved',
    'repository list',
    'stars are today’s count',
  );

  // last year only exists as GitHub's counts, so this year is compared as counted the same way
  const before = exact ? exact.previousTotal : rawTotal(d.previous);
  const after = exact ? exact.total : rawTotal(d.counts);
  const previous = fact(
    before === null || after === null || before === 0 ? null : { year: year - 1, total: before, now: after, change: (after - before) / before },
    exact ? 'resolved' : 'heuristic',
    exact ? 'contribution calendar' : 'commit and issue search',
    soFar ? 'this year is not over yet' : exact ? calendarNote : copies ? 'GitHub’s counts, which include copies' : d.token ? undefined : 'public activity only',
  );

  return {
    version: METRICS_VERSION,
    login: d.login,
    name: d.profile.name,
    avatarUrl: d.profile.avatarUrl,
    year,
    soFar,
    quiet: exact ? exact.total === 0 && d.commits.length === 0 && !prsOpened && !issues : !d.stopped && d.commits.length === 0 && !commitHits && !prsOpened && !prsMerged && !issues,
    ...(d.token ? { token: true } : {}),
    ...(exact ? { exact: true } : {}),
    ...(written.length > quotable.length ? { privateMessages: true } : {}),
    ...(bySize ? { languagesBySize: true } : {}),
    sampled: d.sampled,
    stopped: d.stopped?.message ?? null,
    notices: [...d.notices],
    commits,
    commitsRead: d.commits.length,
    contributions,
    calendar,
    weeks,
    months: { value: months, conf: monthFact[0], source: 'commit search', note: monthFact[1] },
    activeDays,
    commitDays,
    streak,
    gap,
    busiestDay,
    busiestMonth,
    clock,
    week,
    messages,
    topRepos,
    repoCount: perRepo.length,
    topRepoShare: perRepo.length ? perRepo[0][1] / d.commits.length : 0,
    languages,
    prsOpened: fact(prsOpened, 'resolved', 'issue search'),
    prsMerged: fact(prsMerged, 'resolved', 'issue search'),
    issues: fact(issues, 'resolved', 'issue search'),
    reviews: exact ? fact<number | null>(exact.reviews, 'resolved', 'contribution calendar', 'pull request reviews') : fact<number | null>(null, 'unresolved', 'issue search', 'needs a token'),
    openSource,
    newRepos,
    previous,
  };
}
