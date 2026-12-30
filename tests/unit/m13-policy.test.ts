// M13 6.5: the two policies in DEPLOY.md differ only in the GitHub hosts, and the host recipes carry the default one.
import { describe, expect, it } from 'vitest';
import { ALLOWED_HOSTS } from '../../src/net/github';
import { DEPLOY, policy } from '../policy';

describe('security policies in DEPLOY.md', () => {
  it('the default allows exactly the hosts the app may contact', () => {
    const connect = policy('csp').match(/connect-src ([^;]+);/)![1].split(' ');
    expect(connect).toEqual(["'self'", ...ALLOWED_HOSTS.map((h) => `https://${h}`)]);
  });

  it('Wrapped off names no other origin and is otherwise the same', () => {
    const off = policy('csp-wrapped-off');
    expect(off).not.toContain('https:');
    expect(policy('csp').replace(/ https:\/\/[^ ;]+/g, '')).toBe(off);
  });

  it('the Netlify and nginx recipes carry the default policy', () => {
    expect(DEPLOY.split(policy('csp')).length - 1).toBe(2);
  });
});
