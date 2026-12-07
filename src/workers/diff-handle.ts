/**
 * Shared request handler for diff.worker (DESIGN §15.1).
 * Imported by the worker entry and by accept tests that simulate postMessage.
 */
import type { UnitIndex } from '@/map/unit-index';
import { diffAdmin } from '@/modes/compare/diff';
import type { BBox } from '@/modes/compare/kaifeng-bbox';
import type { DiffResult } from '@/modes/compare/types';
import { createLookupStore } from './lookup-query';
import type { LookupStore } from './lookup-types';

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

export type DiffPost = (message: DiffWorkerResponse) => void;

export function createDiffHandler(post: DiffPost): (request: DiffWorkerRequest) => void {
  let store: LookupStore | null = null;
  return (request: DiffWorkerRequest) => {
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
  };
}
