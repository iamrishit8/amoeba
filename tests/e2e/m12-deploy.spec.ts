// M12 deploy check, extended in M13 6.5: both Content-Security-Policies in docs/DEPLOY.md let the whole app work (WASM
// parsers, nested workers, the TypeScript compiler, Cytoscape, Mermaid) with no violation. The default one opens
// exactly the two GitHub hosts; "Wrapped off" has `connect-src 'self'`, so the browser itself enforces "nothing leaves".
import { expect, test } from '@playwright/test';
import { policy } from '../policy';

const HOSTS = 'https://api.github.com https://avatars.githubusercontent.com';

for (const [block, name, connect] of [
  ['csp', 'default', `connect-src 'self' ${HOSTS};`],
  ['csp-wrapped-off', 'Wrapped off', "connect-src 'self';"],
] as const) {
test(`the ${name} Content-Security-Policy breaks nothing: analyse, map, flows, data, export`, async ({ page }) => {
  const csp = policy(block);
  expect(csp).toContain(connect);
  // every response carries the header (documents and worker scripts both take their policy from it)
  await page.route('**/*', async (route) => {
    const res = await route.fetch();
    await route.fulfill({ response: res, headers: { ...res.headers(), 'content-security-policy': csp } });
  });
  const violations: string[] = [];
  page.on('console', (m) => {
    if (/content.security.policy/i.test(m.text())) violations.push(m.text());
  });
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) => console.error(`Content-Security-Policy violation: ${e.violatedDirective} ${e.blockedURI}`));
  });

  await page.goto('/');
  await page.getByTestId('sample-project').click();
  await expect(page.getByTestId('progress')).toHaveCount(0, { timeout: 90_000 });
  await expect(page.getByText(/L1 \d+ files · L2 [1-9]\d* files/)).toBeVisible(); // WASM parse pool + L2 worker ran
  await page.getByTestId('tab-map').click();
  await expect(page.getByTestId('map-counts')).toContainText('nodes');
  await page.getByTestId('tab-flows').click();
  await page.getByTestId('tab-data').click();
  await page.getByTestId('tab-export').click();
  await expect(page.locator('[data-testid="report-diagram"] svg').first()).toBeVisible({ timeout: 30_000 }); // Mermaid
  await page.getByTestId('tab-search').click();
  await page.getByTestId('search-input').fill('user');
  await expect(page.getByTestId('symbol-results')).toBeVisible();
  expect(violations).toEqual([]);
});
}
