/**
 * M2 2.7 — main-thread wrapper around lookup.worker + re-exports of pure APIs.
 */

import {
  createLookupStore,
  formatHitLabel,
  lookupEntity,
  lookupPoint,
  SEAT_LINEAGE_METERS,
} from './lookup-query';
import type {
  EntityLookupQuery,
  EntityLookupResult,
  LookupStore,
  LookupWorkerRequest,
  LookupWorkerResponse,
  PointLookupQuery,
  PointLookupResult,
} from './lookup-types';

export { createLookupStore, formatHitLabel, lookupEntity, lookupPoint, SEAT_LINEAGE_METERS };
export type {
  DerivedChange,
  DissolveFace,
  EntityLookupQuery,
  EntityLookupResult,
  HomonymHit,
  LineageSegment,
  LookupStore,
  ParentChainStep,
  PointLookupQuery,
  PointLookupResult,
  SamePlaceDifferentName,
  UnitHit,
} from './lookup-types';
export { dissolveFacesFromGeoJsonFeatures, findFaceAtPoint, pointInRings } from './lookup-spatial';

type Pending = {
  resolve: (value: unknown) => void;
  reject: (reason?: unknown) => void;
};

/**
 * Thin client: posts typed messages to the worker.
 * Prefer importing pure `lookupPoint` / `lookupEntity` in tests.
 */
export class LookupClient {
  private worker: Worker;
  private pending = new Map<string, Pending>();
  private seq = 0;
  private ready: Promise<void>;
  private readyResolve!: () => void;
  private readyReject!: (err: unknown) => void;
  constructor(worker: Worker) {
    this.worker = worker;
    this.ready = new Promise<void>((resolve, reject) => {
      this.readyResolve = resolve;
      this.readyReject = reject;
    });
    this.worker.onmessage = (event: MessageEvent<LookupWorkerResponse>) => {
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

  /** Vite: `new Worker(new URL('./lookup.worker.ts', import.meta.url), { type: 'module' })` */
  static fromViteWorker(): LookupClient {
    const worker = new Worker(new URL('./lookup.worker.ts', import.meta.url), {
      type: 'module',
    });
    return new LookupClient(worker);
  }

  private nextId(): string {
    this.seq += 1;
    return `lookup-${this.seq}`;
  }

  private onMessage(message: LookupWorkerResponse): void {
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
    if (message.type === 'point-result') {
      pending.resolve(message.result);
      return;
    }
    if (message.type === 'entity-result') {
      pending.resolve(message.result);
    }
  }

  private call<T>(request: Exclude<LookupWorkerRequest, { type: 'init' }>): Promise<T> {
    return this.ready.then(
      () =>
        new Promise<T>((resolve, reject) => {
          this.pending.set(request.requestId, {
            resolve: (v) => resolve(v as T),
            reject,
          });
          this.worker.postMessage(request);
        }),
    );
  }

  async init(store: LookupStore): Promise<void> {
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
      store,
    } satisfies LookupWorkerRequest);
    await promise;
  }

  point(query: PointLookupQuery): Promise<PointLookupResult> {
    return this.call({
      type: 'point',
      requestId: this.nextId(),
      query,
    });
  }

  entity(query: EntityLookupQuery): Promise<EntityLookupResult> {
    return this.call({
      type: 'entity',
      requestId: this.nextId(),
      query,
    });
  }

  terminate(): void {
    this.worker.terminate();
    this.pending.clear();
  }
}
