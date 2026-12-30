// M13 phase 7: the optional token is only ever a request header to api.github.com (D60). No real token is used.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchYear } from '../../src/core/wrapped/github';
import { parseToken, scrub } from '../../src/core/wrapped/input';
import { computeMetrics } from '../../src/core/wrapped/metrics';
import { githubFetch } from '../../src/net/github';
import { loadUser, mockGitHub } from '../wrapped-mock';

export const TOKEN = 'github_pat_INVENTED0000000000000000000000';

describe('githubFetch with a token', () => {
  afterEach(() => vi.unstubAllGlobals());
  const stub = () => {
    const spy = vi.fn().mockImplementation(() => Promise.resolve(new Response('{}')));
    vi.stubGlobal('fetch', spy);
    return spy;
  };

  it('sends it as a header, uncached, following no redirect', async () => {
    const spy = stub();
    await githubFetch('https://api.github.com/users/a', { token: TOKEN });
    const [url, init] = spy.mock.calls[0] as [string, RequestInit];
    expect(url).not.toContain(TOKEN);
    expect(init.headers).toMatchObject({ Authorization: `Bearer ${TOKEN}` });
    expect(init).toMatchObject({ redirect: 'error', cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
  });

  it('posts a GraphQL question', async () => {
    const spy = stub();
    await githubFetch('https://api.github.com/graphql', { token: TOKEN, body: '{}' });
    expect(spy.mock.calls[0][1]).toMatchObject({ method: 'POST', body: '{}', redirect: 'error', headers: { 'Content-Type': 'application/json' } });
  });

  it('never sends it to the picture host', async () => {
    const spy = stub();
    await githubFetch('https://avatars.githubusercontent.com/u/1', { token: TOKEN });
    expect(JSON.stringify(spy.mock.calls)).not.toContain(TOKEN);
  });

  it('does not pass on the browser’s own error, which can quote a header', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError(`bad header Bearer ${TOKEN}`)));
    const error = await githubFetch('https://api.github.com/users/a', { token: TOKEN }).catch((e: Error) => e);
    expect((error as Error).message).not.toContain(TOKEN);
  });
});

describe('the token as typed', () => {
  it('is optional, trimmed, and refused without being repeated', () => {
    expect(parseToken('  ')).toEqual({ ok: true, token: undefined });
    expect(parseToken(` ${TOKEN}\n`)).toEqual({ ok: true, token: TOKEN });
    for (const bad of ['short', 'ghp_with a space_000000000000000', 'ghp_ünicode0000000000000000000']) {
      const r = parseToken(bad);
      expect(r.ok).toBe(false);
      expect(JSON.stringify(r)).not.toContain(bad);
    }
  });

  it('is removed from text', () => {
    expect(scrub(`x ${TOKEN} y ${TOKEN}`, TOKEN)).toBe('x [token] y [token]');
  });
});

describe('reading a year with a token', () => {
  it('puts it in no address, result or metric', async () => {
    const mock = mockGitHub(loadUser('busy'));
    const data = await fetchYear('fixture-mira', 2025, { fetch: mock.fetch, token: TOKEN });
    expect(mock.calls.length).toBeGreaterThan(0);
    expect(mock.tokens.every((t) => t === TOKEN)).toBe(true);
    expect(mock.calls.join('\n')).not.toContain(TOKEN);
    expect(JSON.stringify(data)).not.toContain(TOKEN);
    expect(JSON.stringify(computeMetrics(data))).not.toContain(TOKEN);
  });

  it('keeps it out of the reason when reading breaks', async () => {
    const mock = mockGitHub(loadUser('busy'));
    let n = 0;
    const data = await fetchYear('fixture-mira', 2025, {
      token: TOKEN,
      fetch: (url, init) => (++n > 3 ? Promise.reject(new Error(`boom ${TOKEN}`)) : mock.fetch(url, init)),
    });
    expect(data.stopped?.message).toContain('boom [token]');
    expect(JSON.stringify(data)).not.toContain(TOKEN);
  });
});
