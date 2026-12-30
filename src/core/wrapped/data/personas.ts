// The twelve coder personalities: names, wording and the bar each one has to clear. Data only: change values here.
// `{value}` in `evidence` is replaced by the number behind the choice. Wording stays friendly.
import type { WorldId } from './worlds';

export interface PersonaDef {
  id: string;
  name: string;
  line: string;
  evidence: string;
  /** The number needed to qualify (a share is 0 to 1). The furthest above its bar wins. */
  needs: number;
  /** Fewer commits or contributions than this and the number says too little. */
  sample: number;
  /** Visual worlds that suit this personality; the seed picks one. */
  worlds: [WorldId, WorldId];
}

/** Below this many contributions a year is quiet, and gets the kind personality meant for it. */
export const QUIET_BELOW = 30;

export const PERSONAS = {
  midnight: { id: 'midnight', name: 'Midnight Refactorer', line: 'Your best ideas arrive after the lights go out.', evidence: '{value}% of your commits were made between 10 pm and 5 am', needs: 0.3, sample: 20, worlds: ['constellation', 'orbits'] },
  earlyBird: { id: 'early-bird', name: 'Early Bird', line: 'Shipped before the coffee went cold.', evidence: '{value}% of your commits were made between 5 and 9 in the morning', needs: 0.25, sample: 20, worlds: ['waves', 'city'] },
  weekend: { id: 'weekend', name: 'Weekend Warrior', line: 'Saturdays are for building.', evidence: '{value}% of your commits landed on a weekend', needs: 0.4, sample: 20, worlds: ['city', 'weave'] },
  streak: { id: 'streak', name: 'Streak Machine', line: 'One day after another, after another.', evidence: 'your longest streak was {value} days in a row', needs: 21, sample: 20, worlds: ['orbits', 'waves'] },
  polyglot: { id: 'polyglot', name: 'Polyglot', line: 'Every problem gets its own language.', evidence: 'you committed in {value} different languages', needs: 4, sample: 20, worlds: ['weave', 'cells'] },
  openSourcerer: { id: 'open-sourcerer', name: 'Open Sourcerer', line: 'Other people’s projects are better because of you.', evidence: 'you contributed to {value} repositories that are not yours', needs: 3, sample: 10, worlds: ['constellation', 'cells'] },
  bugHunter: { id: 'bug-hunter', name: 'Bug Hunter', line: 'No bug survives the season.', evidence: '{value}% of your commit messages were about a fix', needs: 0.25, sample: 20, worlds: ['cells', 'weave'] },
  deepDiver: { id: 'deep-diver', name: 'Deep Diver', line: 'One project, all the way to the bottom.', evidence: '{value}% of your commits went into a single repository', needs: 0.85, sample: 50, worlds: ['waves', 'cells'] },
  starter: { id: 'starter', name: 'Serial Starter', line: 'A new idea deserves a new repository.', evidence: 'you created {value} new repositories', needs: 6, sample: 10, worlds: ['cells', 'city'] },
  captain: { id: 'captain', name: 'Pull Request Captain', line: 'You bring the changes safely into harbour.', evidence: '{value} of your pull requests were merged', needs: 40, sample: 10, worlds: ['waves', 'orbits'] },
  steady: { id: 'steady', name: 'Steady Builder', line: 'Good things, built at a good pace.', evidence: '{value} contributions, spread across your year', needs: 0, sample: 0, worlds: ['city', 'weave'] },
  gardener: { id: 'quiet-gardener', name: 'Quiet Gardener', line: 'A calm year. Small seeds still grow.', evidence: '{value} contributions, each one planted with care', needs: 0, sample: 0, worlds: ['cells', 'waves'] },
} satisfies Record<string, PersonaDef>;

export type PersonaKey = keyof typeof PERSONAS;
