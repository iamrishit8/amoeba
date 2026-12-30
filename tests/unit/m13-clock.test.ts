// The story clock: it runs only while playing, never leaves the story, and can be moved either way.
import { describe, expect, it } from 'vitest';
import { createAudioClock, createClock, LEAD_SECONDS } from '../../src/core/wrapped/clock';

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

describe('audio clock', () => {
  const rig = () => {
    const calls: string[] = [];
    let now = 100;
    const clock = createAudioClock(40, {
      now: () => now,
      latency: () => 0.1,
      start: (from, at) => calls.push(`start ${from} ${(at - now).toFixed(2)}`),
      stop: () => calls.push('stop'),
    });
    return { clock, calls, pass: (s: number) => (now += s) };
  };

  it('shows what is heard: not moving until the first sound has left the speaker', () => {
    const { clock, calls, pass } = rig();
    clock.play();
    expect(calls).toEqual([`start 0 ${LEAD_SECONDS.toFixed(2)}`]);
    pass(0.1);
    expect(clock.time()).toBe(0);
    pass(2);
    expect(clock.time()).toBeCloseTo(2.1 - 0.1 - LEAD_SECONDS);
  });

  it('pausing stops the sound and seeking restarts it from there', () => {
    const { clock, calls, pass } = rig();
    clock.seek(5);
    expect(calls).toEqual([]);
    clock.play();
    clock.seek(20);
    expect(calls.slice(1)).toEqual(['stop', `start 20 ${LEAD_SECONDS.toFixed(2)}`]);
    pass(100);
    expect(clock.time()).toBe(40);
    clock.pause();
    expect(clock.playing()).toBe(false);
    expect(calls.at(-1)).toBe('stop');
    pass(5);
    expect(clock.time()).toBe(40);
  });
});
