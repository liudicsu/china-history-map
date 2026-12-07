import { findRoute, type GraphData, type RouteQuery, type RouteResult } from '@/routes/pathfind';
import type { BorderRule } from '@/routes/types';
import type { RouteEdge, RouteNode } from '../../schema/types';

export type RouteWorkerRequest =
  | {
      type: 'route';
      requestId: string;
      graph: {
        nodes: RouteNode[];
        edges: RouteEdge[];
        borderRules: BorderRule[];
      };
      query: RouteQuery;
    }
  | { type: 'ping'; requestId: string };

export type RouteWorkerResponse =
  | { type: 'route'; requestId: string; result: RouteResult }
  | { type: 'pong'; requestId: string }
  | { type: 'error'; requestId: string; message: string };

export type RoutePost = (message: RouteWorkerResponse) => void;

export function createRouteHandler(post: RoutePost): (req: RouteWorkerRequest) => void {
  return (req: RouteWorkerRequest) => {
    try {
      if (req.type === 'ping') {
        post({ type: 'pong', requestId: req.requestId });
        return;
      }
      if (req.type === 'route') {
        const graph: GraphData = {
          nodes: req.graph.nodes,
          edges: req.graph.edges,
          borderRules: req.graph.borderRules,
        };
        const result = findRoute(graph, req.query);
        post({ type: 'route', requestId: req.requestId, result });
        return;
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      post({ type: 'error', requestId: req.requestId, message });
    }
  };
}
