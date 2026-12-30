// A stand-in 2D context for Node: it records every call and where each piece of text ends up on the stage. Text is
// measured as 0.56 of the font size per character (1 for wide scripts), a little wider than the real fonts.
import type { Ctx } from '../src/core/wrapped/draw/text';

export interface DrawnText {
  text: string;
  left: number;
  right: number;
  y: number;
  size: number;
}

type Matrix = [number, number, number, number, number, number];

export function recorder(): { ctx: Ctx; calls: string[]; texts: DrawnText[] } {
  const calls: string[] = [];
  const texts: DrawnText[] = [];
  const state: Record<string, unknown> & { m: Matrix } = { m: [1, 0, 0, 1, 0, 0], font: '10px x', globalAlpha: 1, textAlign: 'left' };
  const stack: (typeof state)[] = [];
  const size = () => Number(/([\d.]+)px/.exec(state.font as string)![1]);
  const width = (text: string) => Array.from(text).reduce((s, ch) => s + (ch.codePointAt(0)! > 0x2e7f ? 1 : 0.56), 0) * size();
  const multiply = ([a, b, c, d, e, f]: Matrix, [g, h, i, j, k, l]: Matrix): Matrix => [a * g + c * h, b * g + d * h, a * i + c * j, b * i + d * j, a * k + c * l + e, b * k + d * l + f];
  const methods: Record<string, (...args: never[]) => unknown> = {
    save: () => stack.push({ ...state }),
    restore: () => Object.assign(state, stack.pop()),
    translate: (x: number, y: number) => (state.m = multiply(state.m, [1, 0, 0, 1, x, y])),
    scale: (x: number, y: number) => (state.m = multiply(state.m, [x, 0, 0, y, 0, 0])),
    rotate: (a: number) => (state.m = multiply(state.m, [Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0])),
    measureText: (text: string) => ({ width: width(text) }),
    fillText: (text: string, x: number, y: number) => {
      if ((state.globalAlpha as number) < 0.5) return;
      const [a, , , d, e, f] = state.m;
      const w = width(text);
      const left = state.textAlign === 'center' ? x - w / 2 : state.textAlign === 'right' ? x - w : x;
      texts.push({ text, left: a * left + e, right: a * (left + w) + e, y: d * y + f, size: size() * a });
    },
  };
  const ctx = new Proxy(state, {
    get(target, key: string) {
      if (key in target) return target[key];
      return (...args: unknown[]) => {
        calls.push(`${key}(${args.map((v) => (typeof v === 'object' ? '…' : String(v))).join(',')})`);
        return (methods[key] as ((...a: unknown[]) => unknown) | undefined)?.(...args);
      };
    },
    set(target, key: string, value) {
      calls.push(`${key}=${String(value)}`);
      target[key] = value;
      return true;
    },
  });
  return { ctx: ctx as unknown as Ctx, calls, texts };
}
