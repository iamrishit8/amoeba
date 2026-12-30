// M13 phase 1: the Wrapped page in the built app, with GitHub answered by the pretend one (no test calls the real
// GitHub). Nothing is requested before Generate, only the two allowed hosts afterwards, and every failure says why.
import { expect, test, type Page } from '@playwright/test';
import { policy } from '../policy';
import { loadTruth, loadUser, mockGitHub, type FixtureUser, type MockOptions } from '../wrapped-mock';

// a service worker would hide requests from page.route
test.use({ serviceWorkers: 'block' });

const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

/** Catches every request that leaves localhost; GitHub's are answered from a fixture, the rest are refused. */
async function fakeGitHub(page: Page, user: FixtureUser, options: MockOptions = {}) {
  const mock = mockGitHub(user, options);
  const outside: string[] = [];
  await page.context().route(/^https?:\/\/(?!localhost)/, (route) => route.abort());
  page.on('request', (r) => {
    if (/^https?:\/\/(?!localhost)/.test(r.url())) outside.push(r.url());
  });
  await page.route('https://api.github.com/**', (route) => route.fulfill(mock.respond(route.request().url())));
  await page.route('https://avatars.githubusercontent.com/**', (route) => route.fulfill({ body: PIXEL, contentType: 'image/png', headers: { 'access-control-allow-origin': '*' } }));
  return { mock, outside };
}

async function generate(page: Page, who: string, year = '2025') {
  await page.getByTestId('wrapped-input').fill(who);
  await page.getByTestId('wrapped-year').selectOption(year);
  await page.getByTestId('wrapped-generate').click();
}

/** The story opens by itself; Escape leaves it for the page underneath. */
async function closeStory(page: Page) {
  await expect(page.getByTestId('wrapped-player')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('wrapped-player')).toHaveCount(0);
}

const value = (page: Page, id: string) => page.getByTestId(`wrapped-row-${id}`).getByTestId('wrapped-value');

