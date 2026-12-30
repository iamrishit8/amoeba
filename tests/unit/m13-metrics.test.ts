// Every number of the story, checked against the planted truth of the invented users and hand-built edge cases.
import { describe, expect, it } from 'vitest';
import { computeMetrics } from '../../src/core/wrapped/metrics';
import { MONTHS, summarise } from '../../src/core/wrapped/summary';
import { loadTruth } from '../wrapped-mock';
import { LATER, commit, fixtureData, fixtureMetrics, makeData } from '../wrapped-data';

interface Truth {
  commits: number;
  prsOpened: number;
  prsMerged: number;
  issues: number;
  contributionDays: number;
  longestStreak: number;
  busiestMonth: number | null;
  othersRepos: number;
  newRepos: number;
}

describe('metrics against planted truth', () => {
  it.each(['busy', 'quiet', 'nightowl', 'onerepo', 'empty'])('%s', async (name) => {
    const truth = loadTruth<Truth>(name);
    const m = await fixtureMetrics(name);
    expect(m.commits.value).toBe(truth.commits);
    expect(m.contributions).toMatchObject({ value: truth.commits + truth.prsOpened + truth.issues, conf: 'heuristic' });
    expect([m.prsOpened.value, m.prsMerged.value, m.issues.value]).toEqual([truth.prsOpened, truth.prsMerged, truth.issues]);
    expect(m.activeDays.value).toBe(truth.contributionDays);
    expect(m.streak.value?.length ?? 0).toBe(truth.longestStreak);
    expect(m.busiestMonth.value?.month ?? null).toBe(truth.busiestMonth);
    expect(m.openSource.value?.count).toBe(truth.othersRepos);
    expect(m.newRepos.value?.count).toBe(truth.newRepos);
    expect(m.calendar.value.counts).toHaveLength(365);
    expect(m.weeks).toHaveLength(52);
    expect(m.weeks.reduce((a, b) => a + b)).toBe(truth.commits + truth.prsOpened + truth.issues);

    const rows = Object.fromEntries(summarise(m).map((r) => [r.id, r.value]));
    expect(rows.commits).toBe(String(truth.commits));
    expect(rows.streak).toBe(String(truth.longestStreak));
    expect(rows['busiest-month']).toBe(truth.busiestMonth ? MONTHS[truth.busiestMonth - 1] : 'none');
  });

  it('busy: the days, hours, words and repositories', async () => {
    const m = await fixtureMetrics('busy');
    expect(m.busiestDay.value).toEqual({ date: '2025-03-10', count: 13 }); // 4 commits and 9 pull requests
    expect(m.streak.value).toEqual({ length: 20, from: '2025-03-03', to: '2025-03-22' });
    expect(m.gap.value).toEqual({ length: 81, from: '2025-06-12', to: '2025-08-31' });
    const hours = m.clock.value!.hours;
    expect([hours[9], hours[10], hours[15], hours[18], hours[22]]).toEqual([3, 80, 30, 12, 5]);
    expect(m.clock.value).toMatchObject({ total: 130, peak: 10, lateShare: 5 / 130, earlyShare: 0 });
    expect(m.clock.conf).toBe('resolved'); // only 12 of 130 have no offset
    expect(m.messages.value).toMatchObject({ count: 127, shortest: 'wip', fixes: 30 });
    expect(m.messages.value!.words).toEqual([['chart', 80], ['tide', 80], ['error', 30], ['rounding', 30], ['clarify', 12]]);
    expect(m.messages.value!.latestNight).toMatchObject({ time: '22:30', date: '2025-09-01', repo: 'dotfiles' });
    expect(m.topRepos.value.map((r) => [r.name, r.commits])).toEqual([['tidepool', 83], ['ledger', 30], ['northwind-labs/compass', 12], ['dotfiles', 5]]);
    expect(m.topRepoShare).toBeCloseTo(83 / 130);
    expect(m.languages.value.map((l) => l.name)).toEqual(['TypeScript', 'Go', 'Rust', 'Shell']);
    expect(m.languages.conf).toBe('heuristic');
    expect(m.newRepos.value?.mostStarred).toEqual({ name: 'tidepool', stars: 41 });
    // raw against raw: GitHub's counts include 30 copies this year
    expect(m.previous.value).toEqual({ year: 2024, total: 56, now: 177, change: 121 / 56 });
  });

  it('night owl: a night runs until 05:00', async () => {
    const m = await fixtureMetrics('nightowl');
    expect(m.clock.value!.lateShare).toBe(1);
    expect(m.messages.value!.latestNight).toMatchObject({ time: '02:01', date: '2025-02-01', message: 'fix the fix' });
    expect(m.messages.value!.fixes).toBe(80);
  });

  it('a sampled year keeps the exact total and months, and labels what comes from the sample', async () => {
    const truth = loadTruth<{ commits: number; monthly: number[] }>('huge');
    const m = await fixtureMetrics('huge');
    expect(m.sampled).toBe(true);
    expect(m.commits.value).toBe(truth.commits);
    expect(m.months.value).toEqual(truth.monthly);
    expect(m.streak).toMatchObject({ conf: 'heuristic', note: 'from a sample of the year' });
    expect(m.clock.conf).toBe('heuristic');
  });

  it('shows what was never fetched as unknown, never as zero', async () => {
    const data = await fixtureData('quiet');
    const m = computeMetrics({ ...data, commits: [], opened: [], stopped: { kind: 'stopped', message: 'cut' }, previous: { ...data.previous, issues: null } }, LATER);
    expect(m.quiet).toBe(false);
    expect(m.streak).toMatchObject({ value: null, conf: 'unresolved' });
    expect(m.previous.value).toBeNull();
    expect(summarise(m).find((r) => r.id === 'streak')).toMatchObject({ value: null, conf: 'unresolved' });
    expect((await fixtureMetrics('empty')).quiet).toBe(true);
  });
});

