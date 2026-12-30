/**
 * M5 5.4 — Core historical price valuation engine (DATA §9.5, DESIGN §12).
 *
 * Four methods:
 * 1. rice: 货币 -> 米容积 -> 升 -> × 0.75–0.85 kg/L -> × 今米价 (5.0–6.5 元/kg)
 * 2. wage: 货币 ÷ 同期非熟练工日薪 -> × 今日工资 (175–231 元/日)
 * 3. silver: 克银 × 今银价 (referenceOnly: true, 仅作参考)
 * 4. gdp_share: 基于 Maddison 2023 精确断面 (1000/1090/1150, 严禁插值) × 今人均 GDP (99,665 元)
 *
 * Hard constraints:
 * - Every returned interval strictly satisfies lo < hi.
 * - ZERO single-value fields on any returned result object.
 * - Any missing step -> that method returns null.
 * - RMB -> USD is nominal exchange rate conversion only.
 */
import type { Confidence, SourceRef } from '../../../schema/types';
import {
  DEFAULT_MODERN_ANCHORS,
  formatModernAnchorsNote,
  MADDISON_EXACT_SNAPSHOTS,
} from './anchors';
import { convertCurrency } from './currency';
import { HISTORICAL_PRICE_PRESETS, selectPresetForYear } from './presets';
import type {
  ConversionStep,
  CurrencyUnit,
  HistoricalPricePreset,
  HistoricalRiceQuote,
  ModernAnchors,
  PriceEvaluation,
  PriceInterval,
  PriceMethodId,
  PriceMethodResult,
  PricePurpose,
  SubRangeResult,
} from './types';

/** Create a strict interval with 0 < lo < hi, or return null. */
export function makeStrictInterval(lo: number, hi: number): PriceInterval | null {
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return null;
  if (lo <= 0 || hi <= 0) return null;
  if (!(lo < hi)) return null;
  return { lo, hi };
}

/** Default valuation method by expenditure purpose (DATA §9.5 rule 5). */
export function defaultMethodForPurpose(purpose: PricePurpose): PriceMethodId {
  switch (purpose) {
    case 'goods':
      return 'rice';
    case 'wage_wealth':
      return 'wage';
    case 'fiscal_project':
      return 'gdp_share';
  }
}

export function rmbToNominalUsd(
  rmb: PriceInterval,
  anchors: ModernAnchors = DEFAULT_MODERN_ANCHORS,
): PriceInterval | null {
  const fx = anchors.anchors.rmbPerUsd;
  if (!fx || fx.lo <= 0 || fx.hi <= 0 || fx.lo > fx.hi) return null;
  return makeStrictInterval(rmb.lo / fx.hi, rmb.hi / fx.lo);
}

function buildUsdNote(anchors: ModernAnchors): string {
  const fx = anchors.anchors.rmbPerUsd;
  return '名义汇率换算（约 ' + fx.lo + ' 元/USD，' + fx.date + '），非购买力平价（PPP）';
}

function dedupeSources(sources: SourceRef[]): SourceRef[] {
  const seen = new Set<string>();
  const out: SourceRef[] = [];
  for (const s of sources) {
    const key = s.id + '|' + (s.locator ?? '');
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(s);
  }
  return out;
}

function minConfidence(list: Confidence[]): Confidence {
  if (list.includes('low')) return 'low';
  if (list.includes('medium')) return 'medium';
  return 'high';
}

