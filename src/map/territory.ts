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
 * TR-69：借图面按政权着色。代码里原无政权色板，数据只有 `colorKey`；这里只给有借图的七个政权定色，
 * 键为各政权 `colorKey`（与 regimeId 去掉 `regime:` 前缀相同），按 DESIGN §13.1 地域色系：
 * 北宋中原赭、南宋江南青绿、辽草原土黄褐、金东北青灰、西夏西北紫黛；TR-76 伪齐（刘豫齐，中原）取绛赭 #8A4B55，与北宋赭区分；TR-86 蒙古/元取漠北苍橄榄 #3E4A32（已确认）。两两及与墨 / 朱砂 / 金 / 宣纸
 * CIEDE2000 ≥ 12（单测锁定）。未列政权退回墨色。
 */
export const BORROW_REGIME_COLORS: Readonly<Record<string, string>> = {
  'northern-song': '#8B5A3C',
  'southern-song': '#3E8A73',
  'khitan-liao': '#A08040',
  jin: '#5F7A8A',
  'western-xia': '#7A5C8E',
  'liu-qi': '#8A4B55',
  'mongol-yuan': '#3E4A32',
  'later-dali': '#633A58',
  // TR-100：南唐同政权借本政权 955 / 960 谭图面，沿用 TR-84 已定的江南青绿（色值不变，只移入借图色表）。
  'southern-tang': '#1D723F',
  // TR-101：吴越、楚、南汉、北汉同政权借本政权 CHGIS 面，沿用 TR-84 已定色值（只移入借图色表）。
  wuyue: '#2B6459',
  'chu-ma': '#8DBC2F',
  'southern-han': '#339299',
  'northern-han': '#64512B',
};

/**
 * TR-84：本年实测与借图共用政权色。上表既有七色不动；TR-91 增 later-dali 西南紫黛 `#633A58`。
 * 其余为有实测面的十国 / 藩镇，按 DESIGN §13.1 地域色系补色（江南青绿、岭南青绿、中原朱赭、西南紫黛），
 * 两两及与墨 / 朱砂 / 金 / 宣纸 CIEDE2000 ≥ 12（单测锁定）。未列政权仍退回墨色。
 */
export const REGIME_COLORS: Readonly<Record<string, string>> = {
  ...BORROW_REGIME_COLORS,
  // 杨吴 TR-101 不借（与吴越 907 CHGIS 面互叠 > 1 km²），留在非借图色。
  'wu-yang': '#5C9933',
  chengde: '#BC672F',
  yiwu: '#A49E46',
};

/** 后周开封都城；960 年与北宋开封府（东京）同城重叠，阅读层只显示北宋。 */
export const LATER_ZHOU_KAIFENG_ID = 'capital:later-zhou-kaifeng';

/**
 * 同城换代当年不画的旧政权都城点（TR-95）。依据 DESIGN「某年内发生变动 → 该年显示变动后的状态」
 * 与 TASKS 验收「t=960 有北宋无后周」：同一 settlementId 在同一年有两个政权的都城点时，只画本年
 * 变动后（新起）政权的点。TR-96 删去杨吴金陵窗后，937 杨吴扬州与南唐江宁府不同城、不同政权，不再隐藏。
 * capitals.yaml 的 from/to 不改；单测按 capitals.yaml 全表锁定每城每年至多一点。
 */
export const SAME_CITY_HANDOVER_HIDDEN: Readonly<Record<string, readonly number[]>> = {
  [LATER_ZHOU_KAIFENG_ID]: [960],
};

export function handoverHiddenCapitalIds(t: number): string[] {
  return Object.entries(SAME_CITY_HANDOVER_HIDDEN)
    .filter(([, years]) => years.includes(t))
    .map(([id]) => id)
    .sort();
}

export function isCapitalHiddenByHandover(id: string, t: number): boolean {
  return SAME_CITY_HANDOVER_HIDDEN[id]?.includes(t) === true;
}

/**
 * 辽上京临潢府（TR-96 起只指 938 年起的「上京临潢府」一条；918–937「皇都」另为
 * capital:khitan-liao-huangdu）。capitals.yaml 的 to=938 抄自 Wikidata Q4958 P36 的 P582，与史实不符。
 * 阅读层按《辽史·地理志一》上京为都、至天辅四年（1120）城降显示：938–1119 画出，1120 年起不画。
 * 不改 yaml（以免与 Wikidata 对年规则及 907-1279.yaml / places.yaml 窗口不一致）；坐标与低置信不变。
 */
