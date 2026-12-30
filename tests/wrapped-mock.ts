// A pretend api.github.com for the Wrapped tests: it answers from an invented user in tests/fixtures/wrapped-*.
// Response shapes and the awkward parts (date windows, 100 per page, the 1,000 result ceiling, 422 for an unknown
// user in issue search, rate-limit headers) follow what GitHub returned on 2026-12-30. No test calls the real GitHub.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FIXTURES } from './helpers';

export interface CommitRun {
  repo: string;
  date: string;
  days: number;
  perDay: number;
  time: string;
  offset: string;
  message: string;
  merge?: boolean;
  /** Copies of the same commits in other repositories (GitHub search returns them too). */
  alsoIn?: string[];
}
export interface FixtureUser {
  profile: { login: string; name: string | null; type: string; created_at: string; followers: number; avatar_url: string };
  repos: { full_name: string; language: string | null; languages?: Record<string, number>; private?: boolean; stargazers_count: number; created_at: string; fork: boolean }[];
  commits: CommitRun[];
  pulls: { repo: string; created: string; merged: string | null; count: number }[];
  issues: { created: string; count: number }[];
  /** What only the calendar knows: reviews, and contributions in repositories even the owner's token cannot see into. */
  token?: { reviews: { date: string; count: number }[]; hidden: { date: string; count: number }[] };
}

export function loadUser(name: string): FixtureUser {
  return JSON.parse(readFileSync(join(FIXTURES, `wrapped-${name}`, 'user.json'), 'utf8')) as FixtureUser;
}
export function loadTruth<T = Record<string, unknown>>(name: string): T {
  return JSON.parse(readFileSync(join(FIXTURES, `wrapped-${name}`, 'ground-truth.json'), 'utf8')) as T;
}

interface Item {
  sha: string;
  parents: { sha: string }[];
  commit: { author: { date: string }; message: string };
  repository: { full_name: string; name: string; fork: boolean; private: boolean; owner: { login: string } };
}

const repoRef = (full: string, isPrivate = false) => ({ full_name: full, name: full.split('/')[1], fork: false, private: isPrivate, owner: { login: full.split('/')[0] } });

