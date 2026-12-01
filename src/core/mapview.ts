// Level-of-detail view model for the system map: directories are clusters that
// can be expanded; the visible graph never exceeds a node budget.
import type { Analysis, Confidence, Role } from './types';
import { dirname, worstConf } from './util';

export interface MapNode {
  id: string;
  label: string;
  /** 'more' stands for the smaller children of a very wide directory, grouped into one node (M12). */
  kind: 'dir' | 'file' | 'more';
  /** Enclosing expanded directory (compound parent), if any. */
  parent?: string;
  /** True for an expanded directory acting as a container. */
  container?: boolean;
  files: number;
  loc: number;
  role?: Role;
  lang?: string;
  /** Index into Analysis.files for file nodes. */
  file?: number;
  /** For a 'more' node: how many folders and files it stands for. */
  hidden?: { dirs: number; files: number };
}

export interface MapEdge {
  id: string;
  source: string;
  target: string;
  count: number;
  conf: Confidence;
}

export interface MapFilter {
  roles?: Set<string>;
  langs?: Set<string>;
  confs?: Set<Confidence>;
  hideTests?: boolean;
}

export interface MapView {
  nodes: MapNode[];
  edges: MapEdge[];
  /** Directories that had to be re-collapsed to respect the node budget. */
  collapsed: string[];
  visibleFiles: number;
  /** File index → the id of the node that shows it (itself, a collapsed folder or a 'more' node). */
  visibleOf: Map<number, string>;
}

export const DIR_PREFIX = 'dir:';
export const MORE_PREFIX = 'more:';
const ROOT = '';

interface DirInfo {
  dirs: Set<string>;
  files: number[];
  total: number;
  loc: number;
}

function buildTree(a: Analysis, keep: (i: number) => boolean): Map<string, DirInfo> {
  const tree = new Map<string, DirInfo>();
  const get = (d: string) => {
    let n = tree.get(d);
    if (!n) {
      n = { dirs: new Set(), files: [], total: 0, loc: 0 };
      tree.set(d, n);
    }
    return n;
  };
  get(ROOT);
  a.files.forEach((f, i) => {
    if (!keep(i)) return;
    let d = dirname(f.path);
    get(d).files.push(i);
    for (;;) {
      const n = get(d);
      n.total++;
      n.loc += f.loc;
      if (d === ROOT) break;
      const p = dirname(d);
      get(p).dirs.add(d);
      d = p;
    }
  });
  return tree;
}

/** Sensible starting state: open the single-child chain from the root; open everything for small projects. */
export function defaultExpanded(a: Analysis, filter: MapFilter = {}, maxNodes = 500): Set<string> {
  const tree = buildTree(a, makeKeep(a, filter));
  const out = new Set<string>([ROOT]);
  if ((tree.get(ROOT)?.total ?? 0) + tree.size <= Math.min(80, maxNodes)) {
    for (const d of tree.keys()) out.add(d);
    return out;
  }
  let cur = ROOT;
  for (;;) {
    const n = tree.get(cur)!;
    if (n.dirs.size === 1 && n.files.length === 0) {
      cur = [...n.dirs][0];
      out.add(cur);
    } else break;
  }
  return out;
}

function makeKeep(a: Analysis, filter: MapFilter): (i: number) => boolean {
  return (i) => {
    const f = a.files[i];
    if (filter.hideTests && f.test) return false;
    if (filter.roles?.size && !filter.roles.has(f.role)) return false;
    if (filter.langs?.size && !filter.langs.has(f.lang)) return false;
    return true;
  };
}

/**
 * Most children one directory shows; the rest become a single "+N more" node. Without it a directory with more
 * children than the whole budget (1 000 packages in a monorepo) could never be opened at all (M12, D47).
 */
export function wideLimit(maxNodes: number): number {
  return Math.max(20, Math.floor(maxNodes / 2));
}

