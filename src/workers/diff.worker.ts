/**
 * DESIGN §15.1 — diff.worker：政区差异（谱系衍生，非几何编造）。
 */
import { createLookupStore } from './lookup-query';
import type { LookupStore } from './lookup-types';
import type { UnitIndex } from '@/map/unit-index';
import { diffAdmin } from '@/modes/compare/diff';
import type { BBox } from '@/modes/compare/kaifeng-bbox';
import type { DiffResult } from '@/modes/compare/types';

export type DiffWorkerRequest =
  | { type: 'init'; requestId: string; index: UnitIndex }
  | {
      type: 'diff';
      requestId: string;
      yearA: number;
      yearB: number;
      level: string;
      bbox: BBox | null;
    };

export type DiffWorkerResponse =
  | { type: 'ready'; requestId: string }
  | { type: 'diff-result'; requestId: string; result: DiffResult }
  | { type: 'error'; requestId: string; message: string };

let store: LookupStore | null = null;

function post(message: DiffWorkerResponse): void {
  self.postMessage(message);
}

function handle(request: DiffWorkerRequest): void {
  try {
    if (request.type === 'init') {
      store = createLookupStore(request.index);
      post({ type: 'ready', requestId: request.requestId });
      return;
    }
    if (!store) {
      post({
        type: 'error',
        requestId: request.requestId,
        message: 'diff worker not initialized; send init first',
      });
      return;
    }
    if (request.type === 'diff') {
      const result = diffAdmin(store, request.yearA, request.yearB, request.level, request.bbox);
      post({ type: 'diff-result', requestId: request.requestId, result });
      return;
    }
    post({
      type: 'error',
      requestId: (request as { requestId: string }).requestId,
      message: 'unknown diff worker request',
    });
  } catch (err) {
    post({
      type: 'error',
      requestId: (request as { requestId: string }).requestId,
      message: err instanceof Error ? err.message : String(err),
    });
  }
}

self.onmessage = (event: MessageEvent<DiffWorkerRequest>) => {
  handle(event.data);
};

export {};
