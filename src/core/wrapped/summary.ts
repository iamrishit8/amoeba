// The plain table of a year's numbers, each with its confidence. A first view of the data; the story's full metrics
// come with phase 2 (metrics.ts).
import type { Confidence } from '../types';
import type { Commit, WrappedData } from './types';

export interface Row {
  id: string;
  label: string;
  /** null = not fetched or not available: shown as unknown, never as zero. */
  value: string | null;
  conf: Confidence;
  note?: string;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAY_MS = 86_400_000;

/** Calendar day of a commit where its author was (their own UTC offset). */
const localDay = (c: Commit) => c.at.slice(0, 10);

export function longestStreak(days: Iterable<string>): number {
  const sorted = [...new Set(days)].sort();
  let best = 0;
  let run = 0;
  let last = NaN;
  for (const d of sorted) {
    const t = Date.parse(`${d}T00:00:00Z`);
    run = t - last === DAY_MS ? run + 1 : 1;
    best = Math.max(best, run);
    last = t;
  }
  return best;
}

function tally(keys: string[]): [string, number][] {
  const m = new Map<string, number>();
  for (const k of keys) m.set(k, (m.get(k) ?? 0) + 1);
  return [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

/** No commit, pull request or issue at all, and nothing left unfetched that could change that. */
export function isQuiet(d: WrappedData): boolean {
  const { commitHits, prsOpened, prsMerged, issues } = d.counts;
  return !d.stopped && d.commits.length === 0 && !commitHits && !prsOpened && !prsMerged && !issues;
}

export function summarise(d: WrappedData): Row[] {
  const copies = d.notices.some((n) => n.includes('copies'));
  const partial = d.sampled || d.stopped !== null;
  const commits = partial ? d.counts.commitHits : d.commits.length;
  const commitConf: Confidence = partial && copies ? 'heuristic' : d.counts.commitHits === null ? 'unresolved' : 'resolved';
  const basis = d.sampled ? 'from a sample of the year' : d.stopped ? 'from the commits fetched so far' : undefined;
  const detailConf: Confidence = partial ? 'heuristic' : 'resolved';
  const have = d.commits.length > 0 || (!partial && d.counts.commitHits !== null);

  const num = (n: number | null | undefined) => (n === null || n === undefined ? null : n.toLocaleString('en-US'));
  const row = (id: string, label: string, value: string | null, conf: Confidence, note?: string): Row => ({ id, label, value, conf: value === null ? 'unresolved' : conf, note });

  const repos = tally(d.commits.map((c) => c.repo));
  const info = new Map(d.repos.map((r) => [r.fullName, r]));
  const languages = tally(d.commits.map((c) => info.get(c.repo)?.language ?? '').filter(Boolean));
  const months = d.sampled && d.monthlyHits ? d.monthlyHits : MONTHS.map((_, m) => d.commits.filter((c) => Number(c.at.slice(5, 7)) === m + 1).length);
  const busiest = Math.max(...months);
  const days = d.commits.map(localDay);
  const own = `${d.login.toLowerCase()}/`;
  const newRepos = d.repos.filter((r) => r.own && !r.fork && r.createdAt?.startsWith(String(d.year)));
  const { prsOpened, prsMerged, issues } = d.counts;
  const all = commits === null || prsOpened === null || issues === null ? null : commits + prsOpened + issues;

  return [
    row('contributions', 'Contributions (commits + pull requests + issues)', num(all), 'heuristic', 'public activity only, so it is lower than or unlike the profile page'),
    row('commits', 'Commits', num(commits), commitConf, partial && copies ? 'GitHub’s count, which includes copies' : 'public repositories, default branches'),
    row('prs-opened', 'Pull requests opened', num(prsOpened), 'resolved'),
    row('prs-merged', 'Pull requests merged', num(prsMerged), 'resolved'),
    row('issues', 'Issues opened', num(issues), 'resolved'),
    row('active-days', 'Days with a commit', have ? num(new Set(days).size) : null, detailConf, basis),
    row('streak', 'Longest streak of days', have ? num(longestStreak(days)) : null, detailConf, basis),
    row('busiest-month', 'Busiest month', busiest > 0 ? MONTHS[months.indexOf(busiest)] : have ? 'none' : null, d.sampled && d.monthlyHits ? 'resolved' : detailConf, d.sampled ? undefined : basis),
    row('top-repos', 'Top repositories', repos.length ? repos.slice(0, 5).map(([r, n]) => `${r.toLowerCase().startsWith(own) ? r.slice(own.length) : r} (${num(n)})`).join(', ') : have ? 'none' : null, detailConf, basis),
    row('languages', 'Languages, by commits', languages.length ? languages.slice(0, 5).map(([l]) => l).join(', ') : have ? 'none' : null, 'heuristic', 'the main language of each repository'),
    row('others', 'Repositories of others contributed to', have ? num(repos.filter(([r]) => !r.toLowerCase().startsWith(own)).length) : null, detailConf, basis),
    row('new-repos', 'New repositories', d.stopped && d.repos.length === 0 ? null : num(newRepos.length), d.stopped ? 'heuristic' : 'resolved'),
    row('prev-commits', `Commits in ${d.year - 1}`, num(d.previous.commitHits), copies ? 'heuristic' : 'resolved', copies ? 'GitHub’s count, which includes copies' : undefined),
    row('prev-prs', `Pull requests opened in ${d.year - 1}`, num(d.previous.prsOpened), 'resolved'),
    row('prev-issues', `Issues opened in ${d.year - 1}`, num(d.previous.issues), 'resolved'),
  ];
}
