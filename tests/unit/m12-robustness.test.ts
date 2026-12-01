// M12 robustness: broken, hostile and oversized input must degrade into skipped files and notices, never a crash,
// a hang or unbounded memory. Every input is built here with its planted outcome next to it.
import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { strToU8, zipSync } from 'fflate';
import { ingest, IngestError } from '../../src/core/ingest/ingest';
import { runPipeline } from '../../src/core/pipeline';
import { nodeEnv } from '../../src/core/node-env';
import { DEFAULT_OPTIONS, type AnalysisOptions } from '../../src/core/types';
import { decodeText, looksBinary } from '../../src/core/util';
import { saveProject, loadAnalysis, listProjects } from '../../src/db/db';
import { memSource } from '../helpers';

const MB = 1024 * 1024;
const zipBlob = (z: Uint8Array) => new Blob([z as BlobPart]);
const opts = (o: Partial<AnalysisOptions> = {}): AnalysisOptions => ({ ...DEFAULT_OPTIONS, ...o });
const ingestZip = (z: Uint8Array, o: Partial<AnalysisOptions> = {}) => ingest({ kind: 'zip', file: zipBlob(z), name: 't.zip' }, opts(o));

/** Overwrites the "uncompressed size" in every local and central header: what a zip bomb does to look harmless. */
function lieAboutSizes(zip: Uint8Array, declared: number): Uint8Array {
  const out = zip.slice();
  const v = new DataView(out.buffer);
  for (let i = 0; i + 30 < out.length; i++) {
    if (out[i] !== 0x50 || out[i + 1] !== 0x4b) continue;
    if (out[i + 2] === 3 && out[i + 3] === 4) v.setUint32(i + 22, declared, true);
    else if (out[i + 2] === 1 && out[i + 3] === 2) v.setUint32(i + 24, declared, true);
  }
  return out;
}

/** Offset of an entry's compressed data, from its local header. */
function dataOffset(zip: Uint8Array, name: string): number {
  const v = new DataView(zip.buffer, zip.byteOffset);
  for (let i = 0; i + 30 < zip.length; i++) {
    if (v.getUint32(i, true) !== 0x04034b50) continue;
    const n = v.getUint16(i + 26, true);
    const e = v.getUint16(i + 28, true);
    if (new TextDecoder().decode(zip.subarray(i + 30, i + 30 + n)) === name) return i + 30 + n + e;
  }
  throw new Error(`no entry ${name}`);
}

const reasonOf = (res: Awaited<ReturnType<typeof ingest>>, path: string) => res.skipped.find((s) => s.path === path);

