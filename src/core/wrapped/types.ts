// Shared shapes of GitHub Wrapped. Kept apart from core/types.ts: nothing here is part of a code analysis.

export interface Profile {
  login: string;
  name: string | null;
  avatarUrl: string;
  createdAt: string;
  followers: number;
}

export interface Repo {
  fullName: string;
  language: string | null;
  stars: number;
  createdAt: string | null;
  fork: boolean;
  /** Owned by the person the story is about. */
  own: boolean;
  /** Token mode: not visible to everyone, so its name is hidden unless asked for. */
  private?: boolean;
  /** Token mode: bytes per language. */
  languages?: { name: string; size: number }[];
}

export interface Commit {
  sha: string;
  /** ISO time as GitHub gives it: it keeps the author's UTC offset, or ends in Z when that is unknown. */
  at: string;
  /** First line of the message. */
  message: string;
  repo: string;
  merge: boolean;
  /** Token mode: every copy of it is in a private repository. */
  private?: boolean;
}

/** What GitHub's search reports for one year. `null` = it would not say. */
export interface Counts {
  /** Search hits: the same commit counts once for every repository that carries a copy. */
  commitHits: number | null;
  prsOpened: number | null;
  prsMerged: number | null;
  issues: number | null;
}

/** What only a token can ask for: GitHub's own contribution calendar (GraphQL). */
export interface Calendar {
  days: { date: string; count: number }[];
  total: number;
  previousTotal: number;
  reviews: number;
  /** Counted in the calendar, but in repositories the token cannot see into. */
  restricted: number;
}

/** Everything fetched for one person and one year. */
export interface WrappedData {
  login: string;
  year: number;
  profile: Profile;
  repos: Repo[];
  /** One entry per commit (copies removed), oldest first. */
  commits: Commit[];
  counts: Counts;
  previous: Counts;
  /** Day (YYYY-MM-DD, UTC) of each pull request and issue opened in the year: the first 100 of each kind. */
  opened: string[];
  /** More commits than are fetched one by one: `commits` is a sample spread over the year. */
  sampled: boolean;
  /** Search hits per month, when the year had to be asked for month by month. */
  monthlyHits: number[] | null;
  notices: string[];
  /** Why fetching ended early; `null` when it finished. */
  stopped: { kind: ProblemKind; message: string } | null;
  /** A token was used. */
  token?: boolean;
  calendar?: Calendar | null;
}

export type Step = 'profile' | 'calendar' | 'totals' | 'repos' | 'commits' | 'languages';

export interface Progress {
  step: Step;
  /** Commits fetched and how many will be (null until known). */
  done: number;
  total: number | null;
  /** Set while waiting for GitHub's rate limit to reset (epoch ms). */
  waitingUntil: number | null;
}

/** The part of `fetch` the GitHub reader needs, passed in so Node tests can answer instead of GitHub. */
export type Fetch = (url: string, init?: RequestOptions) => Promise<Response>;

export interface RequestOptions {
  signal?: AbortSignal;
  /** A GitHub token, held in memory only (D60). Sent as a header, to api.github.com and nowhere else. */
  token?: string;
  /** With a body the request is a POST (GraphQL). */
  body?: string;
}

export type ProblemKind =
  | 'unknown-user'
  | 'not-a-person'
  | 'rate-limit'
  | 'bad-token'
  | 'offline'
  | 'blocked'
  | 'github'
  | 'stopped';

/** A failure the Wrapped page can explain in plain words. */
export class WrappedError extends Error {
  constructor(
    public kind: ProblemKind,
    message: string,
  ) {
    super(message);
    this.name = 'WrappedError';
  }
}
