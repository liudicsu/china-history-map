/**
 * M2 2.7 — lookup.worker: point → units by year; entity id → lineage / parents / changes / homonyms.
 * Runs off the main thread; query functions are pure and unit-tested without a Worker.
 */

import { createLookupStore, lookupEntity, lookupPoint } from './lookup-query';
import type { LookupStore, LookupWorkerRequest, LookupWorkerResponse } from './lookup-types';

let store: LookupStore | null = null;

function post(message: LookupWorkerResponse): void {
  self.postMessage(message);
}

function handle(request: LookupWorkerRequest): void {
  try {
    if (request.type === 'init') {
      store = createLookupStore(request.store.index, request.store.faces ?? []);
      post({ type: 'ready', requestId: request.requestId });
      return;
    }
    if (!store) {
      post({
        type: 'error',
        requestId: request.requestId,
        message: 'lookup worker not initialized; send init first',
      });
      return;
    }
    if (request.type === 'point') {
      post({
        type: 'point-result',
        requestId: request.requestId,
        result: lookupPoint(store, request.query),
      });
      return;
    }
    if (request.type === 'entity') {
      post({
        type: 'entity-result',
        requestId: request.requestId,
        result: lookupEntity(store, request.query),
      });
      return;
    }
    post({
      type: 'error',
      requestId: (request as { requestId: string }).requestId,
      message: 'unknown lookup worker request',
    });
  } catch (err) {
    post({
      type: 'error',
      requestId: (request as { requestId: string }).requestId,
      message: err instanceof Error ? err.message : String(err),
    });
  }
}

self.onmessage = (event: MessageEvent<LookupWorkerRequest>) => {
  handle(event.data);
};

export {};
