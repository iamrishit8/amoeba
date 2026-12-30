// Personalities: the invented users get the one their planted habits call for, with the number behind it.
import { describe, expect, it } from 'vitest';
import { PERSONAS } from '../../src/core/wrapped/data/personas';
import { computeMetrics } from '../../src/core/wrapped/metrics';
import { pickPersona } from '../../src/core/wrapped/persona';
import { LATER, commit, fixtureMetrics, makeData } from '../wrapped-data';

const days = (n: number, time: string, message = 'work', step = 1, from = 6) =>
  Array.from({ length: n }, (_, i) => commit(`${new Date(Date.UTC(2025, 0, from) + i * step * 86_400_000).toISOString().slice(0, 10)}T${time}:00+00:00`, `${message} ${i}`));
const of = (commits: ReturnType<typeof days>, over = {}) => pickPersona(computeMetrics(makeData({ commits, ...over }), LATER));

describe('personality', () => {
  it('has twelve, each with its own name', () => {
    const all = Object.values(PERSONAS);
    expect(all).toHaveLength(12);
    expect(new Set(all.map((p) => p.name)).size).toBe(12);
  });

  it('night owl is the Midnight Refactorer, with the share behind it', async () => {
    // every commit is at night (100% over a bar of 30% beats a 40-day streak over 21)
    expect(pickPersona(await fixtureMetrics('nightowl'))).toMatchObject({ name: 'Midnight Refactorer', evidence: '100% of your commits were made between 10 pm and 5 am', conf: 'heuristic' });
  });

  it('a quiet year gets the kind one', async () => {
    expect(pickPersona(await fixtureMetrics('quiet'))).toMatchObject({ name: 'Quiet Gardener', evidence: '6 contributions, each one planted with care' });
  });

  it('knows an early bird, a weekend warrior and a bug hunter', () => {
    expect(of(days(40, '06:30', 'work', 2)).name).toBe('Early Bird');
    expect(of(days(40, '12:00', 'work', 7, 4)).name).toBe('Weekend Warrior'); // 4 January 2025 is a Saturday
    expect(of(days(40, '12:00', 'fix crash', 2), { repos: [] }).name).toBe('Bug Hunter');
  });

  it('does not judge habits from too few commits, and falls back to Steady Builder', () => {
    // 10 night commits are under the sample of 20
    const few = of(days(10, '02:00', 'work', 9), { counts: { commitHits: 10, prsOpened: 30, prsMerged: 5, issues: 0 } });
    expect(few).toMatchObject({ name: 'Steady Builder', evidence: '40 contributions, spread across your year' });
  });
});
