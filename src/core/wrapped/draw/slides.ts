// Which drawing belongs to which slide.
import type { SlideId } from '../data/slides';
import { caption, CENTRE, giant, headline, INNER } from './common';
import { busiest, heatmap, streak, total } from './numbers';
import { clock, messages, week } from './habits';
import { opening } from './opening';
import type { Scene } from './scene';

/** Headline, the big thing and its lines: what a slide without a drawing of its own shows. */
function plain(s: Scene): void {
  const c = s.content;
  headline(s);
  const big = c.word ?? (c.number === undefined ? '' : String(c.number));
  giant(s, big, CENTRE, 900, INNER, 300);
  if (c.unit) caption(s, c.unit, 1040, 0.5);
  c.lines.forEach((text, i) => caption(s, text, 1180 + i * 90, 0.6 + i * 0.1, 44, s.tone.soft));
}

export const SLIDE_DRAWINGS: Record<SlideId, (s: Scene) => void> = {
  opening,
  total,
  heatmap,
  streak,
  busiest,
  clock,
  week,
  messages,
  repos: plain,
  languages: plain,
  pulls: plain,
  opensource: plain,
  newrepos: plain,
  compare: plain,
  persona: plain,
  summary: plain,
};
