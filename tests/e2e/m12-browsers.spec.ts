// M12 browser matrix: the two ways to pick a folder, and the nested workers analysis relies on, in every engine.
// Run on all three with BROWSERS=all npm run test:e2e (Chromium alone by default).
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { FIXTURES } from '../helpers';

test('choose folder without File System Access (Firefox, Safari): the folder input is used and nested workers run', async ({ page, browserName }) => {
  // Chromium has showDirectoryPicker; hide it so every engine takes the <input webkitdirectory> path
  if (browserName === 'chromium') await page.addInitScript(() => delete (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker);
  await page.goto('/');
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose folder' }).click();
  await (await chooser).setFiles(join(FIXTURES, 'nestjs-prisma'));
  await expect(page.getByTestId('project-name')).toHaveText('nestjs-prisma');
  await expect(page.getByTestId('progress')).toHaveCount(0, { timeout: 90_000 });
  // parsing runs in the nested parse pool and L2 in its own nested worker: both must have produced results
  await expect(page.getByText(/L1 \d+ files · L2 [1-9]\d* files/)).toBeVisible();
  await expect(page.getByTestId('entries')).toContainText('src/main.ts');
});

test('choose folder with File System Access (Chromium): the directory handle is walked', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'showDirectoryPicker is Chromium-only');
  await page.addInitScript(() => {
    // a minimal in-memory FileSystemDirectoryHandle: what fromDirectoryHandle needs (entries, kind, getFile)
    const tree: Record<string, string> = {
      'package.json': '{"name":"picked","dependencies":{"express":"^4.18.0"}}',
      'src/app.ts': "import express from 'express';\nimport { users } from './users';\nconst app = express();\napp.get('/users', users);\napp.listen(3000);\n",
      'src/users.ts': 'export function users(_req: unknown, res: { json: (x: unknown) => void }) {\n  res.json([]);\n}\n',
      'node_modules/express/index.js': 'module.exports = {};\n',
    };
    const dir = (name: string, prefix: string): unknown => ({
      kind: 'directory',
      name,
      async *entries() {
        const seen = new Set<string>();
        for (const p of Object.keys(tree)) {
          if (!p.startsWith(prefix)) continue;
          const [head, ...rest] = p.slice(prefix.length).split('/');
          if (seen.has(head)) continue;
          seen.add(head);
          yield [head, rest.length ? dir(head, prefix + head + '/') : { kind: 'file', name: head, getFile: async () => new File([tree[p]], head) }];
        }
      },
    });
    (window as unknown as { showDirectoryPicker: () => Promise<unknown> }).showDirectoryPicker = async () => dir('picked', '');
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Choose folder' }).click();
  await expect(page.getByTestId('project-name')).toHaveText('picked');
  await expect(page.getByTestId('progress')).toHaveCount(0, { timeout: 90_000 });
  await expect(page.getByTestId('entries')).toContainText('src/app.ts');
  // node_modules is pruned during the walk and listed as skipped, never read
  await page.getByTestId('skipped').getByRole('button', { name: 'Show list' }).click();
  await expect(page.getByTestId('skipped')).toContainText('node_modules/');
});
