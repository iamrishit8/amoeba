// M13 phase 5: what the end card saves, in the built app, with GitHub answered by the pretend one.
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { ALL_FORMATS, BufferSource, Input } from 'mediabunny';
import { createServer } from 'vite';
import { buildWrapped } from '../../src/core/wrapped/build';
import { fixtureMetrics } from '../wrapped-data';
import { loadUser, mockGitHub, type FixtureUser } from '../wrapped-mock';

test.use({ serviceWorkers: 'block' });

/** Makes a story and goes to its end card. */
async function finish(page: Page, user: FixtureUser) {
  const mock = mockGitHub(user);
  await page.context().route(/^https?:\/\/(?!localhost)/, (route) => route.abort());
  await page.route('https://api.github.com/**', (route) => route.fulfill(mock.respond(route.request().url())));
  await page.goto('/#wrapped');
  await page.getByTestId('wrapped-input').fill(user.profile.login);
  await page.getByTestId('wrapped-year').selectOption('2025');
  await page.getByTestId('wrapped-generate').click();
  await expect(page.getByTestId('wrapped-canvas')).toHaveAttribute('data-frames', /\d/);
  const player = page.getByTestId('wrapped-player');
  const slides = await page.getByTestId('wrapped-bars').locator('> span').count();
  for (let i = 0; i < slides; i++) await page.keyboard.press('ArrowRight');
  await expect(player).toHaveAttribute('data-ended', 'true');
}

async function saved(page: Page, testId: string) {
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId(testId).click()]);
  return { name: download.suggestedFilename(), bytes: await readFile(await download.path()) };
}

/** The site's policy from docs/DEPLOY.md, opened only as far as the GitHub API (step 6.5 will publish this one). */
const POLICY = readFileSync(new URL('../../docs/DEPLOY.md', import.meta.url), 'utf8')
  .match(/```csp\n([\s\S]*?)```/)![1]
  .replace(/\n/g, ' ')
  .replace("connect-src 'self'", "connect-src 'self' https://api.github.com")
  .replace("img-src 'self'", "img-src 'self' https://avatars.githubusercontent.com");

/** Width and height from a PNG's first chunk. */
const pngSize = (b: Buffer) => [b.readUInt32BE(16), b.readUInt32BE(20)];

test('the end card saves a story picture and a square one', async ({ page }) => {
  const user = loadUser('busy');
  await finish(page, user);
  await page.getByTestId('wrapped-save-image').click();
  for (const [shape, size] of [['story', [1080, 1920]], ['square', [1080, 1080]]] as const) {
    const file = await saved(page, `wrapped-download-${shape}`);
    expect(file.name).toBe(`amoeba-wrapped-${user.profile.login}-2025-${shape}.png`);
    expect(pngSize(file.bytes)).toEqual(size);
    expect(file.bytes.length).toBeGreaterThan(20_000);
  }
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('wrapped-save')).toHaveCount(0);
  await expect(page.getByTestId('wrapped-end')).toBeVisible();
});

/** What a video player would find in the file. */
async function describeVideo(bytes: Buffer) {
  const input = new Input({ source: new BufferSource(bytes), formats: ALL_FORMATS });
  const video = (await input.getPrimaryVideoTrack())!;
  const audio = (await input.getPrimaryAudioTrack())!;
  return {
    width: await video.getDisplayWidth(),
    height: await video.getDisplayHeight(),
    videoCodec: await video.getCodec(),
    audioCodec: await audio.getCodec(),
    channels: await audio.getNumberOfChannels(),
    videoSeconds: await video.computeDuration(),
    audioSeconds: await audio.computeDuration(),
    frames: (await video.computePacketStats()).packetCount,
  };
}

