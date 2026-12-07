import { createTerrariumHandler, type TerrariumWorkerRequest } from './terrarium-handle';

const handle = createTerrariumHandler((message) => {
  self.postMessage(message);
});

self.onmessage = (event: MessageEvent<TerrariumWorkerRequest>) => {
  handle(event.data);
};

export {};
