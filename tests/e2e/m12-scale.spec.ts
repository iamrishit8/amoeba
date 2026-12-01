// M12 scale in the browser: a folder wider than the node budget opens (largest children + one "+ N more" node), and the
// export preview, now computed in the worker, still renders.
import { expect, test } from '@playwright/test';
import { strToU8, zipSync } from 'fflate';
import { uploadZip } from './util';

test('a folder with 300 sub-folders opens on the map with a "+ more" group; export still renders', async ({ page }) => {
  const e: Record<string, Uint8Array> = {};
  for (let m = 0; m < 300; m++) {
    const dep = m > 0 ? `import { f${m - 1} } from '../m${m - 1}/index';\n` : '';
    e[`wide/src/m${m}/index.ts`] = strToU8(`${dep}export function f${m}() {\n  return ${m};\n}\n`);
  }
  await page.goto('/');
  await uploadZip(page, 'wide', Buffer.from(zipSync(e)));
  await expect(page.getByTestId('project-name')).toHaveText('wide');
  await expect(page.getByTestId('progress')).toHaveCount(0, { timeout: 90_000 });

  await page.getByTestId('tab-map').click();
  // src/ is the single top folder, so it opens: 249 module folders + "+ 51 folders" + the src/ box itself
  await expect(page.getByTestId('map-counts')).toContainText('251 nodes');
  await expect(page.getByTestId('map-counts')).toContainText('(max 500)');

  // one top folder groups into a single module, so the matrix hides itself (m5-deps-health covers the matrix itself)
  await page.getByTestId('tab-deps').click();
  await expect(page.getByRole('heading', { name: 'Dependencies', exact: true })).toBeVisible();
  await expect(page.getByTestId('dsm-card')).toHaveCount(0);
  await page.getByTestId('tab-export').click();
  await expect(page.getByTestId('report').locator('[data-section="architecture"]')).toBeVisible();
  await expect(page.getByTestId('export-pdf')).toBeEnabled();
});
