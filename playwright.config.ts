import { defineConfig, devices } from '@playwright/test';

// Chromium always; Firefox and WebKit (Safari's engine) on request: BROWSERS=all npm run test:e2e (M12 browser matrix).
const extra = (process.env.BROWSERS ?? '').split(',').map((b) => b.trim());
const all = extra.includes('all');
const viewport = { width: 1400, height: 900 };

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 120_000,
  expect: { timeout: 30_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: { baseURL: 'http://localhost:4317', headless: true, viewport },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], viewport } },
    ...(all || extra.includes('firefox') ? [{ name: 'firefox', use: { ...devices['Desktop Firefox'], viewport } }] : []),
    ...(all || extra.includes('webkit') ? [{ name: 'webkit', use: { ...devices['Desktop Safari'], viewport } }] : []),
  ],
  webServer: {
    command: 'npm run build && npx vite preview --port 4317 --strictPort',
    url: 'http://localhost:4317',
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
