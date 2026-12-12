/**
 * Observation → ChartSeries for ChartDock (TR-180 / M5 5.2).
 * Does not invent years, entity links, or interpolated hukou.
 */
import type { Observation } from '../../schema/types';
import type { ChartSeriesId } from '../store/chart-dock';
import { DEFAULT_GLOBAL_SERIES } from '../store/chart-dock';
import type { ChartPoint } from './path-segments';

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
};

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
 * Local series for a selected place label.
 * Honest: only match entity.id / coverage / definition text containing the place token.
 * Hukou rows currently omit entity — coverage may name 府州; we do not invent links.
 */
export function findLocalSeriesForLabel(
  core: readonly Observation[],
  selectionLabel: string | null | undefined,
): ChartSeries[] {
  if (!selectionLabel) return [];
  const token = extractPlaceToken(selectionLabel);
  if (!token) return [];

  const matched = core.filter((o) => observationMentionsPlace(o, token));
  if (matched.length === 0) return [];

  // Group by dataset so each local dataset is one series.
  const byDataset = new Map<string, Observation[]>();
  for (const o of matched) {
    const list = byDataset.get(o.dataset) ?? [];
    list.push(o);
    byDataset.set(o.dataset, list);
  }

  const series: ChartSeries[] = [];
  for (const [dataset, obs] of byDataset) {
    const kind: ChartSeriesKind = dataset.includes('hukou')
      ? 'cross-section'
      : obs[0]!.time.precision === 'decade'
        ? 'decade'
        : 'sparse';
    series.push({
      id: `local:${dataset}:${token}`,
      title: `${token} · ${datasetTitle(dataset)}`,
      unit: obs[0]!.value.unit,
      confidence: confidenceOf(obs[0]!),
      sourceLabel: sourceLabelOf(obs[0]!),
      points: pointsFrom(obs),
      kind,
      entityKey: `place:${token}`,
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

export function observationMentionsPlace(o: Observation, token: string): boolean {
  if (!token) return false;
  const entityId = o.entity?.id ?? '';
  const entityType = o.entity?.type ?? '';
  const coverage = o.coverage ?? '';
  const locator = o.source?.locator ?? '';
  const hay = [entityId, entityType, coverage, locator].join('\n');
  return hay.includes(token);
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
