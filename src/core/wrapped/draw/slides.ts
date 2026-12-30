// Which drawing belongs to which slide.
import type { SlideId } from '../data/slides';
import { compare, newrepos, opensource } from './beyond';
import { persona, summary } from './finale';
import { clock, messages, week } from './habits';
import { busiest, heatmap, streak, total } from './numbers';
import { opening } from './opening';
import type { Scene } from './scene';
import { languages, pulls, repos } from './work';

export const SLIDE_DRAWINGS: Record<SlideId, (s: Scene) => void> = {
  opening,
  total,
  heatmap,
  streak,
  busiest,
  clock,
  week,
  messages,
  repos,
  languages,
  pulls,
  opensource,
  newrepos,
  compare,
  persona,
  summary,
};
