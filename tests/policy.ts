// The two security policies, read from docs/DEPLOY.md so the guide and the tests cannot drift apart.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const DEPLOY = readFileSync(fileURLToPath(new URL('../docs/DEPLOY.md', import.meta.url)), 'utf8');

/** `csp` is the default (GitHub Wrapped works); `csp-wrapped-off` lets nothing reach another origin. */
export function policy(block: 'csp' | 'csp-wrapped-off'): string {
  const m = DEPLOY.match(new RegExp(`\\n\x60\x60\x60${block}\\n([\\s\\S]*?)\\n\x60\x60\x60`));
  if (!m) throw new Error(`docs/DEPLOY.md has no ${block} block`);
  return m[1].split('\n').map((l) => l.trim()).filter(Boolean).join(' ');
}
