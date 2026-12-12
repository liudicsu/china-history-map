/**
 * M5 5.1 narrow accept — series shell only (not ChartDock / 5.2–5.4).
 */
import { describe, expect, it } from 'vitest';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildEconBundle } from '../../scripts/lib/econ/load';

const repo = resolve(fileURLToPath(import.meta.url), '../../..');

describe('Econ Observation series @m5', () => {
  it('5.1 delivers Maddison + hukou years + Song UnitConv + caoyun points', () => {
    const b = buildEconBundle(repo);
    const datasets = new Set(b.coreObservations.map((o) => o.dataset));
    expect(datasets.has('maddison-2023-china')).toBe(true);
    expect(datasets.has('song-hukou-yuanfeng-1080')).toBe(true);
    expect(datasets.has('song-hukou-chongning-1102')).toBe(true);
    expect(datasets.has('song-caoyun-bian')).toBe(true);
    expect(datasets.has('ge-2013-temp')).toBe(true);
    expect(datasets.has('bai-kung-decade')).toBe(true);
    expect(b.econNcObservations[0]?.dataset).toBe('gpih-peng-rice-song');
    expect(b.unitConv.length).toBeGreaterThanOrEqual(4);
  });
});
