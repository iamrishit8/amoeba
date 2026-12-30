// The two GraphQL questions token mode asks (GraphQL needs a token) and how their answers are read. The field names
// follow GitHub’s published schema (checked on 2026-12-31); no token exists for a live check.
import type { Calendar, Repo } from './types';

const REPO = `fragment R on Repository {
  nameWithOwner
  isPrivate
  isFork
  stargazerCount
  createdAt
  owner { login }
  primaryLanguage { name }
  languages(first: 10, orderBy: { field: SIZE, direction: DESC }) { edges { size node { name } } }
}`;

export const CALENDAR_QUERY = `query Year($login: String!, $from: DateTime!, $to: DateTime!, $previousFrom: DateTime!, $previousTo: DateTime!) {
  viewer { login }
  user(login: $login) {
    year: contributionsCollection(from: $from, to: $to) {
      contributionCalendar { totalContributions weeks { contributionDays { date contributionCount } } }
      totalPullRequestReviewContributions
      restrictedContributionsCount
      commitContributionsByRepository(maxRepositories: 100) { repository { ...R } }
    }
    before: contributionsCollection(from: $previousFrom, to: $previousTo) {
      contributionCalendar { totalContributions }
    }
  }
}
${REPO}`;

export const REPOSITORIES_QUERY = `query Repositories($login: String!, $after: String) {
  user(login: $login) {
    repositories(first: 100, after: $after, ownerAffiliations: [OWNER], orderBy: { field: PUSHED_AT, direction: DESC }) {
      pageInfo { hasNextPage endCursor }
      nodes { ...R }
    }
  }
}
${REPO}`;

/** A contributions collection spans at most one year. */
export const calendarQuery = (login: string, year: number) =>
  JSON.stringify({
    query: CALENDAR_QUERY,
    variables: {
      login,
      from: `${year}-01-01T00:00:00Z`,
      to: `${year}-12-31T23:59:59Z`,
      previousFrom: `${year - 1}-01-01T00:00:00Z`,
      previousTo: `${year - 1}-12-31T23:59:59Z`,
    },
  });
export const repositoriesQuery = (login: string, after: string | null) => JSON.stringify({ query: REPOSITORIES_QUERY, variables: { login, after } });

export interface RepoNode {
  nameWithOwner: string;
  isPrivate: boolean;
  isFork: boolean;
  stargazerCount: number;
  createdAt: string;
  owner: { login: string };
  primaryLanguage: { name: string } | null;
  languages: { edges: { size: number; node: { name: string } }[] } | null;
}

interface Collection {
  contributionCalendar: { totalContributions: number; weeks?: { contributionDays: { date: string; contributionCount: number }[] }[] };
  totalPullRequestReviewContributions?: number;
  restrictedContributionsCount?: number;
  commitContributionsByRepository?: { repository: RepoNode | null }[];
}

export interface GraphqlReply {
  data?: {
    viewer?: { login: string };
    user?: {
      year?: Collection | null;
      before?: Collection | null;
      repositories?: { pageInfo: { hasNextPage: boolean; endCursor: string | null }; nodes: RepoNode[] };
    } | null;
  } | null;
  errors?: { type?: string; message?: string }[];
}

export function readRepo(r: RepoNode, login: string): Repo {
  return {
    fullName: r.nameWithOwner,
    language: r.primaryLanguage?.name ?? null,
    languages: r.languages?.edges.map((e) => ({ name: e.node.name, size: e.size })) ?? [],
    stars: r.stargazerCount,
    createdAt: r.createdAt,
    fork: r.isFork,
    own: r.owner.login.toLowerCase() === login.toLowerCase(),
    // anything not said to be public is treated as private
    ...(r.isPrivate === false ? {} : { private: true }),
  };
}

export function readCalendar(data: GraphqlReply['data'] | null): { viewer: string; calendar: Calendar; contributed: RepoNode[] } | null {
  const year = data?.user?.year;
  const before = data?.user?.before;
  if (!data?.viewer || !year?.contributionCalendar.weeks || !before) return null;
  return {
    viewer: data.viewer.login,
    calendar: {
      days: year.contributionCalendar.weeks.flatMap((w) => w.contributionDays.map((d) => ({ date: d.date, count: d.contributionCount }))),
      total: year.contributionCalendar.totalContributions,
      previousTotal: before.contributionCalendar.totalContributions,
      reviews: year.totalPullRequestReviewContributions ?? 0,
      restricted: year.restrictedContributionsCount ?? 0,
    },
    contributed: (year.commitContributionsByRepository ?? []).flatMap((c) => (c.repository ? [c.repository] : [])),
  };
}