test('nothing is requested before Generate, then only GitHub, and the numbers are right', async ({ page }) => {
  const truth = loadTruth<{ commits: number; prsOpened: number; prsMerged: number; issues: number; longestStreak: number }>('busy');
  const { outside } = await fakeGitHub(page, loadUser('busy'));

  await page.goto('/');
  await expect(page.getByTestId('privacy-pill')).toContainText('100% local');
  await page.goto('/#wrapped');
  await expect(page.getByTestId('privacy-pill')).toContainText('asks GitHub');
  await expect(page.getByTestId('wrapped-requests')).toContainText('api.github.com');
  await page.getByTestId('wrapped-input').fill('https://github.com/fixture-mira');
  await page.getByTestId('wrapped-year').selectOption('2025');
  await expect(page.getByTestId('wrapped-requests')).toContainText('2025 and 2024');
  expect(outside).toEqual([]);

  await page.getByTestId('wrapped-generate').click();
  await closeStory(page);
  await expect(page.getByTestId('wrapped-name')).toHaveText('Mira Vance');
  await expect(value(page, 'commits')).toHaveText(String(truth.commits));
  await expect(value(page, 'prs-opened')).toHaveText(String(truth.prsOpened));
  await expect(value(page, 'prs-merged')).toHaveText(String(truth.prsMerged));
  await expect(value(page, 'issues')).toHaveText(String(truth.issues));
  await expect(value(page, 'streak')).toHaveText(String(truth.longestStreak));
  await expect(page.getByTestId('wrapped-notices')).toContainText('copies');
  expect(outside.length).toBeGreaterThan(0);
  expect(outside.filter((u) => !/^https:\/\/(api\.github\.com|avatars\.githubusercontent\.com)\//.test(u))).toEqual([]);

  await page.getByTestId('home-link').click();
  await expect(page.getByTestId('home')).toBeVisible();
  await expect(page.getByTestId('privacy-pill')).toContainText('100% local');
});

test('bad input, unknown user, organisation and a quiet year each say so', async ({ page }) => {
  const user = loadUser('empty');
  const { outside } = await fakeGitHub(page, user);
  await page.goto('/#wrapped');
  const error = page.getByTestId('wrapped-error');

  await generate(page, 'github.com/fixture-ines/old-thing');
  await expect(error).toContainText('repository');
  expect(outside).toEqual([]);

  await generate(page, 'nobody-by-this-name');
  await expect(error).toHaveAttribute('data-kind', 'unknown-user');
  await expect(error).toContainText('no user called');

  await generate(page, 'fixture-ines');
  await expect(page.getByTestId('wrapped-no-activity')).toContainText('no public commits');
  await expect(error).toHaveCount(0);

  user.profile.type = 'Organization';
  await page.reload();
  await page.unroute('https://api.github.com/**');
  const org = mockGitHub(user);
  await page.route('https://api.github.com/**', (route) => route.fulfill(org.respond(route.request().url())));
  await generate(page, 'fixture-ines');
  await expect(error).toContainText('organisation');
});

test('rate limited: a countdown, then either what has arrived or nothing', async ({ page }) => {
  await fakeGitHub(page, loadUser('busy'), { searchLimit: 3, resetSeconds: 3600 });
  await page.goto('/#wrapped');

  await generate(page, 'fixture-mira');
  await expect(page.getByTestId('wrapped-countdown')).toContainText(/Continuing in \d+:\d\d/);
  await page.getByTestId('wrapped-cancel').click();
  await expect(page.getByTestId('wrapped-progress')).toHaveCount(0);
  await expect(page.getByTestId('wrapped-results')).toHaveCount(0);

  // a fresh allowance: the first totals arrive before it runs out
  const again = mockGitHub(loadUser('busy'), { searchLimit: 3, resetSeconds: 3600 });
  await page.unroute('https://api.github.com/**');
  await page.route('https://api.github.com/**', (route) => route.fulfill(again.respond(route.request().url())));
  await generate(page, 'fixture-mira');
  await expect(page.getByTestId('wrapped-countdown')).toBeVisible();
  await page.getByTestId('wrapped-show').click();
  await closeStory(page);
  await expect(page.getByTestId('wrapped-partial')).toContainText('Incomplete');
  await expect(value(page, 'commits')).toHaveText('160'); // GitHub's own count: the details never arrived
  await expect(value(page, 'prev-total')).toHaveText('unknown');
});

test('offline, and a problem at GitHub', async ({ page }) => {
  await fakeGitHub(page, loadUser('quiet'));
  await page.goto('/#wrapped');
  const error = page.getByTestId('wrapped-error');

  await page.unroute('https://api.github.com/**');
  await page.route('https://api.github.com/**', (route) => route.abort('internetdisconnected'));
  await generate(page, 'fixture-tobias');
  await expect(error).toHaveAttribute('data-kind', 'offline');

  await page.unroute('https://api.github.com/**');
  await page.route('https://api.github.com/**', (route) => route.fulfill({ status: 503, headers: { 'access-control-allow-origin': '*' }, body: '{}' }));
  await generate(page, 'fixture-tobias');
  await expect(error).toHaveAttribute('data-kind', 'github');
  await expect(error).toContainText('503');
});

test('the Wrapped-off policy from DEPLOY.md: Generate names it as the reason, the example still plays', async ({ page }) => {
  const { outside } = await fakeGitHub(page, loadUser('quiet'));
  await page.route('http://localhost:4317/**', async (route) => {
    const res = await route.fetch();
    await route.fulfill({ response: res, headers: { ...res.headers(), 'content-security-policy': policy('csp-wrapped-off') } });
  });
  await page.goto('/#wrapped');
  await generate(page, 'fixture-tobias');
  await expect(page.getByTestId('wrapped-error')).toHaveAttribute('data-kind', 'blocked');
  await expect(page.getByTestId('wrapped-error')).toContainText('security policy');
  expect(outside.filter((u) => u.includes('search'))).toEqual([]);
  await page.getByTestId('wrapped-see-example').click();
  await expect(page.getByTestId('wrapped-canvas')).toHaveAttribute('data-frames', /\d/);
});

test('the default policy from DEPLOY.md: a story with its picture, and no violation', async ({ page }) => {
  await fakeGitHub(page, loadUser('quiet'));
  const violations: string[] = [];
  page.on('console', (m) => m.text().includes('Content Security Policy') && violations.push(m.text()));
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) => console.error(`Content Security Policy: ${e.violatedDirective} ${e.blockedURI}`));
  });
  await page.route('http://localhost:4317/**', async (route) => {
    const res = await route.fetch();
    await route.fulfill({ response: res, headers: { ...res.headers(), 'content-security-policy': policy('csp') } });
  });
  await page.goto('/#wrapped');
  await generate(page, 'fixture-tobias');
  await closeStory(page);
  const picture = page.locator('[data-testid="wrapped-results"] img');
  await expect(picture).toHaveJSProperty('complete', true);
  expect(await picture.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
  expect(violations).toEqual([]);
});

