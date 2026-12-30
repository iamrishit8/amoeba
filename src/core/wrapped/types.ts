// Shared shapes of GitHub Wrapped. Kept apart from core/types.ts: nothing here is part of a code analysis.

/** The part of `fetch` the GitHub reader needs, passed in so Node tests can answer instead of GitHub. */
export type Fetch = (url: string, init?: { signal?: AbortSignal }) => Promise<Response>;

export type ProblemKind =
  | 'unknown-user'
  | 'not-a-person'
  | 'rate-limit'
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
