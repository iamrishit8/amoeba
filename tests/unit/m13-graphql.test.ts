// M13 phase 7: GitHub's own calendar, reviews, language sizes and private work, against the pretend GitHub.
import { describe, expect, it } from 'vitest';
import { slideText } from '../../src/core/wrapped/content';
import { buildWrapped } from '../../src/core/wrapped/build';
import { fetchYear } from '../../src/core/wrapped/github';
import { computeMetrics } from '../../src/core/wrapped/metrics';
import { loadTruth, loadUser, mockGitHub, type MockOptions } from '../wrapped-mock';

const TOKEN = 'github_pat_INVENTED0000000000000000000000';
interface Truth {
  login: string;
  commits: number;
  publicCommits: number;
  reviews: number;
  hidden: number;
  calendarTotal: number;
  previousTotal: number;
}
const truth = loadTruth<Truth>('private');
const NOW = Date.UTC(2026, 5, 1);

async function read(options: MockOptions = {}, token: string | undefined = TOKEN) {
  const mock = mockGitHub(loadUser('private'), { token: { value: TOKEN, owner: truth.login }, ...options });
  const data = await fetchYear(truth.login, 2025, { fetch: mock.fetch, token });
  return { mock, data, metrics: computeMetrics(data, NOW) };
}

describe('token mode', () => {
  it('uses GitHub’s calendar, reviews and private work', async () => {
    const { data, metrics, mock } = await read();
    expect(data.stopped).toBeNull();
    expect(metrics.exact).toBe(true);
    expect(metrics.commits.value).toBe(truth.commits);
    expect(metrics.contributions).toMatchObject({ value: truth.calendarTotal, conf: 'resolved', source: 'contribution calendar' });
    expect(metrics.calendar.value.counts.reduce((a, b) => a + b, 0)).toBe(truth.calendarTotal);
    expect(metrics.reviews).toMatchObject({ value: truth.reviews, conf: 'resolved' });
    expect(metrics.previous.value).toMatchObject({ total: truth.previousTotal, now: truth.calendarTotal });
    // the repositories come from GraphQL: no REST list, no lookups one by one
    expect(mock.calls.filter((u) => /\/repos(\/|\?)/.test(u))).toEqual([]);
    // kite is three quarters TypeScript, one quarter CSS
    expect(metrics.languagesBySize).toBe(true);
    expect(metrics.languages.value.find((l) => l.name === 'CSS')?.commits).toBe(5);
    expect(metrics.notices.join(' ')).toContain(`${truth.hidden} contributions are in repositories this token cannot see`);
    const w = buildWrapped(metrics)!;
    expect(slideText(w, 'total').join(' ')).toContain('GitHub’s own calendar');
  });

  it('says so when the token may not read the calendar, and rebuilds it', async () => {
    const { metrics } = await read({ noGraphql: true });
    expect(metrics.exact).toBeUndefined();
    expect(metrics.reviews.value).toBeNull();
    expect(metrics.stopped).toBeNull();
    expect(metrics.notices.join(' ')).toContain('may not read the contribution calendar');
  });

  it('for someone else’s username shows only what anyone sees, and says so', async () => {
    const { metrics } = await read({ token: { value: TOKEN, owner: 'someone-else' } });
    expect(metrics.commits.value).toBe(truth.publicCommits);
    expect(metrics.notices.join(' ')).toContain('token is not fixture-noor’s own');
  });

  it('a refused token is its own problem', async () => {
    await expect(read({}, 'ghp_WRONG0000000000000000000000')).rejects.toMatchObject({ kind: 'bad-token' });
  });

  it('waits out the GraphQL point limit, which arrives with status 200', async () => {
    const mock = mockGitHub(loadUser('private'), { token: { value: TOKEN, owner: truth.login } });
    let limited = false;
    const waits: number[] = [];
    const data = await fetchYear(truth.login, 2025, {
      token: TOKEN,
      sleep: (ms) => Promise.resolve(void waits.push(ms)),
      fetch: (url, init) => {
        if (url.endsWith('/graphql') && !limited) {
          limited = true;
          return Promise.resolve(new Response(JSON.stringify({ errors: [{ type: 'RATE_LIMITED' }] }), { status: 200 }));
        }
        return mock.fetch(url, init);
      },
    });
    expect(waits.length).toBeGreaterThan(0);
    expect(data.calendar?.total).toBe(truth.calendarTotal);
  });
});
