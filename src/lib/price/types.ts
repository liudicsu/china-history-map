/**
 * M5 5.4 — Price card & currency conversion types (DATA §9.5, DESIGN §12).
 *
 * Hard constraints:
 * - Every converted monetary result is a strict interval (lo < hi); NEVER provide
 *   single-value fields (no value / mid / point / estimate).
 * - If any required input step is missing, that method returns null.
 * - RMB -> USD is nominal exchange rate conversion only (never PPP).
 * - Never interpolate or extrapolate missing years/data.
 */
import type { Confidence, SourceRef } from '../../../schema/types';

/** Strict positive interval with lo < hi. */
export interface PriceInterval {
  readonly lo: number;
  readonly hi: number;
}

export type PriceMethodId = 'rice' | 'wage' | 'silver' | 'gdp_share';

export type PricePurpose = 'goods' | 'wage_wealth' | 'fiscal_project';

export type CurrencyUnit =
  | 'wen'
  | 'guan'
  | 'guan_shengmo'
  | 'tieqian'
  | 'jiaozi'
  | 'huizi'
  | 'liang_silver'
  | 'juan_pi'
  | 'shi_rice';

export interface ModernAnchorInterval {
  readonly lo: number;
  readonly hi: number;
  readonly unit: string;
  readonly date: string;
  readonly method: string;
  readonly referenceNote?: string;
  readonly source: SourceRef;
}

export interface ModernAnchors {
  readonly updatedAt: string;
  readonly anchors: {
    readonly riceRetailRmbPerKg: ModernAnchorInterval;
    readonly riceBulkDensityKgPerL: ModernAnchorInterval;
    readonly unskilledDailyWageRmb: ModernAnchorInterval;
    readonly gdpPerCapitaRmb: ModernAnchorInterval;
    readonly silverSpotRmbPerG: ModernAnchorInterval;
    readonly rmbPerUsd: ModernAnchorInterval;
  };
}

/** One auditable conversion step with explicit ratio, year, and source. */
export interface ConversionStep {
  readonly fromUnit: string;
  readonly toUnit: string;
  readonly label: string;
  readonly ratioLo: number;
  readonly ratioHi: number;
  readonly yearLabel: string;
  readonly source: SourceRef;
}

export interface SubRangeResult {
  readonly label: string;
  readonly rmb: PriceInterval;
  readonly usdNominal: PriceInterval;
  readonly source: SourceRef;
}

/**
 * Output of one valuation method.
 * Deliberately contains ONLY interval fields (rmb, usdNominal) and NO single-value fields.
 */
export interface PriceMethodResult {
  readonly method: PriceMethodId;
  readonly label: string;
  readonly rmb: PriceInterval;
  readonly usdNominal: PriceInterval;
  readonly usdNote: string;
  readonly confidence: Confidence;
  readonly referenceOnly: boolean;
  readonly explanation: string;
  readonly steps: readonly ConversionStep[];
  readonly sources: readonly SourceRef[];
  readonly subRanges?: readonly SubRangeResult[];
}

export interface HistoricalRiceQuote {
  readonly label: string;
  readonly basis: 'silver_g_per_liter' | 'silver_g_per_kg' | 'silver_liang_per_shi' | 'wen_per_dou';
  readonly rateLo: number;
  readonly rateHi: number;
  readonly yearLabel: string;
  readonly confidence: Confidence;
  readonly source: SourceRef;
  /** True only for redistributable sources; GPIH/Peng derived values MUST remain false. */
  readonly redistributable: boolean;
}

export interface HistoricalWageQuote {
  readonly label: string;
  readonly basis: 'wen_per_day' | 'silver_g_per_day' | 'silver_liang_per_day';
  readonly rateLo: number;
  readonly rateHi: number;
  readonly yearLabel: string;
  readonly confidence: Confidence;
  readonly explanation: string;
  readonly source: SourceRef;
  readonly redistributable: boolean;
}

export interface EraUnitSpec {
  readonly shengL?: { readonly lo: number; readonly hi: number };
  readonly douL?: { readonly lo: number; readonly hi: number };
  readonly shiL?: { readonly lo: number; readonly hi: number };
  readonly liangG?: { readonly lo: number; readonly hi: number };
  readonly source: SourceRef;
}

export interface ExchangeRateEntry {
  readonly lo: number;
  readonly hi: number;
  readonly yearLabel: string;
  readonly source: SourceRef;
}

export interface EraExchangeRates {
  readonly wenPerLiangSilver?: ExchangeRateEntry;
  readonly wenPerJuanPi?: ExchangeRateEntry;
  readonly wenPerGuanShengmo?: ExchangeRateEntry;
  readonly tieqianPerCopperWen?: ExchangeRateEntry;
  readonly wenPerJiaoziGuan?: ExchangeRateEntry;
  readonly wenPerHuiziGuan?: ExchangeRateEntry;
  readonly wenPerShiRice?: ExchangeRateEntry;
  readonly liangSilverPerShiRice?: ExchangeRateEntry;
}

export interface HistoricalPricePreset {
  readonly id: string;
  readonly title: string;
  readonly eraRange: readonly [number, number];
  readonly representativeYear: number;
  readonly yearLabel: string;
  readonly region: string;
  readonly quote: string;
  readonly quoteSource: SourceRef;
  readonly defaultUnit: CurrencyUnit;
  readonly unitSpec: EraUnitSpec;
  readonly riceQuotes: readonly HistoricalRiceQuote[];
  readonly wageQuote: HistoricalWageQuote | null;
  readonly wageMissingNote?: string;
  readonly exchangeRates: EraExchangeRates;
  readonly unitChainSummary: string;
  readonly gapExplanation?: string;
}

export interface CurrencyConversionResult {
  readonly fromUnit: CurrencyUnit;
  readonly toUnit: CurrencyUnit;
  readonly inputQuantity: number;
  readonly targetRange: { readonly lo: number; readonly hi: number };
  readonly steps: readonly ConversionStep[];
}

export interface PriceEvaluation {
  readonly presetId: string | null;
  readonly title: string;
  readonly year: number;
  readonly yearLabel: string;
  readonly region: string;
  readonly quote: string;
  readonly quoteSource: SourceRef | null;
  readonly inputQuantity: number;
  readonly inputUnit: CurrencyUnit;
  readonly purpose: PricePurpose;
  readonly defaultMethod: PriceMethodId;
  readonly methods: Readonly<Record<PriceMethodId, PriceMethodResult | null>>;
  readonly methodUnavailableReasons: Readonly<Partial<Record<PriceMethodId, string>>>;
  readonly hasAnyReliableData: boolean;
  readonly missingReason?: string;
  readonly unitChainSummary: string;
  readonly modernAnchorsNote: string;
  readonly gapExplanation?: string;
}