export const LIAO_SHANGJING_ID = 'capital:khitan-liao-lindong';
export const LIAO_SHANGJING_DISPLAY_FROM = 938;
/** 不含端：1120 年（天辅四年城降）及以后不画。 */
export const LIAO_SHANGJING_DISPLAY_UNTIL = 1120;

/** 判同年多点只需这几个字段。 */
export interface CapitalWindow {
  id: string;
  regimeId: string;
  from: number;
  to: number;
}

/** 阅读层的都城显示窗：一般即 yaml from–to（含端）；辽上京按 TR-84 延至 1119。 */
export function capitalDisplayAlive(capital: CapitalWindow, t: number): boolean {
  if (capital.id === LIAO_SHANGJING_ID) {
    return t >= LIAO_SHANGJING_DISPLAY_FROM && t < LIAO_SHANGJING_DISPLAY_UNTIL;
  }
  return aliveInYear(capital.from, capital.to, t);
}

/**
 * 同政权同年多点（TR-96 / TR-111）：
 * 迁都 / 改称当年两窗只在交接年相接（如 904 长安→洛阳、1138 建康→临安、
 * 1153 会宁→中都、1214 中都→南京；较早窗 to 等于较晚窗 from），依 DESIGN
 * 「该年显示变动后状态」只画变动后的一条。
 * 长期并存（两窗交叉多年，例如上都与大都）不再因起始较晚而把另一都藏掉。
 * 通用规则，不列手写表；不同政权的都城不算重复。
 */
export function sameRegimeSupersededCapitalIds(
  capitals: readonly CapitalWindow[],
  t: number,
): string[] {
  const alive = capitals.filter((capital) => capitalDisplayAlive(capital, t));
  return alive
    .filter((capital) =>
      alive.some(
        (other) =>
          other.id !== capital.id &&
          other.regimeId === capital.regimeId &&
          other.from > capital.from &&
          other.from === capital.to,
      ),
    )
    .map((capital) => capital.id)
    .sort();
}

/**
 * TR-120：都城点与陆面半开口径对齐。
 * yaml 的 from/to 仍按史源闭合登记（含端）；入境年表陆面是半开 [from, to)。
 * 若该年都城按显示窗仍在世，但都城所在已绘陆面已全部改属其他政权，则该年不画该点。
 * 所在位置没有任何绘面（缺数据）时不因此隐藏：缺面不表示无人或无主。
 * 本表由 907–1368 全库空间审计核对（scripts/validate/capital-site-repaint.ts），按同一规则收录全部同类组合，不是只特判临安。
 * 与同城换代表可重叠（960 后周开封）；不改 yaml 起止，也不改陆面出年。
 */
export const CAPITALS_HIDDEN_WHEN_SITE_REPAINTED: Readonly<Record<string, readonly number[]>> = {
  'capital:later-zhou-kaifeng': [960],
  'capital:jingnan-jiangling': [963],
  'capital:southern-han-guangzhou': [971],
  'capital:southern-tang-nanjing': [975],
  'capital:wuyue-hangzhou': [978],
  'capital:northern-han-taiyuan': [979],
  // 1211–1213 仍画中都点：改属的是整块南京道借面（路级首次失守），本城至 1215 才陷（jin14-fall / yuan1-fall）。
  // 1214 贞祐南迁，按「该年显示变动后状态」只画南京（开封府），故该年藏点。
  'capital:jin-zhongdu': [1214],
  'capital:western-xia-yinchuan': [1227],
  'capital:later-dali-dali': [1254],
  'capital:southern-song-linan': [1276],
};

export function siteRepaintedHiddenCapitalIds(t: number): string[] {
  return Object.entries(CAPITALS_HIDDEN_WHEN_SITE_REPAINTED)
    .filter(([, years]) => years.includes(t))
    .map(([id]) => id)
    .sort();
}

/** 本年阅读层不画的都城 id：同城换代 ∪ 同政权交接年旧点 ∪ 所在已绘陆面已改属。 */
export function hiddenCapitalIds(t: number, capitals: readonly CapitalWindow[] = []): string[] {
  return [
    ...new Set([
      ...handoverHiddenCapitalIds(t),
      ...sameRegimeSupersededCapitalIds(capitals, t),
      ...siteRepaintedHiddenCapitalIds(t),
    ]),
  ].sort();
}

export function borrowRegimeColor(regimeId: string): string {
  return REGIME_COLORS[regimeId.replace(/^regime:/, '')] ?? PALETTE.ink;
}

