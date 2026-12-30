// Picks one of twelve coder personalities from the metrics, with the number that earned it. Names, wording and the
// bars to clear are data (data/personas.ts); this file only measures.
import type { Confidence } from '../types';
import { PERSONAS, QUIET_BELOW, type PersonaDef, type PersonaKey } from './data/personas';
import type { Metrics } from './metrics';

export interface Persona {
  id: string;
  name: string;
  line: string;
  evidence: string;
  conf: Confidence;
}

interface Measure {
  value: number;
  /** How many things the number is drawn from. */
  from: number;
  /** A share is shown as a percentage. */
  share?: boolean;
}

function measures(m: Metrics): Partial<Record<PersonaKey, Measure>> {
  const clock = m.clock.value;
  const week = m.week.value;
  const messages = m.messages.value;
  const total = m.contributions.value ?? m.commitsRead;
  return {
    midnight: clock ? { value: clock.lateShare, from: clock.total, share: true } : undefined,
    earlyBird: clock ? { value: clock.earlyShare, from: clock.total, share: true } : undefined,
    weekend: week ? { value: week.weekendShare, from: week.total, share: true } : undefined,
    streak: m.streak.value ? { value: m.streak.value.length, from: total } : undefined,
    polyglot: { value: m.languages.value.length, from: m.commitsRead },
    openSourcerer: m.openSource.value ? { value: m.openSource.value.count, from: total } : undefined,
    bugHunter: messages ? { value: messages.fixes / messages.count, from: messages.count, share: true } : undefined,
    deepDiver: { value: m.topRepoShare, from: m.commitsRead, share: true },
    starter: m.newRepos.value ? { value: m.newRepos.value.count, from: total } : undefined,
    captain: m.prsMerged.value !== null ? { value: m.prsMerged.value, from: total } : undefined,
  };
}

function make(def: PersonaDef, value: number, share: boolean): Persona {
  const shown = share ? Math.round(value * 100) : value;
  return { id: def.id, name: def.name, line: def.line, evidence: def.evidence.replace('{value}', shown.toLocaleString('en-US')), conf: 'heuristic' };
}

export function pickPersona(m: Metrics): Persona {
  const total = m.contributions.value ?? m.commitsRead;
  if (total < QUIET_BELOW) return make(PERSONAS.gardener, total, false);
  const all = measures(m);
  let best: { key: PersonaKey; score: number; measure: Measure } | null = null;
  // the order of PERSONAS decides a tie
  for (const key of Object.keys(PERSONAS) as PersonaKey[]) {
    const def: PersonaDef = PERSONAS[key];
    const measure = all[key];
    if (!measure || measure.from < def.sample || measure.value < def.needs) continue;
    const score = measure.value / def.needs;
    if (!best || score > best.score) best = { key, score, measure };
  }
  return best ? make(PERSONAS[best.key], best.measure.value, !!best.measure.share) : make(PERSONAS.steady, total, false);
}