export function expandCommits(user: FixtureUser): Item[] {
  const out: Item[] = [];
  let id = 0;
  const hidden = new Set(user.repos.filter((r) => r.private).map((r) => r.full_name));
  for (const run of user.commits) {
    const start = Date.parse(`${run.date}T00:00:00Z`);
    const [h, m] = run.time.split(':').map(Number);
    for (let d = 0; d < run.days; d++) {
      const day = new Date(start + d * 86_400_000).toISOString().slice(0, 10);
      for (let k = 0; k < run.perDay; k++) {
        const min = h * 60 + m + k;
        const hhmm = `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
        const sha = (++id).toString(16).padStart(40, '0');
        const item = (full: string): Item => ({
          sha,
          parents: run.merge ? [{ sha: 'a' }, { sha: 'b' }] : [{ sha: 'a' }],
          commit: { author: { date: `${day}T${hhmm}:00.000${run.offset}` }, message: run.message.replace('{n}', String(id)) },
          repository: repoRef(full, hidden.has(full)),
        });
        // the copy comes first: the reader must not assume the first hit is the original
        for (const other of run.alsoIn ?? []) out.push(item(other));
        out.push(item(run.repo));
      }
    }
  }
  return out.sort((a, b) => a.commit.author.date.localeCompare(b.commit.author.date));
}

export interface MockOptions {
  /** Searches allowed before GitHub answers 403 with a reset time; refilled after `resetSeconds`. */
  searchLimit?: number;
  coreLimit?: number;
  resetSeconds?: number;
  now?: () => number;
  /** The one token GitHub accepts, and whose it is. Any other token is answered 401. */
  token?: { value: string; owner: string };
  /** The token may not be used for the calendar (a "Resource not accessible" answer). */
  noGraphql?: boolean;
  /** The token sees no private repository (no access given to any). */
  noPrivate?: boolean;
}

export interface MockResponse {
  status: number;
  headers: Record<string, string>;
  body: string;
}

export function mockGitHub(user: FixtureUser, opts: MockOptions = {}) {
  const commits = expandCommits(user);
  const calls: string[] = [];
  /** The token each call carried, in step with `calls`. */
  const tokens: (string | undefined)[] = [];
  const now = opts.now ?? Date.now;
  const buckets = { search: { used: 0, reset: 0 }, core: { used: 0, reset: 0 } };

  const privately = new Set(user.repos.filter((r) => r.private).map((r) => r.full_name));

  const respond = (url: string, sent: { token?: string; body?: string } = {}): MockResponse => {
    calls.push(url);
    tokens.push(sent.token);
    const u = new URL(url);
    const kind = u.pathname.startsWith('/search/') ? 'search' : 'core';
    const limit = (kind === 'search' ? opts.searchLimit : opts.coreLimit) ?? 1_000_000;
    const bucket = buckets[kind];
    if (now() >= bucket.reset * 1000) {
      bucket.used = 0;
      bucket.reset = Math.ceil(now() / 1000) + (opts.resetSeconds ?? 60);
    }
    const headers = () => ({
      'content-type': 'application/json',
      'access-control-allow-origin': '*',
      'access-control-expose-headers': 'Retry-After, X-RateLimit-Limit, X-RateLimit-Remaining, X-RateLimit-Reset, X-RateLimit-Resource',
      'x-ratelimit-limit': String(limit),
      'x-ratelimit-remaining': String(Math.max(0, limit - bucket.used)),
      'x-ratelimit-reset': String(bucket.reset),
      'x-ratelimit-resource': kind,
    });
    const json = (status: number, body: unknown): MockResponse => ({ status, headers: headers(), body: JSON.stringify(body) });
    if (bucket.used >= limit) return json(403, { message: 'API rate limit exceeded' });
    bucket.used++;

    if (sent.token && opts.token && sent.token !== opts.token.value) return json(401, { message: 'Bad credentials' });
    const viewer = sent.token ? (opts.token?.owner ?? user.profile.login) : null;
    const own = viewer?.toLowerCase() === user.profile.login.toLowerCase();
    // private repositories exist only for their owner's token
    const seesPrivate = own && !opts.noPrivate;
    const visible = seesPrivate ? commits : commits.filter((c) => !c.repository.private);

    const path = u.pathname.split('/').filter(Boolean);
    const known = (login: string) => login.toLowerCase() === user.profile.login.toLowerCase();
    const perPage = Number(u.searchParams.get('per_page') ?? 30);
    const page = Number(u.searchParams.get('page') ?? 1);
    const slice = <T>(list: T[]) => list.slice((page - 1) * perPage, page * perPage);

    if (path[0] === 'users' && path.length === 2) return known(path[1]) ? json(200, user.profile) : json(404, { message: 'Not Found' });
    if (path[0] === 'users' && path[2] === 'repos') {
      // the REST list of another user's repositories is public only, with or without a token
      const theirs = user.repos.filter((r) => r.full_name.split('/')[0] === user.profile.login && !r.private);
      return json(200, slice(theirs.map((r) => ({ ...r, ...repoRef(r.full_name), fork: r.fork }))));
    }
    if (path[0] === 'repos') {
      const r = user.repos.find((x) => x.full_name === `${path[1]}/${path[2]}` && (seesPrivate || !x.private));
      return r ? json(200, { ...r, ...repoRef(r.full_name) }) : json(404, { message: 'Not Found' });
    }
    if (path[0] === 'search') {
      const q = u.searchParams.get('q') ?? '';
      const author = /author:(\S+)/.exec(q)?.[1] ?? '';
      if (!known(author)) return json(422, { message: 'Validation Failed' });
      const range = /(?:author-date|created|merged):(\S+)\.\.(\S+)/.exec(q);
      const inRange = (date: string) => !range || (date.slice(0, 10) >= range[1] && date.slice(0, 10) <= range[2]);
      if (page * perPage > 1000 + perPage - 1) return json(422, { message: 'Only the first 1000 search results are available' });
      if (path[1] === 'commits') {
        const hit = visible.filter((c) => inRange(c.commit.author.date));
        return json(200, { total_count: hit.length, incomplete_results: false, items: slice(hit) });
      }
      const found: { created_at: string }[] = [];
      const add = (date: string, count: number) => {
        for (let i = 0; i < count; i++) found.push({ created_at: `${date}T12:00:00Z` });
      };
      if (q.includes('type:issue')) for (const i of user.issues) add(i.created, inRange(i.created) ? i.count : 0);
      else if (q.includes('is:merged')) for (const p of user.pulls) add(p.created, p.merged && inRange(p.merged) ? p.count : 0);
      else for (const p of user.pulls) add(p.created, inRange(p.created) ? p.count : 0);
      return json(200, { total_count: found.length, incomplete_results: false, items: slice(found) });
    }
    if (path[0] === 'graphql') return graphql(json, JSON.parse(sent.body ?? '{}') as { query: string; variables: Record<string, string> }, viewer, seesPrivate);
    return json(404, { message: 'Not Found' });
  };

  /** Shaped after GitHub's published schema; not checked against the live API (no token exists for the tests). */
  function graphql(json: (status: number, body: unknown) => MockResponse, asked: { query: string; variables: Record<string, string> }, viewer: string | null, seesPrivate: boolean): MockResponse {
    if (!viewer) return json(401, { message: 'This endpoint requires you to be authenticated.' });
    if (opts.noGraphql) return json(200, { errors: [{ type: 'FORBIDDEN', message: 'Resource not accessible by personal access token' }] });
    const { variables: v } = asked;
    const seen = (full: string) => seesPrivate || !privately.has(full);
    const repoNode = (r: FixtureUser['repos'][number]) => ({
      nameWithOwner: r.full_name,
      isPrivate: !!r.private,
      isFork: r.fork,
      stargazerCount: r.stargazers_count,
      createdAt: r.created_at,
      owner: { login: r.full_name.split('/')[0] },
      primaryLanguage: r.language ? { name: r.language } : null,
      languages: { edges: Object.entries(r.languages ?? (r.language ? { [r.language]: 1 } : {})).map(([name, size]) => ({ size, node: { name } })) },
    });
    if (asked.query.includes('repositories(')) {
      const theirs = user.repos.filter((r) => r.full_name.split('/')[0] === user.profile.login && seen(r.full_name));
      return json(200, { data: { user: { repositories: { pageInfo: { hasNextPage: false, endCursor: null }, nodes: theirs.map(repoNode) } } } });
    }
    const collection = (from: string, to: string) => {
      const days = new Map<string, number>();
      const add = (date: string, n: number) => {
        if (date >= from.slice(0, 10) && date <= to.slice(0, 10)) days.set(date, (days.get(date) ?? 0) + n);
      };
      const mine = new Map(commits.filter((c) => seen(c.repository.full_name)).map((c) => [c.sha, c]));
      for (const c of mine.values()) add(c.commit.author.date.slice(0, 10), 1);
      for (const p of user.pulls) add(p.created, p.count);
      for (const i of user.issues) add(i.created, i.count);
      let reviews = 0;
      for (const r of user.token?.reviews ?? []) {
        add(r.date, r.count);
        if (r.date >= from.slice(0, 10) && r.date <= to.slice(0, 10)) reviews += r.count;
      }
      // counted in the calendar, never named: what a token cannot see into (and everything private, if it sees none)
      let restricted = 0;
      const unnamed = [...(user.token?.hidden ?? []), ...(seesPrivate ? [] : [...new Map(commits.filter((c) => c.repository.private).map((c) => [c.sha, c])).values()].map((c) => ({ date: c.commit.author.date.slice(0, 10), count: 1 })))];
      for (const h of unnamed) {
        add(h.date, h.count);
        if (h.date >= from.slice(0, 10) && h.date <= to.slice(0, 10)) restricted += h.count;
      }
      const all: { date: string; contributionCount: number }[] = [];
      for (let t = Date.parse(from.slice(0, 10)); t <= Date.parse(to.slice(0, 10)); t += 86_400_000) {
        const date = new Date(t).toISOString().slice(0, 10);
        all.push({ date, contributionCount: days.get(date) ?? 0 });
      }
      const weeks = Array.from({ length: Math.ceil(all.length / 7) }, (_, i) => ({ contributionDays: all.slice(i * 7, i * 7 + 7) }));
      const perRepo = new Map<string, number>();
      for (const c of mine.values()) if (days.has(c.commit.author.date.slice(0, 10))) perRepo.set(c.repository.full_name, (perRepo.get(c.repository.full_name) ?? 0) + 1);
      return {
        contributionCalendar: { totalContributions: all.reduce((s, d) => s + d.contributionCount, 0), weeks },
        totalPullRequestReviewContributions: reviews,
        restrictedContributionsCount: restricted,
        commitContributionsByRepository: [...perRepo].map(([full, n]) => ({ repository: repoNode(user.repos.find((r) => r.full_name === full)!), contributions: { totalCount: n } })),
      };
    };
    return json(200, { data: { viewer: { login: viewer }, user: { year: collection(v.from, v.to), before: collection(v.previousFrom, v.previousTo) } } });
  }

  const fetch = async (url: string, init?: { signal?: AbortSignal; token?: string; body?: string }): Promise<Response> => {
    init?.signal?.throwIfAborted();
    const r = respond(url, init);
    return new Response(r.body, { status: r.status, headers: r.headers });
  };
  return { fetch, respond, calls, tokens };
}