export function regimeColorExpression(): unknown {
  const cases: string[] = [];
  for (const [key, color] of Object.entries(REGIME_COLORS)) cases.push(`regime:${key}`, color);
  return ['match', ['get', 'regimeId'], ...cases, PALETTE.ink];
}

function borrowColorExpression(): unknown {
  return regimeColorExpression();
}

export function yearFilter(t: number): FilterSpecification {
  return [
    'all',
    ['<=', ['get', 'y0'], t],
    ['>', ['get', 'y1'], t],
  ] as unknown as FilterSpecification;
}

function handoverYearFilter(
  t: number,
  key: 'id' | 'capitalId',
  capitals: readonly CapitalWindow[] = [],
): FilterSpecification {
  const hidden = hiddenCapitalIds(t, capitals);
  if (hidden.length === 0) return yearFilter(t);
  return [
    'all',
    ['<=', ['get', 'y0'], t],
    ['>', ['get', 'y1'], t],
    ...hidden.map((id) => ['!=', ['get', key], id]),
  ] as unknown as FilterSpecification;
}

function capitalYearFilter(t: number, capitals: readonly CapitalWindow[]): FilterSpecification {
  return handoverYearFilter(t, 'id', capitals);
}

/**
 * 都城年滤；同城换代当年去掉旧政权点（960 后周开封），同政权迁都 / 改称交接年去掉旧点（传入 capitals 时），
 * 只留变动后状态。长期并存的都城都保留。辽上京：已建索引 / 瓦片仍是 yaml 的 y1=939，阅读层在 938–1119 额外放出该点。
 */
export function capitalFilter(
  t: number,
  capitals: readonly CapitalWindow[] = [],
): FilterSpecification {
  const base = capitalYearFilter(t, capitals);
  if (t >= LIAO_SHANGJING_DISPLAY_FROM && t < LIAO_SHANGJING_DISPLAY_UNTIL) {
    return [
      'any',
      base,
      ['==', ['get', 'id'], LIAO_SHANGJING_ID],
    ] as unknown as FilterSpecification;
  }
  return base;
}

