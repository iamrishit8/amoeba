// The invented GitHub users match their planted truth, and the pretend GitHub behaves like the real one.
import { describe, expect, it } from 'vitest';
import { expandCommits, loadTruth, loadUser, mockGitHub } from '../wrapped-mock';

const USERS = ['busy', 'quiet', 'nightowl', 'onerepo', 'empty', 'huge', 'private'];

describe('Wrapped fixtures', () => {
  it.each(USERS)('%s: unique commits in the year match the planted total', (name) => {
    const truth = loadTruth<{ year: number; commits: number; mergeCommits?: number }>(name);
    const inYear = expandCommits(loadUser(name)).filter((c) => c.commit.author.date.startsWith(String(truth.year)));
    expect(new Set(inYear.map((c) => c.sha)).size).toBe(truth.commits);
  });

  it('answers like GitHub: pages, the 1,000 ceiling, unknown users, rate limits', async () => {
    const mock = mockGitHub(loadUser('huge'), { searchLimit: 2 });
    const search = (page: number) => mock.fetch(`https://api.github.com/search/commits?q=author:fixture-rafe&per_page=100&page=${page}`);
    const first = await search(1);
    expect((await first.json()).items).toHaveLength(100);
    expect((await search(11)).status).toBe(422);
    const limited = await search(1);
    expect(limited.status).toBe(403);
    expect(limited.headers.get('x-ratelimit-remaining')).toBe('0');
    expect((await mock.fetch('https://api.github.com/users/nobody-here')).status).toBe(404);
  });
});
