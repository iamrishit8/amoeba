// Identity: repeatable, steered by the metrics, and every palette readable.
import { describe, expect, it } from 'vitest';
import { FAMILY_PALETTES, PALETTES } from '../../src/core/wrapped/data/palettes';
import { PERSONAS } from '../../src/core/wrapped/data/personas';
import { WORLDS } from '../../src/core/wrapped/data/worlds';
import { identity } from '../../src/core/wrapped/identity';
import { pickPersona } from '../../src/core/wrapped/persona';
import { fixtureMetrics } from '../wrapped-data';

/** WCAG contrast of two #rrggbb colours. */
function contrast(a: string, b: string): number {
  const lum = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

describe('palettes and worlds', () => {
  it('there are ten palettes and six worlds, and all of them can be reached', () => {
    expect(new Set(PALETTES.map((p) => p.id)).size).toBe(10);
    expect(new Set(Object.values(FAMILY_PALETTES).flat())).toEqual(new Set(PALETTES.map((p) => p.id)));
    expect(Object.keys(WORLDS)).toHaveLength(6);
    expect(new Set(Object.values(PERSONAS).flatMap((p) => p.worlds))).toEqual(new Set(Object.keys(WORLDS)));
  });

  it('every text pair is at least 4.5:1', () => {
    for (const p of PALETTES) {
      for (const text of [p.ink, p.muted, p.accent, p.accent2]) {
        for (const ground of [p.bg, p.surface]) expect.soft(contrast(text, ground), `${p.id} ${text} on ${ground}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});

describe('identity', () => {
  it('is the same for the same user, year and data, whatever the capitals of the login', async () => {
    const m = await fixtureMetrics('busy');
    const persona = pickPersona(m);
    const a = identity('fixture-mira', 2025, m, persona);
    expect(identity('Fixture-Mira', 2025, m, persona)).toEqual(a);
    expect(identity('fixture-mira', 2024, m, persona).seed).not.toBe(a.seed);
  });

  it('is shaped by the metrics: lobes by month, nucleus by top repository, palette by top language', async () => {
    const m = await fixtureMetrics('busy');
    const id = identity(m.login, m.year, m, pickPersona(m));
    expect(id.creature.lobes).toHaveLength(12);
    expect(id.creature.lobes[2]).toBe(1); // March, the busiest
    expect(id.creature.lobes[0]).toBe(0);
    expect(id.creature.nucleus).toBeCloseTo(83 / 130);
    expect(id.creature.texture[0].language).toBe('TypeScript');
    expect(FAMILY_PALETTES.web).toContain(id.palette.id);
  });
});
