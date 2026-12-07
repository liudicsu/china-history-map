import type { TerrariumWorkerRequest, TerrariumWorkerResponse } from './terrarium-handle';

export type { TerrariumWorkerRequest, TerrariumWorkerResponse } from './terrarium-handle';

type Pending = {
  resolve: (value: TerrariumWorkerResponse) => void;
  reject: (reason: unknown) => void;
};

export class TerrariumClient {
  private worker: Worker;
  private nextId = 1;
  private pending = new Map<number, Pending>();

  constructor(worker: Worker) {
    this.worker = worker;
    this.worker.onmessage = (event: MessageEvent<TerrariumWorkerResponse>) => {
      const message = event.data;
      const id = 'id' in message ? message.id : undefined;
      if (typeof id !== 'number') return;
      const slot = this.pending.get(id);
      if (!slot) return;
      this.pending.delete(id);
      slot.resolve(message);
    };
  }

  static fromViteWorker(): TerrariumClient {
    const worker = new Worker(new URL('./terrarium.worker.ts', import.meta.url), {
      type: 'module',
    });
    return new TerrariumClient(worker);
  }

  terminate(): void {
    this.worker.terminate();
    this.pending.clear();
  }

  sample(
    points: { lng: number; lat: number }[],
    templates: { url: string; tileSize: number; maxzoom: number }[],
  ): Promise<TerrariumWorkerResponse> {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      const request: TerrariumWorkerRequest = { type: 'sample', id, points, templates };
      this.worker.postMessage(request);
    });
  }
}