function computeSingleRiceQuote(
  preset: HistoricalPricePreset,
  quantity: number,
  inputUnit: CurrencyUnit,
  quote: HistoricalRiceQuote,
  anchors: ModernAnchors,
): {
  rmb: PriceInterval;
  usdNominal: PriceInterval;
  steps: ConversionStep[];
  sources: SourceRef[];
} | null {
  const density = anchors.anchors.riceBulkDensityKgPerL;
  const riceRmb = anchors.anchors.riceRetailRmbPerKg;
  const steps: ConversionStep[] = [];
  const sources: SourceRef[] = [quote.source, riceRmb.source, anchors.anchors.rmbPerUsd.source];

  let kgLo: number;
  let kgHi: number;

  if (quote.basis === 'wen_per_dou') {
    const douL = preset.unitSpec.douL;
    if (!douL) return null;
    const conv = convertCurrency(preset, quantity, inputUnit, 'wen');
    if (!conv) return null;
    steps.push(...conv.steps);
    // wen -> dou -> L -> kg
    const douLo = conv.targetRange.lo / quote.rateHi;
    const douHi = conv.targetRange.hi / quote.rateLo;
    const litLo = douLo * douL.lo;
    const litHi = douHi * douL.hi;
    kgLo = litLo * density.lo;
    kgHi = litHi * density.hi;
    steps.push(
      {
        fromUnit: '文',
        toUnit: '斗米',
        label: '斗米 ' + quote.rateLo + ' 文',
        ratioLo: 1 / quote.rateHi,
        ratioHi: 1 / quote.rateLo,
        yearLabel: quote.yearLabel,
        source: quote.source,
      },
      {
        fromUnit: '斗米',
        toUnit: '升（L）',
        label: '1 斗 = ' + douL.lo + ' L',
        ratioLo: douL.lo,
        ratioHi: douL.hi,
        yearLabel: quote.yearLabel,
        source: preset.unitSpec.source,
      },
      {
        fromUnit: '升（L）',
        toUnit: '公斤米（kg）',
        label: '精米容重 ' + density.lo + '–' + density.hi + ' kg/L',
        ratioLo: density.lo,
        ratioHi: density.hi,
        yearLabel: density.date,
        source: density.source,
      },
    );
    sources.push(preset.unitSpec.source, density.source);
  } else if (quote.basis === 'silver_g_per_liter') {
    const liangG = preset.unitSpec.liangG;
    if (!liangG) return null;
    const conv = convertCurrency(preset, quantity, inputUnit, 'liang_silver');
    if (!conv) return null;
    steps.push(...conv.steps);
    const gLo = conv.targetRange.lo * liangG.lo;
    const gHi = conv.targetRange.hi * liangG.hi;
    const litLo = gLo / quote.rateHi;
    const litHi = gHi / quote.rateLo;
    kgLo = litLo * density.lo;
    kgHi = litHi * density.hi;
    steps.push(
      {
        fromUnit: '两银',
        toUnit: '克银（g）',
        label: '1 两 = ' + liangG.lo + (liangG.hi > liangG.lo ? '–' + liangG.hi : '') + ' g',
        ratioLo: liangG.lo,
        ratioHi: liangG.hi,
        yearLabel: quote.yearLabel,
        source: preset.unitSpec.source,
      },
      {
        fromUnit: '克银（g）',
        toUnit: '升米（L）',
        label: '米价 ' + quote.rateLo + ' 克银/升',
        ratioLo: 1 / quote.rateHi,
        ratioHi: 1 / quote.rateLo,
        yearLabel: quote.yearLabel,
        source: quote.source,
      },
      {
        fromUnit: '升米（L）',
        toUnit: '公斤米（kg）',
        label: '精米容重 ' + density.lo + '–' + density.hi + ' kg/L',
        ratioLo: density.lo,
        ratioHi: density.hi,
        yearLabel: density.date,
        source: density.source,
      },
    );
    sources.push(preset.unitSpec.source, density.source);
  } else if (quote.basis === 'silver_g_per_kg') {
    const liangG = preset.unitSpec.liangG;
    if (!liangG) return null;
    const conv = convertCurrency(preset, quantity, inputUnit, 'liang_silver');
    if (!conv) return null;
    steps.push(...conv.steps);
    const gLo = conv.targetRange.lo * liangG.lo;
    const gHi = conv.targetRange.hi * liangG.hi;
    kgLo = gLo / quote.rateHi;
    kgHi = gHi / quote.rateLo;
    steps.push(
      {
        fromUnit: '两银',
        toUnit: '克银（g）',
        label: '1 两 = ' + liangG.lo + (liangG.hi > liangG.lo ? '–' + liangG.hi : '') + ' g',
        ratioLo: liangG.lo,
        ratioHi: liangG.hi,
        yearLabel: quote.yearLabel,
        source: preset.unitSpec.source,
      },
      {
        fromUnit: '克银（g）',
        toUnit: '公斤米（kg）',
        label: '米价 ' + quote.rateLo + ' 克银/公斤',
        ratioLo: 1 / quote.rateHi,
        ratioHi: 1 / quote.rateLo,
        yearLabel: quote.yearLabel,
        source: quote.source,
      },
    );
    sources.push(preset.unitSpec.source);
  } else {
    // silver_liang_per_shi
    const shiL = preset.unitSpec.shiL;
    if (!shiL) return null;
    const conv = convertCurrency(preset, quantity, inputUnit, 'liang_silver');
    if (!conv) return null;
    steps.push(...conv.steps);
    const shiLo = conv.targetRange.lo / quote.rateHi;
    const shiHi = conv.targetRange.hi / quote.rateLo;
    const litLo = shiLo * shiL.lo;
    const litHi = shiHi * shiL.hi;
    kgLo = litLo * density.lo;
    kgHi = litHi * density.hi;
    steps.push(
      {
        fromUnit: '两银',
        toUnit: '石米',
        label: '米价 ' + quote.rateLo + ' 两/石',
        ratioLo: 1 / quote.rateHi,
        ratioHi: 1 / quote.rateLo,
        yearLabel: quote.yearLabel,
        source: quote.source,
      },
      {
        fromUnit: '石米',
        toUnit: '升（L）',
        label: '1 石 = ' + shiL.lo + (shiL.hi > shiL.lo ? '–' + shiL.hi : '') + ' L',
        ratioLo: shiL.lo,
        ratioHi: shiL.hi,
        yearLabel: quote.yearLabel,
        source: preset.unitSpec.source,
      },
      {
        fromUnit: '升（L）',
        toUnit: '公斤米（kg）',
        label: '精米容重 ' + density.lo + '–' + density.hi + ' kg/L',
        ratioLo: density.lo,
        ratioHi: density.hi,
        yearLabel: density.date,
        source: density.source,
      },
    );
    sources.push(preset.unitSpec.source, density.source);
  }

  steps.push({
    fromUnit: '公斤米（kg）',
    toUnit: '今人民币（元）',
    label: '今米价 ' + riceRmb.lo + '–' + riceRmb.hi + ' 元/kg',
    ratioLo: riceRmb.lo,
    ratioHi: riceRmb.hi,
    yearLabel: riceRmb.date,
    source: riceRmb.source,
  });

  const rmb = makeStrictInterval(kgLo * riceRmb.lo, kgHi * riceRmb.hi);
  if (!rmb) return null;
  const usdNominal = rmbToNominalUsd(rmb, anchors);
  if (!usdNominal) return null;
  return { rmb, usdNominal, steps, sources };
}

