// M12 scale: the system map stays usable when one folder is wider than the whole node budget, and its view model
// stays cheap on tens of thousands of files. Inputs are synthetic with the expected shape planted alongside.
import { describe, expect, it } from 'vitest';
import { buildMapView, DIR_PREFIX, MORE_PREFIX, wideLimit } from '../../src/core/mapview';
import { emptyAnalysis } from '../../src/core/pipeline';
import { DEFAULT_OPTIONS, type Analysis } from '../../src/core/types';

/** `mods` module folders under src/, `perMod` files each; module m has m+1 lines per file (so size order is known). */
function monorepo(mods: number, perMod: number): Analysis {
  const a = emptyAnalysis('mono', DEFAULT_OPTIONS);
  for (let m = 0; m < mods; m++) {
    for (let f = 0; f < perMod; f++) {
      const loc = m + 1;
      a.files.push({ path: `src/mod${String(m).padStart(4, '0')}/f${f}.ts`, size: loc * 10, loc, sloc: loc, lang: 'typescript', hash: 'x', role: 'service', roleConf: 'heuristic', roleSource: 'generic', level: 1, test: false, complexity: 1, maxComplexity: 1, maxNesting: 0, symbols: 1 });
    }
  }
  // each module's first file imports the previous module's first file
  for (let m = 1; m < mods; m++) a.imports.push({ from: m * perMod, to: (m - 1) * perMod, spec: '../x', line: 1, conf: 'resolved', kind: 'static' });
  return a;
}

const allDirs = (a: Analysis) => {
  const s = new Set<string>(['']);
  for (const f of a.files) {
    const p = f.path.split('/');
    for (let i = 1; i < p.length; i++) s.add(p.slice(0, i).join('/'));
  }
  return s;
};

describe('M12: very wide folders on the system map', () => {
  it('a folder with 1 000 sub-folders opens: the largest are drawn, the rest is one "+ more" node', () => {
    const a = monorepo(1000, 2);
    const v = buildMapView(a, new Set(['', 'src']), {}, 500);
    expect(wideLimit(500)).toBe(250);
    const dirs = v.nodes.filter((n) => n.kind === 'dir' && !n.container); // src/ itself is the container
    const more = v.nodes.filter((n) => n.kind === 'more');
    expect(dirs).toHaveLength(249); // 250 slots, one of them for the "more" node
    expect(more).toHaveLength(1);
    expect(more[0].id).toBe(MORE_PREFIX + 'src');
    expect(more[0].hidden).toEqual({ dirs: 751, files: 0 });
    expect(more[0].files).toBe(751 * 2);
    expect(more[0].label).toBe('+ 751 folders');
    // biggest modules (most lines) are the ones drawn: mod0999 … mod0751
    expect(dirs.map((n) => n.id).sort()[0]).toBe(DIR_PREFIX + 'src/mod0751');
    expect(v.nodes.find((n) => n.id === DIR_PREFIX + 'src/mod0750')).toBeUndefined();
    expect(v.collapsed).toEqual([]);
    // every file is owned by a visible node, and the import chain crosses into the "more" group exactly once
    expect(v.visibleOf.size).toBe(a.files.length);
    const cross = v.edges.filter((e) => e.source === DIR_PREFIX + 'src/mod0751' && e.target === MORE_PREFIX + 'src');
    expect(cross).toHaveLength(1);
    expect(v.edges.find((e) => e.source === MORE_PREFIX + 'src' && e.target === MORE_PREFIX + 'src')).toBeUndefined();
  });

  it('an expanded folder is always drawn, even when it is small (so "show on map" and the path finder can reach it)', () => {
    const a = monorepo(1000, 2);
    const v = buildMapView(a, new Set(['', 'src', 'src/mod0003']), {}, 500);
    expect(v.nodes.find((n) => n.id === DIR_PREFIX + 'src/mod0003')?.container).toBe(true);
    expect(v.visibleOf.get(3 * 2)).toBe('file:src/mod0003/f0.ts');
  });

  it('a flat folder of 2 000 files shows the 249 longest and groups the rest', () => {
    const a = emptyAnalysis('flat', DEFAULT_OPTIONS);
    for (let i = 0; i < 2000; i++) a.files.push({ path: `migrations/m${i}.sql`, size: 1, loc: i, sloc: i, lang: 'sql', hash: 'x', role: 'migration', roleConf: 'heuristic', roleSource: 'generic', level: 1, test: false, complexity: 0, maxComplexity: 0, maxNesting: 0, symbols: 0 });
    a.files.push({ path: 'README.md', size: 1, loc: 1, sloc: 1, lang: 'markdown', hash: 'x', role: 'doc', roleConf: 'heuristic', roleSource: 'generic', level: 0, test: false, complexity: 0, maxComplexity: 0, maxNesting: 0, symbols: 0 });
    const v = buildMapView(a, new Set(['', 'migrations']), {}, 500);
    const files = v.nodes.filter((n) => n.kind === 'file' && n.parent === DIR_PREFIX + 'migrations');
    expect(files).toHaveLength(249);
    expect(Math.min(...files.map((n) => n.loc))).toBe(1751);
    expect(v.nodes.find((n) => n.kind === 'more')?.hidden).toEqual({ dirs: 0, files: 1751 });
  });

  it('everything expanded on 50 000 files: within budget, and fast (one pass, not one recount per collapse)', () => {
    const a = monorepo(5000, 10);
    const t = performance.now();
    const v = buildMapView(a, allDirs(a), {}, 500);
    const ms = performance.now() - t;
    expect(v.nodes.length).toBeLessThanOrEqual(500);
    expect(v.nodes.filter((n) => n.kind === 'more')).toHaveLength(1);
    expect(v.visibleOf.size).toBe(50_000);
    expect(ms).toBeLessThan(1500); // ≈ 100–250 ms here; the old loop took minutes on this input
  });
});

