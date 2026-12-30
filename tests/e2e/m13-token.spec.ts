// M13 phase 7: token mode in the built app, against the pretend GitHub (no real token exists in the tests). The token
// must reach api.github.com as a header and be found nowhere else: not in storage, the page, an address or a download.
import { expect, test, type Page, type Request } from '@playwright/test';
import { loadUser, mockGitHub, type FixtureUser, type MockOptions } from '../wrapped-mock';

// a service worker would hide requests from page.route
test.use({ serviceWorkers: 'block' });

const TOKEN = 'github_pat_INVENTED0000000000000000000000';
const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

async function fakeGitHub(page: Page, user: FixtureUser, options: MockOptions = {}) {
  const mock = mockGitHub(user, options);
  const outside: Request[] = [];
  const logged: string[] = [];
  page.on('console', (m) => logged.push(m.text()));
  page.on('pageerror', (e) => logged.push(e.message));
  await page.context().route(/^https?:\/\/(?!localhost)/, (route) => route.abort());
  page.on('request', (r) => {
    if (/^https?:\/\/(?!localhost)/.test(r.url())) outside.push(r);
  });
  await page.route('https://api.github.com/**', (route) => {
    const r = route.request();
    return route.fulfill(mock.respond(r.url(), { token: r.headers().authorization?.replace('Bearer ', ''), body: r.postData() ?? undefined }));
  });
  await page.route('https://avatars.githubusercontent.com/**', (route) => route.fulfill({ body: PIXEL, contentType: 'image/png', headers: { 'access-control-allow-origin': '*' } }));
  return { mock, outside, logged };
}

async function generate(page: Page, who: string, token?: string) {
  await page.getByTestId('wrapped-input').fill(who);
  await page.getByTestId('wrapped-year').selectOption('2025');
  if (token !== undefined) {
    if (!(await page.getByTestId('wrapped-token').isVisible())) await page.getByTestId('wrapped-token-toggle').click();
    await page.getByTestId('wrapped-token').fill(token);
  }
  await page.getByTestId('wrapped-generate').click();
}

async function closeStory(page: Page) {
  await expect(page.getByTestId('wrapped-player')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('wrapped-player')).toHaveCount(0);
}

/** Everything the browser keeps for this site, and the page itself. */
const everything = (page: Page) =>
  page.evaluate(async () => {
    const kept: unknown[] = [{ ...localStorage }, { ...sessionStorage }, document.cookie, location.href, document.documentElement.outerHTML];
    for (const field of document.querySelectorAll('input')) kept.push(field.value);
    for (const { name } of await indexedDB.databases()) {
      const db = await new Promise<IDBDatabase>((ok, no) => {
        const open = indexedDB.open(name!);
        open.onsuccess = () => ok(open.result);
        open.onerror = () => no(open.error);
      });
      for (const store of db.objectStoreNames) {
        kept.push(await new Promise((ok) => (db.transaction(store).objectStore(store).getAll().onsuccess = (e) => ok((e.target as IDBRequest).result))));
      }
      db.close();
    }
    for (const key of await caches.keys()) for (const r of await (await caches.open(key)).keys()) kept.push(r.url);
    return JSON.stringify(kept);
  });

test('the token goes to api.github.com as a header and is kept nowhere', async ({ page }) => {
  const { outside, logged } = await fakeGitHub(page, loadUser('busy'));
  await page.goto('/#wrapped');
  await generate(page, 'fixture-mira', TOKEN);
  await closeStory(page);

  const api = outside.filter((r) => new URL(r.url()).host === 'api.github.com');
  expect(api.length).toBeGreaterThan(0);
  for (const r of api) expect((await r.allHeaders()).authorization).toBe(`Bearer ${TOKEN}`);
  const pictures = outside.filter((r) => new URL(r.url()).host === 'avatars.githubusercontent.com');
  expect(pictures.length).toBeGreaterThan(0);
  for (const r of pictures) expect(JSON.stringify(await r.allHeaders())).not.toContain(TOKEN);
  expect(outside.length).toBe(api.length + pictures.length);
  for (const r of outside) expect(r.url() + (r.postData() ?? '')).not.toContain(TOKEN);

  await expect(page.getByTestId('wrapped-token')).toHaveValue('');
  expect(await everything(page)).not.toContain(TOKEN);
  expect(logged.join('\n')).not.toContain(TOKEN);

  // held in memory for the next story of this visit, and forgotten on request
  const before = outside.length;
  await generate(page, 'fixture-mira');
  await closeStory(page);
  const again = outside.slice(before).filter((r) => new URL(r.url()).host === 'api.github.com');
  expect((await again[0].allHeaders()).authorization).toBe(`Bearer ${TOKEN}`);
  await page.getByTestId('wrapped-token-forget').click();
  const after = outside.length;
  await generate(page, 'fixture-mira');
  await closeStory(page);
  for (const r of outside.slice(after)) expect((await r.allHeaders()).authorization).toBeUndefined();

  // and gone after a reload
  await generate(page, 'fixture-mira', TOKEN);
  await closeStory(page);
  await page.reload();
  await expect(page.getByTestId('wrapped-token-forget')).toHaveCount(0);
  expect(await everything(page)).not.toContain(TOKEN);
});

