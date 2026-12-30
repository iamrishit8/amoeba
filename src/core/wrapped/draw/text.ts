// Canvas text that always fits: shrink to a smallest size, then wrap, then cut with an ellipsis. Cuts fall between
// graphemes, so emoji, accents and scripts without spaces survive.
import { FONTS } from '../data/look';

export type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export interface TextStyle {
  size: number;
  /** Smallest size before the text is wrapped or cut. */
  min?: number;
  weight?: number;
  color: string;
  align?: CanvasTextAlign;
  family?: keyof typeof FONTS;
}

const segmenter = new Intl.Segmenter();
export const graphemes = (text: string) => Array.from(segmenter.segment(text), (s) => s.segment);

export function setFont(ctx: Ctx, size: number, weight = 700, family: keyof typeof FONTS = 'sans'): void {
  ctx.font = `${weight} ${size}px ${FONTS[family]}`;
}

function prepare(ctx: Ctx, style: TextStyle, size: number): void {
  setFont(ctx, size, style.weight ?? 700, style.family);
  ctx.fillStyle = style.color;
  ctx.textAlign = style.align ?? 'left';
  ctx.textBaseline = 'alphabetic';
}

/** The largest size, up to `style.size`, at which `text` is no wider than `width`; never below `min`. */
export function fitSize(ctx: Ctx, text: string, width: number, style: TextStyle): number {
  prepare(ctx, style, style.size);
  const wide = ctx.measureText(text).width;
  if (wide <= width) return style.size;
  return Math.max(style.min ?? Math.round(style.size * 0.55), Math.floor((style.size * width) / wide));
}

export function ellipsize(ctx: Ctx, text: string, width: number): string {
  if (ctx.measureText(text).width <= width) return text;
  const parts = graphemes(text);
  let low = 0;
  let high = parts.length;
  while (low < high) {
    const mid = (low + high + 1) >> 1;
    if (ctx.measureText(`${parts.slice(0, mid).join('')}…`).width <= width) low = mid;
    else high = mid - 1;
  }
  return `${parts.slice(0, low).join('').trimEnd()}…`;
}

/** One line at baseline `y`. Returns the size used. */
export function line(ctx: Ctx, text: string, x: number, y: number, width: number, style: TextStyle): number {
  const size = fitSize(ctx, text, width, style);
  prepare(ctx, style, size);
  ctx.fillText(ellipsize(ctx, text, width), x, y);
  return size;
}

/** Words (or, where a word alone is too wide, graphemes) laid into lines no wider than `width`. */
function wrap(ctx: Ctx, text: string, width: number): { lines: string[]; broke: boolean } {
  const lines: string[] = [];
  let current = '';
  let broke = false;
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = current ? `${current} ${word}` : word;
    if (ctx.measureText(next).width <= width) {
      current = next;
      continue;
    }
    if (current) lines.push(current);
    current = '';
    if (ctx.measureText(word).width <= width) {
      current = word;
      continue;
    }
    broke = true;
    for (const g of graphemes(word)) {
      if (current && ctx.measureText(current + g).width > width) {
        lines.push(current);
        current = '';
      }
      current += g;
    }
  }
  if (current) lines.push(current);
  return { lines, broke };
}

/** Lines and size for a paragraph of at most `maxLines`: smaller type first, then broken words, then an ellipsis. */
export function layout(ctx: Ctx, text: string, width: number, maxLines: number, style: TextStyle): { lines: string[]; size: number } {
  const min = style.min ?? Math.round(style.size * 0.55);
  for (let size = style.size; ; size = Math.max(min, Math.floor(size * 0.92))) {
    prepare(ctx, style, size);
    const { lines, broke } = wrap(ctx, text, width);
    if (lines.length <= maxLines && (!broke || size === min)) return { lines, size };
    if (size === min) return { lines: [...lines.slice(0, maxLines - 1), ellipsize(ctx, lines.slice(maxLines - 1).join(' '), width)], size };
  }
}

/** A paragraph whose first baseline is `y`. Returns the baseline of its last line. */
export function paragraph(ctx: Ctx, text: string, x: number, y: number, width: number, maxLines: number, style: TextStyle, leading = 1.12): number {
  const { lines, size } = layout(ctx, text, width, maxLines, style);
  prepare(ctx, style, size);
  lines.forEach((l, i) => ctx.fillText(l, x, y + i * size * leading));
  return y + (lines.length - 1) * size * leading;
}
