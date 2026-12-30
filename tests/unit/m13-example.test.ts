// M13 6.1: the built-in example is a full story, the same every time, and visibly invented.
import { describe, expect, it } from 'vitest';
import { buildWrapped } from '../../src/core/wrapped/build';
import { exampleMetrics } from '../../src/core/wrapped/data/example';

describe('the example profile', () => {
  it('makes a full story, identical on every run', () => {
    const a = exampleMetrics();
    expect(a).toEqual(exampleMetrics());
    const w = buildWrapped(a)!;
    expect(w.story.slides.length).toBeGreaterThanOrEqual(10);
    expect(a.quiet).toBe(false);
    expect(a.soFar).toBe(false);
  });

  it('is visibly invented and asks for no picture', () => {
    const m = exampleMetrics();
    expect(m.login).toBe('example-coder');
    expect(m.name).toBe('Alex Example');
    expect(m.avatarUrl).toBe('');
  });
});
