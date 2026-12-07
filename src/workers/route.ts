/**
 * Main-thread handle for route.worker.ts
 */
import type { RouteQuery, RouteResult } from '@/routes/pathfind';
import type { BorderRule } from '@/routes/types';
import type { RouteEdge, RouteNode } from '../../schema/types';
import type { RouteWorkerRequest, RouteWorkerResponse } from './route-handle';

export type RouteGraphPayload = {
  nodes: RouteNode[];
  edges: RouteEdge[];
  borderRules: BorderRule[];
};

export class RouteWorkerClient {
  private worker: Worker;
  private seq = 0;
  private pending = new Map<
    string,
    { resolve: (r: RouteResult) => void; reject: (e: Error) => void }
  >();

  constructor() {
    this.worker = new Worker(new URL('./route.worker.ts', import.meta.url), {
      type: 'module',
    });
    this.worker.onmessage = (event: MessageEvent<RouteWorkerResponse>) => {
      const msg = event.data;
      if (msg.type === 'pong') return;
      const pending = this.pending.get(msg.requestId);
      if (!pending) return;
      this.pending.delete(msg.requestId);
      if (msg.type === 'error') pending.reject(new Error(msg.message));
      else if (msg.type === 'route') pending.resolve(msg.result);
    };
  }

  route(graph: RouteGraphPayload, query: RouteQuery): Promise<RouteResult> {
    const requestId = `route-${(this.seq += 1)}`;
    return new Promise((resolve, reject) => {
      this.pending.set(requestId, { resolve, reject });
      const req: RouteWorkerRequest = { type: 'route', requestId, graph, query };
      this.worker.postMessage(req);
    });
  }

  dispose(): void {
    this.worker.terminate();
    this.pending.clear();
  }
}
