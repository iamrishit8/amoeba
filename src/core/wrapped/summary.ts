// The plain table of a year's numbers, each with its confidence: a way to check the story against GitHub. The
// numbers themselves come from metrics.ts.
import type { Confidence } from '../types';
import type { Fact, Metrics } from './metrics';

export interface Row {
  id: string;
  label: string;
  /** null = not fetched or not available: shown as unknown, never as zero. */
  value: string | null;
  conf: Confidence;
  note?: string;
}

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const num = (n: number | null | undefined) => (n === null || n === undefined ? null : n.toLocaleString('en-US'));

export function summarise(m: Metrics): Row[] {
  const row = <T,>(id: string, label: string, f: Fact<T>, value: string | null): Row => ({ id, label, value, conf: value === null ? 'unresolved' : f.conf, note: f.note });
  const have = m.activeDays.value !== null;
  const list = (items: string[]) => (items.length ? items.join(', ') : have ? 'none' : null);
  return [
    row('contributions', m.exact ? 'Contributions (GitHub’s calendar)' : 'Contributions (commits + pull requests + issues)', m.contributions, num(m.contributions.value)),
    row('commits', 'Commits', m.commits, num(m.commits.value)),
    row('prs-opened', 'Pull requests opened', m.prsOpened, num(m.prsOpened.value)),
    row('prs-merged', 'Pull requests merged', m.prsMerged, num(m.prsMerged.value)),
    row('issues', 'Issues opened', m.issues, num(m.issues.value)),
    ...(m.token ? [row('reviews', 'Pull request reviews', m.reviews, num(m.reviews.value))] : []),
    row('active-days', 'Days with activity', m.activeDays, num(m.activeDays.value)),
    row('streak', 'Longest streak of days', m.streak, have ? num(m.streak.value?.length ?? 0) : null),
    row('busiest-month', 'Busiest month', m.busiestMonth, m.busiestMonth.value ? MONTHS[m.busiestMonth.value.month - 1] : have ? 'none' : null),
    row('top-repos', 'Top repositories', m.topRepos, list(m.topRepos.value.map((r) => `${r.name} (${num(r.commits)})`))),
    row('languages', 'Languages, by commits', m.languages, list(m.languages.value.slice(0, 5).map((l) => l.name))),
    row('others', 'Repositories of others contributed to', m.openSource, num(m.openSource.value?.count)),
    row('new-repos', 'New repositories', m.newRepos, num(m.newRepos.value?.count)),
    row('prev-total', `Contributions in ${m.year - 1}`, m.previous, num(m.previous.value?.total)),
  ];
}
