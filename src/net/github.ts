// The only door out of amoeba (D51). Every request to another origin goes through this file, only to the two
// GitHub hosts below, and only for GitHub Wrapped. tests/unit/m13-net.test.ts fails if any other file in src/
// makes a network call or names another origin.
import { WrappedError } from '../core/wrapped/types';

export const API_ROOT = 'https://api.github.com';
export const ALLOWED_HOSTS: readonly string[] = ['api.github.com', 'avatars.githubusercontent.com'];

function allowed(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && ALLOWED_HOSTS.includes(u.host);
  } catch {
    return false;
  }
}

/** A picture address that is safe to put in an <img>, or null. */
export const avatarSrc = (url: string | null | undefined): string | null => (url && allowed(url) ? url : null);

// A request stopped by a Content-Security-Policy fails exactly like a lost connection; only this event tells them apart.
let policyBlocked = false;
if (typeof document !== 'undefined') {
  document.addEventListener('securitypolicyviolation', (e) => {
    if (e.effectiveDirective === 'connect-src' && allowed(e.blockedURI.endsWith('/') ? e.blockedURI : `${e.blockedURI}/`)) policyBlocked = true;
  });
}

export async function githubFetch(url: string, init: { signal?: AbortSignal } = {}): Promise<Response> {
  if (!allowed(url)) throw new Error(`Refused: ${url} is not a GitHub address amoeba may contact.`);
  policyBlocked = false;
  try {
    // no cookies, and GitHub is not told which page asked
    return await fetch(url, { signal: init.signal, credentials: 'omit', referrerPolicy: 'no-referrer', headers: { Accept: 'application/vnd.github+json' } });
  } catch (e) {
    if (init.signal?.aborted) throw e;
    await new Promise((r) => setTimeout(r, 50)); // the violation event arrives just after the failure
    if (policyBlocked) throw new WrappedError('blocked', 'This site’s security policy does not allow contacting GitHub.');
    if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new WrappedError('offline', 'You are offline.');
    throw new WrappedError('offline', 'GitHub could not be reached. Check your connection, or whether something in the browser blocks api.github.com.');
  }
}
