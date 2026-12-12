import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildEconBundle } from '../../scripts/lib/econ/load';
import { runEconBuild } from '../../scripts/build/econ';

const repo = resolve(fileURLToPath(import.meta.url), '../../..');

describe('econ series @m5 5.1', () => {
  it('builds Observations with definition, coverage, locator, method', () => {
    const b = buildEconBundle(repo);
    expect(b.coreObservations.length).toBeGreaterThan(10);
    for (const o of b.coreObservations.slice(0, 50)) {
      expect(o.definition).toBeTruthy();
      expect(o.coverage && o.coverage.length).toBeGreaterThan(0);
      expect(o.source.locator).toBeTruthy();
      expect(o.valueMetric?.method).toBeTruthy();
    }
  });

  it('includes Maddison years 1000/1090/1150 gdppc and 1000 pop only', () => {
    const b = buildEconBundle(repo);
    const m = b.coreObservations.filter((o) => o.dataset === 'maddison-2023-china');
    const years = new Set(m.map((o) => o.time.y));
    expect(years.has(1000)).toBe(true);
    expect(years.has(1090)).toBe(true);
    expect(years.has(1150)).toBe(true);
    const pop = m.filter((o) => String(o.value.unit).includes('population'));
    expect(pop.length).toBe(1);
    expect(pop[0]?.time.y).toBe(1000);
  });

  it('hukou cross-sections at 1080 and 1102 without inventing other years', () => {
    const b = buildEconBundle(repo);
    const yf = b.coreObservations.filter((o) => o.dataset === 'song-hukou-yuanfeng-1080');
    const cn = b.coreObservations.filter((o) => o.dataset === 'song-hukou-chongning-1102');
    expect(yf.length).toBeGreaterThan(0);
    expect(cn.length).toBeGreaterThan(0);
    expect(yf.every((o) => o.time.y === 1080)).toBe(true);
    expect(cn.every((o) => o.time.y === 1102)).toBe(true);
  });

  it('Song UnitConv has 尺/升/两/亩', () => {
    const b = buildEconBundle(repo);
    const units = new Set(b.unitConv.map((u) => u.unit));
    expect(units.has('尺')).toBe(true);
    expect(units.has('升')).toBe(true);
    expect(units.has('两')).toBe(true);
    expect(units.has('亩')).toBe(true);
  });

  it('does not commit GPIH raw table; econ-nc points are non-redistributable', () => {
    expect(
      existsSync(join(repo, 'data-src/econ/peng_rice_silver_decadal_961_1910_via_GPIH.csv')),
    ).toBe(false);
    const b = buildEconBundle(repo);
    expect(b.econNcObservations.length).toBeGreaterThan(0);
    expect(b.econNcObservations.every((o) => o.redistributable === false)).toBe(true);
    expect(b.econNcObservations.every((o) => o.source.id.startsWith('gpih'))).toBe(true);
  });

  it('runEconBuild writes core + econ-nc bundles', () => {
    runEconBuild(repo);
    expect(existsSync(join(repo, 'public/data/core/econ-observations.json'))).toBe(true);
    expect(existsSync(join(repo, 'public/data/econ-nc/econ-observations.json'))).toBe(true);
  });
});
