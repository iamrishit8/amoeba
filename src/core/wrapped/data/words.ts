// Word lists for reading commit messages. Data only: change values here, not the code.

/** Words too common to say anything about a year. */
export const STOPWORDS = new Set(
  ('the and for with from into this that then than when not but are was were has have had can will its our your out off all ' +
    'add added adds update updated updates remove removed use used using make made new more some few also just now still').split(' '),
);

/** Messages written by tools, not by the person. Such commits count, but say nothing about habits. */
export const AUTOMATED = [/\[skip ci\]/i, /\[ci skip\]/i, /\[bot\]/i, /^chore\(release\)/i, /^(chore|build)\(deps(-dev)?\)/i, /^bump \S+ from \S+ to \S+/i, /^auto(matic|mated)?[ -](update|commit|sync|backup)/i];