/** Method 1: 米价法 (DATA §9.5). */
export function computeRiceMethod(
  preset: HistoricalPricePreset,
  quantity: number,
  inputUnit: CurrencyUnit,
  anchors: ModernAnchors = DEFAULT_MODERN_ANCHORS,
): PriceMethodResult | null {
  if (!Number.isFinite(quantity) || quantity <= 0) return null;

  // Direct commodity shortcut when input is already 石米 and era shiL is known
  if (inputUnit === 'shi_rice' && preset.unitSpec.shiL) {
    const shiL = preset.unitSpec.shiL;
    const density = anchors.anchors.riceBulkDensityKgPerL;
    const riceRmb = anchors.anchors.riceRetailRmbPerKg;
    const rmb = makeStrictInterval(
      quantity * shiL.lo * density.lo * riceRmb.lo,
      quantity * shiL.hi * density.hi * riceRmb.hi,
    );
    if (!rmb) return null;
    const usdNominal = rmbToNominalUsd(rmb, anchors);
    if (!usdNominal) return null;
    return {
      method: 'rice',
      label: '米价法',
      rmb,
      usdNominal,
      usdNote: buildUsdNote(anchors),
      confidence: 'medium',
      referenceOnly: false,
      explanation: '按同期石米容积直接换算为精米重量，再乘以当代零售米价区间。',
      steps: [
        {
          fromUnit: '石米',
          toUnit: '升（L）',
          label: '1 石 = ' + shiL.lo + (shiL.hi > shiL.lo ? '–' + shiL.hi : '') + ' L',
          ratioLo: shiL.lo,
          ratioHi: shiL.hi,
          yearLabel: preset.yearLabel,
          source: preset.unitSpec.source,
        },
        {
          fromUnit: '升（L）',
          toUnit: '公斤米（kg）',
          label: '精米容重 ' + density.lo + '–' + density.hi + ' kg/L',
          ratioLo: density.lo,
          ratioHi: density.hi,
          yearLabel: density.date,
          source: density.source,
        },
        {
          fromUnit: '公斤米（kg）',
          toUnit: '今人民币（元）',
          label: '今米价 ' + riceRmb.lo + '–' + riceRmb.hi + ' 元/kg',
          ratioLo: riceRmb.lo,
          ratioHi: riceRmb.hi,
          yearLabel: riceRmb.date,
          source: riceRmb.source,
        },
      ],
      sources: dedupeSources([
        preset.unitSpec.source,
        density.source,
        riceRmb.source,
        anchors.anchors.rmbPerUsd.source,
      ]),
    };
  }

  if (preset.riceQuotes.length === 0) return null;

  const subRanges: SubRangeResult[] = [];
  const allSteps: ConversionStep[] = [];
  const allSources: SourceRef[] = [];
  const confidences: Confidence[] = [];

  for (const quote of preset.riceQuotes) {
    const res = computeSingleRiceQuote(preset, quantity, inputUnit, quote, anchors);
    if (!res) continue;
    subRanges.push({
      label: quote.label,
      rmb: res.rmb,
      usdNominal: res.usdNominal,
      source: quote.source,
    });
    if (allSteps.length === 0) allSteps.push(...res.steps);
    allSources.push(...res.sources);
    confidences.push(quote.confidence);
  }

  if (subRanges.length === 0) return null;

  const mergedLo = Math.min(...subRanges.map((s) => s.rmb.lo));
  const mergedHi = Math.max(...subRanges.map((s) => s.rmb.hi));
  const rmb = makeStrictInterval(mergedLo, mergedHi);
  if (!rmb) return null;
  const usdNominal = rmbToNominalUsd(rmb, anchors);
  if (!usdNominal) return null;

  return {
    method: 'rice',
    label: '米价法',
    rmb,
    usdNominal,
    usdNote: buildUsdNote(anchors),
    confidence: minConfidence(confidences),
    referenceOnly: false,
    explanation:
      subRanges.length > 1
        ? '并列不同古代米价来源（见下方分来源区间），取最小下限至最大上限构成合并区间。'
        : '货币 → 同期米量（容量）→ 换升 × 容重 0.75–0.85 kg/L × 今米价 5.0–6.5 元/kg。',
    steps: allSteps,
    sources: dedupeSources(allSources),
    subRanges: subRanges.length > 1 ? subRanges : undefined,
  };
}

