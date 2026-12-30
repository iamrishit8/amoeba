// Reads one person's year from GitHub's REST API: profile, repositories, commits (split into date windows, because
// a search returns at most 1,000 results), pull request and issue counts, and last year's totals. `fetch` is passed
// in: the app gives `githubFetch` (the only door out, D51), tests give a pretend GitHub.
import { API_ROOT } from '../../net/github';
import { WrappedError, type Commit, type Counts, type Fetch, type Progress, type Repo, type WrappedData } from './types';

const PER_PAGE = 100;
/** A search shows only its first 1,000 results. */
const SEARCH_CEILING = 1000;
const REPO_PAGES = 3;
/** Repositories of others whose main language is looked up one by one. */
const LANGUAGE_LOOKUPS = 8;

export interface FetchOptions {
  fetch: Fetch;
  signal?: AbortSignal;
  /** Called after every step with the data gathered so far (a fresh, consistent copy on request). */
  onProgress?: (progress: Progress, snapshot: () => WrappedData) => void;
}

interface SearchCommit {
  sha: string;
  parents?: unknown[];
  commit: { author: { date: string }; message: string };
  repository: { full_name: string };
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
  owner: { login: string };
}

interface Hit {
  at: string;
  message: string;
  merge: boolean;
  repos: string[];
}

