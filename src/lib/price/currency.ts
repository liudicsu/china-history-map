/**
 * M5 5.4 — Historical currency & commodity unit converter (DATA §9.5, DESIGN §12).
 *
 * Supports: 文 / 贯 / 贯（省陌）/ 铁钱 / 交子 / 会子 / 两银 / 绢匹 / 石米.
 * Every conversion step explicitly records its ratio interval, year, and source.
 * Missing exchange rate in the selected era -> returns null (never fabricates).
 */
import type { SourceRef } from '../../../schema/types';
import type {
  ConversionStep,
  CurrencyConversionResult,
  CurrencyUnit,
  HistoricalPricePreset,
} from './types';

export const CURRENCY_UNIT_LABELS: Readonly<Record<CurrencyUnit, string>> = {
  wen: '文（铜钱）',
  guan: '贯（足陌 1,000 文）',
  guan_shengmo: '贯（省陌 770 文）',
  tieqian: '文（铁钱）',
  jiaozi: '贯（交子）',
  huizi: '贯（会子）',
  liang_silver: '两银',
  juan_pi: '匹（绢）',
  shi_rice: '石（米）',
};

export const ALL_CURRENCY_UNITS: readonly CurrencyUnit[] = [
  'wen',
  'guan',
  'guan_shengmo',
  'tieqian',
  'jiaozi',
  'huizi',
  'liang_silver',
  'juan_pi',
  'shi_rice',
];

const ZUMO_SOURCE: SourceRef = {
  id: 'data-9-5-zumo',
  license: 'PD',
  kind: 'secondary-compilation',
  locator: 'DATA §9.5 铜钱足陌定义：1 贯 = 1,000 文',
};

interface GraphEdge {
  to: CurrencyUnit;
  ratioLo: number;
  ratioHi: number;
  label: string;
  yearLabel: string;
  source: SourceRef;
}

function addBidirectionalEdge(
  adj: Map<CurrencyUnit, GraphEdge[]>,
  from: CurrencyUnit,
  to: CurrencyUnit,
  lo: number,
  hi: number,
  forwardLabel: string,
  reverseLabel: string,
  yearLabel: string,
  source: SourceRef,
): void {
  if (!Number.isFinite(lo) || !Number.isFinite(hi) || lo <= 0 || hi <= 0 || lo > hi) return;
  const fwd = adj.get(from) ?? [];
  fwd.push({ to, ratioLo: lo, ratioHi: hi, label: forwardLabel, yearLabel, source });
  adj.set(from, fwd);

  const rev = adj.get(to) ?? [];
  rev.push({
    to: from,
    ratioLo: 1 / hi,
    ratioHi: 1 / lo,
    label: reverseLabel,
    yearLabel,
    source,
  });
  adj.set(to, rev);
}

function buildExchangeGraph(preset: HistoricalPricePreset): Map<CurrencyUnit, GraphEdge[]> {
  const adj = new Map<CurrencyUnit, GraphEdge[]>();
  const r = preset.exchangeRates;

  // Definitional: 1 贯 (足陌) = 1000 文
  addBidirectionalEdge(
    adj,
    'guan',
    'wen',
    1000,
    1000,
    '1 贯（足陌）= 1,000 文',
    '1,000 文 = 1 贯（足陌）',
    '历代通制',
    ZUMO_SOURCE,
  );

  if (r.wenPerGuanShengmo) {
    const e = r.wenPerGuanShengmo;
    addBidirectionalEdge(
      adj,
      'guan_shengmo',
      'wen',
      e.lo,
      e.hi,
      '1 贯（省陌）= ' + formatRatio(e.lo, e.hi) + ' 文',
      formatRatio(e.lo, e.hi) + ' 文 = 1 贯（省陌）',
      e.yearLabel,
      e.source,
    );
  }

  if (r.tieqianPerCopperWen) {
    const e = r.tieqianPerCopperWen;
    addBidirectionalEdge(
      adj,
      'wen',
      'tieqian',
      e.lo,
      e.hi,
      '1 文铜钱 = ' + formatRatio(e.lo, e.hi) + ' 文铁钱',
      formatRatio(e.lo, e.hi) + ' 文铁钱 = 1 文铜钱',
      e.yearLabel,
      e.source,
    );
  }

  if (r.wenPerJiaoziGuan) {
    const e = r.wenPerJiaoziGuan;
    addBidirectionalEdge(
      adj,
      'jiaozi',
      'wen',
      e.lo,
      e.hi,
      '1 贯交子 ≈ ' + formatRatio(e.lo, e.hi) + ' 文铜钱',
      formatRatio(e.lo, e.hi) + ' 文铜钱 ≈ 1 贯交子',
      e.yearLabel,
      e.source,
    );
  }

  if (r.wenPerHuiziGuan) {
    const e = r.wenPerHuiziGuan;
    addBidirectionalEdge(
      adj,
      'huizi',
      'wen',
      e.lo,
      e.hi,
      '1 贯会子 ≈ ' + formatRatio(e.lo, e.hi) + ' 文铜钱',
      formatRatio(e.lo, e.hi) + ' 文铜钱 ≈ 1 贯会子',
      e.yearLabel,
      e.source,
    );
  }

  if (r.wenPerLiangSilver) {
    const e = r.wenPerLiangSilver;
    const unverifiedTag = e.source.locator?.includes('待核对') ? '（⚠️待核对）' : '';
    addBidirectionalEdge(
      adj,
      'liang_silver',
      'wen',
      e.lo,
      e.hi,
      '1 两银 ≈ ' + formatRatio(e.lo, e.hi) + ' 文' + unverifiedTag,
      formatRatio(e.lo, e.hi) + ' 文 ≈ 1 两银' + unverifiedTag,
      e.yearLabel,
      e.source,
    );
  }

  if (r.wenPerJuanPi) {
    const e = r.wenPerJuanPi;
    addBidirectionalEdge(
      adj,
      'juan_pi',
      'wen',
      e.lo,
      e.hi,
      '1 匹绢 ≈ ' + formatRatio(e.lo, e.hi) + ' 文',
      formatRatio(e.lo, e.hi) + ' 文 ≈ 1 匹绢',
      e.yearLabel,
      e.source,
    );
  }

  if (r.wenPerShiRice) {
    const e = r.wenPerShiRice;
    addBidirectionalEdge(
      adj,
      'shi_rice',
      'wen',
      e.lo,
      e.hi,
      '1 石米 ≈ ' + formatRatio(e.lo, e.hi) + ' 文',
      formatRatio(e.lo, e.hi) + ' 文 ≈ 1 石米',
      e.yearLabel,
      e.source,
    );
  }

  if (r.liangSilverPerShiRice) {
    const e = r.liangSilverPerShiRice;
    addBidirectionalEdge(
      adj,
      'shi_rice',
      'liang_silver',
      e.lo,
      e.hi,
      '1 石米 ≈ ' + formatRatio(e.lo, e.hi) + ' 两银',
      formatRatio(e.lo, e.hi) + ' 两银 ≈ 1 石米',
      e.yearLabel,
      e.source,
    );
  }

  return adj;
}

