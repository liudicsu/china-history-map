/**
 * Observation → ChartSeries for ChartDock (TR-180 / M5 5.2).
 * Does not invent years, entity links, or interpolated hukou.
 */
import type { Observation } from '../../schema/types';
import type { ChartSeriesId } from '../store/chart-dock';
import { DEFAULT_GLOBAL_SERIES } from '../store/chart-dock-series';
import type { ChartPoint } from './path-segments';
import { simplifyChinese } from '../lib/search/normalize';

export type ChartSeriesKind = 'line' | 'cross-section' | 'decade' | 'sparse';

export type ChartSeries = {
  id: ChartSeriesId;
  title: string;
  unit: string;
  confidence: string;
  sourceLabel: string;
  points: ChartPoint[];
  kind: ChartSeriesKind;
  /** Optional entity / place key for hover broadcast. */
  entityKey?: string;
  /** Simplified place name for local series (hover broadcast / highlight). */
  placeName?: string;
  /** Definitions present among the points (主户 / 客户 / 总户), for the legend. */
  definitionLegend?: DefinitionLegendItem[];
};

export type DefinitionLegendItem = { definition: string; label: string };

export type EconObservationsFile = {
  observations?: Observation[];
};

export function observationsFromFile(raw: unknown): Observation[] {
  if (!raw || typeof raw !== 'object') return [];
  const obs = (raw as EconObservationsFile).observations;
  return Array.isArray(obs) ? obs : [];
}

function sourceLabelOf(o: Observation): string {
  const loc = o.source?.locator?.trim();
  if (loc) return loc;
  return o.source?.id ?? '来源未注';
}

function confidenceOf(o: Observation): string {
  return String(o.confidence ?? '');
}

function pointsFrom(obs: Observation[]): ChartPoint[] {
  const pts: ChartPoint[] = [];
  for (const o of obs) {
    const y = o.time?.y;
    const v = o.value?.raw;
    if (typeof y !== 'number' || !Number.isFinite(y)) continue;
    if (typeof v !== 'number' || !Number.isFinite(v)) continue;
    pts.push({ y, value: v });
  }
  pts.sort((a, b) => a.y - b.y);
  return pts;
}

/**
 * Hukou definition label (lead review TR-180): 元丰 主户 / 客户 are separate counts,
 * 崇宁 户 is the registered total (总户). Never summed or merged.
 */
export function hukouDefinitionLabel(o: Observation): string | null {
  if (!o.dataset.includes('hukou')) return null;
  if (o.definition === 'zhuhu') return '主户';
  if (o.definition === 'kehu') return '客户';
  if (o.definition === 'registered' && o.dataset === 'song-hukou-chongning-1102') return '总户';
  return null;
}

const DEFINITION_ORDER = ['zhuhu', 'kehu', 'registered'];

/** Local hukou points keep year, unchanged value, and the source definition. */
function hukouPointsFrom(obs: Observation[]): ChartPoint[] {
  const pts: ChartPoint[] = [];
  for (const o of obs) {
    const y = o.time?.y;
    const v = o.value?.raw;
    if (typeof y !== 'number' || !Number.isFinite(y)) continue;
    if (typeof v !== 'number' || !Number.isFinite(v)) continue;
    const label = hukouDefinitionLabel(o);
    if (label && o.definition)
      pts.push({ y, value: v, definition: o.definition, definitionLabel: label });
    else pts.push({ y, value: v });
  }
  const rank = (p: ChartPoint) =>
    p.definition ? DEFINITION_ORDER.indexOf(p.definition) : DEFINITION_ORDER.length;
  pts.sort((a, b) => a.y - b.y || rank(a) - rank(b));
  return pts;
}

function definitionLegendOf(points: readonly ChartPoint[]): DefinitionLegendItem[] {
  const seen = new Map<string, string>();
  for (const p of points) {
    if (p.definition && p.definitionLabel && !seen.has(p.definition)) {
      seen.set(p.definition, p.definitionLabel);
    }
  }
  return [...seen.entries()]
    .sort(([a], [b]) => DEFINITION_ORDER.indexOf(a) - DEFINITION_ORDER.indexOf(b))
    .map(([definition, label]) => ({ definition, label }));
}

