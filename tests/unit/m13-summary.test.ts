// "Done when": the table of numbers is right, checked against the planted truth.
import { describe, expect, it } from 'vitest';
import { fetchYear } from '../../src/core/wrapped/github';
import { isQuiet, longestStreak, summarise } from '../../src/core/wrapped/summary';
import { loadTruth, loadUser, mockGitHub } from '../wrapped-mock';

interface Truth {
  login: string;
  year: number;
  commits: number;
  prsOpened: number;
  prsMerged: number;
  issues: number;
  activeDays: number;
  longestStreak: number;
  busiestMonth: number | null;
  othersRepos: number;
  newRepos: number;
  previous: { commits: number };
}
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

async function table(name: string) {
  const truth = loadTruth<Truth>(name);
  const data = await fetchYear(truth.login, truth.year, { fetch: mockGitHub(loadUser(name)).fetch });
  return { truth, data, value: Object.fromEntries(summarise(data).map((r) => [r.id, r.value])), rows: summarise(data) };
}

describe('the table of numbers', () => {
  it.each(['busy', 'quiet', 'nightowl', 'onerepo', 'empty'])('%s matches the planted truth', async (name) => {
    const { truth, value } = await table(name);
    const n = (x: number) => x.toLocaleString('en-US');
    expect(value).toMatchObject({
      contributions: n(truth.commits + truth.prsOpened + truth.issues),
      commits: n(truth.commits),
      'prs-opened': n(truth.prsOpened),
      'prs-merged': n(truth.prsMerged),
      issues: n(truth.issues),
      'active-days': n(truth.activeDays),
      streak: n(truth.longestStreak),
      'busiest-month': truth.busiestMonth ? MONTHS[truth.busiestMonth - 1] : 'none',
      others: n(truth.othersRepos),
      'new-repos': n(truth.newRepos),
      'prev-commits': n(truth.previous.commits),
    });
  });

  it('a sampled year keeps the exact total and labels what comes from the sample', async () => {
    const { rows, value, data } = await table('huge');
    expect(value.commits).toBe('3,285');
    expect(value['busiest-month']).toBe('January');
    expect(rows.find((r) => r.id === 'streak')).toMatchObject({ conf: 'heuristic', note: 'from a sample of the year' });
    expect(isQuiet(data)).toBe(false);
  });

  it('knows a quiet year, and shows what was never fetched as unknown', async () => {
    expect(isQuiet((await table('empty')).data)).toBe(true);
    const { data } = await table('quiet');
    const cut = { ...data, commits: [], stopped: { kind: 'stopped' as const, message: '' }, previous: { ...data.previous, issues: null } };
    const rows = summarise(cut);
    expect(rows.find((r) => r.id === 'streak')).toMatchObject({ value: null, conf: 'unresolved' });
    expect(rows.find((r) => r.id === 'prev-issues')?.value).toBeNull();
    expect(isQuiet(cut)).toBe(false);
  });

  it('longest streak counts consecutive calendar days across month ends', () => {
    expect(longestStreak(['2025-01-31', '2025-02-01', '2025-02-02', '2025-02-04', '2025-02-01'])).toBe(3);
    expect(longestStreak([])).toBe(0);
  });
});
