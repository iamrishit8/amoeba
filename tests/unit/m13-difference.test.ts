// "What makes each one different": the same input gives the same story, and 200 invented people do not look or
// sound like each other.
import { describe, expect, it } from 'vitest';
import { buildWrapped, type Wrapped } from '../../src/core/wrapped/build';
import { rng, pick } from '../../src/core/wrapped/identity';
import { computeMetrics } from '../../src/core/wrapped/metrics';
import type { WrappedData } from '../../src/core/wrapped/types';
import { LATER, commit, makeData } from '../wrapped-data';

const LANGUAGES = ['TypeScript', 'Python', 'Rust', 'Go', 'Java', 'C++', 'Ruby', 'Swift', 'Shell', 'Elm'];
const MESSAGES = ['fix crash on load', 'add parser', 'wip', 'refactor the store', 'docs: explain setup', 'bugfix', 'polish layout', 'tests for the queue'];

/** Person number `n`: their own languages, hours, seasons, days and habits, all from a seeded generator. */
function invented(n: number): WrappedData {
  const random = rng(n + 1);
  const int = (lo: number, hi: number) => lo + Math.floor(random() * (hi - lo + 1));
  const login = `invented-${n}`;
  const repos = Array.from({ length: int(1, 8) }, (_, i) => ({
    fullName: `${i > 0 && random() < 0.3 ? 'someone' : login}/repo-${i}`, language: pick(LANGUAGES, random), stars: int(0, 50),
    createdAt: `${random() < 0.4 ? 2025 : 2022}-01-01T00:00:00Z`, fork: false, own: true,
  }));
  const hour = int(0, 23);
  const from = int(0, 250);
  const span = int(20, 360 - from);
  const commits = Array.from({ length: int(12, 600) }, () => {
    const day = new Date(Date.UTC(2025, 0, 1) + (from + int(0, span)) * 86_400_000).toISOString().slice(0, 10);
    const h = String((hour + int(0, 4)) % 24).padStart(2, '0');
    return commit(`${day}T${h}:${String(int(0, 59)).padStart(2, '0')}:00+01:00`, pick(MESSAGES, random), pick(repos, random).fullName);
  }).sort((a, b) => a.at.localeCompare(b.at));
  const prs = int(0, 60);
  return makeData({
    login, repos, commits,
    counts: { commitHits: commits.length, prsOpened: prs, prsMerged: int(0, prs), issues: int(0, 20) },
    previous: { commitHits: random() < 0.3 ? 0 : int(1, 900), prsOpened: 0, prsMerged: 0, issues: 0 },
  });
}

const build = (d: WrappedData) => buildWrapped(computeMetrics(d, LATER))!;
const traits = (w: Wrapped) => [w.identity.palette.id, w.identity.world, w.score.genre, w.score.key, w.score.bpm, w.story.slides.map((s) => s.id).join()];

describe('difference', () => {
  const people = Array.from({ length: 200 }, (_, i) => build(invented(i)));

  it('the same input gives identical output', () => {
    for (const n of [0, 17, 199]) expect(build(invented(n))).toEqual(people[n]);
  });

  it('no two of 200 share a creature or a melody', () => {
    expect(new Set(people.map((w) => JSON.stringify(w.identity.creature))).size).toBe(200);
    expect(new Set(people.map((w) => w.score.melody.join())).size).toBe(200);
  });

  it('nearly every pair differs in at least three of palette, world, genre, key, tempo and slide order', () => {
    const all = people.map(traits);
    let pairs = 0;
    let different = 0;
    for (let i = 0; i < all.length; i++) {
      for (let j = i + 1; j < all.length; j++) {
        pairs++;
        if (all[i].filter((t, k) => t !== all[j][k]).length >= 3) different++;
      }
    }
    expect(different / pairs).toBeGreaterThanOrEqual(0.95);
  });

  it('spreads people over the palettes, worlds, genres and personalities', () => {
    const size = (get: (w: Wrapped) => string) => new Set(people.map(get)).size;
    expect(size((w) => w.identity.palette.id)).toBe(10);
    expect(size((w) => w.identity.world)).toBe(6);
    expect(size((w) => w.score.genre)).toBe(6);
    expect(size((w) => w.persona.name)).toBeGreaterThanOrEqual(6);
    for (const w of people) {
      expect(w.story.slides.length).toBeGreaterThanOrEqual(10);
      expect(w.story.slides.length).toBeLessThanOrEqual(14);
    }
  });
});
