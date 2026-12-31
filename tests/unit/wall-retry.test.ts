import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { bindWallLayerRetry, type WallRetryMapLike } from '../../src/map/wall-retry';

const repoRoot = resolve(fileURLToPath(import.meta.url), '../../..');

function createMockMap() {
  const listeners = new Map<string, Set<() => void>>();
  const map: WallRetryMapLike = {
    on(event, fn) {
      const set = listeners.get(event) ?? new Set<() => void>();
      set.add(fn);
      listeners.set(event, set);
    },
    off(event, fn) {
      listeners.get(event)?.delete(fn);
    },
  };
  return {
    map,
    listenerCount(event: 'load' | 'styledata') {
      return listeners.get(event)?.size ?? 0;
    },
    emit(event: 'load' | 'styledata') {
      for (const fn of [...(listeners.get(event) ?? [])]) {
        fn();
      }
    },
  };
}

describe('P2-2 Great Wall retry polling & listener cleanup', () => {
  it('clears setInterval, setTimeout, and load/styledata listeners on dispose (unmount)', () => {
    vi.useFakeTimers();
    try {
      const mock = createMockMap();
      const apply = vi.fn(() => false);
      const clearIntervalSpy = vi.spyOn(globalThis, 'clearInterval');
      const clearTimeoutSpy = vi.spyOn(globalThis, 'clearTimeout');

      const dispose = bindWallLayerRetry(mock.map, apply, {
        pollMs: 250,
        timeoutMs: 30_000,
        timers: {
          setInterval: (fn, ms) => globalThis.setInterval(fn, ms),
          clearInterval: (id) => globalThis.clearInterval(id),
          setTimeout: (fn, ms) => globalThis.setTimeout(fn, ms),
          clearTimeout: (id) => globalThis.clearTimeout(id),
        },
      });

      expect(mock.listenerCount('load')).toBe(1);
      expect(mock.listenerCount('styledata')).toBe(1);

      vi.advanceTimersByTime(500);
      expect(apply).toHaveBeenCalledTimes(2);

      // Unmount cleanup
      dispose();

      expect(mock.listenerCount('load')).toBe(0);
      expect(mock.listenerCount('styledata')).toBe(0);
      expect(clearIntervalSpy).toHaveBeenCalledTimes(1);
      expect(clearTimeoutSpy).toHaveBeenCalledTimes(1);

      // Further events or timer ticks must not invoke apply
      mock.emit('load');
      mock.emit('styledata');
      vi.advanceTimersByTime(60_000);
      expect(apply).toHaveBeenCalledTimes(2);

      clearIntervalSpy.mockRestore();
      clearTimeoutSpy.mockRestore();
    } finally {
      vi.useRealTimers();
    }
  });

  it('cleans up timers and listeners automatically when retry succeeds', () => {
    vi.useFakeTimers();
    try {
      const mock = createMockMap();
      let ready = false;
      const apply = vi.fn(() => ready);

      bindWallLayerRetry(mock.map, apply, {
        pollMs: 250,
        timeoutMs: 30_000,
        timers: {
          setInterval: (fn, ms) => globalThis.setInterval(fn, ms),
          clearInterval: (id) => globalThis.clearInterval(id),
          setTimeout: (fn, ms) => globalThis.setTimeout(fn, ms),
          clearTimeout: (id) => globalThis.clearTimeout(id),
        },
      });

      ready = true;
      mock.emit('styledata');
      expect(apply).toHaveBeenCalledTimes(1);
      expect(mock.listenerCount('load')).toBe(0);
      expect(mock.listenerCount('styledata')).toBe(0);

      vi.advanceTimersByTime(5000);
      expect(apply).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('MapView wires bindWallLayerRetry and invokes its dispose in useEffect cleanup', () => {
    const src = readFileSync(resolve(repoRoot, 'src/map/MapView.tsx'), 'utf8');
    expect(src).toContain('bindWallLayerRetry');
    expect(src).toContain('disposeRetry?.()');
  });
});
