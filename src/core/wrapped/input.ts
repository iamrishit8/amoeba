// Turns what someone types on the Wrapped page (a username or a profile link) into a GitHub login,
// or says in plain words why it cannot. Whether the account is a person or an organisation is only known later.

export type LoginInput = { ok: true; login: string } | { ok: false; error: string };

/** github.com/<these> are pages of GitHub itself, not people. */
const SITE_PAGES = new Set([
  'about', 'apps', 'collections', 'contact', 'enterprise', 'events', 'explore', 'features', 'join', 'login', 'marketplace',
  'new', 'notifications', 'pricing', 'pulls', 'issues', 'search', 'settings', 'sponsors', 'topics', 'trending',
]);

const fail = (error: string): LoginInput => ({ ok: false, error });

export function parseLogin(raw: string): LoginInput {
  let text = raw.trim();
  if (!text) return fail('Enter a GitHub username or a profile link.');

  const link = /^(?:(https?):\/\/)?(?:www\.)?([a-z0-9-]+(?:\.[a-z0-9-]+)+)(?::\d+)?(\/.*)?$/i.exec(text);
  if (link) {
    if (link[2].toLowerCase() !== 'github.com') return fail('That link is not on github.com. Enter a GitHub username or profile link.');
    const parts = (link[3] ?? '').split(/[?#]/)[0].split('/').filter(Boolean);
    if (parts.length === 0) return fail('That link has no username in it.');
    if (parts[0].toLowerCase() === 'orgs') return fail('That is an organisation. Wrapped is for a person.');
    if (parts.length > 1) return fail(`That is a link to a repository or a page inside it. Wrapped is for a person: enter just “${parts[0]}”.`);
    if (SITE_PAGES.has(parts[0].toLowerCase())) return fail('That is a GitHub page, not a person’s profile.');
    text = parts[0];
  } else {
    text = text.replace(/^@/, '').replace(/\/$/, '');
    if (/^[\w.-]+\/[\w.-]+$/.test(text)) return fail(`That looks like a repository. Wrapped is for a person: enter just “${text.split('/')[0]}”.`);
  }

  if (/\[bot\]$/i.test(text)) return fail('That is a bot account. Wrapped is for a person.');
  // letters, digits and hyphens, up to 39; some old accounts end in a hyphen or have two in a row
  if (!/^[a-z0-9][a-z0-9-]{0,38}$/i.test(text)) return fail('That is not a valid GitHub username: letters, digits and hyphens only, at most 39 characters.');
  return { ok: true, login: text };
}

export type ParsedToken = { ok: true; token: string | undefined } | { ok: false; error: string };

/** An optional token, as pasted. The error never repeats what was typed. */
export function parseToken(raw: string): ParsedToken {
  const token = raw.trim();
  if (!token) return { ok: true, token: undefined };
  // anything else would fail inside the browser, which may quote it in its own error message
  if (!/^[A-Za-z0-9_]{20,255}$/.test(token)) {
    return { ok: false, error: 'That does not look like a GitHub token: it is one unbroken piece of letters, digits and underscores, usually starting with github_pat_ or ghp_.' };
  }
  return { ok: true, token };
}

/** Removes a token from any text that is about to be shown or kept. */
export const scrub = (text: string, token: string | undefined) => (token ? text.split(token).join('[token]') : text);
