// The story clock: it runs only while playing, never leaves the story, and can be moved either way.
import { describe, expect, it } from 'vitest';
import { createClock } from '../../src/core/wrapped/clock';

describe('story clock', () => {
  it('runs while playing, holds while paused, and stays inside the story', () => {
    let now = 100;
    const c = createClock(10, () => now);
    expect([c.time(), c.playing()]).toEqual([0, false]);
    c.play();
    now += 3;
    c.play(); // a second play changes nothing
    expect(c.time()).toBe(3);
    c.pause();
    now += 50;
    expect(c.time()).toBe(3);
    c.seek(8);
    c.play();
    now += 1;
    expect(c.time()).toBe(9);
    now += 30;
    expect(c.time()).toBe(10);
    c.seek(-5);
    expect(c.time()).toBe(0);
    now += 2;
    expect(c.time()).toBe(2);
  });
});
