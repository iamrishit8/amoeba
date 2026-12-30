// Reads one person's year from GitHub's REST API: profile, repositories, commits (split into date windows, because
// a search returns at most 1,000 results), pull request and issue counts, and last year's totals. `fetch` is passed
// in: the app gives `githubFetch` (the only door out, D51), tests give a pretend GitHub.
import { API_ROOT } from '../../net/github';
import { calendarQuery, readCalendar, readRepo, repositoriesQuery, type GraphqlReply } from './graphql';
import { scrub } from './input';
import { WrappedError, type Commit, type Counts, type Fetch, type Progress, type Repo, type WrappedData } from './types';

const PER_PAGE = 100;
/** A search shows only its first 1,000 results. */
const SEARCH_CEILING = 1000;
const REPO_PAGES = 3;
/** Repositories of others whose main language is looked up one by one. */
const LANGUAGE_LOOKUPS = 8;
/** Commits read one by one; beyond this the totals stay exact and the details are a sample. */
export const COMMIT_CAP = 3000;
const RETRIES = 5;

export interface FetchOptions {
  fetch: Fetch;
  /** The person's own GitHub token, if they gave one. It goes into request headers and nowhere else. */
  token?: string;
  /** Abort to cancel, or to keep what has arrived: `fetchYear` returns it with `stopped.kind === 'stopped'`. */
  signal?: AbortSignal;
  /** Called after every step. `snapshot` copies what has arrived so far, and is null until the profile is in. */
  onProgress?: (progress: Progress, snapshot: () => WrappedData | null) => void;
  now?: () => number;
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
}

function sleepFor(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const stop = () => {
      clearTimeout(timer);
      reject(signal!.reason as Error);
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', stop);
      resolve();
    }, ms);
    signal?.addEventListener('abort', stop, { once: true });
  });
}

interface SearchCommit {
  sha: string;
  parents?: unknown[];
  commit: { author: { date: string }; message: string };
  repository: { full_name: string; private?: boolean };
}
interface Search {
  total_count: number;
  incomplete_results: boolean;
  items: SearchCommit[];
}
interface ApiRepo {
  full_name: string;
  language: string | null;
  stargazers_count: number;
  created_at: string;
  fork: boolean;
  private?: boolean;
  owner: { login: string };
}

interface Hit {
  at: string;
  message: string;
  merge: boolean;
  repos: string[];
  /** The repositories among them that everyone can see. */
  open: Set<string>;
}

/** One commit per sha. A copy in the person's own repository wins, else the repository that holds most of their commits. */
function settle(hits: Map<string, Hit>, login: string): Commit[] {
  const weight = new Map<string, number>();
  for (const h of hits.values()) for (const r of h.repos) weight.set(r, (weight.get(r) ?? 0) + 1);
  const own = `${login.toLowerCase()}/`;
  const rank = (r: string) => (r.toLowerCase().startsWith(own) ? 1e9 : 0) + (weight.get(r) ?? 0);
  return [...hits]
    .map(([sha, h]): Commit => {
      // a commit anyone can see is told as the public copy
      const among = h.open.size ? [...h.open] : h.repos;
      return { sha, at: h.at, message: h.message, merge: h.merge, repo: among.reduce((best, r) => (rank(r) > rank(best) ? r : best)), ...(h.open.size ? {} : { private: true }) };
    })
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}

interface Window {
  from: string;
  to: string;
  hits: number;
}

const DAY_MS = 86_400_000;
const day = (t: number) => new Date(t).toISOString().slice(0, 10);

const noCounts = (): Counts => ({ commitHits: null, prsOpened: null, prsMerged: null, issues: null });

