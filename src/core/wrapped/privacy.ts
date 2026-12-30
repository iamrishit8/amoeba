// Private repositories (token mode): their names are taken out of the metrics themselves, so that whatever is drawn,
// listed, saved or exported from the result cannot contain them. Their commit messages never get this far (metrics.ts).
import { COPY } from './data/copy';
import type { Metrics } from './metrics';

/** Is there a private name in here that could be shown? */
export function hasPrivateNames(m: Metrics): boolean {
  return !m.redacted && (m.topRepos.value.some((r) => r.private) || !!m.openSource.value?.private?.length || !!m.newRepos.value?.mostStarred?.private);
}

export function redact(m: Metrics): Metrics {
  if (!hasPrivateNames(m)) return m;
  const name = COPY.privateRepo;
  const open = m.openSource.value;
  const star = m.newRepos.value?.mostStarred;
  return {
    ...m,
    redacted: true,
    topRepos: { ...m.topRepos, value: m.topRepos.value.map((r) => (r.private ? { ...r, name, fullName: name } : r)) },
    openSource: { ...m.openSource, value: open && { count: open.count, commits: open.commits, repos: open.repos.map((r) => (open.private?.includes(r) ? name : r)) } },
    newRepos: star?.private ? { ...m.newRepos, value: { count: m.newRepos.value!.count, mostStarred: { ...star, name } } } : m.newRepos,
  };
}