/** Method 2: 工资法 (DATA §9.5). Returns null whenever wage input is absent. */
export function computeWageMethod(
  preset: HistoricalPricePreset,
  quantity: number,
  inputUnit: CurrencyUnit,
  anchors: ModernAnchors = DEFAULT_MODERN_ANCHORS,
): PriceMethodResult | null {
  if (!Number.isFinite(quantity) || quantity <= 0) return null;
  const wage = preset.wageQuote;
  if (!wage) return null;

  const modernWage = anchors.anchors.unskilledDailyWageRmb;
  const steps: ConversionStep[] = [];
  const sources: SourceRef[] = [wage.source, modernWage.source, anchors.anchors.rmbPerUsd.source];

  let daysLo: number;
  let daysHi: number;

  if (wage.basis === 'wen_per_day') {
    const conv = convertCurrency(preset, quantity, inputUnit, 'wen');
    if (!conv) return null;
    steps.push(...conv.steps);
    daysLo = conv.targetRange.lo / wage.rateHi;
    daysHi = conv.targetRange.hi / wage.rateLo;
    steps.push({
      fromUnit: '文',
      toUnit: '劳动日',
      label:
        '非熟练工日薪 ' +
        wage.rateLo +
        (wage.rateHi > wage.rateLo ? '–' + wage.rateHi : '') +
        ' 文/日',
      ratioLo: 1 / wage.rateHi,
      ratioHi: 1 / wage.rateLo,
      yearLabel: wage.yearLabel,
      source: wage.source,
    });
  } else if (wage.basis === 'silver_g_per_day') {
    const liangG = preset.unitSpec.liangG;
    if (!liangG) return null;
    const conv = convertCurrency(preset, quantity, inputUnit, 'liang_silver');
    if (!conv) return null;
    steps.push(...conv.steps);
    const gLo = conv.targetRange.lo * liangG.lo;
    const gHi = conv.targetRange.hi * liangG.hi;
    daysLo = gLo / wage.rateHi;
    daysHi = gHi / wage.rateLo;
    steps.push(
      {
        fromUnit: '两银',
        toUnit: '克银（g）',
        label: '1 两 = ' + liangG.lo + (liangG.hi > liangG.lo ? '–' + liangG.hi : '') + ' g',
        ratioLo: liangG.lo,
        ratioHi: liangG.hi,
        yearLabel: wage.yearLabel,
        source: preset.unitSpec.source,
      },
      {
        fromUnit: '克银（g）',
        toUnit: '劳动日',
        label:
          '非熟练工日薪 ' +
          wage.rateLo +
          (wage.rateHi > wage.rateLo ? '–' + wage.rateHi : '') +
          ' 克银/日',
        ratioLo: 1 / wage.rateHi,
        ratioHi: 1 / wage.rateLo,
        yearLabel: wage.yearLabel,
        source: wage.source,
      },
    );
    sources.push(preset.unitSpec.source);
  } else {
    // silver_liang_per_day
    const conv = convertCurrency(preset, quantity, inputUnit, 'liang_silver');
    if (!conv) return null;
    steps.push(...conv.steps);
    daysLo = conv.targetRange.lo / wage.rateHi;
    daysHi = conv.targetRange.hi / wage.rateLo;
    steps.push({
      fromUnit: '两银',
      toUnit: '劳动日',
      label:
        '雇工日银 ' + wage.rateLo + (wage.rateHi > wage.rateLo ? '–' + wage.rateHi : '') + ' 两/日',
      ratioLo: 1 / wage.rateHi,
      ratioHi: 1 / wage.rateLo,
      yearLabel: wage.yearLabel,
      source: wage.source,
    });
  }

  steps.push({
    fromUnit: '劳动日',
    toUnit: '今人民币（元）',
    label: '今非熟练工日薪 ' + modernWage.lo + '–' + modernWage.hi + ' 元/日',
    ratioLo: modernWage.lo,
    ratioHi: modernWage.hi,
    yearLabel: modernWage.date,
    source: modernWage.source,
  });

  const rmb = makeStrictInterval(daysLo * modernWage.lo, daysHi * modernWage.hi);
  if (!rmb) return null;
  const usdNominal = rmbToNominalUsd(rmb, anchors);
  if (!usdNominal) return null;

  return {
    method: 'wage',
    label: '工资法',
    rmb,
    usdNominal,
    usdNote: buildUsdNote(anchors),
    confidence: wage.confidence,
    referenceOnly: false,
    explanation: wage.explanation,
    steps,
    sources: dedupeSources(sources),
  };
}

