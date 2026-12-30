// The invented profile behind "See an example" (M13 6.1): no person, no repository and no number in it is real. It is
// built here and run through the same metrics as a fetched year, so the example cannot show something a real story
// could not. Nothing about it needs the network. The same values every time.
import { computeMetrics, type Metrics } from '../metrics';
import type { Commit, Repo, WrappedData } from '../types';

const YEAR = 2025;
const LOGIN = 'example-coder';
const DAY = 86_400_000;

const REPOS: [name: string, language: string, stars: number, created: string, share: number][] = [
  [`${LOGIN}/lighthouse`, 'TypeScript', 214, '2025-01-18', 38],
  [`${LOGIN}/paper-kite`, 'Rust', 57, '2025-04-02', 22],
  [`${LOGIN}/field-notes`, 'TypeScript', 12, '2022-06-10', 14],
  [`${LOGIN}/dotfiles`, 'Shell', 3, '2021-02-01', 8],
  ['example-org/harbour', 'Go', 1280, '2020-09-14', 12],
  [`${LOGIN}/tiny-synth`, 'Python', 31, '2025-10-05', 6],
];
const MESSAGES = [
  'add tide table view', 'fix flaky cache test', 'refactor the parser', 'fix: off by one in paging', 'docs: explain the setup',
  'make search faster', 'wip', 'fix login redirect', 'add dark mode', 'remove dead code', 'tidy the build', 'add retry with backoff',
  'fix', 'rename things so they make sense', 'ship it', 'update dependencies',
];
/** Mostly evenings, some nights, a few mornings. */
const HOURS = [21, 22, 20, 23, 14, 21, 0, 19, 22, 10, 21, 16, 23, 1, 20, 9];

const pad = (n: number) => String(n).padStart(2, '0');

function exampleData(): WrappedData {
  // a small fixed generator (Lehmer), so the year looks lived in and never changes
  let seed = 20250101;
  const next = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
  const bag = REPOS.flatMap(([repo, , , , share]) => new Array<string>(share).fill(repo));
  const commits: Commit[] = [];
  const opened: string[] = [];
  const jan1 = Date.UTC(YEAR, 0, 1);
  for (let i = 0; i < 365; i++) {
    const day = new Date(jan1 + i * DAY).toISOString().slice(0, 10);
    const month = Number(day.slice(5, 7));
    const streak = i >= 272 && i < 303; // one long run in the autumn
    const holiday = i >= 212 && i < 224;
    const busy = month === 3 || month === 10 ? 3 : 0;
    let n = holiday ? 0 : streak ? 2 + next(6) : next(10) < 4 ? 0 : 1 + next(3 + busy);
    if (day === `${YEAR}-10-17`) n = 19;
    for (let k = 0; k < n; k++) {
      const at = `${day}T${pad(HOURS[next(HOURS.length)])}:${pad(next(60))}:${pad(k % 60)}+01:00`;
      commits.push({ sha: `example-${commits.length}`, at, message: MESSAGES[next(MESSAGES.length)], repo: bag[next(bag.length)], merge: false });
    }
    if (n > 0 && next(9) === 0) opened.push(day);
  }
  const repos: Repo[] = REPOS.map(([fullName, language, stars, created]) => ({
    fullName, language, stars, createdAt: `${created}T12:00:00Z`, fork: false, own: fullName.startsWith(`${LOGIN}/`),
  }));
  return {
    login: LOGIN,
    year: YEAR,
    profile: { login: LOGIN, name: 'Alex Example', avatarUrl: '', createdAt: '2021-01-15T00:00:00Z', followers: 128 },
    repos,
    commits,
    counts: { commitHits: commits.length, prsOpened: 64, prsMerged: 55, issues: 23 },
    previous: { commitHits: Math.round(commits.length * 0.64), prsOpened: 31, prsMerged: 24, issues: 15 },
    opened,
    sampled: false,
    monthlyHits: null,
    notices: [],
    stopped: null,
  };
}

/** The example year, as finished metrics. `now` is fixed so it is never "so far". */
export const exampleMetrics = (): Metrics => computeMetrics(exampleData(), Date.UTC(YEAR + 1, 5, 1));
