/**
 * DESIGN §15.1 — diff.worker：政区差异（谱系衍生，非几何编造）。
 */
import { createDiffHandler, type DiffWorkerRequest } from './diff-handle';

const handle = createDiffHandler((message) => {
  self.postMessage(message);
});

self.onmessage = (event: MessageEvent<DiffWorkerRequest>) => {
  handle(event.data);
};

export {};
