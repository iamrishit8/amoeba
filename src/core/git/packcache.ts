// Bounded object cache for isomorphic-git packfiles (M12, D48).
//
// isomorphic-git resolves a deltified pack object by walking its delta chain (up to ~50 inflates) and is meant to cache
// the result in `GitPackIndex.offsetCache` once `readDepth > 3`. But `readDepth` is only initialised when an index is
// built from the pack; an index loaded from an `.idx` file (every clone, every `git gc`) leaves it `undefined`, so
// `readDepth++` is NaN, the condition is never true and nothing is ever cached. On a 6 000-file repository that made
// each commit diff cost ≈25 ms. This module finds the loaded pack indexes through the `cache` object we already pass to
// every isomorphic-git call, sets `readDepth`, and swaps `offsetCache` for a byte-bounded LRU so memory stays capped.
// If isomorphic-git's internals change shape, nothing matches and analysis simply runs at the old speed.

/** Default budget per pack: large enough for the trees of a long history plus snapshot blobs on big repos. */
export const PACK_CACHE_BYTES = 48 * 1024 * 1024;

const PATCHED = Symbol('amoeba.boundedPackCache');

interface Entry {
  type: string;
  object: Uint8Array;
}

/** A byte-bounded LRU that looks like the plain object isomorphic-git indexes by offset. */
export function boundedOffsetCache(budget: number): Record<string, Entry> & { readonly stats: { bytes: number; entries: number; evicted: number } } {
  const map = new Map<string, Entry>();
  const stats = { bytes: 0, entries: 0, evicted: 0 };
  const size = (e: Entry) => e.object?.byteLength ?? 0;
  return new Proxy({} as Record<string, Entry> & { stats: typeof stats }, {
    get(_t, key) {
      if (key === 'stats') return { ...stats, entries: map.size };
      if (typeof key !== 'string') return undefined;
      const e = map.get(key);
      if (e) {
        // most recently used goes to the end
        map.delete(key);
        map.set(key, e);
      }
      return e;
    },
    set(_t, key, value: Entry) {
      if (typeof key !== 'string' || !value) return true;
      const old = map.get(key);
      if (old) {
        stats.bytes -= size(old);
        map.delete(key);
      }
      if (size(value) > budget / 4) return true; // one huge blob must not flush everything else
      map.set(key, value);
      stats.bytes += size(value);
      for (const [k, e] of map) {
        if (stats.bytes <= budget) break;
        map.delete(k);
        stats.bytes -= size(e);
        stats.evicted++;
      }
      return true;
    },
    has(_t, key) {
      return typeof key === 'string' && map.has(key);
    },
  });
}

interface PackIndexLike {
  offsetCache: unknown;
  readDepth?: number;
  readSlice: unknown;
  [PATCHED]?: true;
}

function isPackIndex(x: unknown): x is PackIndexLike {
  return !!x && typeof x === 'object' && 'offsetCache' in x && typeof (x as { readSlice?: unknown }).readSlice === 'function';
}

/**
 * Turns on bounded caching for every pack index isomorphic-git has loaded into `cache`. Idempotent; call it again after
 * more packs may have been loaded. Returns how many indexes were patched by this call.
 */
export async function boundPackCaches(cache: object, budget = PACK_CACHE_BYTES): Promise<number> {
  let patched = 0;
  for (const sym of Object.getOwnPropertySymbols(cache)) {
    const store = (cache as Record<symbol, unknown>)[sym];
    if (!(store instanceof Map)) continue;
    const loaded = await Promise.allSettled([...store.values()].map((p) => Promise.resolve(p)));
    for (const r of loaded) {
      if (r.status !== 'fulfilled' || !isPackIndex(r.value) || r.value[PATCHED]) continue;
      r.value.readDepth = 4; // anything > 3 caches every resolved object; it only ever increments from here
      r.value.offsetCache = boundedOffsetCache(budget);
      r.value[PATCHED] = true;
      patched++;
    }
  }
  return patched;
}
