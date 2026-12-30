// M13 phase 5: what the end card saves, in the built app, with GitHub answered by the pretend one.
import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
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
