/**
 * Route worker — Dijkstra / A* + slope-cost fallback (DATA §8).
 */
import { createRouteHandler, type RouteWorkerRequest } from './route-handle';

const handle = createRouteHandler((message) => {
  self.postMessage(message);
});

self.onmessage = (event: MessageEvent<RouteWorkerRequest>) => {
  handle(event.data);
};

export {};