/** Build the named global series catalogs from core (+ optional econ-nc) observations. */
export function buildGlobalSeriesCatalog(
  core: readonly Observation[],
  econNc: readonly Observation[] = [],
): ChartSeries[] {
  const out: ChartSeries[] = [];

  const caoyun = core.filter((o) => o.dataset === 'song-caoyun-bian');
  if (caoyun.length > 0) {
    out.push({
      id: 'global:caoyun',
      title: '全国漕粮',
      unit: caoyun[0]!.value.unit,
      confidence: confidenceOf(caoyun[0]!),
      sourceLabel: sourceLabelOf(caoyun[0]!),
      points: pointsFrom(caoyun),
      kind: 'sparse',
      entityKey: 'series:caoyun',
    });
  }

  const gePls = core.filter(
    (o) => o.dataset === 'ge-2013-temp' && (o.coverage ?? '').includes('PLS'),
  );
  if (gePls.length > 0) {
    // Clip to timeline window for display density; keep full for correctness of gaps inside range.
    const inRange = gePls.filter((o) => o.time.y >= 900 && o.time.y <= 1400);
    const use = inRange.length > 0 ? inRange : gePls;
    out.push({
      id: 'global:ge-temp-pls',
      title: '温度距平',
      unit: use[0]!.value.unit,
      confidence: confidenceOf(use[0]!),
      sourceLabel: sourceLabelOf(use[0]!),
      points: pointsFrom(use),
      kind: 'decade',
      entityKey: 'series:ge-temp-pls',
    });
  }

  const maddison = core.filter(
    (o) => o.dataset === 'maddison-2023-china' && String(o.value.unit).includes('$/capita'),
  );
  if (maddison.length > 0) {
    out.push({
      id: 'global:maddison-gdppc',
      title: '人均 GDP（Maddison）',
      unit: maddison[0]!.value.unit,
      confidence: confidenceOf(maddison[0]!),
      sourceLabel: sourceLabelOf(maddison[0]!),
      points: pointsFrom(maddison),
      kind: 'sparse',
      entityKey: 'series:maddison-gdppc',
    });
  }

  const baiY1 = core.filter(
    (o) => o.dataset === 'bai-kung-decade' && (o.coverage ?? '').includes('y1'),
  );
  if (baiY1.length > 0) {
    const inRange = baiY1.filter((o) => o.time.y >= 900 && o.time.y <= 1400);
    const use = inRange.length > 0 ? inRange : baiY1;
    out.push({
      id: 'global:bai-kung-y1',
      title: '北向冲突（十年）',
      unit: use[0]!.value.unit,
      confidence: confidenceOf(use[0]!),
      sourceLabel: sourceLabelOf(use[0]!),
      points: pointsFrom(use),
      kind: 'decade',
      entityKey: 'series:bai-kung-y1',
    });
  }

  const rice = econNc.filter((o) => o.dataset === 'gpih-peng-rice-song');
  if (rice.length > 0) {
    out.push({
      id: 'global:rice-derived',
      title: '米价（派生）',
      unit: rice[0]!.value.unit,
      confidence: confidenceOf(rice[0]!),
      sourceLabel: sourceLabelOf(rice[0]!),
      points: pointsFrom(rice),
      kind: 'decade',
      entityKey: 'series:rice-derived',
    });
  }

  return out;
}

/**
 * Place-name key for matching: opencc traditional/variant → simplified
 * (src/lib/search/normalize.ts), plus variant glyphs opencc leaves as-is
 * (甯→宁, 髙→高). Comparison is exact on the whole name, never a substring,
 * so 临安县 does not pick up 临安府 rows.
 */
const VARIANT_GLYPHS: ReadonlyArray<readonly [RegExp, string]> = [
  [/甯/g, '宁'],
  [/寧/g, '宁'],
  [/髙/g, '高'],
  [/眞/g, '真'],
  [/鎭/g, '镇'],
];

export function placeNameKey(name: string): string {
  let out = simplifyChinese(name.trim());
  for (const [re, to] of VARIANT_GLYPHS) out = out.replace(re, to);
  return out;
}

/** Rank labels / unresolved names in hukou sources; never a place. */
const NON_PLACE_NAMES = new Set(['未知', '同下州', '大都督府']);

/**
 * Prefecture (府州) name a hukou observation is recorded under, or null.
 * - 元丰九域志: coverage 「…；府州=開封府」
 * - 宋史·地理志 崇宁: locator 「宋史/卷085 開封府 崇甯戸…」
 * Circuit sums, national totals and non-hukou rows return null.
 */
export function hukouPrefectureName(o: Observation): string | null {
  if (!o.dataset.includes('hukou')) return null;
  let name: string | null = null;
  if (o.dataset === 'song-hukou-yuanfeng-1080') {
    const m = /府州=([^；;\n]+)/.exec(o.coverage ?? '');
    name = m?.[1]?.trim() ?? null;
  } else if (o.dataset === 'song-hukou-chongning-1102') {
    const parts = (o.source?.locator ?? '').split(' ');
    if (parts.length >= 3 && parts[0]?.startsWith('宋史/卷') && parts[2]?.startsWith('崇')) {
      name = parts[1]!.trim();
    }
  }
  if (!name || NON_PLACE_NAMES.has(name)) return null;
  return name;
}

/**
 * Local series for a selected place label.
 * Honest: hukou rows omit entity, so the place comes from the source's own
 * 府州 name (traditional), compared with the simplified selection label after
 * 繁简 normalization. Only 户 rows (not 口) so one series has one unit.
 * We do not invent links: no name match → no local series.
 */
