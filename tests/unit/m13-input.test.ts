import { describe, expect, it } from 'vitest';
import { parseLogin } from '../../src/core/wrapped/input';

describe('parseLogin', () => {
  it.each([
    'fixture-mira',
    '  fixture-mira  ',
    '@fixture-mira',
    'github.com/fixture-mira',
    'www.github.com/fixture-mira/',
    'https://github.com/fixture-mira',
    'http://github.com/fixture-mira?tab=repositories',
    'HTTPS://GitHub.com/fixture-mira/#start',
  ])('reads %j', (raw) => {
    expect(parseLogin(raw)).toEqual({ ok: true, login: 'fixture-mira' });
  });

  it.each([
    ['', /Enter a GitHub username/],
    ['https://github.com/fixture-mira/tidepool', /repository.*“fixture-mira”/],
    ['fixture-mira/tidepool', /repository.*“fixture-mira”/],
    ['https://github.com/orgs/northwind-labs', /organisation/],
    ['https://gitlab.com/someone', /not on github\.com/],
    ['https://github.com/', /no username/],
    ['github.com/settings', /not a person/],
    ['dependabot[bot]', /bot/],
    ['two words', /not a valid/],
    ['under_score', /not a valid/],
    ['-dash', /not a valid/],
    ['a'.repeat(40), /not a valid/],
  ])('explains why %j will not do', (raw, message) => {
    const r = parseLogin(raw);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(message);
  });
});
