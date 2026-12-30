// M13 3.6 to 3.8: the story player in the built app, with GitHub answered by the pretend one.
import { expect, test, type Page } from '@playwright/test';
import { loadUser, mockGitHub, type FixtureUser } from '../wrapped-mock';

test.use({ serviceWorkers: 'block' });

async function open(page: Page, user: FixtureUser) {
  const mock = mockGitHub(user);
  await page.context().route(/^https?:\/\/(?!localhost)/, (route) => route.abort());
  await page.route('https://api.github.com/**', (route) => route.fulfill(mock.respond(route.request().url())));
  await page.goto('/#wrapped');
  await page.getByTestId('wrapped-input').fill(user.profile.login);
  await page.getByTestId('wrapped-year').selectOption('2025');
  await page.getByTestId('wrapped-generate').click();
  // the count appears once the clock has started
  await expect(page.getByTestId('wrapped-canvas')).toHaveAttribute('data-frames', /\d/);
}

const player = (page: Page) => page.getByTestId('wrapped-player');
const index = async (page: Page) => Number(await player(page).getAttribute('data-index'));
const slideCount = (page: Page) => page.getByTestId('wrapped-bars').locator('> span').count();

test('keyboard: arrows move, space pauses, M mutes and is remembered, Escape closes, Play reopens', async ({ page }) => {
  await open(page, loadUser('busy'));
  const p = player(page);
  await expect(p).toHaveAttribute('data-playing', 'true');
  await expect(p).toHaveAttribute('data-slide', 'opening');

  await page.keyboard.press('Space');
  await expect(p).toHaveAttribute('data-playing', 'false');
  await page.keyboard.press('ArrowRight');
  await expect(p).toHaveAttribute('data-slide', 'total');
  await expect(p).toHaveAttribute('data-playing', 'false');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowLeft');
  await expect(p).toHaveAttribute('data-slide', 'total');

  await page.keyboard.press('m');
  await expect(p).toHaveAttribute('data-muted', 'true');
  await page.keyboard.press('Space');
  await expect(p).toHaveAttribute('data-playing', 'true');

  await page.keyboard.press('Escape');
  await expect(p).toHaveCount(0);
  await page.getByTestId('wrapped-play').click();
  await expect(p).toHaveAttribute('data-slide', 'opening');
  await expect(p).toHaveAttribute('data-muted', 'true');
});

test('tap moves, holding pauses, the end card replays', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, loadUser('quiet'));
  const p = player(page);
  const box = (await page.getByTestId('wrapped-canvas').boundingBox())!;
  expect(box.width).toBe(390);
  const at = (x: number) => ({ x: box.x + box.width * x, y: box.y + box.height / 2 });

  await page.mouse.click(at(0.8).x, at(0.8).y);
  await expect(p).toHaveAttribute('data-index', '1');
  await page.mouse.click(at(0.1).x, at(0.1).y);
  await expect(p).toHaveAttribute('data-index', '0');

  await page.mouse.move(at(0.8).x, at(0.8).y);
  await page.mouse.down();
  await expect(p).toHaveAttribute('data-playing', 'false');
  await page.mouse.up();
  await expect(p).toHaveAttribute('data-playing', 'true');
  expect(await index(page)).toBe(0);

  const count = await slideCount(page);
  for (let i = 0; i < count; i++) await page.keyboard.press('ArrowRight');
  await expect(p).toHaveAttribute('data-ended', 'true');
  await expect(page.getByTestId('wrapped-end')).toBeVisible();
  await page.getByTestId('wrapped-replay').click();
  await expect(p).toHaveAttribute('data-index', '0');
  await expect(p).toHaveAttribute('data-ended', 'false');
});

test('the words of each slide are in the page, and can be read as a list', async ({ page }) => {
  await open(page, loadUser('busy'));
  const mirror = page.getByTestId('wrapped-mirror');
  await expect(mirror).toContainText('Your year in code');
  await expect(mirror).toContainText('Mira Vance');
  await page.keyboard.press('ArrowRight');
  await expect(mirror).toContainText('147 contributions');

  await page.getByTestId('wrapped-list-toggle').click();
  await expect(player(page)).toHaveAttribute('data-playing', 'false');
  await expect(page.getByTestId('wrapped-list-item')).toHaveCount(await slideCount(page));
  await expect(page.getByTestId('wrapped-list')).toContainText('This year you were');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('wrapped-list')).toHaveCount(0);
  await expect(player(page)).toBeVisible();
});

