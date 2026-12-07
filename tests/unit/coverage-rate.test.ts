/**
 * M2 coverage rate — pure threshold cases + live product when present.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ADM2_BRICK_COUNT,
  COVERAGE_YEAR_COUNT,
  COVERAGE_YEAR_FROM,
  COVERAGE_YEAR_TO_EXCL,
  computeAdm2CoverageRate,
  coveredYearsInWindow,
  meetsSoutheastThreshold,
  rateFromBrickIntervals,
  SE_SEVEN_THRESHOLD,
  subtractIntervals,
} from '../../scripts/lib/coverage-rate';

const ROOT = process.cwd();
const hasVersions = existsSync(join(ROOT, 'data-build/admin/units/unit-versions.json'));
const hasAdm2 = existsSync(
  join(ROOT, 'data-src/fetch-frozen/geoboundaries/CHN-ADM2/geoBoundaries-CHN-ADM2.geojson'),
);
const itLive = hasVersions && hasAdm2 ? it : it.skip;

describe('coverage-rate pure helpers', () => {
  it('year window is closed-inclusive 907–1279 (= half-open [907,1280))', () => {
    expect(COVERAGE_YEAR_FROM).toBe(907);
    expect(COVERAGE_YEAR_TO_EXCL).toBe(1280);
    expect(COVERAGE_YEAR_COUNT).toBe(373);
    expect(coveredYearsInWindow([{ vf: 907, vt: 1280 }])).toBe(373);
    expect(coveredYearsInWindow([{ vf: 907, vt: 1279 }])).toBe(372);
  });

  it('subtractIntervals removes overlap without inventing coverage', () => {
    expect(subtractIntervals([{ vf: 900, vt: 1000 }], [{ vf: 950, vt: 980 }])).toEqual([
      { vf: 900, vt: 950 },
      { vf: 980, vt: 1000 },
    ]);
  });

  it('@m2 strict: synthetic rate below 80% fails meetsSoutheastThreshold', () => {
    // 1 brick × 373 years; seat 297 years → 297/373 ≈ 0.796 < 0.8
    const bricks = ['b1'];
    const seat = new Map([['b1', [{ vf: 907, vt: 907 + 297 }]]]);
    const within = new Map<string, { vf: number; vt: number }[]>();
    const slice = rateFromBrickIntervals(bricks, seat, within);
    expect(slice.rate).toBeLessThan(SE_SEVEN_THRESHOLD);
    expect(meetsSoutheastThreshold(slice.rate)).toBe(false);
  });

  it('@m2 strict: synthetic rate equal to 80% passes', () => {
    // 5 bricks × 373 = 1865; exactly 80% → 1492 cell-years.
    // Fill 4 bricks fully (1492) and leave 1 empty: 4*373=1492.
    const bricks = ['a', 'b', 'c', 'd', 'e'];
    const need = 4 * 373;
    expect(need / (5 * 373)).toBe(0.8);
    const seat = new Map<string, { vf: number; vt: number }[]>([
      ['a', [{ vf: 907, vt: 1280 }]],
      ['b', [{ vf: 907, vt: 1280 }]],
      ['c', [{ vf: 907, vt: 1280 }]],
      ['d', [{ vf: 907, vt: 1280 }]],
    ]);
    const slice = rateFromBrickIntervals(bricks, seat, new Map());
    expect(slice.numerator).toBe(need);
    expect(slice.rate).toBe(0.8);
    expect(meetsSoutheastThreshold(slice.rate)).toBe(true);
  });

  it('@m2 strict: synthetic rate above 80% passes', () => {
    const bricks = ['x', 'y'];
    const seat = new Map([
      ['x', [{ vf: 907, vt: 1280 }]],
      ['y', [{ vf: 907, vt: 1280 }]],
    ]);
    const slice = rateFromBrickIntervals(bricks, seat, new Map());
    expect(slice.rate).toBe(1);
    expect(meetsSoutheastThreshold(slice.rate)).toBe(true);
  });

  it('within does not double-count years already covered by seat', () => {
    const bricks = ['z'];
    const seat = new Map([['z', [{ vf: 907, vt: 1000 }]]]);
    const within = new Map([['z', [{ vf: 950, vt: 1100 }]]]);
    const slice = rateFromBrickIntervals(bricks, seat, within);
    // seat 93 years + within-only 100 → 193
    expect(slice.seatYears).toBe(93);
    expect(slice.withinYears).toBe(100);
    expect(slice.numerator).toBe(193);
  });
});

describe('coverage-rate live product (skip if absent)', () => {
  itLive('@m2 live ADM2 count is 2391; SE rate reported honestly', () => {
    const result = computeAdm2CoverageRate({ rootDir: ROOT, writeReport: true });
    expect(result.skipped).toBe(false);
    expect(result.adm2Bricks).toBe(ADM2_BRICK_COUNT);
    expect(result.yearFrom).toBe(COVERAGE_YEAR_FROM);
    expect(result.yearToInclusive).toBe(COVERAGE_YEAR_TO_EXCL - 1);
    expect(result.yearCount).toBe(COVERAGE_YEAR_COUNT);
    expect(result.national.denominator).toBe(ADM2_BRICK_COUNT * COVERAGE_YEAR_COUNT);
    expect(result.southeast.denominator).toBe(result.southeast.bricks * COVERAGE_YEAR_COUNT);
    expect(result.southeast.bricks).toBeGreaterThan(0);
    for (const [label, slice] of [
      ['southeast', result.southeast],
      ['national', result.national],
    ] as const) {
      expect(slice.rate, label).toBeGreaterThanOrEqual(0);
      expect(slice.rate, label).toBeLessThanOrEqual(1);
      expect(slice.numerator, label).toBeLessThanOrEqual(slice.denominator);
      expect(slice.numerator, label).toBe(slice.seatYears + slice.withinYears);
    }
  });
});
