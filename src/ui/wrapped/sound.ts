// Live sound for the player: the audio context, the volume, and the clock that the music leads. Notes are handed to
// the synth a little ahead of time, so that pausing or seeking has little to take back.
import type { Wrapped } from '../../core/wrapped/build';
import { createAudioClock, type Clock } from '../../core/wrapped/clock';
import { perform, type Performance } from './synth';

const AHEAD_SECONDS = 0.6;
const EVERY_MS = 100;

export interface LiveSound {
  /** Plays and pauses the music; its time is the moment being heard. */
  clock: Clock;
  /** False while the browser holds sound back (no tap or key yet) or has interrupted it. */
  running(): boolean;
  /** Ask the browser to let sound through; call from a tap or key press. */
  resume(): void;
  /** 0 to 1. */
  setVolume(volume: number): void;
  dispose(): void;
}

/** `null` where the browser has no Web Audio. `changed` is called when sound starts or stops being allowed. */
export function createSound(w: Wrapped, volume: number, changed: () => void): LiveSound | null {
  if (!window.AudioContext) return null;
  const ctx = new AudioContext({ latencyHint: 'interactive' });
  const output = ctx.createGain();
  // a square law: the middle of the slider sounds like half
  output.gain.value = volume * volume;
  output.connect(ctx.destination);
  let performance: Performance | null = null;
  let timer = 0;
  const stop = () => {
    clearInterval(timer);
    performance?.stop();
    performance = null;
  };
  const clock = createAudioClock(w.story.seconds, {
    now: () => ctx.currentTime,
    latency: () => ctx.outputLatency || ctx.baseLatency || 0,
    start(from, at) {
      stop();
      const playing = perform(ctx, w.score, w.story, output, from, at);
      performance = playing;
      const feed = () => playing.scheduleUntil(ctx.currentTime + AHEAD_SECONDS);
      feed();
      timer = window.setInterval(feed, EVERY_MS);
    },
    stop,
  });
  ctx.onstatechange = () => changed();
  return {
    clock,
    running: () => ctx.state === 'running',
    resume: () => void ctx.resume().then(changed, () => {}),
    setVolume: (v) => output.gain.setTargetAtTime(v * v, ctx.currentTime, 0.02),
    dispose() {
      ctx.onstatechange = null;
      clock.pause();
      void ctx.close().catch(() => {});
    },
  };
}
