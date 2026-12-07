/** DESIGN §10 auto-downgrade heuristics. */

export function shouldDisable3dTerrain(options?: {
  hardwareConcurrency?: number;
  firstFrameMs?: number;
  saveData?: boolean;
}): { disable3d: boolean; reason: string | null } {
  const cores =
    options?.hardwareConcurrency ??
    (typeof navigator !== 'undefined' ? navigator.hardwareConcurrency : 8);
  const saveData =
    options?.saveData ??
    (typeof navigator !== 'undefined' &&
      Boolean(
        (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData,
      ));
  const firstFrameMs = options?.firstFrameMs;

  if (saveData) return { disable3d: true, reason: '已开启省流量模式，仅提供 2D 晕渲。' };
  if (typeof cores === 'number' && cores > 0 && cores <= 4) {
    return { disable3d: true, reason: '设备性能有限，仅提供 2D 晕渲。' };
  }
  if (typeof firstFrameMs === 'number' && firstFrameMs > 50) {
    return { disable3d: true, reason: '首帧较慢，仅提供 2D 晕渲。' };
  }
  return { disable3d: false, reason: null };
}

/**
 * Cost of one rendered frame after WebGL is up (DESIGN §10 「首帧 > 50 ms」).
 * Uses adjacent rAF timestamps — not wall time until map `idle`.
 */
export function measureFirstFrameMs(): Promise<number> {
  // Min of five adjacent rAF deltas after the caller waits for a quiet map —
  // a single GC hitch must not false-downgrade 3D (DESIGN §10 「首帧 > 50 ms」).
  return new Promise((resolve) => {
    const samples: number[] = [];
    const step = (tPrev?: number): void => {
      requestAnimationFrame((t) => {
        if (tPrev !== undefined) samples.push(t - tPrev);
        if (samples.length >= 5) {
          resolve(Math.min(...samples));
          return;
        }
        step(t);
      });
    };
    step();
  });
}
