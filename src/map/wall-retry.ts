export interface WallRetryMapLike {
  on(event: 'load' | 'styledata', listener: () => void): unknown;
  off(event: 'load' | 'styledata', listener: () => void): unknown;
}

export interface WallRetryTimers {
  setInterval(fn: () => void, ms: number): ReturnType<typeof globalThis.setInterval>;
  clearInterval(id: ReturnType<typeof globalThis.setInterval>): void;
  setTimeout(fn: () => void, ms: number): ReturnType<typeof globalThis.setTimeout>;
  clearTimeout(id: ReturnType<typeof globalThis.setTimeout>): void;
}

const defaultTimers: WallRetryTimers = {
  setInterval: (fn, ms) => globalThis.setInterval(fn, ms),
  clearInterval: (id) => globalThis.clearInterval(id),
  setTimeout: (fn, ms) => globalThis.setTimeout(fn, ms),
  clearTimeout: (id) => globalThis.clearTimeout(id),
};

/**
 * TR-208 (P2-2): Attach load/styledata listeners + 250ms polling (30s cap) to retry
 * Great Wall layer application, returning a cleanup function that clears all timers
 * and listeners on success, timeout, or component unmount.
 */
export function bindWallLayerRetry(
  map: WallRetryMapLike,
  tryApply: () => boolean,
  options?: {
    pollMs?: number;
    timeoutMs?: number;
    timers?: WallRetryTimers;
  },
): () => void {
  const timers = options?.timers ?? defaultTimers;
  const pollMs = options?.pollMs ?? 250;
  const timeoutMs = options?.timeoutMs ?? 30_000;

  let disposed = false;
  let pollId: ReturnType<typeof globalThis.setInterval> | null = null;
  let timeoutId: ReturnType<typeof globalThis.setTimeout> | null = null;

  const cleanup = () => {
    if (disposed) return;
    disposed = true;
    if (pollId !== null) {
      timers.clearInterval(pollId);
      pollId = null;
    }
    if (timeoutId !== null) {
      timers.clearTimeout(timeoutId);
      timeoutId = null;
    }
    try {
      map.off('load', retry);
      map.off('styledata', retry);
    } catch {
      /* style or map may already have been removed */
    }
  };

  const retry = () => {
    if (disposed) return;
    if (tryApply()) {
      cleanup();
    }
  };

  map.on('load', retry);
  map.on('styledata', retry);
  pollId = timers.setInterval(() => {
    if (disposed || tryApply()) {
      cleanup();
    }
  }, pollMs);
  timeoutId = timers.setTimeout(() => {
    cleanup();
  }, timeoutMs);

  return cleanup;
}
