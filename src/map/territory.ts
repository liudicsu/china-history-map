import type {
  FilterSpecification,
  LayerSpecification,
  Map as MapLibreMap,
  StyleSpecification,
  VectorSourceSpecification,
} from 'maplibre-gl';
import { PALETTE } from './style';

export { borrowDisplayLabel } from './borrow-label';

export const TERRITORY_SOURCE_ID = 'territory';
export const TERRITORY_PMTILES_PATH = 'data/core/territory-hand.pmtiles';
export const TERRITORY_INDEX_PATH = 'data/core/territory-hand.json';
export const TERRITORY_LAYER_IDS = [
  'territory-piece-fill',
  'territory-piece-line',
  'territory-borrow-fill',
  'territory-borrow-hatch',
  'territory-borrow-line',
  'territory-tribal-fill',
  'territory-missing-hatch',
  'territory-missing-ring',
  'territory-capital',
] as const;
export const HATCH_MISSING_IMAGE = 'chm-hatch-missing';
export const HATCH_TRIBAL_IMAGE = 'chm-hatch-tribal';
/** TR-69：借图面上叠的宣纸色斜线（透出政权色底），与部族墨斜线、缺数据圆斑区分。 */
export const HATCH_BORROW_IMAGE = 'chm-hatch-borrow';

const PIECE_LAYER_IDS: readonly string[] = [
  'territory-piece-fill',
  'territory-piece-line',
  'territory-borrow-fill',
  'territory-borrow-hatch',
  'territory-borrow-line',
];
/** TR-56：借图面（借 1111 谭图，非本年实测）虚线勾边，与本年实有 piece 区分。 */
export const BORROW_LINE_DASH = [3, 2] as const;

/**
 * TR-69：借图面按政权着色。代码里原无政权色板，数据只有 `colorKey`；这里只给有借图的六个政权定色，
 * 键为各政权 `colorKey`（与 regimeId 去掉 `regime:` 前缀相同），按 DESIGN §13.1 地域色系：
 * 北宋中原赭、南宋江南青绿、辽草原土黄褐、金东北青灰、西夏西北紫黛；TR-76 伪齐（刘豫齐，中原）取绛赭 #8A4B55，与北宋赭区分。两两及与墨 / 朱砂 / 金 / 宣纸
 * CIEDE2000 ≥ 12（单测锁定）。未列政权退回墨色。
 */
export const BORROW_REGIME_COLORS: Readonly<Record<string, string>> = {
  'northern-song': '#8B5A3C',
  'southern-song': '#3E8A73',
  'khitan-liao': '#A08040',
  jin: '#5F7A8A',
  'western-xia': '#7A5C8E',
  'liu-qi': '#8A4B55',
};

export function borrowRegimeColor(regimeId: string): string {
  return BORROW_REGIME_COLORS[regimeId.replace(/^regime:/, '')] ?? PALETTE.ink;
}

function borrowColorExpression(): unknown {
  const cases: string[] = [];
  for (const [key, color] of Object.entries(BORROW_REGIME_COLORS))
    cases.push(`regime:${key}`, color);
  return ['match', ['get', 'regimeId'], ...cases, PALETTE.ink];
}

export function yearFilter(t: number): FilterSpecification {
  return [
    'all',
    ['<=', ['get', 'y0'], t],
    ['>', ['get', 'y1'], t],
  ] as unknown as FilterSpecification;
}

export function pieceFilter(
  t: number,
  hiddenPieceIds: readonly string[] = [],
): FilterSpecification {
  const parts: unknown[] = [
    ['<=', ['get', 'y0'], t],
    ['>', ['get', 'y1'], t],
  ];
  if (hiddenPieceIds.length > 0) {
    parts.push(['!', ['in', ['get', 'id'], ['literal', [...hiddenPieceIds]]]]);
  }
  return ['all', ...parts] as unknown as FilterSpecification;
}

export function territorySource(baseHref: string): VectorSourceSpecification {
  return {
    type: 'vector',
    url: `pmtiles://${new URL(TERRITORY_PMTILES_PATH, baseHref).href}`,
  };
}

function datasets(datasetsIds: string[]): Record<string, string[]> {
  return { 'chm:datasets': datasetsIds };
}

const DATASETS_NONE: string[] = [];
const DATASETS_WIKIDATA: string[] = ['wikidata'];