describe('M12: hostile and damaged ZIP archives', () => {
  it('zip bomb: an entry that inflates far past its declared size is stopped at the cap and skipped', async () => {
    const bomb = new Uint8Array(64 * MB).fill(0x61); // 64 MB of "a" compresses to ≈64 KB
    const z = lieAboutSizes(zipSync({ 'p/bomb.ts': bomb, 'p/ok.ts': strToU8('export const ok = 1;\n') }, { level: 9 }), 100);
    const res = await ingestZip(z);
    expect(res.units.map((u) => u.path)).toEqual(['ok.ts']);
    const s = reasonOf(res, 'bomb.ts')!;
    expect(s.reason).toBe('too-large');
    expect(s.detail).toMatch(/although the archive says/);
    // stopped within one 16 KB input slice of the cap (deflate expands ≤ 1 032×), never at the full 64 MB
    expect(s.size).toBeLessThanOrEqual(DEFAULT_OPTIONS.maxFileBytes + 1032 * 16 * 1024);
    expect(res.notices.some((n) => /zip bomb/.test(n))).toBe(true);
  });

  it('zip bomb: the whole archive stops inflating once its budget is used, whatever each entry claims', async () => {
    const entries: Record<string, Uint8Array> = { 'p/a.ts': strToU8('export const a = 1;\n') };
    for (let i = 0; i < 40; i++) entries[`p/blob${i}.ts`] = new Uint8Array(400 * 1024); // NULs: inflated, then skipped as binary
    const z = lieAboutSizes(zipSync(entries, { level: 9 }), 10);
    const res = await ingestZip(z, { maxTotalBytes: 1 * MB, enableGit: false }); // budget: 2 MB inflated
    expect(res.units.map((u) => u.path)).toContain('a.ts');
    expect(res.notices.some((n) => /expands to more than 2\.0 MB/.test(n))).toBe(true);
    const budget = res.skipped.filter((s) => s.reason === 'budget');
    const binary = res.skipped.filter((s) => s.reason === 'binary');
    expect(binary.length).toBeLessThanOrEqual(6); // ≈ 2 MB / 400 KB entries were inflated
    expect(budget.length + binary.length).toBe(40);
  });

  it('one corrupt entry among good ones is skipped with a reason; the others are analysed', async () => {
    const z = zipSync({ 'p/good.ts': strToU8('export const g = 1;\n'.repeat(50)), 'p/bad.ts': strToU8('export const b = 2;\n'.repeat(50)), 'p/z.ts': strToU8('export const z = 3;\n') }, { level: 6 });
    z[dataOffset(z, 'p/bad.ts')] = 0x07; // BFINAL=1, BTYPE=11: a reserved (invalid) deflate block type
    const res = await ingestZip(z);
    expect(res.units.map((u) => u.path).sort()).toEqual(['good.ts', 'z.ts']);
    expect(reasonOf(res, 'bad.ts')?.reason).toBe('read-error');
    expect(reasonOf(res, 'bad.ts')?.detail).toMatch(/corrupted ZIP entry/);
    expect(res.notices.some((n) => /corrupted and were skipped/.test(n))).toBe(true);
  });

  it('a truncated archive keeps the files read before the cut and says so', async () => {
    const entries: Record<string, Uint8Array> = {};
    for (let i = 0; i < 20; i++) entries[`p/f${String(i).padStart(2, '0')}.ts`] = strToU8(`export const v${i} = ${i};\n`.repeat(100 + i));
    const z = zipSync(entries, { level: 0 }); // stored: the cut point maps to a file boundary we can predict
    const cut = dataOffset(z, 'p/f10.ts') + 100; // inside the 11th file
    const res = await ingestZip(z.slice(0, cut));
    expect(res.units.map((u) => u.path)).toEqual(Array.from({ length: 10 }, (_, i) => `f${String(i).padStart(2, '0')}.ts`));
    expect(res.notices.some((n) => /ends early/.test(n) && /10 files were read/.test(n))).toBe(true);
  });

  it('random bytes, an empty archive and a directories-only archive are clear errors', async () => {
    const junk = new Uint8Array(4096).map((_, i) => (i * 31 + 7) % 256);
    await expect(ingestZip(junk)).rejects.toBeInstanceOf(IngestError);
    await expect(ingestZip(zipSync({}))).rejects.toThrow(/not a readable ZIP|no files/);
    await expect(ingestZip(zipSync({ 'p/': new Uint8Array(0), 'p/q/': new Uint8Array(0) }))).rejects.toThrow(/no files/);
  });

  it('a .git entry that cannot be unpacked disables history instead of keeping half a repository', async () => {
    const z = zipSync({ 'p/.git/HEAD': strToU8('ref: refs/heads/main\n'), 'p/.git/objects/ab/cdef': strToU8('object '.repeat(200)), 'p/a.ts': strToU8('export const a = 1;\n') }, { level: 6 });
    const intact = await ingestZip(z);
    expect([...(intact.gitFiles?.keys() ?? [])].sort()).toEqual(['.git/HEAD', '.git/objects/ab/cdef']);
    z[dataOffset(z, 'p/.git/objects/ab/cdef')] = 0x07; // invalid deflate block
    const res = await ingestZip(z);
    expect(res.units.map((u) => u.path)).toEqual(['a.ts']);
    expect(res.gitFiles).toBeNull();
  });
});

