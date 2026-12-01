// Small dependency-free helpers shared by every layer.

/** 53-bit string hash (cyrb53). Fast, deterministic, good enough for change detection. */
export function hashString(str: string, seed = 0): string {
  let h1 = 0xdeadbeef ^ seed;
  let h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

/** 32-bit FNV-1a, used for clone-detection line hashes. */
export function hash32(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function dirname(p: string): string {
  const i = p.lastIndexOf('/');
  return i < 0 ? '' : p.slice(0, i);
}

export function basename(p: string): string {
  const i = p.lastIndexOf('/');
  return i < 0 ? p : p.slice(i + 1);
}

export function extname(p: string): string {
  const b = basename(p);
  const i = b.lastIndexOf('.');
  return i <= 0 ? '' : b.slice(i).toLowerCase();
}

export function stripExt(p: string): string {
  const b = basename(p);
  const i = b.lastIndexOf('.');
  return i <= 0 ? p : p.slice(0, p.length - (b.length - i));
}

/** Normalise a/b/../c and ./ segments. Never escapes above the root. */
export function normalizePath(p: string): string {
  const out: string[] = [];
  for (const seg of p.replace(/\\/g, '/').split('/')) {
    if (!seg || seg === '.') continue;
    if (seg === '..') out.pop();
    else out.push(seg);
  }
  return out.join('/');
}

export function joinPath(...parts: string[]): string {
  return normalizePath(parts.filter(Boolean).join('/'));
}

export function lineOf(text: string, index: number): number {
  let line = 1;
  for (let i = 0; i < index && i < text.length; i++) if (text.charCodeAt(i) === 10) line++;
  return line;
}

/** Precomputed line-start offsets for fast index → line lookups. */
export class LineIndex {
  private starts: number[] = [0];
  constructor(text: string) {
    for (let i = 0; i < text.length; i++) if (text.charCodeAt(i) === 10) this.starts.push(i + 1);
  }
  lineAt(index: number): number {
    let lo = 0;
    let hi = this.starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (this.starts[mid] <= index) lo = mid;
      else hi = mid - 1;
    }
    return lo + 1;
  }
}

export function countBy<T>(items: Iterable<T>, key: (t: T) => string): Map<string, number> {
  const m = new Map<string, number>();
  for (const it of items) {
    const k = key(it);
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  return m;
}

export function groupBy<T, K>(items: Iterable<T>, key: (t: T) => K): Map<K, T[]> {
  const m = new Map<K, T[]>();
  for (const it of items) {
    const k = key(it);
    const arr = m.get(k);
    if (arr) arr.push(it);
    else m.set(k, [it]);
  }
  return m;
}

export function uniq<T>(items: Iterable<T>): T[] {
  return [...new Set(items)];
}

export function fmtBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

export function fmtNum(n: number): string {
  return n.toLocaleString('en-US');
}

export function pct(a: number, b: number): number {
  return b === 0 ? 100 : Math.round((a / b) * 1000) / 10;
}

export function camelWords(id: string): string[] {
  return id
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map((w) => w.toLowerCase());
}

export function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}

/** Yield to the event loop so long loops inside a worker can still answer messages. */
export function tick(): Promise<void> {
  return new Promise((r) => setTimeout(r, 0));
}

/** 'utf-16le' / 'utf-16be' when the buffer starts with a UTF-16 byte-order mark. */
function utf16Bom(bytes: Uint8Array): 'utf-16le' | 'utf-16be' | null {
  if (bytes.length < 2 || bytes.length % 2 !== 0) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return 'utf-16le';
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return 'utf-16be';
  return null;
}

const strictUtf8 = new TextDecoder('utf-8', { fatal: true });
let legacy: TextDecoder | null = null;
/**
 * Decodes source text. UTF-8 (BOM stripped) is the norm; UTF-16 with a BOM is decoded as such (Windows tools still
 * write it); bytes that are not valid UTF-8 are read as Windows-1252, which is what older PHP/Java/C# sources almost
 * always are, so "café" stays "café" instead of turning into replacement characters (M12).
 */
export function decodeText(bytes: Uint8Array): string {
  const bom = utf16Bom(bytes);
  let s: string;
  if (bom) s = new TextDecoder(bom).decode(bytes);
  else {
    try {
      s = strictUtf8.decode(bytes);
    } catch {
      legacy ??= new TextDecoder('windows-1252');
      s = legacy.decode(bytes);
    }
  }
  if (s.charCodeAt(0) === 0xfeff) s = s.slice(1);
  return s;
}

/** True when the buffer looks binary: NUL bytes or mostly non-text bytes in the head. UTF-16 with a BOM is text. */
export function looksBinary(bytes: Uint8Array): boolean {
  const n = Math.min(bytes.length, 8192);
  if (n === 0) return false;
  const bom = utf16Bom(bytes);
  if (bom) {
    // a BOM alone proves nothing (FF FE can open any binary): the decoded head must read like text
    const head = new TextDecoder(bom).decode(bytes.subarray(0, n - (n % 2)));
    let ctl = 0;
    for (let i = 0; i < head.length; i++) {
      const c = head.charCodeAt(i);
      if (c === 0 || (c < 32 && c !== 9 && c !== 10 && c !== 13)) ctl++;
    }
    return ctl / Math.max(1, head.length) > 0.1;
  }
  let odd = 0;
  for (let i = 0; i < n; i++) {
    const b = bytes[i];
    if (b === 0) return true;
    if (b < 7 || (b > 14 && b < 32 && b !== 27)) odd++;
  }
  return odd / n > 0.1;
}

export function worstConf(a: 'resolved' | 'heuristic' | 'unresolved', b: 'resolved' | 'heuristic' | 'unresolved') {
  const o = { resolved: 0, heuristic: 1, unresolved: 2 } as const;
  return o[a] >= o[b] ? a : b;
}
