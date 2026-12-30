// Reading a year from GitHub, against the pretend GitHub and the planted truth of the invented users.
import { describe, expect, it } from 'vitest';
import { COMMIT_CAP, fetchYear } from '../../src/core/wrapped/github';
import { loadTruth, loadUser, mockGitHub, type FixtureUser, type MockOptions } from '../wrapped-mock';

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

/** A clock the reader and the pretend GitHub share: sleeping only moves it forward. */
function clock() {
  let t = Date.UTC(2026, 0, 1);
  const waits: number[] = [];
  return { waits, now: () => t, sleep: async (ms: number) => void (waits.push(ms), (t += ms)) };
}
const limited = (name: string, options: MockOptions, time = clock()) => ({ time, mock: mockGitHub(loadUser(name), { ...options, now: time.now }) });

describe('limits, stopping and very busy years', () => {
  it('waits for the reset, says until when, and still reads everything', async () => {
    const { time, mock } = limited('busy', { searchLimit: 3, resetSeconds: 60 });
    const waiting: number[] = [];
    const data = await fetchYear('fixture-mira', 2025, { fetch: mock.fetch, now: time.now, sleep: time.sleep, onProgress: (p) => p.waitingUntil && waiting.push(p.waitingUntil) });
    expect(data.stopped).toBeNull();
    expect(data.commits).toHaveLength(130);
    expect(waiting.length).toBeGreaterThan(1);
    expect(time.waits.every((ms) => ms > 0 && ms <= 62_000)).toBe(true);
    expect(mock.calls.length).toBeLessThan(20); // it waits before asking again rather than collecting refusals
  });

  it('keeps what has arrived when stopped during a wait', async () => {
    const { time, mock } = limited('busy', { searchLimit: 1, coreLimit: 100 });
    const abort = new AbortController();
    let waits = 0;
    const sleep = async (ms: number, signal?: AbortSignal) => {
      if (++waits === 3) abort.abort();
      signal?.throwIfAborted();
      await time.sleep(ms);
    };
    const data = await fetchYear('fixture-mira', 2025, { fetch: mock.fetch, now: time.now, sleep, signal: abort.signal });
    expect(data.stopped?.kind).toBe('stopped');
    expect(data.counts.commitHits).toBe(160);
    expect(data.counts.prsOpened).not.toBeNull();
    expect(data.previous.issues).toBeNull(); // never fetched: unknown, not zero
  });

  it('cancels a real wait at once', async () => {
    const mock = mockGitHub(loadUser('busy'), { searchLimit: 0, resetSeconds: 3600 });
    const abort = new AbortController();
    const data = await fetchYear('fixture-mira', 2025, { fetch: mock.fetch, signal: abort.signal, onProgress: (p) => p.waitingUntil && setTimeout(() => abort.abort(), 0) });
    expect(data.stopped?.kind).toBe('stopped');
  });

  it('gives up on a limit that never resets, and on a refused profile it throws', async () => {
    const time = clock();
    const refuse = async () => new Response('{"message":"API rate limit exceeded"}', { status: 403 });
    await expect(fetchYear('a', 2025, { fetch: refuse, now: time.now, sleep: time.sleep })).rejects.toMatchObject({ kind: 'rate-limit' });
    expect(time.waits).toHaveLength(5);
  });

  it('skips the language lookups instead of waiting an hour for them', async () => {
    const { time, mock } = limited('busy', { coreLimit: 2, resetSeconds: 3600 });
    const data = await fetchYear('fixture-mira', 2025, { fetch: mock.fetch, now: time.now, sleep: time.sleep });
    expect(data.stopped).toBeNull();
    expect(time.waits).toEqual([]);
    expect(data.notices.join(' ')).toContain('some repositories have no language');
  });

  it('above the cap it stops reading details, keeps the exact totals and samples the whole year', async () => {
    const { data, truth, mock } = await read('huge');
    expect(data.sampled).toBe(true);
    expect(data.counts.commitHits).toBe(truth.commits);
    expect(data.monthlyHits).toEqual(truth.monthly);
    expect(data.commits.length).toBeGreaterThanOrEqual(COMMIT_CAP);
    expect(data.commits.length).toBeLessThan(truth.commits);
    expect(new Set(data.commits.map((c) => c.at.slice(0, 7))).size).toBe(12);
    expect(mock.calls.filter((u) => u.includes('/search/commits')).length).toBeLessThanOrEqual(45);
  });
});