/** One commit per sha. A copy in the person's own repository wins, else the repository that holds most of their commits. */
function settle(hits: Map<string, Hit>, login: string): Commit[] {
  const weight = new Map<string, number>();
  for (const h of hits.values()) for (const r of h.repos) weight.set(r, (weight.get(r) ?? 0) + 1);
  const own = `${login.toLowerCase()}/`;
  const rank = (r: string) => (r.toLowerCase().startsWith(own) ? 1e9 : 0) + (weight.get(r) ?? 0);
  return [...hits]
    .map(([sha, h]) => ({ sha, at: h.at, message: h.message, merge: h.merge, repo: h.repos.reduce((best, r) => (rank(r) > rank(best) ? r : best)) }))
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
  const { fetch: ask, signal, onProgress } = options;

  async function call(path: string): Promise<Response> {
    signal?.throwIfAborted();
    const res = await ask(`${API_ROOT}${path}`, { signal });
    if (res.status === 403 || res.status === 429) throw new WrappedError('rate-limit', 'GitHub’s limit for anonymous requests is used up.');
    if (res.status >= 500) throw new WrappedError('github', `GitHub had a problem (status ${res.status}). Try again in a moment.`);
    return res;
  }
  async function json<T>(path: string): Promise<T> {
    const res = await call(path);
    if (!res.ok) throw new WrappedError('github', `GitHub refused a request (status ${res.status}).`);
    return (await res.json()) as T;
  }

  // ---- profile: without it there is nothing to show, so its failures are thrown ----
  onProgress?.({ step: 'profile', done: 0, total: null, waitingUntil: null }, () => data);
  const res = await call(`/users/${encodeURIComponent(login)}`);
  if (res.status === 404) throw new WrappedError('unknown-user', `GitHub has no user called “${login}”.`);
  if (!res.ok) throw new WrappedError('github', `GitHub refused a request (status ${res.status}).`);
  const user = (await res.json()) as { login: string; name: string | null; type: string; avatar_url: string; created_at: string; followers: number };
  if (user.type !== 'User') {
    throw new WrappedError('not-a-person', `“${user.login}” is ${user.type === 'Organization' ? 'an organisation' : 'a bot account'}. Wrapped is for a person.`);
  }

  const name = user.login;
  const data: WrappedData = {
    login: name,
    year,
    profile: { login: name, name: user.name, avatarUrl: user.avatar_url, createdAt: user.created_at, followers: user.followers },
    repos: [],
    commits: [],
    counts: noCounts(),
    previous: noCounts(),
    sampled: false,
    monthlyHits: null,
    notices: [],
    stopped: null,
  };
  const hits = new Map<string, Hit>();
  let fetched = 0;
  let copies = 0;
  let incomplete = false;
  let total: number | null = null;

  const snapshot = (): WrappedData => ({ ...data, commits: settle(hits, name), repos: [...data.repos], notices: [...data.notices], counts: { ...data.counts }, previous: { ...data.previous } });
  const report = (step: Progress['step']) => onProgress?.({ step, done: fetched, total, waitingUntil: null }, snapshot);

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
      const known = hits.get(item.sha);
      if (known) {
        copies++;
        if (!known.repos.includes(repo)) known.repos.push(repo);
      } else {
        hits.set(item.sha, { at: item.commit.author.date, message: item.commit.message.split('\n', 1)[0].slice(0, 200), merge: (item.parents?.length ?? 1) > 1, repos: [repo] });
      }
    }
    report('commits');
  };

  /** Pull requests and issues: only the count is needed. */
  const count = async (query: string): Promise<number | null> => {
    const res = await call(`/search/issues?${new URLSearchParams({ q: `author:${name} ${query}`, per_page: '1' })}`);
    // 422: GitHub will not search some accounts (hidden activity)
    if (res.status === 422) return null;
    if (!res.ok) throw new WrappedError('github', `GitHub refused a request (status ${res.status}).`);
    return ((await res.json()) as Search).total_count;
  };
  const countIssues = async (into: Counts, y: number) => {
    const range = `${y}-01-01..${y}-12-31`;
    into.prsOpened = await count(`type:pr created:${range}`);
    into.prsMerged = await count(`type:pr is:merged merged:${range}`);
    into.issues = await count(`type:issue created:${range}`);
    report('totals');
  };

  const readCommits = async (first: Search) => {
    const yearHits = first.total_count;
    total = yearHits;
    const pages = (n: number) => Math.ceil(Math.min(n, SEARCH_CEILING) / PER_PAGE);
    if (yearHits <= SEARCH_CEILING) {
      keep(first.items);
      for (let p = 2; p <= pages(yearHits); p++) keep((await commitSearch(`${year}-01-01`, `${year}-12-31`, p)).items);
      return;
    }
    // too many for one search: ask month by month, and halve any window that is still too full
    const windows: Window[] = [];
    data.monthlyHits = Array<number>(12).fill(0);
    const open = async (from: number, to: number, month: number): Promise<void> => {
      const found = await commitSearch(day(from), day(to), 1);
      if (found.total_count > SEARCH_CEILING && to > from) {
        const mid = from + Math.floor((to - from) / DAY_MS / 2) * DAY_MS;
        await open(from, mid, month);
        await open(mid + DAY_MS, to, month);
        return;
      }
      if (found.total_count > SEARCH_CEILING) data.notices.push(`${day(from)} has more than ${SEARCH_CEILING} commits; only the first ${SEARCH_CEILING} can be read.`);
      data.monthlyHits![month] += found.total_count;
      windows.push({ from: day(from), to: day(to), hits: found.total_count });
      keep(found.items);
    };
    for (let m = 0; m < 12; m++) await open(Date.UTC(year, m, 1), Date.UTC(year, m + 1, 0), m);
    // then one more page from every window in turn
    for (let p = 2; p <= SEARCH_CEILING / PER_PAGE; p++) {
      for (const w of windows) if (p <= pages(w.hits)) keep((await commitSearch(w.from, w.to, p)).items);
    }
  };

  try {
    // ---- the totals first: cheap, and enough to show something if the rest is cut short ----
    const first = await commitSearch(`${year}-01-01`, `${year}-12-31`, 1);
    data.counts.commitHits = first.total_count;
    report('totals');
    await countIssues(data.counts, year);
    data.previous.commitHits = (await commitSearch(`${year - 1}-01-01`, `${year - 1}-12-31`, 1, 1)).total_count;
    await countIssues(data.previous, year - 1);

    for (let page = 1; page <= REPO_PAGES; page++) {
      const list = await json<ApiRepo[]>(`/users/${name}/repos?type=owner&sort=pushed&per_page=${PER_PAGE}&page=${page}`);
      data.repos.push(...list.map((r) => toRepo(r, name)));
      report('repos');
      if (list.length < PER_PAGE) break;
    }

    await readCommits(first);
    await readLanguages();
  } catch (e) {
    data.stopped = signal?.aborted
      ? { kind: 'stopped', message: 'Stopped before everything was fetched.' }
      : e instanceof WrappedError
        ? { kind: e.kind, message: e.message }
        : { kind: 'github', message: `Something went wrong while reading from GitHub: ${(e as Error).message}` };
  }

  async function readLanguages() {
    const listed = new Set(data.repos.map((r) => r.fullName));
    const by = new Map<string, number>();
    for (const c of settle(hits, name)) if (!listed.has(c.repo)) by.set(c.repo, (by.get(c.repo) ?? 0) + 1);
    const wanted = [...by].sort((a, b) => b[1] - a[1]).slice(0, LANGUAGE_LOOKUPS);
    if (by.size > wanted.length) data.notices.push(`Languages were looked up for ${wanted.length} of the ${by.size} other repositories.`);
    for (const [full] of wanted) {
      const res = await call(`/repos/${full}`);
      if (res.ok) data.repos.push(toRepo((await res.json()) as ApiRepo, name));
      report('languages');
    }
  }

  if (copies > 0) data.notices.push(`${copies} search results were copies of commits in other repositories; each commit is counted once.`);
  if (incomplete) data.notices.push('GitHub said some search results may be missing.');
  return snapshot();
}

function toRepo(r: ApiRepo, login: string): Repo {
  return { fullName: r.full_name, language: r.language, stars: r.stargazers_count, createdAt: r.created_at, fork: r.fork, own: r.owner.login.toLowerCase() === login.toLowerCase() };
}
