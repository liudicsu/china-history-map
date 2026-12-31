import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deriveGpihRiceSong, getDefaultPengPath } from '../../scripts/lib/econ/series';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  computeGdpShareMethod,
  computeRiceMethod,
  computeSilverMethod,
  computeWageMethod,
  convertCurrency,
  DEFAULT_MODERN_ANCHORS,
  defaultMethodForPurpose,
  evaluatePrice,
  formatIntervalRmb,
  getPresetById,
  HISTORICAL_PRICE_PRESETS,
  MADDISON_EXACT_SNAPSHOTS,
  makeStrictInterval,
  selectPresetForYear,
  type PriceInterval,
  type PriceMethodResult,
} from '@/lib/price';

const REPO_ROOT = resolve(fileURLToPath(import.meta.url), '../../..');

const FORBIDDEN_SINGLE_VALUE_KEYS = [
  'value',
  'mid',
  'point',
  'estimate',
  'mean',
  'median',
  'single',
  'exact',
] as const;

function assertWithinPct(actual: number, expected: number, pct = 0.05): void {
  const diff = Math.abs(actual - expected) / expected;
  expect(diff).toBeLessThanOrEqual(pct);
}

function intervalOverlapIoU(a: PriceInterval, b: PriceInterval): number {
  const inter = Math.max(0, Math.min(a.hi, b.hi) - Math.max(a.lo, b.lo));
  const union = Math.max(a.hi, b.hi) - Math.min(a.lo, b.lo);
  return union > 0 ? inter / union : 0;
}

function assertStrictIntervalResult(
  res: PriceMethodResult | null,
): asserts res is PriceMethodResult {
  expect(res).not.toBeNull();
  if (!res) return;
  expect(res.rmb.lo).toBeGreaterThan(0);
  expect(res.rmb.hi).toBeGreaterThan(res.rmb.lo);
  expect(res.usdNominal.lo).toBeGreaterThan(0);
  expect(res.usdNominal.hi).toBeGreaterThan(res.usdNominal.lo);
  expect(res.usdNote).toContain('名义汇率');

  // Hard constraint: NO single-value fields on result or interval objects
  for (const key of FORBIDDEN_SINGLE_VALUE_KEYS) {
    expect(key in res).toBe(false);
    expect(key in res.rmb).toBe(false);
    expect(key in res.usdNominal).toBe(false);
  }
  expect(res.steps.length).toBeGreaterThan(0);
  expect(res.sources.length).toBeGreaterThan(0);
}