describe('metrics edge cases', () => {
  it('a leap year has 366 days and a streak runs across 29 February', () => {
    const commits = ['2024-02-28', '2024-02-29', '2024-03-01'].map((d) => commit(`${d}T10:00:00+00:00`));
    const m = computeMetrics(makeData({ year: 2024, commits }), LATER);
    expect(m.calendar.value.counts).toHaveLength(366);
    expect(m.streak.value).toEqual({ length: 3, from: '2024-02-28', to: '2024-03-01' });
    expect(m.soFar).toBe(false);
  });

  it('a year in progress ends today', () => {
    const m = computeMetrics(makeData({ commits: [commit('2025-01-02T10:00:00+00:00')] }), Date.parse('2025-03-10T08:00:00Z'));
    expect(m.soFar).toBe(true);
    expect(m.calendar.value.counts).toHaveLength(31 + 28 + 10);
  });

  it('a day and an hour are the author’s own', () => {
    // 2 January 01:00 in India is still 1 January in UTC
    const m = computeMetrics(makeData({ commits: [commit('2025-01-02T01:00:00.000+05:30')] }), LATER);
    expect(m.calendar.value.counts.slice(0, 2)).toEqual([0, 1]);
    expect(m.clock.value!.peak).toBe(1);
    expect(m.week.value!.days[4]).toBe(1); // Thursday
  });

  it('commits without a time zone lower the confidence and give no latest night', () => {
    const m = computeMetrics(makeData({ commits: [commit('2025-05-01T02:00:00Z'), commit('2025-05-02T10:00:00+01:00')] }), LATER);
    expect(m.clock).toMatchObject({ conf: 'heuristic' });
    expect(m.messages.value!.latestNight).toBeNull();
  });

  it('commits made by tools and merges count, but say nothing about habits or words', () => {
    const commits = [
      commit('2025-05-03T03:00:00+00:00', 'chore(deps): bump things'),
      commit('2025-05-04T03:00:00+00:00', 'docs: index [skip ci]'),
      commit('2025-05-05T11:00:00+00:00', 'Merge branch main', 'fixture-ada/engine', true),
      commit('2025-05-06T12:00:00+00:00', 'parser rewrite'),
    ];
    const m = computeMetrics(makeData({ commits }), LATER);
    expect(m.commits.value).toBe(4);
    expect(m.clock.value).toMatchObject({ total: 2, lateShare: 0 });
    expect(m.messages.value).toMatchObject({ count: 1, shortest: 'parser rewrite' });
  });
});
