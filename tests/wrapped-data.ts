// Hand-built WrappedData for the Wrapped tests, where a case needs exact control that a GitHub fixture does not give.
import { fetchYear } from '../src/core/wrapped/github';
import { computeMetrics } from '../src/core/wrapped/metrics';
import type { Commit, WrappedData } from '../src/core/wrapped/types';
import { loadTruth, loadUser, mockGitHub } from './wrapped-mock';

/** A "now" after every fixture year, so no test depends on the day it runs. */
export const LATER = Date.parse('2030-06-01T00:00:00Z');

export async function fixtureData(name: string): Promise<WrappedData> {
  const truth = loadTruth<{ login: string; year: number }>(name);
  return fetchYear(truth.login, truth.year, { fetch: mockGitHub(loadUser(name)).fetch });
}
export const fixtureMetrics = async (name: string) => computeMetrics(await fixtureData(name), LATER);

export function commit(at: string, message = 'work on it', repo = 'fixture-ada/engine', merge = false): Commit {
  return { sha: `${at}|${message}|${repo}`, at, message, repo, merge };
}

export function makeData(over: Partial<WrappedData> = {}): WrappedData {
  const commits = over.commits ?? [];
  return {
    login: 'fixture-ada',
    year: 2025,
    profile: { login: 'fixture-ada', name: 'Ada', avatarUrl: '', createdAt: '2019-01-01T00:00:00Z', followers: 1 },
    repos: [],
    commits,
    counts: { commitHits: commits.length, prsOpened: 0, prsMerged: 0, issues: 0 },
    previous: { commitHits: 0, prsOpened: 0, prsMerged: 0, issues: 0 },
    opened: [],
    sampled: false,
    monthlyHits: null,
    notices: [],
    stopped: null,
    ...over,
  };
}