export function buildMapView(a: Analysis, expandedIn: Set<string>, filter: MapFilter = {}, maxNodes = 500): MapView {
  const keep = makeKeep(a, filter);
  const tree = buildTree(a, keep);
  const expanded = new Set([...expandedIn].filter((d) => tree.has(d)));
  expanded.add(ROOT);
  const collapsed: string[] = [];
  const wide = wideLimit(maxNodes);

  // Which children an expanded directory shows: expanded sub-folders first (so "locate" and the path finder can
  // always reach a file), then the biggest folders, then the biggest files. Computed once per directory.
  const shownCache = new Map<string, { dirs: string[]; files: number[]; moreDirs: string[]; moreFiles: number[] }>();
  const shown = (d: string) => {
    let s = shownCache.get(d);
    if (s) return s;
    const info = tree.get(d)!;
    if (info.dirs.size + info.files.length <= wide) s = { dirs: [...info.dirs], files: info.files, moreDirs: [], moreFiles: [] };
    else {
      const room = wide - 1; // one slot for the "more" node
      const dirs = [...info.dirs].sort((x, y) => Number(expandedIn.has(y)) - Number(expandedIn.has(x)) || tree.get(y)!.total - tree.get(x)!.total || tree.get(y)!.loc - tree.get(x)!.loc || (x < y ? -1 : 1));
      const files = [...info.files].sort((x, y) => a.files[y].loc - a.files[x].loc || x - y);
      const dn = Math.min(dirs.length, room);
      const fn = Math.min(files.length, room - dn);
      s = { dirs: dirs.slice(0, dn), files: files.slice(0, fn), moreDirs: dirs.slice(dn), moreFiles: files.slice(fn) };
    }
    shownCache.set(d, s);
    return s;
  };
  const width = (d: string) => {
    const s = shown(d);
    return s.dirs.length + s.files.length + (s.moreDirs.length + s.moreFiles.length > 0 ? 1 : 0);
  };

  // Enforce the budget by collapsing expanded directories, deepest first and widest first within a depth. One pass
  // with a running count: by the time a directory is collapsed its deeper descendants already have been.
  let count = 0;
  const visibleExpanded = (d: string, fn: (x: string) => void) => {
    fn(d);
    for (const sub of shown(d).dirs) if (expanded.has(sub)) visibleExpanded(sub, fn);
  };
  visibleExpanded(ROOT, (d) => (count += width(d)));
  if (count > maxNodes) {
    const open = new Set<string>();
    visibleExpanded(ROOT, (d) => open.add(d));
    const cands = [...open].filter((d) => d !== ROOT);
    cands.sort((x, y) => y.split('/').length - x.split('/').length || childCount(tree.get(y)!) - childCount(tree.get(x)!));
    for (const victim of cands) {
      if (count <= maxNodes) break;
      count -= width(victim);
      expanded.delete(victim);
      collapsed.push(victim);
    }
  }

  const nodes: MapNode[] = [];
  const visibleOf = new Map<number, string>(); // file index -> visible node id
  const assign = (d: string, id: string) => {
    const info = tree.get(d)!;
    for (const i of info.files) visibleOf.set(i, id);
    for (const sub of info.dirs) assign(sub, id);
  };
  const label = (d: string, parent: string) => (parent && d.startsWith(parent + '/') ? d.slice(parent.length + 1) : d) + '/';
  const walk = (d: string, parentId: string | undefined, parentDir: string) => {
    const s = shown(d);
    for (const sub of [...s.dirs].sort()) {
      const si = tree.get(sub)!;
      const id = DIR_PREFIX + sub;
      if (expanded.has(sub)) {
        // transparent chain link: a directory holding exactly one sub-directory and no files gets no box of its own
        if (si.files.length === 0 && si.dirs.size === 1) {
          walk(sub, parentId, parentDir);
          continue;
        }
        nodes.push({ id, label: label(sub, parentDir), kind: 'dir', parent: parentId, container: true, files: si.total, loc: si.loc });
        walk(sub, id, sub);
      } else {
        nodes.push({ id, label: label(sub, parentDir), kind: 'dir', parent: parentId, files: si.total, loc: si.loc });
        assign(sub, id);
      }
    }
    for (const i of s.files) {
      const f = a.files[i];
      const id = 'file:' + f.path;
      nodes.push({ id, label: f.path.slice(f.path.lastIndexOf('/') + 1), kind: 'file', parent: parentId, files: 1, loc: f.loc, role: f.role, lang: f.lang, file: i });
      visibleOf.set(i, id);
    }
    if (s.moreDirs.length + s.moreFiles.length > 0) {
      const id = MORE_PREFIX + d;
      let files = s.moreFiles.length;
      let loc = s.moreFiles.reduce((n, i) => n + a.files[i].loc, 0);
      for (const sub of s.moreDirs) {
        files += tree.get(sub)!.total;
        loc += tree.get(sub)!.loc;
        assign(sub, id);
      }
      for (const i of s.moreFiles) visibleOf.set(i, id);
      const parts = [s.moreDirs.length ? `${s.moreDirs.length} folder${s.moreDirs.length === 1 ? '' : 's'}` : '', s.moreFiles.length ? `${s.moreFiles.length} file${s.moreFiles.length === 1 ? '' : 's'}` : ''].filter(Boolean);
      nodes.push({ id, label: `+ ${parts.join(', ')}`, kind: 'more', parent: parentId, files, loc, hidden: { dirs: s.moreDirs.length, files: s.moreFiles.length } });
    }
  };
  walk(ROOT, undefined, ROOT);

  const agg = new Map<string, MapEdge>();
  for (const e of a.imports) {
    if (e.to < 0 || e.to === e.from) continue;
    if (filter.confs?.size && !filter.confs.has(e.conf)) continue;
    const s = visibleOf.get(e.from);
    const t = visibleOf.get(e.to);
    if (!s || !t || s === t) continue;
    const id = s + '→' + t;
    const cur = agg.get(id);
    if (cur) {
      cur.count++;
      cur.conf = worstConf(cur.conf, e.conf);
    } else agg.set(id, { id, source: s, target: t, count: 1, conf: e.conf });
  }
  return { nodes, edges: [...agg.values()], collapsed, visibleFiles: nodes.filter((n) => n.kind === 'file').length, visibleOf };
}

function childCount(d: DirInfo): number {
  return d.dirs.size + d.files.length;
}

/** Files (indexes) represented by a visible node. */
export function filesUnder(a: Analysis, nodeId: string): number[] {
  if (nodeId.startsWith('file:')) {
    const i = a.files.findIndex((f) => f.path === nodeId.slice(5));
    return i >= 0 ? [i] : [];
  }
  const dir = nodeId.slice(DIR_PREFIX.length);
  const out: number[] = [];
  a.files.forEach((f, i) => {
    if (f.path.startsWith(dir + '/')) out.push(i);
  });
  return out;
}