describe('M5 5.4 Price card & currency conversion @m5', () => {
  it('loads modern-anchors.yaml with exact DATA §9.5 & C_economy_prices.md §4.3 anchor bounds', () => {
    const a = DEFAULT_MODERN_ANCHORS.anchors;
    expect(a.riceRetailRmbPerKg.lo).toBe(5.0);
    expect(a.riceRetailRmbPerKg.hi).toBe(6.5);
    expect(a.riceRetailRmbPerKg.date).toBe('2026-09');
    expect(a.riceBulkDensityKgPerL.lo).toBe(0.75);
    expect(a.riceBulkDensityKgPerL.hi).toBe(0.85);
    expect(a.unskilledDailyWageRmb.lo).toBe(175);
    expect(a.unskilledDailyWageRmb.hi).toBe(231);
    expect(a.gdpPerCapitaRmb.lo).toBe(99665);
    // MUST-FIX #3: silver reference band 8–10 RMB/g citing docs/research/C_economy_prices.md §4.3
    expect(a.silverSpotRmbPerG.lo).toBe(8.0);
    expect(a.silverSpotRmbPerG.hi).toBe(10.0);
    expect(a.silverSpotRmbPerG.source.locator).toContain('C_economy_prices.md §4.3');
    expect(a.rmbPerUsd.lo).toBe(6.68);
    expect(a.rmbPerUsd.date).toBe('2026-10-22');
  });

  it('DATA §9.5 example 1: 唐开元 725 斗米 13 文 — rice 1.7–2.5 元 & wage 11–15 元 (±5%)', () => {
    const preset = getPresetById('tang-kaiyuan-725')!;
    const evalRes = evaluatePrice({ preset, quantity: 1, unit: 'wen', purpose: 'goods' });
    assertStrictIntervalResult(evalRes.methods.rice);
    assertStrictIntervalResult(evalRes.methods.wage);
    expect(evalRes.methods.silver).toBeNull();
    expect(evalRes.methods.gdp_share).toBeNull();

    assertWithinPct(evalRes.methods.rice.rmb.lo, 1.7, 0.05);
    assertWithinPct(evalRes.methods.rice.rmb.hi, 2.5, 0.05);
    assertWithinPct(evalRes.methods.wage.rmb.lo, 11, 0.05);
    assertWithinPct(evalRes.methods.wage.rmb.hi, 15, 0.05);
  });

  it('DATA §9.5 example 2: 北宋熙宁 0.551 克银/升 — rice 260–380 元 (±5%, overlap >= 80%) & wage null', () => {
    const preset = getPresetById('song-xining-1071')!;
    const evalRes = evaluatePrice({ preset, quantity: 1, unit: 'liang_silver', purpose: 'goods' });
    assertStrictIntervalResult(evalRes.methods.rice);

    const iou = intervalOverlapIoU(evalRes.methods.rice.rmb, { lo: 260, hi: 380 });
    expect(iou).toBeGreaterThanOrEqual(0.8);
    assertWithinPct(evalRes.methods.rice.rmb.lo, 260, 0.05);
    assertWithinPct(evalRes.methods.rice.rmb.hi, 380, 0.05);

    expect(evalRes.methods.wage).toBeNull();
    expect(evalRes.methodUnavailableReasons.wage).toContain('数据不足');

    assertStrictIntervalResult(evalRes.methods.silver);
    expect(evalRes.methods.silver.referenceOnly).toBe(true);
    // Silver reference uses 8–10 RMB/g × 37.68 g = 301.44–376.80 RMB
    expect(evalRes.methods.silver.rmb.lo).toBeCloseTo(37.68 * 8.0, 2);
    expect(evalRes.methods.silver.rmb.hi).toBeCloseTo(37.68 * 10.0, 2);

    expect(evalRes.methods.gdp_share).toBeNull();
  });

  it('DATA §9.5 example 3: 明万历 0.638 两/石 — rice 590–930 元 (±5%) & wage low confidence', () => {
    const preset = getPresetById('ming-wanli-1590')!;
    const evalRes = evaluatePrice({ preset, quantity: 1, unit: 'liang_silver', purpose: 'goods' });
    assertStrictIntervalResult(evalRes.methods.rice);
    assertStrictIntervalResult(evalRes.methods.wage);

    assertWithinPct(evalRes.methods.rice.rmb.lo, 590, 0.05);
    assertWithinPct(evalRes.methods.rice.rmb.hi, 930, 0.05);
    expect(evalRes.methods.wage.confidence).toBe('low');
  });

  it('DATA §9.5 example 4: 清 1760 — Beijing 140–180, Peng 230–340, merged 140–340, wage 2000–2700 (±5%)', () => {
    const preset = getPresetById('qing-qianlong-1760')!;
    const evalRes = evaluatePrice({ preset, quantity: 1, unit: 'liang_silver', purpose: 'goods' });
    assertStrictIntervalResult(evalRes.methods.rice);
    assertStrictIntervalResult(evalRes.methods.wage);

    assertWithinPct(evalRes.methods.rice.rmb.lo, 140, 0.05);
    assertWithinPct(evalRes.methods.rice.rmb.hi, 340, 0.05);
    expect(evalRes.methods.rice.subRanges).toHaveLength(2);
    const [beijing, peng] = evalRes.methods.rice.subRanges!;
    assertWithinPct(beijing!.rmb.lo, 140, 0.05);
    assertWithinPct(beijing!.rmb.hi, 180, 0.05);
    assertWithinPct(peng!.rmb.lo, 230, 0.05);
    assertWithinPct(peng!.rmb.hi, 340, 0.05);

    assertWithinPct(evalRes.methods.wage.rmb.lo, 2000, 0.05);
    assertWithinPct(evalRes.methods.wage.rmb.hi, 2700, 0.05);
  });

  it('DATA §9.5 example 5: 清 1900 — merged rice 66–230 元 & wage 930–1370 元 (±5%)', () => {
    const preset = getPresetById('qing-guangxu-1900')!;
    const evalRes = evaluatePrice({ preset, quantity: 1, unit: 'liang_silver', purpose: 'goods' });
    assertStrictIntervalResult(evalRes.methods.rice);
    assertStrictIntervalResult(evalRes.methods.wage);

    assertWithinPct(evalRes.methods.rice.rmb.lo, 66, 0.05);
    assertWithinPct(evalRes.methods.rice.rmb.hi, 230, 0.05);
    assertWithinPct(evalRes.methods.wage.rmb.lo, 930, 0.05);
    assertWithinPct(evalRes.methods.wage.rmb.hi, 1370, 0.05);
  });

  it('enforces default method by purpose (goods->rice, wage_wealth->wage, fiscal_project->gdp_share)', () => {
    expect(defaultMethodForPurpose('goods')).toBe('rice');
    expect(defaultMethodForPurpose('wage_wealth')).toBe('wage');
    expect(defaultMethodForPurpose('fiscal_project')).toBe('gdp_share');
  });

  it('GDP share enforces same-unit 2011 PPP & preset eraRange & exact Maddison snapshots (MUST-FIX #1 & #2)', () => {
    expect([...MADDISON_EXACT_SNAPSHOTS.keys()].sort((a, b) => a - b)).toEqual([1000, 1090, 1150]);
    const preset1090 = getPresetById('song-yuanyou-1090')!;
    const tang725 = getPresetById('tang-kaiyuan-725')!;

    // MUST-FIX #1: Without a verified same-unit 2011 intl. $ (PPP) price chain,
    // MUST return null rather than dividing 2026 nominal USD by 2011 PPP intl. $!
    expect(
      computeGdpShareMethod(preset1090, 1, 'liang_silver', DEFAULT_MODERN_ANCHORS, 1090),
    ).toBeNull();
    const eval1090 = evaluatePrice({
      preset: preset1090,
      year: 1090,
      quantity: 1,
      unit: 'liang_silver',
      purpose: 'fiscal_project',
    });
    expect(eval1090.methods.gdp_share).toBeNull();
    expect(eval1090.methodUnavailableReasons.gdp_share).toContain('2011 国际元（PPP）');
    expect(eval1090.methodUnavailableReasons.gdp_share).toContain('严禁混用 2026 名义美元');

    // When an explicit same-unit 2011 intl. $ (PPP) interval IS provided on exact snapshot 1090 -> succeeds
    const validSameUnitPpp = { lo: 50, hi: 80 };
    const gdp1090 = computeGdpShareMethod(
      preset1090,
      1,
      'liang_silver',
      DEFAULT_MODERN_ANCHORS,
      1090,
      validSameUnitPpp,
    );
    assertStrictIntervalResult(gdp1090);
    expect(gdp1090.rmb.lo).toBeCloseTo((50 / 1221.711) * 99665, 2);
    expect(gdp1090.rmb.hi).toBeCloseTo((80 / 1221.711) * 99665, 2);
    expect(
      gdp1090.steps.some((s) => s.yearLabel === '1090' && s.source.id === 'maddison-2023'),
    ).toBe(true);

    // MUST-FIX #2: Tang 725 preset passed exactYear=1090 MUST return null (year outside preset.eraRange)
    expect(
      computeGdpShareMethod(tang725, 1, 'wen', DEFAULT_MODERN_ANCHORS, 1090, validSameUnitPpp),
    ).toBeNull();

    // Non-snapshot adjacent years inside Song eraRange -> strictly null (no interpolation)
    expect(
      computeGdpShareMethod(
        preset1090,
        1,
        'liang_silver',
        DEFAULT_MODERN_ANCHORS,
        1089,
        validSameUnitPpp,
      ),
    ).toBeNull();
    expect(
      computeGdpShareMethod(
        preset1090,
        1,
        'liang_silver',
        DEFAULT_MODERN_ANCHORS,
        1091,
        validSameUnitPpp,
      ),
    ).toBeNull();
    expect(
      computeGdpShareMethod(
        preset1090,
        1,
        'liang_silver',
        DEFAULT_MODERN_ANCHORS,
        1120,
        validSameUnitPpp,
      ),
    ).toBeNull();
  });

  it('converts documented currency/commodity units with explicit source, year, and 待核对 flags (MUST-FIX #4)', () => {
    const song = getPresetById('song-xining-1071')!;
    const tang = getPresetById('tang-kaiyuan-725')!;

    // 贯 (足陌) -> 文
    const g2w = convertCurrency(song, 1, 'guan', 'wen');
    expect(g2w?.targetRange).toEqual({ lo: 1000, hi: 1000 });
    expect(g2w?.steps[0]?.source.locator).toBeTruthy();

    // 贯 (省陌) -> 文 (770)
    const sm2w = convertCurrency(song, 1, 'guan_shengmo', 'wen');
    expect(sm2w?.targetRange).toEqual({ lo: 770, hi: 770 });
    expect(sm2w?.steps[0]?.yearLabel).toBe('960–1127');

    // 北宋 两银 -> 文 (retained from C_economy_prices.md §4.6 with explicit ⚠️待核对)
    const l2w = convertCurrency(song, 1, 'liang_silver', 'wen');
    expect(l2w?.targetRange).toEqual({ lo: 1000, hi: 2000 });
    expect(l2w?.steps[0]?.label).toContain('待核对');
    expect(l2w?.steps[0]?.source.locator).toContain('待核对');

    // 绢匹 -> 石米 (唐开元)
    const juan2shi = convertCurrency(tang, 1, 'juan_pi', 'shi_rice');
    expect(juan2shi).not.toBeNull();
    expect(juan2shi!.steps).toHaveLength(2);
    for (const step of juan2shi!.steps) {
      expect(step.yearLabel).toBeTruthy();
      expect(step.source.locator).toBeTruthy();
    }

    // 两银 -> 石米 (北宋熙宁)
    const l2shi = convertCurrency(song, 1, 'liang_silver', 'shi_rice');
    expect(l2shi).not.toBeNull();
    expect(l2shi!.targetRange.lo).toBeGreaterThan(1);
    expect(l2shi!.steps[0]?.source.locator).toBeTruthy();
  });

  it('negative tests: all 8 removed unverified exchange pairs return null (MUST-FIX #4)', () => {
    const song = getPresetById('song-xining-1071')!;
    const song1090 = getPresetById('song-yuanyou-1090')!;
    const nanSong = getPresetById('song-nan-huizi-1160')!;
    const ming = getPresetById('ming-wanli-1590')!;
    const qing1760 = getPresetById('qing-qianlong-1760')!;
    const qing1900 = getPresetById('qing-guangxu-1900')!;

    // 1. 铁钱 2–3 文/铜钱 removed
    expect(convertCurrency(song, 10, 'tieqian', 'wen')).toBeNull();
    expect(convertCurrency(song1090, 10, 'tieqian', 'wen')).toBeNull();
    // 2. 交子 350–770 文 removed
    expect(convertCurrency(song, 1, 'jiaozi', 'wen')).toBeNull();
    expect(convertCurrency(song1090, 1, 'jiaozi', 'wen')).toBeNull();
    // 3. 北宋绢 1,000–1,300 文/匹 removed
    expect(convertCurrency(song, 1, 'juan_pi', 'wen')).toBeNull();
    // 4. 会子 500–770 文 removed
    expect(convertCurrency(nanSong, 1, 'huizi', 'wen')).toBeNull();
    // 5. 南宋银 2,000–3,000 文/两 removed
    expect(convertCurrency(nanSong, 1, 'liang_silver', 'wen')).toBeNull();
    // 6. 明 700–1,000 文/两 removed
    expect(convertCurrency(ming, 1, 'liang_silver', 'wen')).toBeNull();
    // 7. 清 1760 800–950 文/两 removed
    expect(convertCurrency(qing1760, 1, 'liang_silver', 'wen')).toBeNull();
    // 8. 清 1900 1,200–1,500 文/两 removed
    expect(convertCurrency(qing1900, 1, 'liang_silver', 'wen')).toBeNull();
  });

  it('negative tests: missing wage returns null, out-of-era returns null/无可靠数据, invalid inputs rejected', () => {
    expect(selectPresetForYear(500)).toBeNull();
    const outOfEra = evaluatePrice({ year: 500, quantity: 1, unit: 'wen' });
    expect(outOfEra.hasAnyReliableData).toBe(false);
    expect(outOfEra.missingReason).toBe('无可靠数据');
    expect(outOfEra.methods).toEqual({ rice: null, wage: null, silver: null, gdp_share: null });

    const tang = getPresetById('tang-kaiyuan-725')!;
    const qing = getPresetById('qing-qianlong-1760')!;
    expect(convertCurrency(tang, 1, 'jiaozi', 'wen')).toBeNull();
    expect(convertCurrency(qing, 1, 'huizi', 'wen')).toBeNull();
    expect(computeRiceMethod(tang, 1, 'jiaozi')).toBeNull();

    expect(computeRiceMethod(tang, 0, 'wen')).toBeNull();
    expect(computeRiceMethod(tang, -5, 'wen')).toBeNull();
    expect(computeRiceMethod(tang, Number.NaN, 'wen')).toBeNull();
    expect(computeWageMethod(tang, 0, 'wen')).toBeNull();
    expect(computeSilverMethod(qing, -1, 'liang_silver')).toBeNull();

    expect(makeStrictInterval(10, 10)).toBeNull();
    expect(makeStrictInterval(20, 10)).toBeNull();
    expect(makeStrictInterval(0, 10)).toBeNull();
    expect(makeStrictInterval(-1, 5)).toBeNull();
    expect(formatIntervalRmb({ lo: 1.71, hi: 2.52 })).toContain('–');
  });

  it('every preset produces strict lo < hi on all non-null methods', () => {
    for (const preset of HISTORICAL_PRICE_PRESETS) {
      const res = evaluatePrice({ preset, quantity: 1, unit: preset.defaultUnit });
      expect(res.hasAnyReliableData).toBe(true);
      for (const methodResult of Object.values(res.methods)) {
        if (methodResult !== null) {
          assertStrictIntervalResult(methodResult);
        }
      }
    }
  });

  it('license guard: econ-nc observations and GPIH presets keep redistributable: false', () => {
    // 1. Always enforce preset-level GPIH non-redistributable guard (works on clean CI runners).
    let gpihPresetQuotes = 0;
    for (const preset of HISTORICAL_PRICE_PRESETS) {
      for (const rq of preset.riceQuotes) {
        if (rq.source.id.startsWith('gpih-')) {
          gpihPresetQuotes += 1;
          expect(rq.redistributable).toBe(false);
        }
      }
    }
    expect(gpihPresetQuotes).toBeGreaterThan(0);

    // 2. Always verify GPIH derivation enforces redistributable: false via isolated synthetic fixture.
    const tmpDir = mkdtempSync(join(tmpdir(), 'chm-price-gpih-'));
    try {
      const syntheticCsv = join(tmpDir, 'peng_synthetic.csv');
      writeFileSync(
        syntheticCsv,
        ['decade,raw_unit,g_silver_per_liter', '1061-1070,1.0,0.42', '1101-1110,1.1,0.58'].join(
          '\n',
        ),
        'utf8',
      );
      const derived = deriveGpihRiceSong(syntheticCsv);
      expect(derived.observations.length).toBe(2);
      for (const obs of derived.observations) {
        expect(obs.dataset).toBe('gpih-peng-rice-song');
        expect(obs.redistributable).toBe(false);
      }
    } finally {
      rmSync(tmpDir, { recursive: true, force: true });
    }

    // 3. When public/data/econ-nc/econ-observations.json is present, verify every row is non-redistributable.
    const ncPath = resolve(REPO_ROOT, 'public/data/econ-nc/econ-observations.json');
    if (existsSync(ncPath)) {
      const nc = JSON.parse(readFileSync(ncPath, 'utf8')) as {
        observations: Array<{ redistributable: boolean; dataset: string }>;
      };
      expect(Array.isArray(nc.observations)).toBe(true);
      if (existsSync(getDefaultPengPath())) {
        expect(nc.observations.length).toBeGreaterThan(0);
      }
      for (const obs of nc.observations) {
        expect(obs.redistributable).toBe(false);
      }
    }
  });
});