/** Method 3: 白银法（仅作参考）(DATA §9.5). */
export function computeSilverMethod(
  preset: HistoricalPricePreset,
  quantity: number,
  inputUnit: CurrencyUnit,
  anchors: ModernAnchors = DEFAULT_MODERN_ANCHORS,
): PriceMethodResult | null {
  if (!Number.isFinite(quantity) || quantity <= 0) return null;
  const liangG = preset.unitSpec.liangG;
  if (!liangG) return null;

  const conv = convertCurrency(preset, quantity, inputUnit, 'liang_silver');
  if (!conv) return null;

  const spot = anchors.anchors.silverSpotRmbPerG;
  const gLo = conv.targetRange.lo * liangG.lo;
  const gHi = conv.targetRange.hi * liangG.hi;
  const rmb = makeStrictInterval(gLo * spot.lo, gHi * spot.hi);
  if (!rmb) return null;
  const usdNominal = rmbToNominalUsd(rmb, anchors);
  if (!usdNominal) return null;

  const steps: ConversionStep[] = [
    ...conv.steps,
    {
      fromUnit: '两银',
      toUnit: '克银（g）',
      label: '1 两 = ' + liangG.lo + (liangG.hi > liangG.lo ? '–' + liangG.hi : '') + ' g',
      ratioLo: liangG.lo,
      ratioHi: liangG.hi,
      yearLabel: preset.yearLabel,
      source: preset.unitSpec.source,
    },
    {
      fromUnit: '克银（g）',
      toUnit: '今人民币（元，仅参考）',
      label: '今白银参照价 ' + spot.lo + '–' + spot.hi + ' 元/g（随行情）',
      ratioLo: spot.lo,
      ratioHi: spot.hi,
      yearLabel: spot.date,
      source: spot.source,
    },
  ];

  return {
    method: 'silver',
    label: '白银法（仅作参考）',
    rmb,
    usdNominal,
    usdNote: buildUsdNote(anchors),
    confidence: 'low',
    referenceOnly: true,
    explanation: '仅按金属含银克重 × 当代白银参照价估算，随贵金属行情波动，不反映历史购买力。',
    steps,
    sources: dedupeSources([preset.unitSpec.source, spot.source, anchors.anchors.rmbPerUsd.source]),
  };
}