test('lists the story, keeps it, reopens it without a request and deletes it', async ({ page }) => {
  const { outside } = await fakeGitHub(page, loadUser('nightowl'));
  await page.goto('/#wrapped');
  await generate(page, 'fixture-nox');
  await closeStory(page);
  await expect(page.getByTestId('wrapped-persona')).toContainText('Midnight Refactorer');
  await expect(page.getByTestId('wrapped-palette')).not.toBeEmpty();
  await expect(page.getByTestId('wrapped-world')).not.toBeEmpty();
  await expect(page.getByTestId('wrapped-genre')).toContainText('BPM');
  await expect(page.getByTestId('wrapped-notes')).toContainText('–');
  const notes = await page.getByTestId('wrapped-notes').textContent();
  await expect(page.getByTestId('wrapped-saved-item')).toHaveCount(1);

  await page.reload();
  const before = outside.length;
  await page.getByTestId('wrapped-open').click();
  await closeStory(page);
  await expect(page.getByTestId('wrapped-name')).toHaveText('Nox Ferreira');
  await expect(page.getByTestId('wrapped-notes')).toHaveText(notes!);
  expect(outside.length).toBe(before);

  await page.getByTestId('wrapped-delete').click();
  await expect(page.getByTestId('wrapped-saved')).toHaveCount(0);
  await expect(page.getByTestId('wrapped-results')).toHaveCount(0);
});

test('the example plays with no request at all, also offline, and is not saved', async ({ page }) => {
  const { outside } = await fakeGitHub(page, loadUser('empty'));
  await page.goto('/#wrapped');
  await expect(page.getByTestId('wrapped-see-example')).toBeVisible();
  await page.context().setOffline(true);
  await page.getByTestId('wrapped-see-example').click();
  await expect(page.getByTestId('wrapped-canvas')).toHaveAttribute('data-frames', /\d/);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('wrapped-example-note')).toContainText('invented');
  await expect(page.getByTestId('wrapped-name')).toHaveText('Alex Example');
  await expect(page.getByTestId('wrapped-saved')).toHaveCount(0);
  expect(outside).toEqual([]);
  await page.context().setOffline(false);
});

test('at phone width, light and dark, nothing runs off the side and the story fills the screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#wrapped');
  for (let theme = 0; theme < 2; theme++) {
    await page.getByTestId('theme-toggle').click();
    await page.getByTestId('wrapped-see-example').click();
    await expect(page.getByTestId('wrapped-canvas')).toHaveAttribute('data-frames', /\d/);
    expect((await page.getByTestId('wrapped-canvas').boundingBox())!.width).toBe(390);
    await expect(page.getByTestId('wrapped-close')).toBeInViewport();
    await closeStory(page);
    expect(await page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.querySelector('main')!.scrollWidth))).toBeLessThanOrEqual(390);
  }
});

test('the Home card leads to Wrapped, asks nothing by itself and fits narrow screens in both themes', async ({ page }) => {
  const { outside } = await fakeGitHub(page, loadUser('busy'));
  await page.goto('/');
  const card = page.getByTestId('wrapped-card');
  await expect(card).toContainText('only when you press Generate');
  await expect(page.getByTestId('privacy-pill')).toContainText('100% local');
  for (const width of [1400, 1024, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await card.scrollIntoViewIfNeeded();
    const box = (await card.boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    expect(await card.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
  }
  await page.getByTestId('wrapped-card-link').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('wrapped-form')).toBeVisible();
  await expect(page.getByTestId('privacy-pill')).toContainText('asks GitHub');
  expect(outside).toEqual([]);
  await page.getByTestId('home-link').click();
  await expect(card).toBeVisible();
});
