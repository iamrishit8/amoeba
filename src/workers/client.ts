// UI-thread side of the worker RPC.
import type { Requests, RpcRequest, RpcResponse, WorkerEvent } from './protocol';

export class WorkerError extends Error {
  constructor(message: string, readonly userFacing: boolean) {
    super(message);
  }
}

/** No message at all (results, events or the 2 s heartbeat) for this long while a call is pending = the worker died.
 *  Tests may lower it through `globalThis.__amoebaWorkerTimeoutMs`. */
const DEAD_AFTER_MS = 30_000;

class Client {
  private worker: Worker | null = null;
  private seq = 0;
  private lastSeen = 0;
  private watchdog: ReturnType<typeof setInterval> | null = null;
  private pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void; onEvent?: (e: WorkerEvent) => void }>();

  private ensure(): Worker {
    if (!this.worker) {
      const w = new Worker(new URL('./analysis.worker.ts', import.meta.url), { type: 'module' });
      w.onmessage = (e: MessageEvent<RpcResponse>) => {
        const m = e.data;
        this.lastSeen = Date.now();
        if (m.kind === 'alive') return;
        const p = this.pending.get(m.id);
        if (!p) return;
        if (m.kind === 'event') p.onEvent?.(m.event);
        else {
          this.pending.delete(m.id);
          if (m.kind === 'result') p.resolve(m.data);
          else p.reject(new WorkerError(m.message, m.userFacing));
        }
      };
      // A crashed worker must not take the UI down: fail what was pending and start fresh next call.
      w.onerror = (e) => this.fail(`The analysis worker stopped unexpectedly (${e.message || 'out of memory?'}).`);
      this.worker = w;
      this.lastSeen = Date.now();
    }
    return this.worker;
  }

  /** Rejects everything pending and drops the worker; the next call starts a fresh one. */
  private fail(message: string) {
    for (const p of this.pending.values()) p.reject(new WorkerError(message, true));
    this.pending.clear();
    this.worker?.terminate();
    this.worker = null;
    this.stopWatchdog();
  }

  /** Safari can kill a worker (e.g. out of memory) without any `error` event; silence while a call is pending means that. */
  private startWatchdog() {
    if (this.watchdog) return;
    const limit = (globalThis as { __amoebaWorkerTimeoutMs?: number }).__amoebaWorkerTimeoutMs ?? DEAD_AFTER_MS;
    const every = Math.min(5000, Math.max(250, limit / 4));
    let lastTick = Date.now();
    this.watchdog = setInterval(() => {
      const now = Date.now();
      // a tick far later than scheduled means the machine slept: restart the clock instead of blaming the worker
      if (now - lastTick > every * 3) this.lastSeen = now;
      lastTick = now;
      if (this.pending.size === 0) return this.stopWatchdog();
      if (now - this.lastSeen > limit) this.fail('The analysis worker stopped responding (it may have run out of memory). Try a smaller selection or lower the size limits in Settings.');
    }, every);
  }

  private stopWatchdog() {
    if (this.watchdog) clearInterval(this.watchdog);
    this.watchdog = null;
  }

  call<K extends keyof Requests>(type: K, payload: Requests[K]['req'], onEvent?: (e: WorkerEvent) => void): Promise<Requests[K]['res']> {
    const id = ++this.seq;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve: resolve as (v: unknown) => void, reject, onEvent });
      this.ensure().postMessage({ id, type, payload } satisfies RpcRequest);
      this.startWatchdog();
    });
  }

  /** Hard-cancel: terminate the worker (and its pool) and reject everything pending. */
  cancel() {
    this.fail('Cancelled.');
  }
}

export const worker = new Client();