export function territoryLayers(
  t: number,
  hiddenPieceIds: readonly string[] = [],
): LayerSpecification[] {
  const layers: unknown[] = [
    {
      id: 'territory-piece-fill',
      type: 'fill',
      source: TERRITORY_SOURCE_ID,
      'source-layer': 'piece',
      filter: pieceFilter(t, hiddenPieceIds),
      paint: { 'fill-color': PALETTE.ink, 'fill-opacity': 0.12 },
      metadata: datasets(DATASETS_NONE),
    },
    {
      id: 'territory-piece-line',
      type: 'line',
      source: TERRITORY_SOURCE_ID,
      'source-layer': 'piece',
      filter: pieceFilter(t, hiddenPieceIds),
      paint: { 'line-color': PALETTE.ink, 'line-width': 1.2 },
      metadata: datasets(DATASETS_NONE),
    },
    {
      // TR-56 / TR-57：借 1111 谭图面，按 y0 ≤ t < y1 显示（含年段）。TR-69：底色按政权。
      id: 'territory-borrow-fill',
      type: 'fill',
      source: TERRITORY_SOURCE_ID,
      'source-layer': 'borrow',
      filter: pieceFilter(t, hiddenPieceIds),
      paint: { 'fill-color': borrowColorExpression(), 'fill-opacity': 0.28 },
      metadata: datasets(DATASETS_NONE),
    },
    {
      // TR-69：叠宣纸色斜线，政权色底透成条纹，标示「借图、非本年实测」。
      id: 'territory-borrow-hatch',
      type: 'fill',
      source: TERRITORY_SOURCE_ID,
      'source-layer': 'borrow',
      filter: pieceFilter(t, hiddenPieceIds),
      paint: { 'fill-pattern': HATCH_BORROW_IMAGE, 'fill-opacity': 0.75 },
      metadata: datasets(DATASETS_NONE),
    },
    {
      id: 'territory-borrow-line',
      type: 'line',
      source: TERRITORY_SOURCE_ID,
      'source-layer': 'borrow',
      filter: pieceFilter(t, hiddenPieceIds),
      paint: {
        'line-color': borrowColorExpression(),
        'line-width': 1.2,
        'line-dasharray': [...BORROW_LINE_DASH],
      },
      metadata: datasets(DATASETS_NONE),
    },
    {
      id: 'territory-tribal-fill',
      type: 'fill',
      source: TERRITORY_SOURCE_ID,
      'source-layer': 'tribal',
      filter: yearFilter(t),
      paint: {
        'fill-pattern': HATCH_TRIBAL_IMAGE,
        'fill-opacity': 0.6,
      },
      metadata: datasets(DATASETS_NONE),
    },
    {
      id: 'territory-missing-hatch',
      type: 'symbol',
      source: TERRITORY_SOURCE_ID,
      'source-layer': 'missing',
      filter: yearFilter(t),
      layout: {
        'icon-image': HATCH_MISSING_IMAGE,
        'icon-size': 1,
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
      },
      metadata: datasets(DATASETS_WIKIDATA),
    },
    {
      id: 'territory-missing-ring',
      type: 'circle',
      source: TERRITORY_SOURCE_ID,
      'source-layer': 'missing',
      filter: yearFilter(t),
      paint: {
        'circle-radius': 7,
        'circle-color': 'rgba(0,0,0,0)',
        'circle-stroke-width': ['case', ['boolean', ['feature-state', 'nominal'], false], 2.5, 1],
        'circle-stroke-color': [
          'case',
          ['boolean', ['feature-state', 'nominal'], false],
          PALETTE.select,
          PALETTE.ink,
        ],
        'circle-stroke-opacity': 0.9,
      },
      metadata: datasets(DATASETS_WIKIDATA),
    },
    {
      id: 'territory-capital',
      type: 'circle',
      source: TERRITORY_SOURCE_ID,
      'source-layer': 'capital',
      filter: yearFilter(t),
      paint: {
        'circle-radius': 2.5,
        'circle-color': PALETTE.ink,
        'circle-stroke-width': 1,
        'circle-stroke-color': PALETTE.land,
      },
      metadata: datasets(DATASETS_WIKIDATA),
    },
  ];
  return layers as LayerSpecification[];
}

export function withTerritory(
  style: StyleSpecification,
  baseHref: string,
  t: number,
  hiddenPieceIds: readonly string[] = [],
): StyleSpecification {
  return {
    ...style,
    sources: { ...style.sources, [TERRITORY_SOURCE_ID]: territorySource(baseHref) },
    layers: [...style.layers, ...territoryLayers(t, hiddenPieceIds)],
  };
}

