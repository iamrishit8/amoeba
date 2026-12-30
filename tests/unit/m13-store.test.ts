// The `wrapped` store: DB version 1 → 2 keeps what was there, a story can be saved, reopened and deleted.
import 'fake-indexeddb/auto';
import { openDB } from 'idb';
import { beforeAll, describe, expect, it } from 'vitest';
import { clearAll, db, deleteWrapped, listWrapped, loadWrapped, saveWrapped } from '../../src/db/db';
import { buildWrapped } from '../../src/core/wrapped/build';
import { fixtureMetrics } from '../wrapped-data';

beforeAll(async () => {
  // the database as version 1 of the app left it
  const old = await openDB('c-ray', 1, {
    upgrade(d) {
      d.createObjectStore('projects', { keyPath: 'id' });
      for (const name of ['analyses', 'sources', 'cache', 'settings', 'handles']) d.createObjectStore(name);
    },
  });
  await old.put('projects', { id: 'p1', name: 'kept', createdAt: 1 });
  await old.put('settings', 'dark', 'theme');
  old.close();
});

describe('wrapped store', () => {
  it('upgrades a version 1 database without losing anything', async () => {
    const d = await db();
    expect(d.version).toBe(2);
    expect([...d.objectStoreNames]).toContain('wrapped');
    expect(await d.get('projects', 'p1')).toMatchObject({ name: 'kept' });
    expect(await d.get('settings', 'theme')).toBe('dark');
  });

  it('saves metrics only and reopens the same story', async () => {
    const m = await fixtureMetrics('busy');
    await saveWrapped(m, 5);
    expect(await listWrapped()).toEqual([{ key: 'fixture-mira:2025', savedAt: 5, login: 'fixture-mira', name: 'Mira Vance', year: 2025, incomplete: false }]);
    const back = (await loadWrapped('fixture-mira:2025'))!;
    expect(buildWrapped(back)).toEqual(buildWrapped(m));
    const stored = JSON.stringify(await (await db()).getAll('wrapped'));
    expect(stored).not.toContain('"sha"');
    expect(stored).not.toContain('"commits":[');
  });

  it('does not let an incomplete read replace a complete one', async () => {
    const m = await fixtureMetrics('busy');
    await saveWrapped({ ...m, stopped: 'cut short' }, 9);
    expect((await loadWrapped('fixture-mira:2025'))!.stopped).toBeNull();
  });

  it('deletes one story, and “Clear all data” removes the rest', async () => {
    await saveWrapped(await fixtureMetrics('quiet'), 6);
    await deleteWrapped('fixture-mira:2025');
    expect((await listWrapped()).map((s) => s.login)).toEqual(['fixture-tobias']);
    await clearAll();
    expect(await listWrapped()).toEqual([]);
  });
});
