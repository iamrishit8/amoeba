// The sixteen slides: how long each wants to stay, what counts as an ordinary number (for choosing the unusual
// ones), and the story length. Data only: change values here.

export type SlideId =
  | 'opening' | 'total' | 'heatmap' | 'streak' | 'busiest' | 'clock' | 'week' | 'messages'
  | 'repos' | 'languages' | 'pulls' | 'opensource' | 'newrepos' | 'compare' | 'persona' | 'summary';

export interface SlideDef {
  /** Relative time on screen. */
  seconds: number;
  /** The ordinary value of the slide's number: twice this is twice as unusual. */
  typical?: number;
}

export const SLIDES: Record<SlideId, SlideDef> = {
  opening: { seconds: 3 },
  total: { seconds: 3.5 },
  heatmap: { seconds: 4 },
  streak: { seconds: 3, typical: 7 }, // days in a row
  busiest: { seconds: 3, typical: 8 }, // contributions in one day
  clock: { seconds: 3.5, typical: 0.12 }, // share of late or early commits
  week: { seconds: 3, typical: 0.2 }, // weekend share
  messages: { seconds: 4, typical: 0.15 }, // share of fixes
  repos: { seconds: 4.5, typical: 0.55 }, // share of the top repository
  languages: { seconds: 3.5, typical: 3 },
  pulls: { seconds: 3, typical: 20 }, // pull requests opened
  opensource: { seconds: 3, typical: 1.5 }, // repositories of others
  newrepos: { seconds: 3, typical: 4 },
  compare: { seconds: 3, typical: 0.3 }, // change against last year
  persona: { seconds: 4 },
  summary: { seconds: 5 },
};

/** A story aims for this many seconds (the video should be 35 to 50). */
export const STORY_SECONDS = 43;
export const MAX_SLIDES = 14;
/** No slide is shorter than this, however fast the music. */
export const MIN_SLIDE_SECONDS = 1.7;
