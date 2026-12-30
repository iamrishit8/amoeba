// Which slides a story has, in what order and for how long. Fixed start and end; between them the most unusual
// numbers come first. A slide with too little data is left out, never shown with a zero. Slides change on bar lines.
import { MAX_SLIDES, MIN_SLIDE_SECONDS, SLIDES, STORY_SECONDS, type SlideId } from './data/slides';
import { stream } from './identity';
import type { Metrics } from './metrics';

export interface Slide {
  id: SlideId;
  /** Start and length in bars of 4 beats, and in seconds at the story's tempo. */
  bar: number;
  bars: number;
  start: number;
  duration: number;
  /** The music's drop lands where this slide begins. */
  drop?: boolean;
}

export interface Story {
  slides: Slide[];
  bars: number;
  seconds: number;
  bpm: number;
}

/** How unusual each optional number is (0 = ordinary or less), or undefined when there is too little to say. */
function candidates(m: Metrics): Partial<Record<SlideId, number>> {
  const out: Partial<Record<SlideId, number>> = {};
  const set = (id: SlideId, value: number) => (out[id] = value / SLIDES[id].typical!);
  const streak = m.streak.value?.length ?? 0;
  if (streak >= 2) set('streak', streak);
  const day = m.busiestDay.value?.count ?? 0;
  if (day >= 2) set('busiest', day);
  const clock = m.clock.value;
  if (clock && clock.total >= 10) set('clock', Math.max(clock.lateShare, clock.earlyShare));
  const week = m.week.value;
  // hardly any weekend work is as unusual as a lot of it
  if (week && week.total >= 10) set('week', week.weekendShare >= SLIDES.week.typical! / 2 ? week.weekendShare : SLIDES.week.typical! - week.weekendShare);
  const messages = m.messages.value;
  if (messages && messages.count >= 5) set('messages', messages.fixes / messages.count);
  if (m.topRepos.value.length) set('repos', m.topRepoShare);
  if (m.languages.value.length) set('languages', m.languages.value.length);
  const prs = m.prsOpened.value ?? 0;
  if (prs + (m.issues.value ?? 0) > 0) set('pulls', prs);
  if (m.openSource.value && m.openSource.value.count > 0) set('opensource', m.openSource.value.count);
  if (m.newRepos.value && m.newRepos.value.count > 0) set('newrepos', m.newRepos.value.count);
  if (m.previous.value) set('compare', Math.abs(m.previous.value.change));
  return out;
}

/** `null` when there is nothing to tell: no activity at all, or not even a total. */
export function buildStory(m: Metrics, seed: number, bpm: number): Story | null {
  const total = m.contributions.value ?? m.commits.value ?? m.commitsRead;
  if (m.quiet || !total) return null;

  const unusual = candidates(m);
  const tie = stream(seed, 'order');
  const ranked = (Object.entries(unusual) as [SlideId, number][])
    .map(([id, score]) => ({ id, score: score + tie() * 0.01 }))
    .sort((a, b) => b.score - a.score);
  const start: SlideId[] = m.calendar.value.counts.some((n) => n > 0) ? ['opening', 'total', 'heatmap'] : ['opening', 'total'];
  const end: SlideId[] = ['persona', 'summary'];
  // the countdown of repositories is always in; the rest compete for the places left
  const places = MAX_SLIDES - start.length - end.length;
  const kept = new Set(ranked.filter((c) => c.id === 'repos').concat(ranked.filter((c) => c.id !== 'repos')).slice(0, places).map((c) => c.id));
  const ids = [...start, ...ranked.filter((c) => kept.has(c.id)).map((c) => c.id), ...end];

  const bar = 240 / bpm;
  const wanted = ids.reduce((s, id) => s + SLIDES[id].seconds, 0);
  const least = Math.ceil(MIN_SLIDE_SECONDS / bar);
  // hand out the bars one at a time to whichever slide is furthest below the time it wants
  const share = ids.map((id) => (SLIDES[id].seconds / wanted) * (STORY_SECONDS / bar));
  const bars = ids.map(() => least);
  for (let left = Math.round(STORY_SECONDS / bar) - least * ids.length; left > 0; left--) {
    let best = 0;
    for (let i = 1; i < ids.length; i++) if (share[i] - bars[i] > share[best] - bars[best]) best = i;
    bars[best]++;
  }
  const drop = ids.includes('busiest') ? 'busiest' : ids.includes('heatmap') ? 'heatmap' : 'total';
  let at = 0;
  const slides = ids.map((id, i): Slide => {
    const slide: Slide = { id, bar: at, bars: bars[i], start: at * bar, duration: bars[i] * bar, drop: id === drop || undefined };
    at += bars[i];
    return slide;
  });
  return { slides, bars: at, seconds: at * bar, bpm };
}
