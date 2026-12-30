// README screenshots of the bundled sample project (opt-in: SHOTS=1 npx playwright test docs-screenshots).
// Re-run after a visible UI change; the images go to docs/screenshots/ and are linked from README.md.
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const OUT = fileURLToPath(new URL('../../docs/screenshots/', import.meta.url));
test.skip(!process.env.SHOTS, 'opt-in: SHOTS=1');
test.use({ viewport: { width: 1360, height: 820 }, deviceScaleFactor: 1 });

async function shot(page: Page, name: string) {
  await page.waitForTimeout(1200); // enter animations and layouts settle
  await page.screenshot({ path: `${OUT}${name}.png` });
}

test('screenshots for the README', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'one set is enough');
  test.setTimeout(180_000);
  mkdirSync(OUT, { recursive: true });
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  await shot(page, 'home');
  await page.getByTestId('sample-project').click();
  await expect(page.getByTestId('progress')).toHaveCount(0, { timeout: 90_000 });
  await shot(page, 'orientation');
  await page.getByTestId('tab-map').click();
  await page.waitForTimeout(1500);
  // a fitted map of this size is below label-readable zoom (QUALITY.md, UI): zoom in for a legible picture
  for (let i = 0; i < 3; i++) await page.getByTestId('graph-zoom-in').click();
  await shot(page, 'map');
  for (const tab of ['flows', 'deps', 'decisions']) {
    await page.getByTestId(`tab-${tab}`).click();
    await shot(page, tab);
  }
  await page.getByTestId('theme-toggle').click();
  await page.getByTestId('tab-data').click();
  await shot(page, 'data-dark');
});

test('screenshot of a GitHub Wrapped slide, from the built-in example', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'one set is enough');
  // reduced motion: finished slides, so the picture is the same every time
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#wrapped');
  await page.getByTestId('wrapped-see-example').click();
  await expect(page.getByTestId('wrapped-canvas')).toHaveAttribute('data-frames', /\d/);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await shot(page, 'wrapped');
});