test('the end card saves a video with both tracks, as long as the story', async ({ page }) => {
  test.setTimeout(600_000);
  const user = loadUser('quiet');
  const violations: string[] = [];
  page.on('console', (m) => m.text().includes('Content Security Policy') && violations.push(m.text()));
  // the page and the export worker both run under the site's policy
  await page.route('http://localhost:4317/**', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, headers: { ...response.headers(), 'content-security-policy': POLICY } });
  });
  await finish(page, user);
  const story = buildWrapped(await fixtureMetrics('quiet'))!.story;

  const began = Date.now();
  await page.getByTestId('wrapped-save-video').click();
  await expect(page.getByTestId('wrapped-video-progress')).toBeVisible();
  await expect(page.getByTestId('wrapped-video-ready')).toBeVisible({ timeout: 400_000 });
  const took = (Date.now() - began) / 1000;
  const file = await saved(page, 'wrapped-download-video');
  const found = await describeVideo(file.bytes);
  console.log(`video: ${file.name}, ${(file.bytes.length / 1e6).toFixed(1)} MB in ${took.toFixed(1)} s`, JSON.stringify(found));

  expect(file.name).toMatch(/^amoeba-wrapped-.*-2025\.(mp4|webm)$/);
  expect(file.bytes.length).toBeLessThan(40e6);
  expect([found.width, found.height]).toEqual([1080, 1920]);
  expect(file.name.endsWith('.mp4') ? ['avc', 'aac'] : ['vp9', 'opus']).toEqual([found.videoCodec, found.audioCodec]);
  expect(found.channels).toBe(2);
  expect(found.frames).toBe(Math.round(story.seconds * 30));
  expect(Math.abs(found.videoSeconds - story.seconds)).toBeLessThan(0.1);
  expect(Math.abs(found.audioSeconds - story.seconds)).toBeLessThan(0.15);

  // asking again does not make it again
  await page.getByTestId('wrapped-save-close').click();
  await page.getByTestId('wrapped-save-video').click();
  await expect(page.getByTestId('wrapped-video-ready')).toBeVisible({ timeout: 2000 });
  expect(violations).toEqual([]);
});

test('a video still being made can be cancelled, and the page stays usable', async ({ page }) => {
  await finish(page, loadUser('quiet'));
  await page.getByTestId('wrapped-save-video').click();
  await expect(page.getByTestId('wrapped-video-progress')).toHaveAttribute('data-step', 'video', { timeout: 60_000 });
  // the page's own frames keep coming while the worker draws
  const longest = await page.evaluate(
    () =>
      new Promise<number>((done) => {
        let last = performance.now();
        let worst = 0;
        let n = 0;
        const tick = (now: number) => {
          worst = Math.max(worst, now - last);
          last = now;
          if (++n < 60) requestAnimationFrame(tick);
          else done(worst);
        };
        requestAnimationFrame(tick);
      }),
  );
  expect(longest).toBeLessThan(250);
  await expect(page.getByTestId('wrapped-video-percent')).toContainText('%');
  await page.getByTestId('wrapped-video-cancel').click();
  await expect(page.getByTestId('wrapped-save')).toHaveCount(0);
  await expect(page.getByTestId('wrapped-end')).toBeVisible();
  await expect.poll(() => page.workers().filter((w) => w.url().includes('wrapped-export')).length).toBe(0);
});

test('without video encoders it says so and offers the pictures', async ({ page }) => {
  await page.addInitScript(() => delete (window as { VideoEncoder?: unknown }).VideoEncoder);
  await finish(page, loadUser('quiet'));
  await page.getByTestId('wrapped-save-video').click();
  await expect(page.getByTestId('wrapped-video-problem')).toContainText('cannot make videos');
  await expect(page.getByTestId('wrapped-download-story')).toBeVisible();
});

test('share goes to the system sheet where files can be shared, and is absent where they cannot', async ({ page }) => {
  await page.addInitScript(() => {
    const shared: { name: string; type: string }[] = [];
    Object.assign(window, { shared });
    navigator.canShare = (data) => !!data?.files?.length;
    navigator.share = async (data) => void shared.push(...data!.files!.map((f) => ({ name: f.name, type: f.type })));
  });
  await finish(page, loadUser('quiet'));
  const shared = () => page.evaluate(() => (window as unknown as { shared: { name: string; type: string }[] }).shared);
  await page.getByTestId('wrapped-share').click();
  await expect.poll(shared).toEqual([{ name: 'amoeba-wrapped-fixture-tobias-2025-story.png', type: 'image/png' }]);
  await page.getByTestId('wrapped-save-image').click();
  await page.getByTestId('wrapped-share-square').click();
  await expect.poll(async () => (await shared()).length).toBe(2);

  await page.addInitScript(() => (navigator.canShare = () => false));
  await page.reload();
  await finish(page, loadUser('quiet'));
  await page.getByTestId('wrapped-save-image').click();
  await expect(page.getByTestId('wrapped-download-story')).toBeVisible();
  await expect(page.getByTestId('wrapped-share-story')).toHaveCount(0);
  await expect(page.getByTestId('wrapped-share')).toHaveCount(0);
});

