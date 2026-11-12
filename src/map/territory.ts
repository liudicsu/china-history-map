import type {
  FilterSpecification,
  LayerSpecification,
  Map as MapLibreMap,
  StyleSpecification,
  VectorSourceSpecification,
} from 'maplibre-gl';
import { PALETTE } from './style';

export const TERRITORY_SOURCE_ID = 'territory';
export const TERRITORY_PMTILES_PATH = 'data/core/territory-hand.pmtiles';
export const TERRITORY_INDEX_PATH = 'data/core/territory-hand.json';
export const TERRITORY_LAYER_IDS = [
  'territory-piece-fill',
  'territory-piece-line',
  'territory-borrow-fill',
  'territory-borrow-line',
  'territory-tribal-fill',
  'territory-missing-hatch',
  'territory-missing-ring',
  'territory-capital',
] as const;
export const HATCH_MISSING_IMAGE = 'chm-hatch-missing';
export const HATCH_TRIBAL_IMAGE = 'chm-hatch-tribal';

const PIECE_LAYER_IDS: readonly string[] = [
  'territory-piece-fill',
  'territory-piece-line',
  'territory-borrow-fill',
  'territory-borrow-line',
];
/** TR-56：借图面（邻年近似、借 1111 谭图）虚线勾边，与本年实有 piece 区分。 */
export const BORROW_LINE_DASH = [3, 2] as const;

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
      // TR-56 / TR-57：借 1111 谭图面（邻年近似），按 y0 ≤ t < y1 显示（含年段）。
      id: 'territory-borrow-fill',
      type: 'fill',
      source: TERRITORY_SOURCE_ID,
      'source-layer': 'borrow',
      filter: pieceFilter(t, hiddenPieceIds),
      paint: { 'fill-color': PALETTE.ink, 'fill-opacity': 0.12 },
      metadata: datasets(DATASETS_NONE),
    },
    {
      id: 'territory-borrow-line',
      type: 'line',
      source: TERRITORY_SOURCE_ID,
      'source-layer': 'borrow',
      filter: pieceFilter(t, hiddenPieceIds),
      paint: {
        'line-color': PALETTE.ink,
        'line-width': 1,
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

export function hatchImage(
  kind: 'missing' | 'tribal',
  size?: number,
): { width: number; height: number; data: Uint8Array } {
  const side = size ?? (kind === 'missing' ? 16 : 8);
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
    windows?: { from: number; to: number }[];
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

function borrowCoversYear(
  entry: { years?: readonly number[]; windows?: readonly { from: number; to: number }[] },
  year: number,
): boolean {
  if (entry.years?.includes(year)) return true;
  for (const window of entry.windows ?? []) {
    if (window.from <= year && year <= window.to) return true;
  }
  return false;
}

/** TR-56 / TR-57：本年显示借图面的政权（按索引顺序去重）及其标注；按离散年或年段判断。 */
export function borrowedRegimes(
  index: TerritoryIndex,
  t: number,
): { regimeId: string; name: string; tanYear: number; label: string }[] {
  const names = new Map(index.regimes.map((regime) => [regime.id, regime.name]));
  const out: { regimeId: string; name: string; tanYear: number; label: string }[] = [];
  for (const entry of index.borrows ?? []) {
    if (!borrowCoversYear(entry, t)) continue;
    if (out.some((item) => item.regimeId === entry.regimeId)) continue;
    out.push({
      regimeId: entry.regimeId,
      name: names.get(entry.regimeId) ?? entry.regimeId,
      tanYear: entry.tanYear,
      label: entry.label,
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
