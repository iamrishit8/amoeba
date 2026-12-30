// Dev only: draws Wrapped slides from the invented users into PNG contact sheets, to look at them.
//   node scripts/wrapped-sheets.mjs <out-dir> [sheet…]     sheets: slides, edge, worlds, palettes, motion (default: all)
// `contrast` (only when named) prints, for every palette × world × slide, the text that is hardest to read.
// Needs no running server and makes no request to GitHub (tests/wrapped-mock.ts answers).
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const [out, ...wanted] = process.argv.slice(2);
if (!out) throw new Error('usage: node scripts/wrapped-sheets.mjs <out-dir> [sheet…]');
mkdirSync(out, { recursive: true });

const server = await createServer({ server: { port: 0 }, logLevel: 'error' });
await server.listen();
const { fixtureMetrics } = await server.ssrLoadModule('/tests/wrapped-data.ts');
const metrics = {};
for (const name of ['busy', 'nightowl', 'onerepo', 'huge', 'quiet']) metrics[name] = await fixtureMetrics(name);

const browser = await chromium.launch();
const page = await browser.newPage();
page.on('console', (m) => console.log(m.text()));
page.on('pageerror', (e) => console.error(e.message));
await page.goto(server.resolvedUrls.local[0]);

const sheets = await page.evaluate(
  async ({ metrics, wanted }) => {
    const { buildWrapped } = await import('/src/core/wrapped/build.ts');
    const { drawFrame, settledTime } = await import('/src/core/wrapped/draw/frame.ts');
    const { SLIDES } = await import('/src/core/wrapped/data/slides.ts');
    const { PALETTES } = await import('/src/core/wrapped/data/palettes.ts');
    const { WORLDS } = await import('/src/core/wrapped/data/worlds.ts');
    for (const weight of [400, 500, 700]) await document.fonts.load(`${weight} 40px "Google Sans Variable"`, 'Aé');
    for (const weight of [400, 500]) await document.fonts.load(`${weight} 40px "Geist Mono"`, 'Aé');

    /** Every slide there is, whether or not this person's story would pick it: one with data. */
    const all = (w) => {
      const slides = [];
      for (const id of Object.keys(SLIDES)) {
        try {
          const only = { ...w, story: { ...w.story, seconds: 6, slides: [{ id, start: 0, duration: 4, bar: 0, bars: 2 }] } };
          const c = document.createElement('canvas');
          drawFrame(c.getContext('2d'), only, 3.9);
          slides.push({ id, only });
        } catch {
          /* no data for this slide */
        }
      }
      return slides;
    };
    const sheet = (cells, columns, scale = 0.25) => {
      const cw = 1080 * scale;
      const ch = 1920 * scale;
      const canvas = document.createElement('canvas');
      canvas.width = columns * (cw + 8);
      canvas.height = Math.ceil(cells.length / columns) * (ch + 8);
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#888';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      cells.forEach(({ w, t, options }, i) => {
        ctx.save();
        ctx.translate((i % columns) * (cw + 8), Math.floor(i / columns) * (ch + 8));
        ctx.scale(scale, scale);
        drawFrame(ctx, w, t, options);
        ctx.restore();
      });
      return canvas.toDataURL('image/png');
    };
    const want = (name) => !wanted.length || wanted.includes(name);
    const result = {};
    const busy = buildWrapped(metrics.busy);
    if (want('slides')) {
      for (const name of ['busy', 'nightowl', 'onerepo', 'huge', 'quiet']) {
        const w = buildWrapped(metrics[name]);
        result[`slides-${name}`] = sheet(all(w).map((s) => ({ w: s.only, t: 3.7 })), 4);
      }
    }
    if (want('edge')) {
      const long = 'Maximiliana Konstantinopolska-Featherstonehaugh von Überlingen';
      const repo = 'the-extremely-long-repository-name-that-nobody-should-ever-have-chosen-v2';
      const cases = [
        { name: long, login: 'abcdefghijklmnopqrstuvwxyz-abcdefghijkl', repo, lang: 'Jupyter Notebook', message: 'fix: '.repeat(20) + 'x'.repeat(80) },
        { name: '山田太郎ソフトウェア開発者の長い名前そしてもっと長い名前', login: 'yamada', repo: '機械学習プロジェクト・データ解析ツールキット', lang: 'C++', message: '修正：ログインできない不具合を直しました。テストも追加しました。' },
        { name: 'محمد عبد الرحمن', login: 'mohammed', repo: 'مشروع', lang: 'Go', message: 'إصلاح خطأ 🐛🎉' },
      ];
      const cells = cases.map((x) => {
        const m = structuredClone(metrics.busy);
        Object.assign(m, { name: x.name, login: x.login });
        m.topRepos.value.forEach((r, i) => (r.name = i % 2 ? r.name : x.repo));
        m.languages.value[0].name = x.lang;
        m.contributions.value = 1234567;
        const msg = m.messages.value;
        msg.shortest = x.message;
        msg.words = [[x.repo, 40], ['internationalisation', 30], ['fix', 9]];
        msg.latestNight = { time: '04:59', date: '2025-09-30', message: x.message, repo: x.repo };
        if (m.newRepos.value) m.newRepos.value.mostStarred = { name: x.repo, stars: 123456 };
        if (m.openSource.value) m.openSource.value = { count: 128, commits: 4096, repos: [x.repo, `org/${x.repo}`] };
        return buildWrapped(m);
      });
      cells.forEach((w, i) => (result[`edge-${i}`] = sheet(all(w).map((s) => ({ w: s.only, t: 3.7 })), 4)));
    }
    const dressed = (id, palette, world) => ({ ...busy, identity: { ...busy.identity, palette, world } });
    const some = (w) => all(w).filter((s) => ['opening', 'total', 'heatmap', 'repos', 'persona', 'summary'].includes(s.id));
    if (want('worlds')) {
      result.worlds = sheet(Object.keys(WORLDS).flatMap((world, i) => some(dressed(null, PALETTES[i], world)).map((s) => ({ w: s.only, t: 3.7 }))), 6, 0.2);
    }
    if (want('palettes')) {
      result.palettes = sheet(PALETTES.flatMap((p) => some(dressed(null, p, busy.identity.world)).map((s) => ({ w: s.only, t: 3.7 }))), 6, 0.2);
    }
    if (wanted.includes('contrast')) {
      // what is under each piece of text is read back just before the text is painted
      const lum = (r, g, b) => [r, g, b].map((v) => v / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
      const canvas = document.createElement('canvas');
      canvas.width = 540;
      canvas.height = 960;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      const paint = ctx.fillText.bind(ctx);
      let found = [];
      ctx.fillText = (text, x, y) => {
        const size = Number(/([\d.]+)px/.exec(ctx.font)[1]);
        const m = ctx.getTransform();
        const width = ctx.measureText(text).width;
        const left = ctx.textAlign === 'center' ? x - width / 2 : ctx.textAlign === 'right' ? x - width : x;
        const a = m.transformPoint({ x: left, y: y - size * 0.7 });
        const b = m.transformPoint({ x: left + width, y: y + size * 0.05 });
        if (ctx.globalAlpha > 0.95 && b.x - a.x >= 1 && b.y - a.y >= 1) {
          const data = ctx.getImageData(a.x, a.y, Math.ceil(b.x - a.x), Math.ceil(b.y - a.y)).data;
          const hex = ctx.fillStyle;
          const ink = lum(...[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)));
          const ratios = [];
          for (let i = 0; i < data.length; i += 4) {
            const under = lum(data[i], data[i + 1], data[i + 2]);
            ratios.push((Math.max(ink, under) + 0.05) / (Math.min(ink, under) + 0.05));
          }
          ratios.sort((p, q) => p - q);
          // all but the worst 5% of the pixels behind the word; large type is 24 CSS px on a 390 px wide phone
          found.push({ text, large: size >= 66, ratio: ratios[Math.floor(ratios.length * 0.05)] });
        }
        paint(text, x, y);
      };
      const lowest = { small: [], large: [] };
      for (const palette of PALETTES) {
        for (const world of Object.keys(WORLDS)) {
          for (const { id, only } of all(dressed(null, palette, world))) {
            for (const t of [2.9, 3.7]) {
              found = [];
              ctx.setTransform(0.5, 0, 0, 0.5, 0, 0);
              drawFrame(ctx, only, t);
              for (const f of found) lowest[f.large ? 'large' : 'small'].push({ ...f, where: `${palette.id} ${world} ${id}` });
            }
          }
        }
      }
      for (const [kind, floor] of [['small', 4.5], ['large', 3]]) {
        const list = lowest[kind].sort((p, q) => p.ratio - q.ratio);
        console.log(`${kind}: ${list.length} checked, ${list.filter((f) => f.ratio < floor).length} under ${floor}`);
        for (const f of list.slice(0, 12)) console.log(`  ${f.ratio.toFixed(2)} ${f.where} "${f.text}"`);
      }
    }
    if (want('motion')) {
      const cells = [];
      busy.story.slides.slice(0, 6).forEach((s) => [0.15, 0.3, 0.7, 1.3].forEach((u) => cells.push({ w: busy, t: s.start + u })));
      result.motion = sheet(cells, 4, 0.2);
      result.settled = sheet(busy.story.slides.map((_, i) => ({ w: busy, t: settledTime(busy, i) })), 4);
    }
    return result;
  },
  { metrics, wanted },
);

for (const [name, url] of Object.entries(sheets)) writeFileSync(`${out}/${name}.png`, Buffer.from(url.split(',')[1], 'base64'));
console.log(Object.keys(sheets).join(' '));
await browser.close();
await server.close();
