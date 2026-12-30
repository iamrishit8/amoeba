// The whole story's music as samples, faster than real time, for the video (and for measuring it). Runs on the page:
// workers have no OfflineAudioContext, so the export renders here and hands the channels to its worker.
import type { Wrapped } from '../../core/wrapped/build';
import { perform } from './synth';

export const SAMPLE_RATE = 48_000;

/** Stereo, exactly as long as the story. */
export async function renderScore(w: Pick<Wrapped, 'score' | 'story'>, sampleRate = SAMPLE_RATE): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(2, Math.round(w.story.seconds * sampleRate), sampleRate);
  const music = perform(ctx, w.score, w.story, ctx.destination, 0, 0);
  // hand the notes over as the rendering goes, which is far quicker than all at once; Firefox cannot pause an
  // offline context, so it takes them all at the start
  if (typeof ctx.suspend !== 'function') music.scheduleUntil(Infinity);
  else {
    music.scheduleUntil(1.5);
    for (let t = 1; t < w.story.seconds - 0.5; t++) {
      void ctx.suspend(t).then(() => {
        music.scheduleUntil(t + 1.5);
        return ctx.resume();
      });
    }
  }
  return ctx.startRendering();
}
