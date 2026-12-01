// Message protocol between the UI thread and the analysis worker.
import type { InputSource } from '../core/ingest/ingest';
import type { Analysis, AnalysisOptions, Progress } from '../core/types';
import type { ProjectMeta, Retention } from '../db/db';
import type { Occurrence, SearchResult } from '../core/search';
import type { Dsm } from '../core/viz/matrix';
import type { BuiltSection } from '../core/report';

export interface Requests {
  analyze: { req: { source: InputSource; name: string; options: Partial<AnalysisOptions>; retention: Retention; hasHandle?: boolean; assetBase: string }; res: { meta: ProjectMeta | null; persisted: boolean } };
  reanalyze: { req: { projectId: string; options: Partial<AnalysisOptions>; retention: Retention; assetBase: string }; res: { meta: ProjectMeta | null; persisted: boolean } };
  open: { req: { projectId: string }; res: { analysis: Analysis | null } };
  source: { req: { path: string }; res: { text: string | null } };
  search: { req: { query: string; kind: 'all' | 'symbol' | 'text'; limit?: number }; res: SearchResult };
  occurrences: { req: { name: string }; res: { items: Occurrence[] } };
  exportJson: { req: Record<string, never>; res: { blob: Blob | null } };
  /** Derived views that cost > 100 ms on the UI thread at 50k files (M12, D22): computed here from the active analysis. */
  dsm: { req: Record<string, never>; res: { dsm: Dsm | null } };
  sections: { req: { ids: string[] }; res: { sections: BuiltSection[] } };
  close: { req: Record<string, never>; res: Record<string, never> };
}

export type WorkerEvent =
  | { type: 'progress'; progress: Progress }
  | { type: 'snapshot'; analysis: Analysis };

export interface RpcRequest {
  id: number;
  type: keyof Requests;
  payload: unknown;
}

export type RpcResponse =
  /** Heartbeat (every 2 s): lets the UI notice a worker that died without an `error` event (WebKit, M12). */
  | { id: 0; kind: 'alive' }
  | { id: number; kind: 'event'; event: WorkerEvent }
  | { id: number; kind: 'result'; data: unknown }
  | { id: number; kind: 'error'; message: string; userFacing: boolean };