/**
 * Method 4: GDP 份额法（可选，基于 maddison-china-song.yaml 精确断面，严禁插值）(DATA §9.5).
 *
 * Strict unit & era guards:
 * 1. exactYear MUST fall within preset.eraRange (never cross-apply across eras).
 * 2. exactYear MUST be an EXACT Maddison 2023 snapshot year (1000 / 1090 / 1150; no interpolation).
 * 3. Requires a verified same-unit historical price interval in 2011 intl. $ (PPP).
 *    NEVER divide 2026 nominal USD by 2011 intl. $ (PPP); when no traceable 2011-PPP
 *    price chain exists in the dataset, strictly return null per DATA §9.5 missing-step rule.
 */
export function computeGdpShareMethod(
  preset: HistoricalPricePreset,
  quantity: number,
  _inputUnit: CurrencyUnit,
  anchors: ModernAnchors = DEFAULT_MODERN_ANCHORS,
  exactYear: number = preset.representativeYear,
  ancientPriceIn2011IntlPpp?: PriceInterval | null,
): PriceMethodResult | null {
  if (!Number.isFinite(quantity) || quantity <= 0) return null;
  // Guard 1: exactYear must belong to the active preset's documented eraRange
  if (exactYear < preset.eraRange[0] || exactYear > preset.eraRange[1]) return null;
  // Guard 2: exact Maddison 2023 snapshot only (no interpolation)
  const snapshot = MADDISON_EXACT_SNAPSHOTS.get(exactYear);
  if (!snapshot) return null;
  // Guard 3: require same-unit 2011 intl. $ (PPP) price interval — never mix 2026 nominal USD
  if (!ancientPriceIn2011IntlPpp) return null;
  const validatedPpp = makeStrictInterval(
    ancientPriceIn2011IntlPpp.lo * quantity,
    ancientPriceIn2011IntlPpp.hi * quantity,
  );
  if (!validatedPpp) return null;

  const gdpNow = anchors.anchors.gdpPerCapitaRmb;
  const shareLo = validatedPpp.lo / snapshot.gdppc2011Intl;
  const shareHi = validatedPpp.hi / snapshot.gdppc2011Intl;
  const rmb = makeStrictInterval(shareLo * gdpNow.lo, shareHi * gdpNow.hi);
  if (!rmb) return null;
  const usdNominal = rmbToNominalUsd(rmb, anchors);
  if (!usdNominal) return null;

  const steps: ConversionStep[] = [
    {
      fromUnit: '2011 国际元（PPP）',
      toUnit: '占当时人均 GDP 份额',
      label:
        '÷ Maddison 2023 ' +
        snapshot.year +
        ' 年精确断面 ' +
        snapshot.gdppc2011Intl.toFixed(1) +
        '（2011 国际元/人 PPP，不插值）',
      ratioLo: 1 / snapshot.gdppc2011Intl,
      ratioHi: 1 / snapshot.gdppc2011Intl,
      yearLabel: String(snapshot.year),
      source: snapshot.source,
    },
    {
      fromUnit: '占当时人均 GDP 份额',
      toUnit: '今人民币（元）',
      label: '× 2025 年中国人均 GDP ' + gdpNow.lo.toLocaleString('en-US') + ' 元',
      ratioLo: gdpNow.lo,
      ratioHi: gdpNow.hi,
      yearLabel: gdpNow.date,
      source: gdpNow.source,
    },
  ];

  return {
    method: 'gdp_share',
    label: 'GDP 份额法',
    rmb,
    usdNominal,
    usdNote: buildUsdNote(anchors),
    confidence: 'low',
    referenceOnly: false,
    explanation:
      '基于 Maddison 2023（Broadberry–Guan–Li）' +
      snapshot.year +
      ' 年精确断面（2011 国际元 PPP，严禁插值）与同口径历史价格（2011 国际元 PPP）计算人均 GDP 份额，再乘以 2025 年人均 GDP。',
    steps,
    sources: dedupeSources([snapshot.source, gdpNow.source, anchors.anchors.rmbPerUsd.source]),
  };
}