// ── git: packed repositories (M12, D48) ──
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync as mkdir, rmSync, writeFileSync as write } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { MemFS } from '../../src/core/git/memfs';
import { boundedOffsetCache, boundPackCaches } from '../../src/core/git/packcache';
import { nodeEnv } from '../../src/core/node-env';
import { runPipeline } from '../../src/core/pipeline';
import { gitHistoryFiles } from '../git-fixture';
import { groundTruth, readDir } from '../helpers';

const hasGit = (() => {
  try {
    execFileSync('git', ['--version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
})();

/** The git-history fixture, repacked by the git CLI into one packfile with deep delta chains (like a real clone). */
async function packedHistory(): Promise<{ path: string; bytes: Uint8Array }[]> {
  const dir = mkdtempSync(join(tmpdir(), 'amoeba-packed-'));
  try {
    for (const f of await gitHistoryFiles()) {
      mkdir(join(dir, dirname(f.path)), { recursive: true });
      write(join(dir, f.path), f.bytes);
    }
    execFileSync('git', ['repack', '-a', '-d', '-f', '--depth=50', '--window=250', '-q'], { cwd: dir, stdio: 'ignore' });
    execFileSync('git', ['prune-packed'], { cwd: dir, stdio: 'ignore' });
    return readDir(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe('M12: bounded pack object cache', () => {
  it('evicts least recently used entries past its byte budget, and never stores one entry larger than a quarter of it', () => {
    const c = boundedOffsetCache(1000);
    const e = (n: number) => ({ type: 'blob', object: new Uint8Array(n) });
    c['1'] = e(240);
    c['2'] = e(240);
    c['3'] = e(240);
    c['4'] = e(240); // 960 bytes: all fit
    expect(c['1']).toBeTruthy(); // touch 1: now 2 is the oldest
    c['5'] = e(240); // 1 200 > 1 000: the oldest (2) goes
    expect(c.stats.bytes).toBe(960);
    expect(c['2']).toBeUndefined();
    expect(c['1'] && c['3'] && c['4'] && c['5']).toBeTruthy();
    c['6'] = e(300); // > 1 000 / 4: not stored
    expect(c['6']).toBeUndefined();
    expect(c.stats.evicted).toBe(1);
  });

  it.skipIf(!hasGit)('turns caching on for a pack index loaded from .idx (isomorphic-git leaves it off)', async () => {
    const files = await packedHistory();
    expect(files.some((f) => /^\.git\/objects\/pack\/pack-.*\.idx$/.test(f.path))).toBe(true);
    expect(files.some((f) => /^\.git\/objects\/[0-9a-f]{2}\//.test(f.path))).toBe(false); // nothing loose
    const git = await import('isomorphic-git');
    const fs = new MemFS();
    for (const f of files) if (f.path.startsWith('.git/')) fs.load(`/repo/${f.path}`, f.bytes);
    const repo = { fs, dir: '/repo', cache: {} };
    const log = await git.log({ ...repo, ref: 'HEAD' });
    expect(await boundPackCaches(repo.cache)).toBe(1);
    expect(await boundPackCaches(repo.cache)).toBe(0); // idempotent
    for (const c of log) await git.readTree({ ...repo, oid: c.commit.tree });
    const idx = await [...(Object.getOwnPropertySymbols(repo.cache).map((s) => (repo.cache as Record<symbol, Map<string, Promise<{ offsetCache: { stats: { entries: number } } }>>>)[s]))][0].values().next().value!;
    expect(idx.offsetCache.stats.entries).toBeGreaterThan(0);
  });

  it.skipIf(!hasGit)('a packed repository gives exactly the planted history (same as loose objects)', async () => {
    const truth = groundTruth('git-history');
    const run = async (files: { path: string; bytes: Uint8Array }[]) => (await runPipeline({ kind: 'memory', files }, 'git-history', {}, nodeEnv({ l2: false }))).analysis.git!;
    const packed = await run(await packedHistory());
    const loose = await run(await gitHistoryFiles());
    expect(packed.totalCommits).toBe(truth.totalCommits);
    expect(packed.authors.map(({ name, email, commits, files }) => ({ name, email, commits, files }))).toEqual(truth.authors);
    expect(packed.busFactor.overall).toBe(truth.busFactor);
    expect(packed.cochange).toEqual(truth.cochange);
    for (const [file, t] of Object.entries<{ commits: number }>(truth.churn)) expect(packed.churn.find((c) => c.file === file)?.commits, file).toBe(t.commits);
    // everything else matches the loose-object run too
    expect(packed.commits).toEqual(loose.commits);
    expect(packed.renames).toEqual(loose.renames);
    expect(packed.snapshots).toEqual(loose.snapshots);
  }, 120_000);
});
