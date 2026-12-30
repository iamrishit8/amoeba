// The story's clock: what time the player draws. One runs on the page's own time; with sound, the audio clock takes
// its place and the pictures follow what is heard. The player only sees the interface.

export interface Clock {
  /** Seconds into the story, never below 0 or past its end. */
  time(): number;
  playing(): boolean;
  play(): void;
  pause(): void;
  seek(to: number): void;
}

/** A clock that runs on `now` (seconds). It starts stopped, at 0. */
export function createClock(seconds: number, now: () => number = () => performance.now() / 1000): Clock {
  let base = 0;
  let since: number | null = null;
  const at = () => Math.max(0, Math.min(seconds, since === null ? base : base + now() - since));
  return {
    time: at,
    playing: () => since !== null,
    play() {
      since ??= now();
    },
    pause() {
      base = at();
      since = null;
    },
    seek(to) {
      base = Math.max(0, Math.min(seconds, to));
      if (since !== null) since = now();
    },
  };
}

/** What the audio clock needs from the sound: the audio context's time and the means to start and stop the music. */
export interface Transport {
  /** The audio context's time in seconds. */
  now(): number;
  /** Seconds between scheduling a sound and hearing it. */
  latency(): number;
  /** Plays the story from `from` seconds, beginning at context time `at`. */
  start(from: number, at: number): void;
  stop(): void;
}

/** Room to hand the first notes to the audio context before they are due. */
export const LEAD_SECONDS = 0.06;

/** A clock led by the sound: it shows the moment of the story that is being heard. */
export function createAudioClock(seconds: number, sound: Transport): Clock {
  let base = 0;
  let startAt: number | null = null;
  const at = () => Math.max(0, Math.min(seconds, startAt === null ? base : base + Math.max(0, sound.now() - sound.latency() - startAt)));
  const start = () => {
    startAt = sound.now() + LEAD_SECONDS;
    sound.start(base, startAt);
  };
  return {
    time: at,
    playing: () => startAt !== null,
    play() {
      if (startAt === null) start();
    },
    pause() {
      if (startAt === null) return;
      base = at();
      startAt = null;
      sound.stop();
    },
    seek(to) {
      base = Math.max(0, Math.min(seconds, to));
      if (startAt === null) return;
      sound.stop();
      start();
    },
  };
}
