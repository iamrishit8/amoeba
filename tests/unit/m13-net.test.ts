// D51: one file may talk to another origin. These tests keep it that way.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { avatarSrc, githubFetch } from '../../src/net/github';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const DOOR = 'src/net/github.ts';
/** Same-origin loads of bundled assets. */
const SAME_ORIGIN_FETCH = new Set(['src/workers/analysis.worker.ts']);
/** XML namespaces are names, not addresses anyone contacts. */
const NAMES = /^http:\/\/www\.w3\.org\//;

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : [p];
  });
}
const sources = [...files(join(ROOT, 'src')), join(ROOT, 'index.html'), ...files(join(ROOT, 'public')).filter((f) => f.endsWith('theme-boot.js'))]
  .filter((f) => /\.(tsx?|css|html|js)$/.test(f))
  .map((f) => ({ file: relative(ROOT, f).replace(/\\/g, '/'), text: readFileSync(f, 'utf8') }));

const CALLS = /(?<![\w$.'"`])fetch\s*\(|\b(?:window|self|globalThis)\.fetch\b|\b(?:XMLHttpRequest|WebSocket|EventSource|RTCPeerConnection)\b|\bsendBeacon\b|\bimportScripts\s*\(|\bnew Image\s*\(/;

describe('only one door out', () => {
  it('no other file makes a network call', () => {
    const offenders = sources.filter((s) => s.file !== DOOR && !SAME_ORIGIN_FETCH.has(s.file) && CALLS.test(s.text)).map((s) => s.file);
    expect(offenders).toEqual([]);
  });

  it('no other file names another origin', () => {
    const offenders = sources
      .filter((s) => s.file !== DOOR)
      .flatMap((s) => (s.text.match(/\b(?:https?|wss?):\/\/[a-z0-9][\w./-]*/gi) ?? []).filter((u) => !NAMES.test(u)).map((u) => `${s.file}: ${u}`));
    expect(offenders).toEqual([]);
  });

  afterEach(() => vi.unstubAllGlobals());

  it('refuses every other address without asking the network', async () => {
    const spy = vi.fn();
    vi.stubGlobal('fetch', spy);
    for (const url of ['https://example.com/x', 'http://api.github.com/users/a', 'https://api.github.com.evil.test/', 'https://evil.test/?u=https://api.github.com', '/relative']) {
      await expect(githubFetch(url)).rejects.toThrow(/Refused/);
    }
    expect(spy).not.toHaveBeenCalled();
  });

  it('sends no cookies and no referrer, and reports an unreachable GitHub', async () => {
    const spy = vi.fn().mockResolvedValueOnce(new Response('{}')).mockRejectedValueOnce(new TypeError('Failed to fetch'));
    vi.stubGlobal('fetch', spy);
    await githubFetch('https://api.github.com/users/a');
    expect(spy.mock.calls[0][1]).toMatchObject({ credentials: 'omit', referrerPolicy: 'no-referrer' });
    await expect(githubFetch('https://api.github.com/users/a')).rejects.toMatchObject({ kind: 'offline' });
  });

  it('only lets GitHub pictures through', () => {
    expect(avatarSrc('https://avatars.githubusercontent.com/u/1?v=4')).toBeTruthy();
    expect(avatarSrc('https://example.com/a.png')).toBeNull();
    expect(avatarSrc(null)).toBeNull();
  });
});