function formatRatio(lo: number, hi: number): string {
  const fmt = (n: number) =>
    n >= 100 ? Math.round(n).toLocaleString('en-US') : Number(n.toFixed(3)).toString();
  if (Math.abs(hi - lo) < 1e-9) return fmt(lo);
  return fmt(lo) + '–' + fmt(hi);
}

/** Return the currency/commodity units that have documented exchange rates in this preset. */
export function getAvailableUnitsForPreset(preset: HistoricalPricePreset): CurrencyUnit[] {
  const adj = buildExchangeGraph(preset);
  return ALL_CURRENCY_UNITS.filter((u) => adj.has(u));
}

/**
 * Convert quantity from fromUnit to toUnit using shortest audited path in preset's exchange graph.
 * Returns null if quantity <= 0 or if no documented exchange path exists for this era.
 */
export function convertCurrency(
  preset: HistoricalPricePreset,
  quantity: number,
  fromUnit: CurrencyUnit,
  toUnit: CurrencyUnit,
): CurrencyConversionResult | null {
  if (!Number.isFinite(quantity) || quantity <= 0) return null;
  if (fromUnit === toUnit) {
    return {
      fromUnit,
      toUnit,
      inputQuantity: quantity,
      targetRange: { lo: quantity, hi: quantity },
      steps: [],
    };
  }

  const adj = buildExchangeGraph(preset);
  if (!adj.has(fromUnit) || !adj.has(toUnit)) return null;

  // BFS for shortest conversion chain (minimizes compounding uncertainty)
  const visited = new Set<CurrencyUnit>([fromUnit]);
  const parent = new Map<CurrencyUnit, { prev: CurrencyUnit; edge: GraphEdge }>();
  const queue: CurrencyUnit[] = [fromUnit];

  while (queue.length > 0) {
    const curr = queue.shift()!;
    if (curr === toUnit) break;
    for (const edge of adj.get(curr) ?? []) {
      if (!visited.has(edge.to)) {
        visited.add(edge.to);
        parent.set(edge.to, { prev: curr, edge });
        queue.push(edge.to);
      }
    }
  }

  if (!visited.has(toUnit)) return null;

  const edges: Array<{ from: CurrencyUnit; edge: GraphEdge }> = [];
  let cursor: CurrencyUnit = toUnit;
  while (cursor !== fromUnit) {
    const link = parent.get(cursor)!;
    edges.push({ from: link.prev, edge: link.edge });
    cursor = link.prev;
  }
  edges.reverse();

  let lo = quantity;
  let hi = quantity;
  const steps: ConversionStep[] = [];
  for (const { from, edge } of edges) {
    lo *= edge.ratioLo;
    hi *= edge.ratioHi;
    steps.push({
      fromUnit: CURRENCY_UNIT_LABELS[from],
      toUnit: CURRENCY_UNIT_LABELS[edge.to],
      label: edge.label,
      ratioLo: edge.ratioLo,
      ratioHi: edge.ratioHi,
      yearLabel: edge.yearLabel,
      source: edge.source,
    });
  }

  if (!Number.isFinite(lo) || !Number.isFinite(hi) || lo <= 0 || hi <= 0 || lo > hi) return null;

  return {
    fromUnit,
    toUnit,
    inputQuantity: quantity,
    targetRange: { lo, hi },
    steps,
  };
}