// the dev server, so that the page can call the export and the renderer itself
test('a frame of the video is the picture the player draws at that time', async ({ page }) => {
  test.setTimeout(600_000);
  const metrics = await fixtureMetrics('quiet');
  const server = await createServer({ server: { port: 0 }, logLevel: 'error' });
  await server.listen();
  try {
    await page.goto(server.resolvedUrls!.local[0]);
    const differences = await page.evaluate(async (metrics) => {
      const load = (path: string) => import(/* @vite-ignore */ path);
      const { buildWrapped } = await load('/src/core/wrapped/build.ts');
      const { drawFrame, settledTime } = await load('/src/core/wrapped/draw/frame.ts');
      const { exportVideo } = await load('/src/ui/wrapped/export.ts');
      for (const f of ['400 40px "Google Sans Variable"', '700 40px "Google Sans Variable"', '500 40px "Geist Mono"', '400 40px "Geist Mono"']) await document.fonts.load(f, 'Aé');
      const w = buildWrapped(metrics);
      const file: File = await exportVideo(w, undefined, () => {}, new AbortController().signal);
      const video = document.createElement('video');
      video.muted = true;
      video.src = URL.createObjectURL(file);
      await new Promise((done) => (video.onloadeddata = done));

      const pixels = (draw: (ctx: CanvasRenderingContext2D) => void) => {
        const c = document.createElement('canvas');
        c.width = 270;
        c.height = 480;
        const ctx = c.getContext('2d', { willReadFrequently: true })!;
        draw(ctx);
        return ctx.getImageData(0, 0, 270, 480).data;
      };
      const difference = (a: Uint8ClampedArray, b: Uint8ClampedArray) => a.reduce((sum, v, i) => sum + Math.abs(v - b[i]), 0) / a.length;
      const results: { own: number; other: number }[] = [];
      for (const [i, j] of [[0, 2], [2, 0], [w.story.slides.length - 1, 1]]) {
        const n = Math.round(settledTime(w, i) * 30);
        video.currentTime = (n + 0.5) / 30;
        await new Promise((done) => (video.onseeked = done));
        const frame = pixels((ctx) => ctx.drawImage(video, 0, 0, 270, 480));
        const player = (slide: number) =>
          pixels((ctx) => {
            ctx.setTransform(0.25, 0, 0, 0.25, 0, 0);
            drawFrame(ctx, w, slide === i ? n / 30 : settledTime(w, slide), {});
          });
        results.push({ own: difference(frame, player(i)), other: difference(frame, player(j)) });
      }
      // the sound in the file is the rendered score: decoded again, about as loud
      const { renderScore } = await load('/src/ui/wrapped/render.ts');
      const decoder = new OfflineAudioContext(2, 1, 48_000);
      const rms = (b: AudioBuffer) => {
        const x = b.getChannelData(0);
        return 20 * Math.log10(Math.sqrt(x.reduce((sum, v) => sum + v * v, 0) / x.length));
      };
      const heard = rms(await decoder.decodeAudioData(await file.arrayBuffer()));
      return { results, heard, written: rms(await renderScore(w)) };
    }, metrics);
    console.log('frame differences', JSON.stringify(differences));
    expect(differences.heard).toBeGreaterThan(-24);
    expect(Math.abs(differences.heard - differences.written)).toBeLessThan(1.5);
    for (const d of differences.results) {
      expect(d.own).toBeLessThan(6);
      expect(d.other).toBeGreaterThan(d.own * 2);
    }
  } finally {
    await server.close();
  }
});

// Chromium writes MP4; this asks the worker for the other format directly, on two seconds of a story
test('the WebM fallback writes VP9 and Opus', async ({ page }) => {
  test.setTimeout(300_000);
  const metrics = await fixtureMetrics('quiet');
  const server = await createServer({ server: { port: 0 }, logLevel: 'error' });
  await server.listen();
  try {
    await page.goto(server.resolvedUrls!.local[0]);
    const base64 = await page.evaluate(async (metrics) => {
      const load = (path: string) => import(/* @vite-ignore */ path);
      const { buildWrapped } = await load('/src/core/wrapped/build.ts');
      const w = buildWrapped(metrics);
      w.story = { ...w.story, seconds: 2 };
      const worker = new Worker('/src/workers/wrapped-export.worker.ts?worker_file&type=module', { type: 'module' });
      const channels = [new Float32Array(96_000), new Float32Array(96_000)];
      const buffer = await new Promise<ArrayBuffer>((done, fail) => {
        worker.onerror = () => fail(new Error('worker failed to start'));
        worker.onmessage = ({ data }) => {
          if (data.type === 'done') done(data.buffer);
          if (data.type === 'error') fail(new Error(data.message));
        };
        worker.postMessage({ type: 'encode', format: 'webm', wrapped: w, fonts: [], channels, sampleRate: 48_000 });
      });
      worker.terminate();
      const url = await new Promise<string>((done) => {
        const reader = new FileReader();
        reader.onload = () => done(reader.result as string);
        reader.readAsDataURL(new Blob([buffer]));
      });
      return url.slice(url.indexOf(',') + 1);
    }, metrics);
    const found = await describeVideo(Buffer.from(base64, 'base64'));
    expect([found.videoCodec, found.audioCodec, found.frames]).toEqual(['vp9', 'opus', 60]);
  } finally {
    await server.close();
  }
});
