// The only door out of amoeba (D51). Every request to another origin goes through this file, only to the two
// GitHub hosts below, and only for GitHub Wrapped. tests/unit/m13-net.test.ts fails if any other file in src/
// makes a network call or names another origin.
import { WrappedError, type RequestOptions } from '../core/wrapped/types';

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

/**
 * The profile picture as something a canvas can draw and still be exported (CORS-clean). `null` when the address is
 * not one of GitHub's, or the picture does not arrive: the story then shows initials instead.
 */
export function loadAvatar(url: string | null): Promise<HTMLImageElement | null> {
  const src = avatarSrc(url);
  if (!src) return Promise.resolve(null);
  return new Promise((done) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
    img.onload = () => done(img);
    img.onerror = () => done(null);
    setTimeout(() => done(null), 3000);
    img.src = src;
  });
}

// A request stopped by a Content-Security-Policy fails exactly like a lost connection; only this event tells them apart.
let policyBlocked = false;
if (typeof document !== 'undefined') {
  document.addEventListener('securitypolicyviolation', (e) => {
    if (e.effectiveDirective === 'connect-src' && allowed(e.blockedURI.endsWith('/') ? e.blockedURI : `${e.blockedURI}/`)) policyBlocked = true;
  });
}

export async function githubFetch(url: string, init: RequestOptions = {}): Promise<Response> {
  if (!allowed(url)) throw new Error(`Refused: ${url} is not a GitHub address amoeba may contact.`);
  // the token is for the API only, never the picture host; a request that carries it follows no redirect
  const token = new URL(url).origin === API_ROOT ? init.token : undefined;
  const headers: Record<string, string> = { Accept: 'application/vnd.github+json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (init.body) headers['Content-Type'] = 'application/json';
  policyBlocked = false;
  try {
    // no cookies, not cached, and GitHub is not told which page asked
    return await fetch(url, {
      signal: init.signal,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      headers,
      ...(init.body ? { method: 'POST', body: init.body } : {}),
      ...(token ? { redirect: 'error' as const, cache: 'no-store' as const } : {}),
    });
  } catch (e) {
    if (init.signal?.aborted) throw e;
    // the browser's own error is never passed on: it can quote a header
    await new Promise((r) => setTimeout(r, 50)); // the violation event arrives just after the failure
    if (policyBlocked) throw new WrappedError('blocked', 'This site’s security policy does not allow contacting GitHub.');
    if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new WrappedError('offline', 'You are offline.');
    throw new WrappedError('offline', 'GitHub could not be reached. Check your connection, or whether something in the browser blocks api.github.com.');
  }
}
