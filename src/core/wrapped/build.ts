// Everything a story needs, from the metrics alone: personality, identity, slides and music.
import { identity, type Identity } from './identity';
import type { Metrics } from './metrics';
import { pickPersona, type Persona } from './persona';
import { chooseMusic, compose, type Score } from './score';
import { buildStory, type Story } from './story';

export interface Wrapped {
  metrics: Metrics;
  persona: Persona;
  identity: Identity;
  story: Story;
  score: Score;
}

/** `null` when the year has nothing to tell. */
export function buildWrapped(metrics: Metrics): Wrapped | null {
  const persona = pickPersona(metrics);
  const id = identity(metrics.login, metrics.year, metrics, persona);
  const music = chooseMusic(metrics, id.seed);
  const story = buildStory(metrics, id.seed, music.bpm);
  return story && { metrics, persona, identity: id, story, score: compose(music, metrics, story, id.seed) };
}
