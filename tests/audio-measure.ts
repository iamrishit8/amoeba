// Runs in the browser: renders a genre of an invented user's story and measures the samples. Used by the sound e2e
// test and by scripts/wrapped-audio.mjs, both through the Vite dev server.
import { buildWrapped, type Wrapped } from '../src/core/wrapped/build';
import { GENRES, type GenreId } from '../src/core/wrapped/data/genres';
import { compose } from '../src/core/wrapped/score';
import { buildStory } from '../src/core/wrapped/story';
import type { Metrics } from '../src/core/wrapped/metrics';
import { renderScore } from '../src/ui/wrapped/render';

/** The same year forced into a genre, at the middle of its tempo range. */
export function inGenre(metrics: Metrics, id: GenreId): Wrapped {
  const base = buildWrapped(metrics)!;
  const genre = GENRES.find((g) => g.id === id)!;
  const bpm = Math.round((genre.bpm[0] + genre.bpm[1]) / 2);
  const story = buildStory(metrics, base.identity.seed, bpm)!;
  const music = { genre: id, genreName: genre.name, bpm, key: base.score.key, scale: base.score.scale };
  return { ...base, story, score: compose(music, metrics, story, base.identity.seed) };
}

export interface Measure {
  seconds: number;
  storySeconds: number;
  /** Largest sample, and the level of the whole and of the bars from the drop on, in dBFS. */
  peak: number;
  rms: number;
  dropRms: number;
  introRms: number;
  /** Mean sample value. */
  dc: number;
  /** Largest step between two samples, and the largest amplitude in the first and last 5 ms. */
  step: number;
  head: number;
  tail: number;
  /** Share of the energy below 150 Hz, 150 Hz to 2 kHz, 2 to 6 kHz and above. */
  bands: [number, number, number, number];
  renderMs: number;
}

const db = (x: number) => Math.round(20 * Math.log10(x + 1e-12) * 10) / 10;

/** In-place radix-2 FFT. */
function fft(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let size = 2; size <= n; size *= 2) {
    const angle = (-2 * Math.PI) / size;
    for (let start = 0; start < n; start += size) {
      for (let k = 0; k < size / 2; k++) {
        const [c, s] = [Math.cos(angle * k), Math.sin(angle * k)];
        const a = start + k;
        const b = a + size / 2;
        const [x, y] = [re[b] * c - im[b] * s, re[b] * s + im[b] * c];
        re[b] = re[a] - x;
        im[b] = im[a] - y;
        re[a] += x;
        im[a] += y;
      }
    }
  }
}

export function measure(buffer: AudioBuffer, w: Wrapped): Omit<Measure, 'renderMs'> {
  const rate = buffer.sampleRate;
  const channels = [buffer.getChannelData(0), buffer.getChannelData(1)];
  const rmsOf = (from: number, to: number) => {
    let sum = 0;
    const [a, b] = [Math.max(0, Math.floor(from * rate)), Math.min(buffer.length, Math.floor(to * rate))];
    for (const c of channels) for (let i = a; i < b; i++) sum += c[i] * c[i];
    return Math.sqrt(sum / (2 * (b - a)));
  };
  let peak = 0;
  let dc = 0;
  let step = 0;
  let head = 0;
  let tail = 0;
  const edge = Math.floor(rate * 0.005);
  for (const c of channels) {
    for (let i = 0; i < c.length; i++) {
      const a = Math.abs(c[i]);
      if (a > peak) peak = a;
      if (i && Math.abs(c[i] - c[i - 1]) > step) step = Math.abs(c[i] - c[i - 1]);
      if (i < edge && a > head) head = a;
      if (i >= c.length - edge && a > tail) tail = a;
      dc += c[i] / (2 * c.length);
    }
  }
  const size = 4096;
  const energy = [0, 0, 0, 0];
  for (let start = 0; start + size <= buffer.length; start += size) {
    const re = new Float64Array(size);
    const im = new Float64Array(size);
    for (let i = 0; i < size; i++) re[i] = ((channels[0][start + i] + channels[1][start + i]) / 2) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size));
    fft(re, im);
    for (let k = 1; k < size / 2; k++) {
      const hz = (k * rate) / size;
      energy[hz < 150 ? 0 : hz < 2000 ? 1 : hz < 6000 ? 2 : 3] += re[k] * re[k] + im[k] * im[k];
    }
  }
  const all = energy.reduce((a, b) => a + b, 0);
  const bar = 240 / w.score.bpm;
  const drop = w.story.slides.find((s) => s.drop)!;
  return {
    seconds: buffer.duration,
    storySeconds: w.story.seconds,
    peak: db(peak),
    rms: db(rmsOf(0, buffer.duration)),
    dropRms: db(rmsOf(drop.start, drop.start + 8 * bar)),
    introRms: db(rmsOf(0, w.story.slides[1].start)),
    dc,
    step,
    head,
    tail,
    bands: energy.map((e) => Math.round((e / all) * 1000) / 10) as Measure['bands'],
  };
}

export async function renderGenre(metrics: Metrics, id: GenreId): Promise<{ measure: Measure; buffer: AudioBuffer }> {
  const w = inGenre(metrics, id);
  const began = performance.now();
  const buffer = await renderScore(w);
  const renderMs = Math.round(performance.now() - began);
  return { measure: { ...measure(buffer, w), renderMs }, buffer };
}