export function setTerritoryYear(
  map: Pick<MapLibreMap, 'setFilter' | 'getLayer'>,
  t: number,
  hiddenPieceIds: readonly string[] = [],
): void {
  for (const id of TERRITORY_LAYER_IDS) {
    if (!map.getLayer(id)) continue;
    const isPiece = PIECE_LAYER_IDS.includes(id);
    map.setFilter(id, isPiece ? pieceFilter(t, hiddenPieceIds) : yearFilter(t));
  }
}

const INK_R = 58;
const INK_G = 50;
const INK_B = 38;
const ALPHA_MISSING = 200;
const ALPHA_TRIBAL = 140;
// TR-69：借图斜线用宣纸色（#F4EEDF），与墨色的部族 / 缺数据纹理反相。
const LAND_R = 0xf4;
const LAND_G = 0xee;
const LAND_B = 0xdf;
const ALPHA_BORROW = 220;

export function hatchImage(
  kind: 'missing' | 'tribal' | 'borrow',
  size?: number,
): { width: number; height: number; data: Uint8Array } {
  const side = size ?? (kind === 'missing' ? 16 : 8);
  if (kind === 'borrow') {
    // 45° 斜线（左下→右上），每 4 像素一条、宽 2 像素；与部族的 (x - y) 反向。
    const data = new Uint8Array(side * side * 4);
    for (let y = 0; y < side; y += 1) {
      for (let x = 0; x < side; x += 1) {
        if ((x + y) % 4 >= 2) continue;
        const offset = (y * side + x) * 4;
        data[offset] = LAND_R;
        data[offset + 1] = LAND_G;
        data[offset + 2] = LAND_B;
        data[offset + 3] = ALPHA_BORROW;
      }
    }
    return { width: side, height: side, data };
  }
  const data = new Uint8Array(side * side * 4);
  const center = (side - 1) / 2;
  for (let y = 0; y < side; y += 1) {
    for (let x = 0; x < side; x += 1) {
      let on: boolean;
      if (kind === 'missing') {
        const diagonal = (x + y) % 4 === 0;
        const disc = Math.hypot(x - center, y - center) <= side / 2;
        on = diagonal && disc;
      } else {
        on = (((x - y) % 4) + 4) % 4 === 0;
      }
      if (!on) continue;
      const offset = (y * side + x) * 4;
      data[offset] = INK_R;
      data[offset + 1] = INK_G;
      data[offset + 2] = INK_B;
      data[offset + 3] = kind === 'missing' ? ALPHA_MISSING : ALPHA_TRIBAL;
    }
  }
  return { width: side, height: side, data };
}

export function subYearMonths(startJdn: number, endJdn: number): number {
  return Math.max(1, Math.round((endJdn - startJdn + 1) / 29.53));
}

export interface TerritoryIndex {
  schema: string;
  range: [number, number];
  pieces: { id: string; regimeId: string; vf: number; vt: number }[];
  missing: { regimeId: string; from: number; to: number; note?: string; fids: number[] }[];
  capitals: { id: string; regimeId: string; name: string; from: number; to: number }[];
  tribal: { id: string; name: string; from: number; to: number }[];
  regimes: {
    id: string;
    name: string;
    start: number;
    end: number;
    subYear?: boolean;
    startJdn?: number;
    endJdn?: number;
    startLunar?: { month: number; leap?: boolean; eraId?: string; yearNo?: number };
    endLunar?: { month: number; leap?: boolean; eraId?: string; yearNo?: number };
  }[];
  /** TR-56 / TR-57：借图摘要；旧索引无此字段。 */
  borrows?: {
    regimeId: string;
    tanYear: number;
    years: number[];
    /** TR-69 起每窗自带标注与 TR 号；旧索引只有 from / to。 */
    windows?: { from: number; to: number; label?: string; tr?: string }[];
    label: string;
    note?: string;
  }[];
}

export function aliveInYear(start: number, end: number, t: number): boolean {
  return t >= start && t <= end;
}

const LUNAR_MONTH_NAMES = [
  '',
  '正',
  '二',
  '三',
  '四',
  '五',
  '六',
  '七',
  '八',
  '九',
  '十',
  '十一',
  '十二',
] as const;

export function lunarMonthLabel(month: number, leap?: boolean): string {
  const base =
    Number.isInteger(month) && month >= 1 && month <= 12 ? LUNAR_MONTH_NAMES[month] : String(month);
  return leap === true ? `闰${base}` : base;
}

