// Pieces most slides share: the headline at the top and the giant number or word.
import { STAGE } from '../data/look';
import { popIn, rise, type Scene } from './scene';
import { layout, line, paragraph, type TextStyle } from './text';

/** Side margin and the width left between the margins. */
export const M = 84;
export const INNER = STAGE.width - 2 * M;
export const CENTRE = STAGE.width / 2;
/** Baseline of the headline's first line. Above it is left for the player's progress bar. */
export const HEAD = 230;

/** The slide's one sentence, large, at the top. Returns the baseline of its last line. */
export function headline(s: Scene, text = s.content.kicker): number {
  const style: TextStyle = { size: 90, min: 58, color: s.tone.ink };
  const { lines, size } = layout(s.ctx, text, INNER, 3, style);
  rise(s, 0.05, () => void paragraph(s.ctx, text, M, HEAD, INNER, 3, style, 1.08));
  return HEAD + (lines.length - 1) * size * 1.08;
}

/** A giant number or word, popping in, centred on `x`. */
export function giant(s: Scene, text: string, x: number, y: number, width: number, size: number, color = s.tone.pop, delay = 0.25): void {
  popIn(s, delay, x, y - size * 0.35, () => void line(s.ctx, text, x, y, width, { size, min: 60, color, align: 'center' }));
}

/** A centred sentence rising in. Returns the baseline of its last line. */
export function caption(s: Scene, text: string, y: number, delay: number, size = 52, color = s.tone.ink, maxLines = 2, weight = 600): number {
  const style: TextStyle = { size, min: Math.round(size * 0.66), weight, color, align: 'center' };
  const laid = layout(s.ctx, text, INNER, maxLines, style);
  rise(s, delay, () => void paragraph(s.ctx, text, CENTRE, y, INNER, maxLines, style));
  return y + (laid.lines.length - 1) * laid.size * 1.12;
}
