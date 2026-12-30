// Reading a year from GitHub, against the pretend GitHub and the planted truth of the invented users.
import { describe, expect, it } from 'vitest';
import { fetchYear } from '../../src/core/wrapped/github';
import { loadTruth, loadUser, mockGitHub, type FixtureUser } from '../wrapped-mock';

interface Truth {
  login: string;
  year: number;
  commits: number;
  mergeCommits: number;
  prsOpened: number;
  prsMerged: number;
  issues: number;
  previous: { commits: number; prsOpened: number; prsMerged: number; issues: number };
  topRepos: [string, number][];
  monthly?: number[];
}

async function read(name: string, user: FixtureUser = loadUser(name)) {
  const truth = loadTruth<Truth>(name);
  const mock = mockGitHub(user);
  return { truth, mock, data: await fetchYear(truth.login, truth.year, { fetch: mock.fetch }) };
}
const perRepo = (commits: { repo: string }[]) => {
  const by = new Map<string, number>();
  for (const c of commits) by.set(c.repo, (by.get(c.repo) ?? 0) + 1);
  return [...by].sort((a, b) => b[1] - a[1]);
};

describe('reading a year', () => {
  it.each(['busy', 'quiet', 'nightowl', 'onerepo', 'empty'])('%s: every commit and count matches the planted truth', async (name) => {
    const { data, truth } = await read(name);
    expect(data.stopped).toBeNull();
    expect(data.sampled).toBe(false);
    expect(data.commits).toHaveLength(truth.commits);
    expect(data.commits.filter((c) => c.merge)).toHaveLength(truth.mergeCommits);
    expect(data.counts).toMatchObject({ prsOpened: truth.prsOpened, prsMerged: truth.prsMerged, issues: truth.issues });
    expect(data.previous).toMatchObject({ prsOpened: truth.previous.prsOpened, prsMerged: truth.previous.prsMerged, issues: truth.previous.issues });
    expect(perRepo(data.commits)).toEqual(truth.topRepos);
  });

  it('counts a copied commit once and credits the person’s own repository', async () => {
    const { data } = await read('busy');
    expect(data.counts.commitHits).toBe(160); // 30 commits also exist in someone else's copy
    expect(data.previous.commitHits).toBe(50);
    expect(data.commits.some((c) => c.repo.startsWith('someone-else/'))).toBe(false);
    expect(data.notices.join(' ')).toContain('30 search results were copies');
  });

  it('keeps the author’s UTC offset and looks up the language of other people’s repositories', async () => {
    const { data } = await read('busy');
    expect(data.commits.some((c) => c.at.endsWith('+05:30'))).toBe(true);
    expect(data.repos.find((r) => r.fullName === 'northwind-labs/compass')).toMatchObject({ language: 'Rust', own: false });
  });

  it('splits a busy year into date windows, also inside one very full month', async () => {
    const user = loadUser('onerepo');
    user.commits = [{ repo: 'fixture-pell/thread', date: '2025-03-01', days: 30, perDay: 60, time: '09:00', offset: 'Z', message: 'm{n}' }];
    const { data, mock } = await read('onerepo', user);
    expect(data.commits).toHaveLength(1800);
    expect(data.monthlyHits).toEqual([0, 0, 1800, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(mock.calls.some((u) => u.includes('2025-03-01..2025-03-16'))).toBe(true);
  });

  it('refuses unknown users and accounts that are not people', async () => {
    const user = loadUser('quiet');
    await expect(fetchYear('nobody-at-all', 2025, { fetch: mockGitHub(user).fetch })).rejects.toMatchObject({ kind: 'unknown-user' });
    user.profile.type = 'Organization';
    await expect(fetchYear(user.profile.login, 2025, { fetch: mockGitHub(user).fetch })).rejects.toMatchObject({ kind: 'not-a-person', message: expect.stringContaining('organisation') });
  });

  it('uses eight searches for a quiet year, under the limit of ten a minute', async () => {
    const { mock } = await read('quiet');
    expect(mock.calls.filter((u) => u.includes('/search/'))).toHaveLength(8);
    expect(mock.calls.every((u) => u.startsWith('https://api.github.com/'))).toBe(true);
  });
});