export function subYearBadges(
  index: TerritoryIndex,
  t: number,
): { regimeId: string; label: string }[] {
  const badges: { regimeId: string; label: string; sortKey: number }[] = [];
  for (const regime of index.regimes) {
    if (!aliveInYear(regime.start, regime.end, t)) continue;

    if (
      regime.subYear === true &&
      typeof regime.startJdn === 'number' &&
      typeof regime.endJdn === 'number'
    ) {
      const months = subYearMonths(regime.startJdn, regime.endJdn);
      badges.push({
        regimeId: regime.id,
        label: `${regime.name} · 本年内存续约 ${months} 个月`,
        sortKey: regime.startJdn,
      });
      continue;
    }

    if (regime.end === t) {
      const lunar = regime.endLunar;
      if (lunar && typeof lunar.month === 'number') {
        badges.push({
          regimeId: regime.id,
          label: `${regime.name} · 至${lunarMonthLabel(lunar.month, lunar.leap)}月`,
          sortKey: regime.start * 1000 + 1,
        });
      } else if (regime.subYear === true || regime.start === t) {
        // 仅 subYear 或同年起止：避免所有王朝起止年刷「本年亡/立」
        badges.push({
          regimeId: regime.id,
          label: `${regime.name} · 本年亡（月份未录）`,
          sortKey: regime.start * 1000 + 1,
        });
      }
      if (regime.start === t) continue;
    }

    if (regime.start === t) {
      const lunar = regime.startLunar;
      if (lunar && typeof lunar.month === 'number') {
        badges.push({
          regimeId: regime.id,
          label: `${regime.name} · ${lunarMonthLabel(lunar.month, lunar.leap)}月起`,
          sortKey: regime.start * 1000,
        });
      } else if (regime.subYear === true) {
        badges.push({
          regimeId: regime.id,
          label: `${regime.name} · 本年立（月份未录）`,
          sortKey: regime.start * 1000,
        });
      }
    }
  }
  return badges
    .sort((a, b) => a.sortKey - b.sortKey)
    .map(({ regimeId, label }) => ({
      regimeId,
      label,
    }));
}

export function missingRegimeIds(index: TerritoryIndex, t: number): string[] {
  const ids: string[] = [];
  for (const mark of index.missing) {
    if (!aliveInYear(mark.from, mark.to, t)) continue;
    if (!ids.includes(mark.regimeId)) ids.push(mark.regimeId);
  }
  return ids;
}

export interface BorrowedRegime {
  regimeId: string;
  name: string;
  tanYear: number;
  /** 本年所在窗（或关键年）的标注。 */
  label: string;
  /** 本年所在窗；离散关键年为 undefined。 */
  window?: { from: number; to: number; tr?: string };
  color: string;
}

/**
 * TR-56 / TR-57：本年显示借图面的政权（按索引顺序去重）。
 * TR-69：标注取本年所在窗自带的 label（同一政权多窗各自标注，不再沿用首条规则）；
 * 窗未带 label（旧索引）时退回条目 label。离散关键年用条目 label。
 */
export function borrowedRegimes(index: TerritoryIndex, t: number): BorrowedRegime[] {
  const names = new Map(index.regimes.map((regime) => [regime.id, regime.name]));
  const out: BorrowedRegime[] = [];
  for (const entry of index.borrows ?? []) {
    if (out.some((item) => item.regimeId === entry.regimeId)) continue;
    const window = (entry.windows ?? []).find((w) => w.from <= t && t <= w.to);
    if (!window && !(entry.years?.includes(t) ?? false)) continue;
    out.push({
      regimeId: entry.regimeId,
      name: names.get(entry.regimeId) ?? entry.regimeId,
      tanYear: entry.tanYear,
      label: window?.label ?? entry.label,
      ...(window
        ? {
            window: {
              from: window.from,
              to: window.to,
              ...(window.tr === undefined ? {} : { tr: window.tr }),
            },
          }
        : {}),
      color: borrowRegimeColor(entry.regimeId),
    });
  }
  return out;
}

export async function loadTerritoryIndex(
  baseHref: string,
  fetchImpl: typeof fetch = fetch,
): Promise<TerritoryIndex | null> {
  try {
    const response = await fetchImpl(new URL(TERRITORY_INDEX_PATH, baseHref).href);
    if (!response.ok) return null;
    const raw = (await response.json()) as unknown;
    if (typeof raw !== 'object' || raw === null) return null;
    const index = raw as TerritoryIndex;
    if (index.schema !== 'territory-hand/1') return null;
    return index;
  } catch {
    return null;
  }
}