/** 缺数据圆斑按 capitalId 关联都城；同城换代 / 同政权同年多点同样去掉旧点，避免叠成两点。 */
export function missingFilter(
  t: number,
  capitals: readonly CapitalWindow[] = [],
): FilterSpecification {
  return handoverYearFilter(t, 'capitalId', capitals);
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
  capitals: readonly CapitalWindow[] = [],
): LayerSpecification[] {
  const layers: unknown[] = [
    {
      id: 'territory-piece-fill',
      type: 'fill',
      source: TERRITORY_SOURCE_ID,
      'source-layer': 'piece',
      filter: pieceFilter(t, hiddenPieceIds),
      paint: { 'fill-color': borrowColorExpression(), 'fill-opacity': 0.28 },
      metadata: datasets(DATASETS_NONE),
    },
    {
      id: 'territory-piece-line',
      type: 'line',
      source: TERRITORY_SOURCE_ID,
      'source-layer': 'piece',
      filter: pieceFilter(t, hiddenPieceIds),
      paint: { 'line-color': borrowColorExpression(), 'line-width': 1.2 },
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
      filter: missingFilter(t, capitals),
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
      filter: missingFilter(t, capitals),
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
      filter: capitalFilter(t, capitals),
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
  capitals: readonly CapitalWindow[] = [],
): StyleSpecification {
  return {
    ...style,
    sources: { ...style.sources, [TERRITORY_SOURCE_ID]: territorySource(baseHref) },
    layers: [...style.layers, ...territoryLayers(t, hiddenPieceIds, capitals)],
  };
}

export function setTerritoryYear(
  map: Pick<MapLibreMap, 'setFilter' | 'getLayer'>,
  t: number,
  hiddenPieceIds: readonly string[] = [],
  capitals: readonly CapitalWindow[] = [],
): void {
  for (const id of TERRITORY_LAYER_IDS) {
    if (!map.getLayer(id)) continue;
    const isPiece = PIECE_LAYER_IDS.includes(id);
    const filter =
      id === 'territory-capital'
        ? capitalFilter(t, capitals)
        : id === 'territory-missing-hatch' || id === 'territory-missing-ring'
          ? missingFilter(t, capitals)
          : isPiece
            ? pieceFilter(t, hiddenPieceIds)
            : yearFilter(t);
    map.setFilter(id, filter);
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
  const side = size ?? (kind === 'borrow' ? 16 : kind === 'missing' ? 16 : 8);
  if (kind === 'borrow') {
    // TR-84：加大斜线。45°（左下→右上），默认 16×16，每 8 像素一条、宽 3 像素，便于在分块府州面上辨认。
    const data = new Uint8Array(side * side * 4);
    for (let y = 0; y < side; y += 1) {
      for (let x = 0; x < side; x += 1) {
        if ((x + y) % 8 >= 3) continue;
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
  capitals: {
    id: string;
    regimeId: string;
    name: string;
    from: number;
    to: number;
    lng?: number;
    lat?: number;
    /** TR-96：今地名备注；旧索引可能没有。 */
    modernName?: string;
  }[];
  tribal: { id: string; name: string; from: number; to: number }[];
  regimes: {
    id: string;
    name: string;
    start: number;
    end: number;
    /** 阅读层图例分组用；旧索引可能没有，届时用 legend-groups 的备份表。 */
    labels?: { region?: string };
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
    /** TR-101：借本政权 CHGIS 面时为 `chgis`；谭图借面无此字段。 */
    source?: 'chgis';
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
  /** TR-101：借本政权 CHGIS 面时为 `chgis`。 */
  source?: 'chgis';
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
      ...(entry.source === 'chgis' ? { source: 'chgis' as const } : {}),
    });
  }
  return out;
}

export type PaintedKind = 'measured' | 'borrowed';

export interface PaintedRegime {
  regimeId: string;
  name: string;
  color: string;
  kind: PaintedKind;
  label?: string;
  window?: { from: number; to: number; tr?: string };
  /** TR-101：借本政权 CHGIS 面时为 `chgis`。 */
  source?: 'chgis';
}

function pieceAliveInYear(piece: { vf: number; vt: number }, t: number): boolean {
  return t >= piece.vf && t <= piece.vt;
}

/**
 * TR-84：本年已画出的政权（实测 piece 实心，借图斜线）。同一政权若同年既有实测又有借图，只列实测。
 */
export function paintedRegimes(index: TerritoryIndex, t: number): PaintedRegime[] {
  const names = new Map(index.regimes.map((regime) => [regime.id, regime.name]));
  const borrowed = borrowedRegimes(index, t);
  const borrowedIds = new Set(borrowed.map((item) => item.regimeId));
  const measuredIds: string[] = [];
  for (const piece of index.pieces) {
    if (!pieceAliveInYear(piece, t)) continue;
    if (borrowedIds.has(piece.regimeId)) continue;
    if (!measuredIds.includes(piece.regimeId)) measuredIds.push(piece.regimeId);
  }
  const out: PaintedRegime[] = [];
  for (const regimeId of measuredIds) {
    out.push({
      regimeId,
      name: names.get(regimeId) ?? regimeId,
      color: borrowRegimeColor(regimeId),
      kind: 'measured',
    });
  }
  for (const item of borrowed) {
    out.push({
      regimeId: item.regimeId,
      name: item.name,
      color: item.color,
      kind: 'borrowed',
      label: item.label,
      ...(item.window === undefined ? {} : { window: item.window }),
      ...(item.source === undefined ? {} : { source: item.source }),
    });
  }
  return out;
}

export interface RegimeWithoutTerritory {
  regimeId: string;
  regimeName: string;
  capitals: { id: string; name: string }[];
}

/**
 * 该年存续、但没有疆域面（无 piece、无借图）的政权。都城名取数据 name（TR-95 起 capitals.yaml 即时称）；
 * nameOf 供调用方注入（如 displayCapitalName）。
 */
export function regimesWithoutTerritory(
  index: TerritoryIndex,
  t: number,
  nameOf: (capital: { id: string; name: string }) => string = (capital) => capital.name,
): RegimeWithoutTerritory[] {
  const painted = new Set(paintedRegimes(index, t).map((item) => item.regimeId));
  const hidden = new Set(hiddenCapitalIds(t, index.capitals));
  const out: RegimeWithoutTerritory[] = [];
  for (const regime of index.regimes) {
    if (!aliveInYear(regime.start, regime.end, t)) continue;
    if (painted.has(regime.id)) continue;
    const capitals = index.capitals
      .filter(
        (capital) => capital.regimeId === regime.id && aliveInYear(capital.from, capital.to, t),
      )
      .filter((capital) => !hidden.has(capital.id))
      .map((capital) => ({ id: capital.id, name: nameOf(capital) }));
    out.push({ regimeId: regime.id, regimeName: regime.name, capitals });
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
