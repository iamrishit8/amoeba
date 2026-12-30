// Dev only: renders one WAV per genre from an invented user's year and prints its levels, to listen and to compare.
//   node scripts/wrapped-audio.mjs <out-dir> [user]     user: busy (default), nightowl, onerepo, huge, quiet
// Needs no running server and makes no request to GitHub.
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const [out, user = 'busy'] = process.argv.slice(2);
if (!out) throw new Error('usage: node scripts/wrapped-audio.mjs <out-dir> [user]');
mkdirSync(out, { recursive: true });

const server = await createServer({ server: { port: 0 }, logLevel: 'error' });
await server.listen();
const { fixtureMetrics } = await server.ssrLoadModule('/tests/wrapped-data.ts');
const metrics = await fixtureMetrics(user);
const browser = await chromium.launch();
const page = await browser.newPage();
page.on('pageerror', (e) => console.error(e.message));
await page.goto(server.resolvedUrls.local[0]);

/** 16-bit stereo. */
function wav(left, right, rate) {
  const data = Buffer.alloc(44 + left.length * 4);
  data.write('RIFF', 0);
  data.writeUInt32LE(data.length - 8, 4);
  data.write('WAVEfmt ', 8);
  data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20);
  data.writeUInt16LE(2, 22);
  data.writeUInt32LE(rate, 24);
  data.writeUInt32LE(rate * 4, 28);
  data.writeUInt16LE(4, 32);
  data.writeUInt16LE(16, 34);
  data.write('data', 36);
  data.writeUInt32LE(left.length * 4, 40);
  const sample = (x) => Math.round(Math.max(-1, Math.min(1, x)) * 32767);
  for (let i = 0; i < left.length; i++) {
    data.writeInt16LE(sample(left[i]), 44 + i * 4);
    data.writeInt16LE(sample(right[i]), 46 + i * 4);
  }
  return data;
}

for (const id of ['lofi', 'synthwave', 'house', 'dnb', 'ambient', 'chiptune']) {
  const result = await page.evaluate(
    async ({ metrics, id }) => {
      const { renderGenre } = await import('/tests/audio-measure.ts');
      const { measure, buffer } = await renderGenre(metrics, id);
      const base64 = (samples) => {
        const bytes = new Uint8Array(samples.buffer);
        let text = '';
        for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
        return btoa(text);
      };
      return { measure, rate: buffer.sampleRate, channels: [base64(buffer.getChannelData(0)), base64(buffer.getChannelData(1))] };
    },
    { metrics, id },
  );
  const [left, right] = result.channels.map((c) => {
    const bytes = Buffer.from(c, 'base64');
    return new Float32Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length));
  });
  const file = resolve(out, `${user}-${id}.wav`);
  writeFileSync(file, wav(left, right, result.rate));
  const m = result.measure;
  console.log(
    `${id.padEnd(10)} ${m.seconds.toFixed(2)}s/${m.storySeconds.toFixed(2)}s peak ${m.peak} rms ${m.rms} (intro ${m.introRms}, drop ${m.dropRms}) ` +
      `dc ${m.dc.toExponential(1)} step ${m.step.toFixed(2)} ends ${m.head.toFixed(3)}/${m.tail.toFixed(3)} bands ${m.bands.join('/')} % render ${m.renderMs} ms\n  ${file}`,
  );
}
await browser.close();
await server.close();