const PRIVATE = /quetzal|nightfall|obsidian|zanzibar|wombat|marmalade|embargo|salary/i;

/** The story as words: the list view holds every slide. */
async function listView(page: Page) {
  await page.getByTestId('wrapped-play').click();
  await page.getByTestId('wrapped-list-toggle').click();
  const text = await page.getByTestId('wrapped-list').textContent();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('wrapped-player')).toHaveCount(0);
  return text!;
}

test('private repositories are nameless unless switched on, and never saved by name', async ({ page }) => {
  await fakeGitHub(page, loadUser('private'), { token: { value: TOKEN, owner: 'fixture-noor' } });
  await page.goto('/#wrapped');
  await generate(page, 'fixture-noor', TOKEN);
  await closeStory(page);

  await expect(page.getByTestId('wrapped-row-contributions').getByTestId('wrapped-value')).toHaveText('172');
  await expect(page.getByTestId('wrapped-row-reviews').getByTestId('wrapped-value')).toHaveText('6');
  await expect(page.getByTestId('wrapped-row-top-repos')).toContainText('a private project');
  expect(await page.locator('body').textContent()).not.toMatch(PRIVATE);
  const list = await listView(page);
  expect(list).toContain('a private project');
  expect(list).not.toMatch(PRIVATE);
  expect(await everything(page)).not.toMatch(PRIVATE);

  await page.getByTestId('wrapped-show-private').check();
  await expect(page.getByTestId('wrapped-row-top-repos')).toContainText('quetzal-payroll');
  const named = await listView(page);
  expect(named).toContain('quetzal-payroll');
  // names on request, messages never
  expect(named).not.toMatch(/zanzibar|wombat|marmalade|embargo|salary/i);

  await page.reload();
  await page.getByTestId('wrapped-open').click();
  await closeStory(page);
  await expect(page.getByTestId('wrapped-show-private')).toHaveCount(0);
  await expect(page.getByTestId('wrapped-private')).toContainText('names are not saved');
  expect(await page.locator('body').textContent()).not.toMatch(PRIVATE);
  expect(await everything(page)).not.toMatch(PRIVATE);
});

test('a refused token, a mistyped one and one too narrow each say so', async ({ page }) => {
  const { outside } = await fakeGitHub(page, loadUser('private'), { token: { value: TOKEN, owner: 'fixture-noor' }, noGraphql: true });
  await page.goto('/#wrapped');

  await generate(page, 'fixture-noor', 'not a token!');
  await expect(page.getByTestId('wrapped-error')).toContainText('does not look like a GitHub token');
  expect(outside).toEqual([]);

  const wrong = 'ghp_EXPIRED000000000000000000000';
  await generate(page, 'fixture-noor', wrong);
  await expect(page.getByTestId('wrapped-error')).toHaveAttribute('data-kind', 'bad-token');
  await expect(page.getByTestId('wrapped-error')).toContainText('expired');
  // not held on to, and not shown anywhere
  await expect(page.getByTestId('wrapped-token-forget')).toHaveCount(0);
  expect(await everything(page)).not.toContain(wrong);

  await generate(page, 'fixture-noor', TOKEN);
  await closeStory(page);
  await expect(page.getByTestId('wrapped-notices')).toContainText('may not read the contribution calendar');

  await page.getByTestId('wrapped-token-guide-toggle').click();
  await expect(page.getByTestId('wrapped-token-guide')).toContainText('Read-only');
});
