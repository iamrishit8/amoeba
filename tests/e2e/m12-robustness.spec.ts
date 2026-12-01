// M12 robustness in the real browser: cancel and a worker crash mid-run, hostile ZIPs and a full disk must all end
// in a clear message and a usable app, and a second analysis must work afterwards.
import { expect, test, type Page } from '@playwright/test';
import { strToU8, zipSync } from 'fflate';
import { analyzeFixture, fixtureZip, uploadZip } from './util';

/** A project big enough that the analysis is still running when the test acts on it. */
function slowZip(files = 2500): Buffer {
  const e: Record<string, Uint8Array> = {};
  for (let i = 0; i < files; i++) {
    const dep = i > 0 ? `import { f${i - 1} } from '../d${(i - 1) % 50}/f${i - 1}';\n` : '';
    e[`slow/src/d${i % 50}/f${i}.ts`] = strToU8(`${dep}export function f${i}(x: number) {\n  if (x > ${i}) return x * 2;\n  for (let k = 0; k < x; k++) x += k;\n  return x;\n}\n`);
  }
  return Buffer.from(zipSync(e, { level: 1 }));
}

async function expectHomeUsable(page: Page) {
  await expect(page.getByTestId('progress')).toHaveCount(0);
  await expect(page.getByTestId('dropzone')).toBeVisible();
  await analyzeFixture(page, 'express-mongoose');
  await expect(page.getByTestId('summary')).toBeVisible();
}

test('cancel mid-run: back to Home with no error, and the next analysis works', async ({ page }) => {
  await page.goto('/');
  await uploadZip(page, 'slow', slowZip());
  await expect(page.getByTestId('progress')).toBeVisible();
  await page.getByTestId('progress-cancel').click();
  await expect(page.getByTestId('progress')).toHaveCount(0);
  await expect(page.getByTestId('error-banner')).toHaveCount(0);
  await expect(page.getByTestId('project-name')).toHaveCount(0);
  await expectHomeUsable(page);
});

test('worker crash mid-run: a plain-language error, nothing stuck, and the next analysis works', async ({ page }) => {
  // Record every Worker the page creates so the test can kill one the way the browser does on out-of-memory.
  // WebKit sends no `error` event for a dead worker; the client's watchdog catches that (lowered here from 30 s).
  await page.addInitScript(() => {
    (globalThis as unknown as { __amoebaWorkerTimeoutMs: number }).__amoebaWorkerTimeoutMs = 3000;
    const W = window.Worker;
    const made: Worker[] = [];
    (window as unknown as { __workers: Worker[] }).__workers = made;
    window.Worker = class extends W {
      constructor(url: string | URL, opts?: WorkerOptions) {
        super(url, opts);
        made.push(this);
      }
    } as typeof Worker;
  });
  await page.goto('/');
  await uploadZip(page, 'slow', slowZip());
  await expect(page.getByTestId('progress')).toBeVisible();
  await page.evaluate(() => {
    for (const w of (window as unknown as { __workers: Worker[] }).__workers) {
      w.terminate();
      w.dispatchEvent(new ErrorEvent('error', { message: 'Out of memory' }));
    }
  });
  await expect(page.getByTestId('error-banner')).toContainText(/stopped (unexpectedly|responding)/);
  await expect(page.getByTestId('progress')).toHaveCount(0);
  await expectHomeUsable(page);
});

test('hostile and damaged ZIPs: a bomb is stopped and skipped with a reason, junk is a clear error', async ({ page }) => {
  await page.goto('/');
  const bomb = zipSync({ 'evil/src/bomb.ts': new Uint8Array(24 * 1024 * 1024).fill(0x61), 'evil/src/ok.ts': strToU8('export const ok = 1;\n'), 'evil/src/main.ts': strToU8("import { ok } from './ok';\nconsole.log(ok);\n") }, { level: 9 });
  // lie about the uncompressed size in the local and central headers, as a zip bomb does
  const v = new DataView(bomb.buffer);
  for (let i = 0; i + 30 < bomb.length; i++) {
    if (bomb[i] !== 0x50 || bomb[i + 1] !== 0x4b) continue;
    if (bomb[i + 2] === 3 && bomb[i + 3] === 4) v.setUint32(i + 22, 100, true);
    else if (bomb[i + 2] === 1 && bomb[i + 3] === 2) v.setUint32(i + 24, 100, true);
  }
  await uploadZip(page, 'evil', Buffer.from(bomb));
  await expect(page.getByTestId('project-name')).toHaveText('evil');
  await expect(page.getByTestId('progress')).toHaveCount(0, { timeout: 60_000 });
  await expect(page.getByTestId('notices')).toContainText('zip bomb');
  await page.getByTestId('skipped').getByRole('button', { name: 'Show list' }).click();
  await expect(page.getByTestId('skipped')).toContainText('bomb.ts');
  await expect(page.getByTestId('skipped')).toContainText('although the archive says');

  await page.getByTestId('home-link').click();
  await uploadZip(page, 'junk', Buffer.from(new Uint8Array(5000).map((_, i) => (i * 31 + 7) % 256)));
  await expect(page.getByTestId('error-banner')).toContainText('not a readable ZIP');
  await expectHomeUsable(page);
});

test('browser storage full: results stay on screen and the page says they could not be stored', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'quota override is a Chromium DevTools feature');
  await page.goto('/');
  // a real QuotaExceededError from the browser (saving happens inside the worker, so it cannot be stubbed from the page)
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Storage.overrideQuotaForOrigin', { origin: new URL(page.url()).origin, quotaSize: 1 });
  await uploadZip(page, 'express-mongoose', fixtureZip('express-mongoose'));
  await expect(page.getByTestId('project-name')).toHaveText('express-mongoose');
  await expect(page.getByTestId('progress')).toHaveCount(0, { timeout: 90_000 });
  await expect(page.getByTestId('notices')).toContainText(/could not be saved to browser storage|storage is full/);
  await expect(page.getByTestId('summary')).toBeVisible();
  await cdp.send('Storage.overrideQuotaForOrigin', { origin: new URL(page.url()).origin });
});