export interface EvaluatePriceOptions {
  readonly preset?: HistoricalPricePreset | null;
  readonly year?: number;
  readonly quantity?: number;
  readonly unit?: CurrencyUnit;
  readonly purpose?: PricePurpose;
  readonly anchors?: ModernAnchors;
  /** Optional same-unit historical price in 2011 intl. $ (PPP) for GDP share method. */
  readonly ancientPriceIn2011IntlPpp?: PriceInterval | null;
}

/**
 * Evaluate all four methods for a historical preset (or year) and return a complete PriceEvaluation.
 * Never interpolates outside documented presets; returns all-null with missingReason = '无可靠数据'
 * when no reliable data exists.
 */
export function evaluatePrice(options: EvaluatePriceOptions): PriceEvaluation {
  const anchors = options.anchors ?? DEFAULT_MODERN_ANCHORS;
  const purpose: PricePurpose = options.purpose ?? 'goods';
  const defaultMethod = defaultMethodForPurpose(purpose);
  const preset =
    options.preset !== undefined
      ? options.preset
      : options.year !== undefined
        ? selectPresetForYear(options.year)
        : HISTORICAL_PRICE_PRESETS[0]!;

  const year = options.year ?? preset?.representativeYear ?? 0;
  const quantity = options.quantity ?? 1;
  const inputUnit: CurrencyUnit = options.unit ?? preset?.defaultUnit ?? 'wen';

  if (!preset || !Number.isFinite(quantity) || quantity <= 0) {
    return {
      presetId: preset?.id ?? null,
      title: preset?.title ?? (year ? year + ' 年 · 暂无物价断面' : '无可靠数据'),
      year,
      yearLabel: preset?.yearLabel ?? (year ? String(year) + ' 年' : '—'),
      region: preset?.region ?? '—',
      quote: '',
      quoteSource: null,
      inputQuantity: quantity,
      inputUnit,
      purpose,
      defaultMethod,
      methods: { rice: null, wage: null, silver: null, gdp_share: null },
      methodUnavailableReasons: {
        rice: '无可靠数据',
        wage: '无可靠数据',
        silver: '无可靠数据',
        gdp_share: '无可靠数据',
      },
      hasAnyReliableData: false,
      missingReason: '无可靠数据',
      unitChainSummary: '无可靠数据（不外推、不插值）',
      modernAnchorsNote: formatModernAnchorsNote(anchors),
    };
  }

  const exactGdpYear = options.year ?? preset.representativeYear;
  const rice = computeRiceMethod(preset, quantity, inputUnit, anchors);
  const wage = computeWageMethod(preset, quantity, inputUnit, anchors);
  const silver = computeSilverMethod(preset, quantity, inputUnit, anchors);
  const gdpShare = computeGdpShareMethod(
    preset,
    quantity,
    inputUnit,
    anchors,
    exactGdpYear,
    options.ancientPriceIn2011IntlPpp,
  );

  const methodUnavailableReasons: Partial<Record<PriceMethodId, string>> = {};
  if (!rice) methodUnavailableReasons.rice = '该单位或年代缺少可追溯米价换算链，无可靠数据';
  if (!wage) {
    methodUnavailableReasons.wage =
      preset.wageMissingNote ?? '该年代缺少可比非熟练工日工资记录，无可靠数据';
  }
  if (!silver) methodUnavailableReasons.silver = '该年代缺少银两折算比价或衡重依据，无可靠数据';
  if (!gdpShare) {
    if (exactGdpYear < preset.eraRange[0] || exactGdpYear > preset.eraRange[1]) {
      methodUnavailableReasons.gdp_share =
        exactGdpYear + ' 年不在当前断面年代范围内（不跨朝代套用），无可靠数据';
    } else if (!MADDISON_EXACT_SNAPSHOTS.has(exactGdpYear)) {
      methodUnavailableReasons.gdp_share =
        'Maddison 2023 中国仅收录 1000/1090/1150 精确断面，' +
        exactGdpYear +
        ' 年无断面（严禁插值）';
    } else {
      methodUnavailableReasons.gdp_share =
        '仓库仅有 Maddison 2023 人均 GDP（2011 国际元 PPP），缺少历史货币折 2011 国际元（PPP）同口径换算链（严禁混用 2026 名义美元），无可靠数据';
    }
  }

  const hasAnyReliableData = Boolean(rice || wage || silver || gdpShare);

  return {
    presetId: preset.id,
    title: preset.title,
    year: exactGdpYear,
    yearLabel: preset.yearLabel,
    region: preset.region,
    quote: preset.quote,
    quoteSource: preset.quoteSource,
    inputQuantity: quantity,
    inputUnit,
    purpose,
    defaultMethod,
    methods: {
      rice,
      wage,
      silver,
      gdp_share: gdpShare,
    },
    methodUnavailableReasons,
    hasAnyReliableData,
    missingReason: hasAnyReliableData ? undefined : '无可靠数据',
    unitChainSummary: preset.unitChainSummary,
    modernAnchorsNote: formatModernAnchorsNote(anchors),
    gapExplanation: preset.gapExplanation,
  };
}

/** Format a numeric interval cleanly without ever collapsing to a single number. */
export function formatPriceNumber(n: number): string {
  if (n >= 100000000) return (n / 100000000).toFixed(1) + ' 亿';
  if (n >= 100000) return Math.round(n).toLocaleString('en-US');
  if (n >= 100) return Math.round(n).toLocaleString('en-US');
  if (n >= 10) return Number(n.toFixed(1)).toString();
  return Number(n.toFixed(2)).toString();
}

export function formatIntervalRmb(iv: PriceInterval): string {
  return formatPriceNumber(iv.lo) + '–' + formatPriceNumber(iv.hi) + ' 元';
}

export function formatIntervalUsd(iv: PriceInterval): string {
  return '$' + formatPriceNumber(iv.lo) + '–' + formatPriceNumber(iv.hi);
}
