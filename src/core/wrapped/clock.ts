// The story's clock: what time the player draws. Kept behind a small interface so that in phase 4 a clock driven by
// the audio context can take its place and the pictures follow the sound.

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