test('reduced motion: finished slides that stay until moved on by hand', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, loadUser('nightowl'));
  const p = player(page);
  const canvas = page.getByTestId('wrapped-canvas');
  await expect(p).toHaveAttribute('data-still', 'true');
  await expect(p).toHaveAttribute('data-playing', 'false');
  await expect(page.getByTestId('wrapped-play-pause')).toHaveCount(0);
  const first = await canvas.screenshot();
  await page.waitForTimeout(1200);
  expect((await canvas.screenshot()).equals(first)).toBe(true);
  await page.keyboard.press('Space');
  await expect(p).toHaveAttribute('data-playing', 'false');

  const count = await slideCount(page);
  for (let i = 1; i < count; i++) {
    await page.keyboard.press('ArrowRight');
    await expect(p).toHaveAttribute('data-index', String(i));
  }
  await page.keyboard.press('ArrowRight');
  await expect(p).toHaveAttribute('data-ended', 'true');
  await page.getByTestId('wrapped-replay').click();
  await expect(p).toHaveAttribute('data-index', '0');
  await expect(p).toHaveAttribute('data-playing', 'false');
});

test('a whole story plays to the end by itself, with a very long name in another script', async ({ page }) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const user = loadUser('quiet');
  const name = `${'山田太郎ソフトウェア開発者'.repeat(6)} محمد 👩‍👩‍👧‍👦`;
  user.profile.name = name;
  await open(page, user);
  await expect(page.getByTestId('wrapped-mirror')).toContainText(name);
  await expect(player(page)).toHaveAttribute('data-ended', 'true', { timeout: 60_000 });
  await expect(player(page)).toHaveAttribute('data-playing', 'false');
  await expect(player(page)).toHaveAttribute('data-slide', 'summary');
  await expect(page.getByTestId('wrapped-end')).toBeVisible();

  // the time inside drawFrame; a generous bound, the real figures are in docs/QUALITY.md
  const canvas = page.getByTestId('wrapped-canvas');
  expect(Number(await canvas.getAttribute('data-frames'))).toBeGreaterThan(300);
  expect(Number(await canvas.getAttribute('data-mean'))).toBeLessThan(12);
  expect(errors).toEqual([]);
});

test('sound: on once allowed, muted and volume remembered, and the sound leads the pictures', async ({ page }) => {
  await open(page, loadUser('busy'));
  const p = player(page);
  // whether this browser lets sound start by itself differs; either way the story is already running
  await expect(p).toHaveAttribute('data-playing', 'true');
  // the sound may still be starting: tap only if it really stays held back (a late tap would mute it)
  await expect(p).toHaveAttribute('data-sound', 'on', { timeout: 3000 }).catch(() => page.getByTestId('wrapped-sound').click());
  await expect(p).toHaveAttribute('data-sound', 'on');
  await page.keyboard.press('ArrowRight');
  await expect(p).toHaveAttribute('data-slide', 'total');
  await expect(p).toHaveAttribute('data-playing', 'true');
  await expect(p).toHaveAttribute('data-slide', 'heatmap', { timeout: 15_000 });

  await page.getByTestId('wrapped-volume').fill('0.35');
  await page.getByTestId('wrapped-sound').click();
  await expect(p).toHaveAttribute('data-sound', 'off');
  await expect(page.getByTestId('wrapped-volume')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.getByTestId('wrapped-play').click();
  await expect(p).toHaveAttribute('data-sound', 'off');
  await page.keyboard.press('m');
  await expect(p).toHaveAttribute('data-sound', 'on');
  await expect(page.getByTestId('wrapped-volume')).toHaveValue('0.35');
});

test('sound held back by the browser: the pictures run and one tap turns it on', async ({ page }) => {
  // a context that stays suspended until there has been a click inside the player
  await page.addInitScript(() => {
    let clicked = false;
    addEventListener('click', (e) => (clicked ||= (e.target as Element).closest('.wrapped-player') !== null), true);
    const Real = window.AudioContext;
    window.AudioContext = class extends Real {
      constructor(options?: AudioContextOptions) {
        super(options);
        if (!clicked) void super.suspend();
      }
      get state() {
        return clicked ? super.state : 'suspended';
      }
      resume() {
        return clicked ? super.resume() : new Promise<void>(() => {});
      }
    };
  });
  await open(page, loadUser('busy'));
  const p = player(page);
  await expect(p).toHaveAttribute('data-sound', 'blocked');
  // the pictures do not wait
  await expect(p).toHaveAttribute('data-slide', 'total', { timeout: 15_000 });
  await page.getByRole('button', { name: 'Tap for sound' }).click();
  await expect(p).toHaveAttribute('data-sound', 'on');
  await expect(p).toHaveAttribute('data-playing', 'true');
});

test('reduced motion: no sound until asked for, and then the slides still stay', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, loadUser('nightowl'));
  const p = player(page);
  await expect(p).toHaveAttribute('data-sound', 'off');
  await page.getByTestId('wrapped-sound').click();
  await expect(p).toHaveAttribute('data-sound', 'on');
  await page.waitForTimeout(1200);
  await expect(p).toHaveAttribute('data-index', '0');
  await expect(p).toHaveAttribute('data-playing', 'false');
});
