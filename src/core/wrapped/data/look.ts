// How the story looks: stage, fonts, the colour treatment and timing of each slide. Data only: change values here.
import type { SlideId } from './slides';

/** Logical size of the stage (9:16). The caller scales the canvas; the drawing code only knows these units. */
export const STAGE = { width: 1080, height: 1920 } as const;

/** The player and the video worker load these before drawing; scripts they lack fall back to the system's. */
export const FONTS = {
  sans: '"Google Sans Variable", "Google Sans", system-ui, sans-serif',
  mono: '"Geist Mono", ui-monospace, monospace',
} as const;

/** Which palette colour fills the screen: `bg`, or one of the two accents at full strength. */
export type ToneId = 'base' | 'accent' | 'accent2';

export const TONES: Record<SlideId, ToneId> = {
  opening: 'accent', total: 'base', heatmap: 'base', streak: 'accent2', busiest: 'accent', clock: 'base', week: 'accent2', messages: 'base',
  repos: 'base', languages: 'accent', pulls: 'accent2', opensource: 'base', newrepos: 'accent', compare: 'base', persona: 'accent2', summary: 'base',
};

export const TIMING = {
  /** Seconds a new slide takes to open over the one before. */
  wipe: 0.45,
  /** Entrances are written for a slide this long and squeezed on shorter ones. */
  reference: 3,
} as const;

/** The creature has eyes (they blink slowly). */
export const EYES = true;