export async function fetchYear(login: string, year: number, options: FetchOptions): Promise<WrappedData> {
  const { fetch: ask, token, signal, onProgress, now = Date.now, sleep = sleepFor } = options;

  let data: WrappedData | null = null;
  let step: Progress['step'] = 'profile';
  let fetched = 0;
  let total: number | null = null;
  const hits = new Map<string, Hit>();
  const snapshot = (): WrappedData | null =>
    data && { ...data, commits: settle(hits, data.login), repos: [...data.repos], opened: [...data.opened], notices: [...data.notices], counts: { ...data.counts }, previous: { ...data.previous } };
  const report = (next: Progress['step'] = step, waitingUntil: number | null = null) => {
    step = next;
    onProgress?.({ step, done: fetched, total, waitingUntil }, snapshot);
  };

  /** What GitHub last said about each limit; commit search, issue search and the rest are counted apart. */
  const limits = new Map<string, { remaining: number; reset: number }>();
  const pause = async (until: number) => {
    report(step, until);
    await sleep(until - now(), signal);
    report(step);
  };

  /** One request, waiting out GitHub's rate limits. An `optional` one is given up (null) instead of waited for. */
  async function call(path: string): Promise<Response>;
  async function call(path: string, optional: true): Promise<Response | null>;
  async function call(path: string, optional: false, body: string): Promise<Response>;
  async function call(path: string, optional = false, body?: string): Promise<Response | null> {
    const bucket = path.startsWith('/search/') ? path.split('?')[0] : path === '/graphql' ? 'graphql' : 'core';
    for (let attempt = 0; ; attempt++) {
      signal?.throwIfAborted();
      const known = limits.get(bucket);
      if (known && known.remaining === 0 && known.reset > now()) {
        if (optional) return null;
        limits.delete(bucket);
        await pause(known.reset + 1000);
      }
      const res = await ask(`${API_ROOT}${path}`, { signal, token, body });
      const remaining = res.headers.get('x-ratelimit-remaining');
      const reset = Number(res.headers.get('x-ratelimit-reset') ?? 0) * 1000;
      if (remaining !== null && reset) limits.set(bucket, { remaining: Number(remaining), reset });
      if (res.status === 401 && token) throw new WrappedError('bad-token', 'GitHub did not accept the token. It may be mistyped, expired or revoked. Make a new one, or generate without it.');
      if (res.status >= 500) throw new WrappedError('github', `GitHub had a problem (status ${res.status}). Try again in a moment.`);
      if (res.status !== 403 && res.status !== 429) return res;
      const retryAfter = Number(res.headers.get('retry-after') ?? 0) * 1000;
      const said = ((await res.json().catch(() => ({}))) as { message?: string }).message ?? '';
      if (!(remaining === '0' || retryAfter || /rate limit/i.test(said))) throw new WrappedError('github', `GitHub refused a request (status ${res.status}).${token ? ' The token may not be allowed to read this: an organisation can refuse tokens, or require approving them first.' : ''}`);
      if (optional) return null;
      if (attempt >= RETRIES) throw new WrappedError('rate-limit', 'GitHub keeps refusing: the request limit is used up. Try again later.');
      limits.delete(bucket);
      // never hammer: at least 2 s, also when this computer's clock is ahead of GitHub's
      await pause(Math.max(now() + 2000, retryAfter ? now() + retryAfter : reset ? reset + 1000 : now() + 60_000));
    }
  }
  async function json<T>(path: string): Promise<T> {
    const res = await call(path);
    if (!res.ok) throw new WrappedError('github', `GitHub refused a request (status ${res.status}).`);
    return (await res.json()) as T;
  }

  /** One GraphQL question (token mode). `null`: GitHub will not answer it for this token. */
  async function graphql(body: string): Promise<GraphqlReply['data'] | null> {
    for (let attempt = 0; attempt <= RETRIES; attempt++) {
      const res = await call('/graphql', false, body);
      if (!res.ok) return null;
      const reply = (await res.json()) as GraphqlReply;
      if (!reply.errors?.some((e) => e.type === 'RATE_LIMITED')) return reply.data ?? null;
      const reset = Number(res.headers.get('x-ratelimit-reset') ?? 0) * 1000;
      limits.delete('graphql');
      await pause(Math.max(now() + 2000, reset ? reset + 1000 : now() + 60_000));
    }
    throw new WrappedError('rate-limit', 'GitHub keeps refusing: the request limit is used up. Try again later.');
  }

  // ---- profile: without it there is nothing to show, so its failures are thrown ----
  report('profile');
  const res = await call(`/users/${encodeURIComponent(login)}`);
  if (res.status === 404) throw new WrappedError('unknown-user', `GitHub has no user called “${login}”.`);
  if (!res.ok) throw new WrappedError('github', `GitHub refused a request (status ${res.status}).`);
  const user = (await res.json()) as { login: string; name: string | null; type: string; avatar_url: string; created_at: string; followers: number };
  if (user.type !== 'User') {
    throw new WrappedError('not-a-person', `“${user.login}” is ${user.type === 'Organization' ? 'an organisation' : 'a bot account'}. Wrapped is for a person.`);
  }

  const name = user.login;
  data = {
    login: name,
    year,
    profile: { login: name, name: user.name, avatarUrl: user.avatar_url, createdAt: user.created_at, followers: user.followers },
    repos: [],
    commits: [],
    counts: noCounts(),
    previous: noCounts(),
    opened: [],
    sampled: false,
    monthlyHits: null,
    notices: [],
    stopped: null,
    ...(token ? { token: true, calendar: null } : {}),
  };
  const out: WrappedData = data;
  let copies = 0;
  let incomplete = false;

  const commitSearch = async (from: string, to: string, page: number, perPage = PER_PAGE): Promise<Search> => {
    const q = new URLSearchParams({ q: `author:${name} author-date:${from}..${to}`, sort: 'author-date', order: 'asc', per_page: String(perPage), page: String(page) });
    const found = await json<Search>(`/search/commits?${q}`);
    incomplete ||= found.incomplete_results;
    return found;
  };
  const keep = (items: SearchCommit[]) => {
    for (const item of items) {
      fetched++;
      const repo = item.repository.full_name;
      // with a token, a repository that does not say it is public is taken to be private
      const open = token ? item.repository.private === false : item.repository.private !== true;
      const known = hits.get(item.sha);
      if (known && open) known.open.add(repo);
      if (known) {
        copies++;
        if (!known.repos.includes(repo)) known.repos.push(repo);
      } else {
        hits.set(item.sha, { at: item.commit.author.date, message: item.commit.message.split('\n', 1)[0].slice(0, 200), merge: (item.parents?.length ?? 1) > 1, repos: [repo], open: new Set(open ? [repo] : []) });
      }
    }
    report('commits');
  };

  /** Pull requests and issues: the count, and with `dates` the days of up to 100 of them (for the calendar, same request). */
  const count = async (query: string, dates?: string[]): Promise<number | null> => {
    const res = await call(`/search/issues?${new URLSearchParams({ q: `author:${name} ${query}`, per_page: dates ? String(PER_PAGE) : '1' })}`);
    // 422: GitHub will not search some accounts (hidden activity)
    if (res.status === 422) return null;
    if (!res.ok) throw new WrappedError('github', `GitHub refused a request (status ${res.status}).`);
    const found = (await res.json()) as { total_count: number; items?: { created_at?: string }[] };
    for (const item of found.items ?? []) if (item.created_at) dates?.push(item.created_at.slice(0, 10));
    return found.total_count;
  };
  const countIssues = async (into: Counts, y: number, dates?: string[]) => {
    const range = `${y}-01-01..${y}-12-31`;
    into.prsOpened = await count(`type:pr created:${range}`, dates);
    into.prsMerged = await count(`type:pr is:merged merged:${range}`);
    into.issues = await count(`type:issue created:${range}`, dates);
    report('totals');
  };

  const readCommits = async (first: Search) => {
    const yearHits = first.total_count;
    total = Math.min(yearHits, COMMIT_CAP);
    out.sampled = yearHits > COMMIT_CAP;
    if (out.sampled) out.notices.push(`${yearHits} commits is more than the ${COMMIT_CAP} that are read one by one: the totals are GitHub’s own, the habits come from a sample spread over the year.`);
    const pages = (n: number) => Math.ceil(Math.min(n, SEARCH_CEILING) / PER_PAGE);
    if (yearHits <= SEARCH_CEILING) {
      keep(first.items);
      for (let p = 2; p <= pages(yearHits); p++) keep((await commitSearch(`${year}-01-01`, `${year}-12-31`, p)).items);
      return;
    }
    // too many for one search: ask month by month, and halve any window that is still too full
    const windows: Window[] = [];
    out.monthlyHits = Array<number>(12).fill(0);
    const open = async (from: number, to: number, month: number): Promise<void> => {
      const found = await commitSearch(day(from), day(to), 1);
      // a sample needs no splitting: the month's own count is exact, and its first pages are enough
      if (!out.sampled && found.total_count > SEARCH_CEILING && to > from) {
        const mid = from + Math.floor((to - from) / DAY_MS / 2) * DAY_MS;
        await open(from, mid, month);
        await open(mid + DAY_MS, to, month);
        return;
      }
      if (!out.sampled && found.total_count > SEARCH_CEILING) out.notices.push(`${day(from)} has more than ${SEARCH_CEILING} commits; only the first ${SEARCH_CEILING} can be read.`);
      out.monthlyHits![month] += found.total_count;
      windows.push({ from: day(from), to: day(to), hits: found.total_count });
      keep(found.items);
    };
    for (let m = 0; m < 12; m++) await open(Date.UTC(year, m, 1), Date.UTC(year, m + 1, 0), m);
    // then one more page from every window in turn
    for (let p = 2; p <= SEARCH_CEILING / PER_PAGE; p++) {
      for (const w of windows) {
        if (out.sampled && fetched >= COMMIT_CAP) return;
        if (p <= pages(w.hits)) keep((await commitSearch(w.from, w.to, p)).items);
      }
    }
  };

  /** GitHub's own calendar, and the repositories as the token sees them. Reports whether the latter came. */
  const readWithToken = async (): Promise<boolean> => {
    report('calendar');
    const found = readCalendar(await graphql(calendarQuery(name, year)));
    if (!found) {
      out.notices.push('This token may not read the contribution calendar, so the calendar is rebuilt from commits, pull requests and issues, and there are no reviews. See how to make a token.');
      return false;
    }
    out.calendar = found.calendar;
    const own = found.viewer.toLowerCase() === name.toLowerCase();
    if (!own) out.notices.push(`The token is not ${name}’s own: GitHub shows it no more of ${name}’s private work than it shows anyone, apart from repositories you both can see.`);
    else if (found.calendar.restricted > 0) {
      out.notices.push(`${found.calendar.restricted} contributions are in repositories this token cannot see into: the calendar counts them, the repository and habit slides do not. Give the token access to more repositories to include them.`);
    }
    const repos = new Map<string, Repo>();
    let after: string | null = null;
    for (let page = 1; page <= REPO_PAGES; page++) {
      const data: GraphqlReply['data'] | null = await graphql(repositoriesQuery(name, after));
      const list = data?.user?.repositories;
      if (!list) return false;
      for (const node of list.nodes) repos.set(node.nameWithOwner, readRepo(node, name));
      report('repos');
      if (!list.pageInfo.hasNextPage) break;
      after = list.pageInfo.endCursor;
    }
    for (const repo of found.contributed) repos.set(repo.nameWithOwner, readRepo(repo, name));
    out.repos = [...repos.values()];
    return true;
  };

  try {
    const listed = token ? await readWithToken() : false;
    // ---- the totals first: cheap, and enough to show something if the rest is cut short ----
    report('totals');
    const first = await commitSearch(`${year}-01-01`, `${year}-12-31`, 1);
    out.counts.commitHits = first.total_count;
    report('totals');
    await countIssues(out.counts, year, out.opened);
    out.previous.commitHits = (await commitSearch(`${year - 1}-01-01`, `${year - 1}-12-31`, 1, 1)).total_count;
    await countIssues(out.previous, year - 1);

    for (let page = 1; !listed && page <= REPO_PAGES; page++) {
      const list = await json<ApiRepo[]>(`/users/${name}/repos?type=owner&sort=pushed&per_page=${PER_PAGE}&page=${page}`);
      out.repos.push(...list.map((r) => toRepo(r, name)));
      report('repos');
      if (list.length < PER_PAGE) break;
    }

    await readCommits(first);
    await readLanguages();
  } catch (e) {
    out.stopped = signal?.aborted
      ? { kind: 'stopped', message: 'Stopped before everything was fetched.' }
      : e instanceof WrappedError
        ? { kind: e.kind, message: e.message }
        : { kind: 'github', message: scrub(`Something went wrong while reading from GitHub: ${(e as Error).message}`, token) };
  }

  async function readLanguages() {
    const listed = new Set(out.repos.map((r) => r.fullName));
    const by = new Map<string, number>();
    for (const c of settle(hits, name)) if (!listed.has(c.repo)) by.set(c.repo, (by.get(c.repo) ?? 0) + 1);
    const wanted = [...by].sort((a, b) => b[1] - a[1]).slice(0, LANGUAGE_LOOKUPS);
    if (by.size > wanted.length) out.notices.push(`Languages were looked up for ${wanted.length} of the ${by.size} other repositories.`);
    for (const [full] of wanted) {
      // a renamed repository redirects, which a request with a token refuses to follow
      const res = await call(`/repos/${full}`, true).catch((e: unknown) => {
        if (signal?.aborted || !token) throw e;
        return undefined;
      });
      if (res === undefined) continue;
      if (!res) {
        out.notices.push('GitHub’s limit was reached, so some repositories have no language.');
        return;
      }
      if (res.ok) out.repos.push(toRepo((await res.json()) as ApiRepo, name));
      report('languages');
    }
  }

  if (copies > 0) out.notices.push(`${copies} search results were copies of commits in other repositories; each commit is counted once.`);
  if (incomplete) out.notices.push('GitHub said some search results may be missing.');
  return snapshot()!;
}

function toRepo(r: ApiRepo, login: string): Repo {
  return { ...(r.private ? { private: true } : {}), fullName: r.full_name, language: r.language, stars: r.stargazers_count, createdAt: r.created_at, fork: r.fork, own: r.owner.login.toLowerCase() === login.toLowerCase() };
}