describe('M12: odd text', () => {
  it('UTF-16 with a byte-order mark is text, decoded correctly', () => {
    const s = 'export const café = "naïve";\n';
    const le = new Uint8Array(2 + s.length * 2);
    le[0] = 0xff;
    le[1] = 0xfe;
    for (let i = 0; i < s.length; i++) le[2 + i * 2] = s.charCodeAt(i);
    expect(looksBinary(le)).toBe(false);
    expect(decodeText(le)).toBe(s);
    const be = new Uint8Array(le.length);
    for (let i = 0; i < le.length; i += 2) [be[i], be[i + 1]] = [le[i + 1], le[i]];
    expect(decodeText(be)).toBe(s);
  });

  it('a binary file that starts with FF FE is still binary', () => {
    const b = new Uint8Array(1024).map((_, i) => (i < 2 ? [0xff, 0xfe][i] : i % 7 === 0 ? 1 : 0));
    expect(looksBinary(b)).toBe(true);
  });

  it('invalid UTF-8 is read as Windows-1252 (legacy sources), valid UTF-8 is untouched', () => {
    expect(decodeText(new Uint8Array([0x63, 0x61, 0x66, 0xe9]))).toBe('café'); // Latin-1 "café"
    expect(decodeText(strToU8('café ✓'))).toBe('café ✓');
    expect(decodeText(new Uint8Array([0xef, 0xbb, 0xbf, 0x61]))).toBe('a'); // UTF-8 BOM stripped
  });

  it('pipeline: binary disguised as .ts, Latin-1 PHP, UTF-16 C#, long lines and a 60k-line file', async () => {
    const big = Array.from({ length: 60_000 }, (_, i) => `export const v${i} = ${i};`).join('\n');
    const utf16 = (s: string) => {
      const b = new Uint8Array(2 + s.length * 2);
      b[0] = 0xff;
      b[1] = 0xfe;
      for (let i = 0; i < s.length; i++) {
        b[2 + i * 2] = s.charCodeAt(i) & 0xff;
        b[3 + i * 2] = s.charCodeAt(i) >> 8;
      }
      return b;
    };
    const { analysis: a } = await runPipeline(
      {
        kind: 'memory',
        files: [
          { path: 'src/fake.ts', bytes: new Uint8Array(3000).map((_, i) => (i % 3 === 0 ? 0 : 65)) },
          { path: 'legacy/page.php', bytes: new Uint8Array([...strToU8('<?php\n// caf'), 0xe9, ...strToU8('\nfunction hello() { return 1; }\n')]) },
          { path: 'win/Program.cs', bytes: utf16('namespace App { public class Program { public static void Main() {} } }\n') },
          { path: 'src/oneline.js', text: 'var x=' + '1+'.repeat(200_000) + '1;' },
          { path: 'src/big.ts', text: big },
          { path: 'src/main.ts', text: "import { v1 } from './big';\nconsole.log(v1);\n" },
        ],
      },
      'odd',
      {},
      nodeEnv(),
    );
    const files = a.files.map((f) => f.path).sort();
    expect(files).toEqual(['legacy/page.php', 'src/big.ts', 'src/main.ts', 'win/Program.cs']);
    expect(a.skipped.find((s) => s.path === 'src/fake.ts')?.reason).toBe('binary');
    expect(a.skipped.find((s) => s.path === 'src/oneline.js')?.reason).toBe('minified');
    const at = (i: number) => a.files[i]?.path;
    expect(a.symbols.some((s) => s.name === 'hello' && at(s.file) === 'legacy/page.php')).toBe(true);
    expect(a.symbols.some((s) => s.name === 'Program' && at(s.file) === 'win/Program.cs')).toBe(true);
    expect(a.files.find((f) => f.path === 'src/big.ts')!.loc).toBe(60_000);
    expect(a.imports.some((i) => at(i.from) === 'src/main.ts' && at(i.to) === 'src/big.ts')).toBe(true);
  });
});

