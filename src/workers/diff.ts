/**
 * Main-thread host for diff.worker (TASKS 3.5).
 * UI must use DiffClient; pure diffAdmin stays for accept/unit tests only.
 */
import type { UnitIndex } from '@/map/unit-index';
import type { BBox } from '@/modes/compare/kaifeng-bbox';
import type { DiffResult } from '@/modes/compare/types';
import { createDiffHandler, type DiffWorkerRequest, type DiffWorkerResponse } from './diff-handle';

export type { DiffWorkerRequest, DiffWorkerResponse } from './diff-handle';
export { createDiffHandler } from './diff-handle';

type Pending = {
  resolve: (value: unknown) => void;
  reject: (reason?: unknown) => void;
};

export type DiffQuery = {
  yearA: number;
  yearB: number;
  level: string;
  bbox: BBox | null;
};

export class DiffClient {
  private worker: Worker;
  private pending = new Map<string, Pending>();
  private seq = 0;
  private ready: Promise<void>;
  private readyResolve!: () => void;
  private readyReject!: (err: unknown) => void;
  private inited = false;
  private disposed = false;

  constructor(worker: Worker) {
    this.worker = worker;
    this.ready = new Promise<void>((resolve, reject) => {
      this.readyResolve = resolve;
      this.readyReject = reject;
    });
    this.worker.onmessage = (event: MessageEvent<DiffWorkerResponse>) => {
      this.onMessage(event.data);
    };
    this.worker.onerror = (event) => {
      this.readyReject(event.error ?? event.message);
      for (const [, p] of this.pending) {
        p.reject(event.error ?? event.message);
      }
      this.pending.clear();
    };
  }

  /** Vite: `new Worker(new URL('./diff.worker.ts', import.meta.url), { type: 'module' })` */
  static fromViteWorker(): DiffClient {
    const worker = new Worker(new URL('./diff.worker.ts', import.meta.url), {
      type: 'module',
    });
    return new DiffClient(worker);
  }

  private nextId(): string {
    this.seq += 1;
    return `diff-${this.seq}`;
  }

  private onMessage(message: DiffWorkerResponse): void {
    if (message.type === 'ready') {
      this.readyResolve();
      const pending = this.pending.get(message.requestId);
      if (pending) {
        this.pending.delete(message.requestId);
        pending.resolve(undefined);
      }
      return;
    }
    const pending = this.pending.get(message.requestId);
    if (!pending) return;
    this.pending.delete(message.requestId);
    if (message.type === 'error') {
      pending.reject(new Error(message.message));
      return;
    }
    if (message.type === 'diff-result') {
      pending.resolve(message.result);
    }
  }

  async init(index: UnitIndex): Promise<void> {
    if (this.disposed) throw new Error('DiffClient disposed');
    const requestId = this.nextId();
    const promise = new Promise<void>((resolve, reject) => {
      this.pending.set(requestId, {
        resolve: () => resolve(),
        reject,
      });
    });
    this.worker.postMessage({
      type: 'init',
      requestId,
      index,
    } satisfies DiffWorkerRequest);
    await promise;
    this.inited = true;
  }

  async diff(query: DiffQuery): Promise<DiffResult> {
    if (this.disposed) throw new Error('DiffClient disposed');
    await this.ready;
    if (!this.inited) throw new Error('diff worker not initialized; send init first');
    const requestId = this.nextId();
    return new Promise<DiffResult>((resolve, reject) => {
      this.pending.set(requestId, {
        resolve: (v) => resolve(v as DiffResult),
        reject,
      });
      this.worker.postMessage({
        type: 'diff',
        requestId,
        yearA: query.yearA,
        yearB: query.yearB,
        level: query.level,
        bbox: query.bbox,
      } satisfies DiffWorkerRequest);
    });
  }

  terminate(): void {
    this.dispose();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.worker.terminate();
    for (const [, p] of this.pending) {
      p.reject(new Error('DiffClient disposed'));
    }
    this.pending.clear();
  }
}

/**
 * In-process Worker stand-in that still uses postMessage (MessageChannel ports).
 * Proves the host talks the worker protocol without a jsdom Worker runtime.
 */
export function createInProcessDiffWorker(): Worker {
  const { port1, port2 } = new MessageChannel();
  const handle = createDiffHandler((message) => {
    port2.postMessage(message);
  });
  port2.onmessage = (event: MessageEvent<DiffWorkerRequest>) => {
    handle(event.data);
  };
  const fake = {
    postMessage: (data: DiffWorkerRequest) => {
      port1.postMessage(data);
    },
    terminate: () => {
      port1.close();
      port2.close();
    },
    set onmessage(fn: ((event: MessageEvent<DiffWorkerResponse>) => void) | null) {
      port1.onmessage = fn;
    },
    set onerror(_fn: ((event: ErrorEvent) => void) | null) {
      /* MessageChannel has no onerror */
    },
  };
  return fake as unknown as Worker;
}