export function findLocalSeriesForLabel(
  core: readonly Observation[],
  selectionLabel: string | null | undefined,
): ChartSeries[] {
  if (!selectionLabel) return [];
  const token = extractPlaceToken(selectionLabel);
  if (!token) return [];
  const key = placeNameKey(token);
  if (!key) return [];

  const matched = core.filter((o) => {
    if (o.entity?.id && placeNameKey(o.entity.id) === key) return true;
    const pref = hukouPrefectureName(o);
    if (!pref) return false;
    if (o.value?.unit !== '户') return false;
    return placeNameKey(pref) === key;
  });
  if (matched.length === 0) return [];

  // One local 户口 series per place: 元丰 1080 and 崇宁 1102 cross-sections together,
  // drawn as marks only (kind cross-section → never connected / interpolated).
  const hukou = matched.filter((o) => o.dataset.includes('hukou'));
  const other = matched.filter((o) => !o.dataset.includes('hukou'));
  const series: ChartSeries[] = [];
  if (hukou.length > 0) {
    const sources = [...new Set(hukou.map((o) => sourceLabelOf(o).split(' ')[0]!))];
    const points = hukouPointsFrom(hukou);
    const definitionLegend = definitionLegendOf(points);
    series.push({
      id: 'local:hukou:' + key,
      title: key + ' · 户口（断面）',
      unit: hukou[0]!.value.unit,
      confidence: confidenceOf(hukou[0]!),
      sourceLabel: sources.join('；'),
      points,
      ...(definitionLegend.length > 0 ? { definitionLegend } : {}),
      kind: 'cross-section',
      entityKey: 'place:' + key,
      placeName: key,
    });
  }
  const byDataset = new Map<string, Observation[]>();
  for (const o of other) {
    const list = byDataset.get(o.dataset) ?? [];
    list.push(o);
    byDataset.set(o.dataset, list);
  }
  for (const [dataset, obs] of byDataset) {
    const kind: ChartSeriesKind = obs[0]!.time.precision === 'decade' ? 'decade' : 'sparse';
    series.push({
      id: 'local:' + dataset + ':' + key,
      title: key + ' · ' + datasetTitle(dataset),
      unit: obs[0]!.value.unit,
      confidence: confidenceOf(obs[0]!),
      sourceLabel: sourceLabelOf(obs[0]!),
      points: pointsFrom(obs),
      kind,
      entityKey: 'place:' + key,
      placeName: key,
    });
  }
  return series;
}

function datasetTitle(dataset: string): string {
  if (dataset.includes('hukou')) return '户口';
  if (dataset.includes('caoyun')) return '漕运';
  if (dataset.includes('rice')) return '米价';
  return dataset;
}

/** Strip modern-place parentheticals: 「扬州（今扬州市）」→「扬州」. */
export function extractPlaceToken(label: string): string {
  const trimmed = label.trim();
  if (!trimmed) return '';
  const noModern = trimmed.replace(/（[^）]*）/g, '').replace(/\([^)]*\)/g, '');
  // Take leading CJK run or first path segment.
  const m = noModern.match(/^[\u4e00-\u9fff]{1,8}/);
  return (m?.[0] ?? noModern.split(/[·/\s]/)[0] ?? '').trim();
}

/** Exact 繁简-normalized 府州-name match (no substrings). */
export function observationMentionsPlace(o: Observation, token: string): boolean {
  if (!token) return false;
  const key = placeNameKey(token);
  if (o.entity?.id && placeNameKey(o.entity.id) === key) return true;
  const pref = hukouPrefectureName(o);
  return pref !== null && placeNameKey(pref) === key;
}

export function resolveVisibleSeries(opts: {
  catalog: readonly ChartSeries[];
  local: readonly ChartSeries[];
  pinnedIds: readonly ChartSeriesId[];
  max?: number;
}): ChartSeries[] {
  const max = opts.max ?? 3;
  const byId = new Map(opts.catalog.map((s) => [s.id, s]));
  const out: ChartSeries[] = [];
  const seen = new Set<string>();

  const push = (s: ChartSeries | undefined) => {
    if (!s || seen.has(s.id) || out.length >= max) return;
    seen.add(s.id);
    out.push(s);
  };

  for (const s of opts.local) push(s);

  if (opts.pinnedIds.length > 0) {
    for (const id of opts.pinnedIds) push(byId.get(id));
  } else {
    for (const id of DEFAULT_GLOBAL_SERIES) push(byId.get(id));
  }

  return out;
}

export function hasLocalSeriesForSelection(
  local: readonly ChartSeries[],
  selectionLabel: string | null | undefined,
): boolean {
  if (!selectionLabel) return true; // no selection → no empty-state
  return local.length > 0;
}