describe('M12: odd shapes', () => {
  it('100-level deep directories analyse normally; a 2 000-level path does not overflow anything', async () => {
    const deep = Array.from({ length: 100 }, (_, i) => `d${i}`).join('/');
    const deeper = Array.from({ length: 2000 }, () => 'x').join('/');
    const { analysis: a } = await runPipeline(
      memSource({ [`${deep}/leaf.ts`]: "import { r } from '../../../../root';\nexport const leaf = r;\n", [`${deep.split('/').slice(0, 96).join('/')}/root.ts`]: 'export const r = 1;\n', [`${deeper}/z.py`]: 'def z():\n    return 1\n' }),
      'deep',
      {},
      nodeEnv(),
    );
    expect(a.files).toHaveLength(3);
    const at = (i: number) => a.files[i]?.path ?? '';
    expect(a.imports.some((i) => at(i.from).endsWith('/leaf.ts') && at(i.to).endsWith('/root.ts'))).toBe(true);
  });

  it('a file over the per-file cap is skipped with its size, the rest still runs', async () => {
    const { analysis: a } = await runPipeline(memSource({ 'src/huge.ts': 'export const s = 1;\n'.repeat(150_000), 'src/a.ts': 'export const a = 1;\n' }), 'huge', {}, nodeEnv());
    expect(a.files.map((f) => f.path)).toEqual(['a.ts']); // the shared src/ root is stripped
    const s = a.skipped.find((x) => x.path === 'huge.ts')!;
    expect(s.reason).toBe('too-large');
    expect(s.detail).toMatch(/2\.9 MB > 2\.0 MB cap/);
  });
});

describe('M12: browser storage full', () => {
  const orig = IDBObjectStore.prototype.put;
  afterEach(() => {
    IDBObjectStore.prototype.put = orig;
  });
  const quota = () => new DOMException('The quota has been exceeded.', 'QuotaExceededError');
  /** Makes `put` into the named store throw a quota error (`times` times, then work again). */
  function fillUp(store: string, times = Infinity) {
    let n = 0;
    IDBObjectStore.prototype.put = function (this: IDBObjectStore, ...args: Parameters<IDBObjectStore['put']>) {
      if (this.name === store && n++ < times) throw quota();
      return orig.apply(this, args);
    };
  }
  const analysed = async (name: string) => runPipeline(memSource({ 'src/a.ts': "import { b } from './b';\nexport const a = b;\n", 'src/b.ts': 'export const b = 1;\n' }), name, {}, nodeEnv());

  it('no room for sources: the analysis is kept, previews are dropped, a notice says so', async () => {
    const { analysis, units } = await analysed('quota-sources');
    fillUp('sources');
    const meta = await saveProject(analysis, units, '7d');
    expect(meta.hasSources).toBe(false);
    expect(meta.sourcesDropped).toBe(true);
    expect(analysis.notices.some((n) => /storage is full: source previews were not stored/.test(n))).toBe(true);
    IDBObjectStore.prototype.put = orig;
    const back = await loadAnalysis(analysis.projectId);
    expect(back?.files.map((f) => f.path)).toEqual(['a.ts', 'b.ts']);
    expect((await listProjects()).find((p) => p.id === analysis.projectId)?.sourcesDropped).toBe(true);
  });

  it('no room for the analysis either: sources are given up first, then the save is retried once', async () => {
    const { analysis, units } = await analysed('quota-analysis');
    fillUp('analyses', 1);
    const meta = await saveProject(analysis, units, '7d');
    expect(meta.hasSources).toBe(false);
    expect(analysis.notices.some((n) => /dropped to make room/.test(n))).toBe(true);
    IDBObjectStore.prototype.put = orig;
    expect((await loadAnalysis(analysis.projectId))?.projectId).toBe(analysis.projectId);
  });

  it('no room at all: the save fails loudly (the worker turns this into a "kept until you close this tab" notice)', async () => {
    const { analysis, units } = await analysed('quota-all');
    fillUp('sources');
    const origAll = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (this: IDBObjectStore, ...args: Parameters<IDBObjectStore['put']>) {
      if (this.name === 'analyses') throw quota();
      return origAll.apply(this, args);
    };
    await expect(saveProject(analysis, units, '7d')).rejects.toThrow(/quota/);
  });
});
