// The video's format choice and size (the encoding itself needs a browser: tests/e2e/m13-export.spec.ts).
import { describe, expect, it } from 'vitest';
import { buildWrapped } from '../../src/core/wrapped/build';
import { FORMATS, frameCount, pickFormat, VIDEO } from '../../src/core/wrapped/video';
import { fixtureMetrics } from '../wrapped-data';

describe('video format', () => {
  it('prefers MP4, falls back to WebM, and says when neither works', async () => {
    expect((await pickFormat(async () => true))?.id).toBe('mp4');
    expect((await pickFormat(async (f) => f.audio !== 'aac'))?.id).toBe('webm');
    expect(await pickFormat(async () => false)).toBeNull();
    expect(await pickFormat(() => Promise.reject(new Error('no such codec')))).toBeNull();
    expect(FORMATS.map((f) => [f.video, f.audio])).toEqual([['avc', 'aac'], ['vp9', 'opus']]);
  });

  it('stays under 40 MB for every story', async () => {
    for (const name of ['busy', 'nightowl', 'onerepo', 'huge', 'quiet']) {
      const { seconds } = buildWrapped(await fixtureMetrics(name))!.story;
      expect(seconds * (VIDEO.videoBitrate + VIDEO.audioBitrate) / 8, name).toBeLessThan(36e6);
      expect(frameCount(seconds)).toBe(Math.round(seconds * 30));
    }
  });
});
