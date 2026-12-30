// The six visual worlds. The player (phase 3) draws them; here they are only named. Data only.

export const WORLDS = {
  orbits: { name: 'Orbits' },
  city: { name: 'City' },
  waves: { name: 'Waves' },
  constellation: { name: 'Constellation' },
  cells: { name: 'Cells' },
  weave: { name: 'Weave' },
} as const;

export type WorldId = keyof typeof WORLDS;
