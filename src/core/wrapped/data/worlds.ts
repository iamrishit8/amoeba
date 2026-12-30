// The six visual worlds and how each one moves. Data only: change values here. `alpha` is how strongly the scenery
// shows, `speed` how fast it drifts.

export const WORLDS = {
  orbits: { name: 'Orbits', alpha: 0.17, speed: 0.22, rings: 6, gap: 170 },
  city: { name: 'City', alpha: 0.12, speed: 1, height: 460 },
  waves: { name: 'Waves', alpha: 0.11, speed: 0.6, layers: 4 },
  constellation: { name: 'Constellation', alpha: 0.2, speed: 0.25, stars: 70, link: 230 },
  cells: { name: 'Cells', alpha: 0.11, speed: 0.3, cells: 11 },
  weave: { name: 'Weave', alpha: 0.09, speed: 24, ribbons: 9 },
} as const;

export type WorldId = keyof typeof WORLDS;
