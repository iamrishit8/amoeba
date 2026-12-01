// M12 deploy check: the strict Content-Security-Policy recommended in docs/DEPLOY.md lets the whole app work (WASM
// parsers, nested workers, the TypeScript compiler, Cytoscape, Mermaid) with no violation. `connect-src 'self'` makes
// "nothing leaves the browser" something the browser enforces, not only something the code promises.
import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** The policy, read from the deploy guide so the doc and the test cannot drift apart. */
function policy(): string {
  const doc = readFileSync(fileURLToPath(new URL('../../docs/DEPLOY.md', import.meta.url)), 'utf8');
  const m = doc.match(/```csp\n([\s\S]*?)\n```/);
  if (!m) throw new Error('docs/DEPLOY.md has no ```csp block');
  return m[1].split('\n').map((l) => l.trim()).filter(Boolean).join(' ');
}

test('the recommended Content-Security-Policy breaks nothing: analyse, map, flows, data, export', async ({ page }) => {
  const csp = policy();
  expect(csp).toContain("connect-src 'self'");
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
