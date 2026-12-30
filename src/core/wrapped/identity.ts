// What makes one person's story theirs: a seed from login + year makes the choices, the metrics steer them.
// Same user, year and data always give the same result (tests, replays and re-exports rely on it).
import { FAMILY_OF, FAMILY_PALETTES, PALETTES, type LanguageFamily, type Palette } from './data/palettes';
import { PERSONAS, type PersonaDef } from './data/personas';
import type { WorldId } from './data/worlds';
import type { Metrics } from './metrics';
import type { Persona } from './persona';

/** FNV-1a. */
export function hashString(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

/** mulberry32: a small seeded generator, numbers in [0, 1). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Each use of the seed has its own stream, so adding one choice does not change the others. */
export const stream = (seed: number, purpose: string) => rng(hashString(`${seed}:${purpose}`));
export const pick = <T>(list: readonly T[], random: () => number): T => list[Math.floor(random() * list.length)];

export interface Creature {
  /** Twelve lobes, one per month, 0 to 1. */
  lobes: number[];
  /** Size of the nucleus: the share of the top repository. */
  nucleus: number;
  /** Texture: the languages and their shares. */
  texture: { language: string; share: number }[];
  /** From the seed: how this amoeba sits and moves. */
  phase: number;
  wobble: number;
}

export interface Identity {
  seed: number;
  creature: Creature;
  world: WorldId;
  palette: Palette;
}

export function identity(login: string, year: number, m: Metrics, persona: Persona): Identity {
  const seed = hashString(`${login.toLowerCase()}:${year}`);
  const shape = stream(seed, 'creature');
  const monthMax = Math.max(1, ...m.months.value);
  const family: LanguageFamily = FAMILY_OF[m.languages.value[0]?.name ?? ''] ?? 'other';
  const def: PersonaDef = Object.values(PERSONAS).find((p) => p.id === persona.id) ?? PERSONAS.steady;
  const palettes = FAMILY_PALETTES[family];
  const paletteId = pick(palettes, stream(seed, 'palette'));
  return {
    seed,
    creature: {
      lobes: m.months.value.map((n) => n / monthMax),
      nucleus: m.topRepoShare,
      texture: m.languages.value.slice(0, 4).map((l) => ({ language: l.name, share: l.share })),
      phase: shape() * Math.PI * 2,
      wobble: shape(),
    },
    world: pick(def.worlds, stream(seed, 'world')),
    palette: PALETTES.find((p) => p.id === paletteId)!,
  };
}
