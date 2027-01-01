/**
 * M6 6.5 — 表格替代视图纯数据构建函数与时间轴 aria-valuetext 格式化（DESIGN §16）。
 *
 * 所有函数均为纯函数、无 DOM 依赖，既供交互式表格视图渲染，
 * 也供后续 M6 6.6 静态摘要页直接复用。严格取真实数据，绝不编造历史信息。
 */
import type { Confidence, RouteEdge, YearLabel } from '../../schema/types';
import type { UnitIndex } from '../map/unit-index';
import type { RouteResult } from '../routes/pathfind';
import { formatRouteDaysLabel } from '../routes/speed';
import type { EntityLookupResult } from '../workers/lookup-types';

export type TableViewTabId = 'regimes' | 'lineage' | 'route';

export interface PaintedRegimeRef {
  id: string;
  name: string;
}

export interface RegimeChronologyRow {
  id: string;
  regime: string;
  eraLabel: string;
  ruler: string;
  dateRange: string;
  note: string;
}

export interface RegimeChronologyTableData {
  caption: string;
  year: number;
  ganzhi: string | null;
  columns: readonly ['政权', '年号纪年', '君主', '起止日期', '口径'];
  rows: RegimeChronologyRow[];
  emptyMessage: string | null;
}

export interface UnitLineageRow {
  id: string;
  name: string;
  level: string;
  span: string;
  affiliation: string;
  note: string;
  isActiveAtYear: boolean;
}

export interface UnitLineageTableData {
  caption: string;
  unitId: string | null;
  unitName: string | null;
  year: number;
  columns: readonly ['名称', '层级', '起止年代', '隶属 / 今地', '说明'];
  rows: UnitLineageRow[];
  emptyMessage: string | null;
}

export interface ActiveRouteSnapshot {
  fromLabel: string;
  toLabel: string;
  year: number;
  travelerLabel: string;
  result: RouteResult | null;
  nodeNames?: Readonly<Record<string, string>>;
  hasLiveSpeedRules?: boolean;
}

export interface RouteSegmentRow {
  id: string;
  seq: number;
  from: string;
  to: string;
  mode: string;
  lengthKm: string;
  confidence: string;
  daysLabel: string;
}

export interface RouteSegmentsTableData {
  caption: string;
  summary: string | null;
  columns: readonly ['段序', '起点', '终点', '交通方式', '里程 (km)', '置信度', '耗时估算'];
  rows: RouteSegmentRow[];
  emptyMessage: string | null;
}

const LEVEL_LABELS: Readonly<Record<string, string>> = {
  r1: '一级政区（路/道/省）',
  r2: '二级政区（府/州/军）',
  county: '县级政区',
  seat: '治所',
};

const ROUTE_MODE_LABELS: Readonly<Record<RouteEdge['mode'], string>> = {
  road: '陆路官道',
  post: '驿道急递',
  canal: '运河漕运',
  'river-down': '顺水内河',
  'river-up': '逆水内河',
  ferry: '津渡摆渡',
  sea: '海运',
  portage: '陆挽转运',
  'mountain-trail': '山道关隘',
  offroad: '非官道小径',
};

const CONFIDENCE_LABELS: Readonly<Record<Confidence, string>> = {
  high: '高',
  medium: '中',
  low: '低',
  none: '未评级',
};

/**
 * DESIGN §16：时间轴滑块 aria-valuetext。
 * 例：955 年 → "955年 后周显德二年"；无年号数据时退回 "955 年"。
 */
export function formatTimelineAriaValueText(year: number, yearLabel: YearLabel | null): string {
  if (!yearLabel || !Array.isArray(yearLabel.entries) || yearLabel.entries.length === 0) {
    return `${year} 年`;
  }
  const primary = yearLabel.entries.find((e) => e.primary) ?? yearLabel.entries[0]!;
  const yPrefix = yearLabel.yLabel || `${year}年`;
  const regime = primary.regime?.trim() ?? '';
  const eraText = primary.label?.trim() ?? '';
  if (regime && eraText) {
    const combined = eraText.startsWith(regime) ? eraText : `${regime}${eraText}`;
    return `${yPrefix} ${combined}`;
  }
  if (regime) return `${yPrefix} ${regime}`;
  if (eraText) return `${yPrefix} ${eraText}`;
  return `${year} 年`;
}

/**
 * 政区存续区间为左闭右开 [vf, vt)（与 MVP_RANGE = [907, 1369) 同口径），
 * 面向读者展示为闭区间：右端点取 vt - 1，避免出现越界的「1369 年」。
 * 起止同年时只显示单年（如「1127 年」）。
 */
function formatYearSpan(vf: number | null | undefined, vt: number | null | undefined): string {
  if (vf == null && vt == null) return '—';
  const endYear = vt != null ? vt - 1 : null;
  if (vf != null && endYear != null && vf === endYear) return `${vf} 年`;
  const start = vf != null ? `${vf} 年` : '起年不详';
  const end = endYear != null ? `${endYear} 年` : '迄年不详';
  return `${start} – ${end}`;
}

/**
 * 将沿革变更中的政区 ID（如 unit:hvd_…）转为读者可读地名；
 * 索引无记录时给出「未详」，绝不向读者露出内部 ID。已是地名的文本原样保留。
 */
function readerUnitLabel(id: string, unitIndex?: UnitIndex | null): string {
  const name = unitIndex?.units[id]?.name?.trim();
  if (name && !/^(unit|node|place):/.test(name)) return name;
  const trimmed = id.trim();
  if (trimmed && !/^(unit|node|place):/.test(trimmed)) return trimmed;
  return '未详';
}

function readerUnitLabels(ids: readonly string[], unitIndex?: UnitIndex | null): string {
  if (ids.length === 0) return '未详';
  return ids.map((id) => readerUnitLabel(id, unitIndex)).join('/');
}

function formatLevelLabel(level: string | undefined): string {
  if (!level) return '—';
  return LEVEL_LABELS[level] ?? level;
}

/**
 * 1. 该年政权纪年表
 */
export function buildRegimeChronologyTable(
  year: number,
  yearLabel: YearLabel | null,
  paintedRegimes: readonly PaintedRegimeRef[] = [],
): RegimeChronologyTableData {
  const ganzhi = yearLabel?.ganzhi ?? null;
  const caption = ganzhi ? `${year} 年（${ganzhi}）政权与纪年表` : `${year} 年政权与纪年表`;
  const columns = ['政权', '年号纪年', '君主', '起止日期', '口径'] as const;

  if (yearLabel && yearLabel.entries.length > 0) {
    const rows: RegimeChronologyRow[] = yearLabel.entries.map((entry, idx) => {
      const dateRange =
        entry.startDate && entry.endDate
          ? `${entry.startDate} 至 ${entry.endDate}`
          : entry.startDate || entry.endDate || '—';
      const tags: string[] = [entry.primary ? '主纪年' : '并立'];
      if (entry.followsEraOf) tags.push('奉正朔');
      return {
        id: `${entry.regimeId}-${entry.era ?? 'none'}-${entry.ordinal ?? 0}-${idx}`,
        regime: entry.regime || entry.regimeId,
        eraLabel: entry.label || '—',
        ruler: entry.ruler || '—',
        dateRange,
        note: tags.join(' · '),
      };
    });
    return { caption, year, ganzhi, columns, rows, emptyMessage: null };
  }

  if (paintedRegimes.length > 0) {
    const seen = new Set<string>();
    const rows: RegimeChronologyRow[] = [];
    for (const item of paintedRegimes) {
      if (!item.name || seen.has(item.id)) continue;
      seen.add(item.id);
      rows.push({
        id: item.id,
        regime: item.name,
        eraLabel: '—',
        ruler: '—',
        dateRange: '—',
        note: '当前疆域图层（年号表暂无记录）',
      });
    }
    if (rows.length > 0) {
      return { caption, year, ganzhi, columns, rows, emptyMessage: null };
    }
  }

  return {
    caption,
    year,
    ganzhi,
    columns,
    rows: [],
    emptyMessage: `${year} 年暂无已核验的政权纪年记录。`,
  };
}

/**
 * 2. 某县 / 政区沿革表
 */
export function buildUnitLineageTable(
  unitId: string | null,
  year: number,
  lookupResult: EntityLookupResult | null,
  unitIndex?: UnitIndex | null,
): UnitLineageTableData {
  const columns = ['名称', '层级', '起止年代', '隶属 / 今地', '说明'] as const;

  if (!unitId) {
    return {
      caption: '政区建置沿革表',
      unitId: null,
      unitName: null,
      year,
      columns,
      rows: [],
      emptyMessage: '尚未选中县或政区。请在地图上点击目标，或通过搜索/今地名树选择后查看沿革表。',
    };
  }

  const fallbackName = readerUnitLabel(unitId, unitIndex);
  if (!lookupResult || !lookupResult.found || !lookupResult.entry) {
    return {
      caption: `${fallbackName}建置沿革表`,
      unitId,
      unitName: fallbackName,
      year,
      columns,
      rows: [],
      emptyMessage: `未在已载入的政区索引中查到「${fallbackName}」的建置沿革数据。`,
    };
  }

  const unitName = lookupResult.entry.name || fallbackName;
  const caption = `${unitName}建置沿革表（参考年 ${year} 年）`;

  const parentChainText =
    lookupResult.parentChainAtT && lookupResult.parentChainAtT.length > 0
      ? lookupResult.parentChainAtT
          .slice()
          .reverse()
          .map((p) => p.name)
          .join(' › ')
      : null;

  const segments =
    lookupResult.lineage.length > 0
      ? [...lookupResult.lineage].sort((a, b) => (a.vf ?? -99999) - (b.vf ?? -99999))
      : [
          {
            unitId,
            name: unitName,
            level: lookupResult.entry.level ?? '',
            vf: lookupResult.entry.vf ?? null,
            vt: lookupResult.entry.vt ?? null,
            placeId: lookupResult.entry.placeId ?? null,
            modernName:
              lookupResult.entry.placeId && unitIndex?.places[lookupResult.entry.placeId]
                ? unitIndex.places[lookupResult.entry.placeId]!.name
                : null,
          },
        ];

  const rows: UnitLineageRow[] = segments.map((seg, idx) => {
    const isActiveAtYear = seg.vf != null && seg.vt != null && seg.vf <= year && year < seg.vt;
    const affiliationParts: string[] = [];
    if (isActiveAtYear && parentChainText) {
      affiliationParts.push(`${year} 年隶属：${parentChainText}`);
    }
    if (seg.modernName) {
      affiliationParts.push(`今 ${seg.modernName}`);
    }
    const matchingChanges = lookupResult.changes.filter(
      (c) => (seg.vf != null && c.year === seg.vf) || (seg.vt != null && c.year === seg.vt),
    );
    const noteParts: string[] = [];
    if (isActiveAtYear) noteParts.push(`${year} 年在置`);
    for (const ch of matchingChanges) {
      const kindLabel = ch.kind === 'rename' ? '改名' : '改隶';
      noteParts.push(
        `${ch.year} 年${kindLabel}（${readerUnitLabels(ch.from, unitIndex)} → ${readerUnitLabels(ch.to, unitIndex)}）`,
      );
    }

    return {
      id: `${seg.unitId}-${seg.vf ?? 'x'}-${seg.vt ?? 'x'}-${idx}`,
      name: seg.name,
      level: formatLevelLabel(seg.level),
      span: formatYearSpan(seg.vf, seg.vt),
      affiliation: affiliationParts.length > 0 ? affiliationParts.join('；') : '—',
      note: noteParts.length > 0 ? noteParts.join('；') : '—',
      isActiveAtYear,
    };
  });

  return {
    caption,
    unitId,
    unitName,
    year,
    columns,
    rows,
    emptyMessage: rows.length === 0 ? `「${unitName}」暂无可核验的建置沿革段。` : null,
  };
}

/**
 * 3. 路线分段表
 */
export function buildRouteSegmentsTable(
  snapshot: ActiveRouteSnapshot | null,
): RouteSegmentsTableData {
  const columns = ['段序', '起点', '终点', '交通方式', '里程 (km)', '置信度', '耗时估算'] as const;

  if (!snapshot || !snapshot.result) {
    return {
      caption: '路线分段表',
      summary: null,
      columns,
      rows: [],
      emptyMessage: '当前未计算路线。请切换到「路线」模式并点击「寻路」后查看分段表。',
    };
  }

  const { fromLabel, toLabel, year, travelerLabel, result, nodeNames } = snapshot;
  const caption = `${year} 年 ${fromLabel} → ${toLabel}（${travelerLabel}）路线分段表`;

  if (!result.ok || result.segments.length === 0) {
    return {
      caption,
      summary: null,
      columns,
      rows: [],
      emptyMessage: result.message || '当前条件下未找到可通行路线。',
    };
  }

  const daysLabel = formatRouteDaysLabel({
    rules: snapshot.hasLiveSpeedRules ? undefined : [],
    days: null,
  });

  const rows: RouteSegmentRow[] = result.segments.map((seg, idx) => ({
    id: `${seg.edgeId}-${idx}`,
    seq: idx + 1,
    from: nodeNames?.[seg.from] ?? seg.from,
    to: nodeNames?.[seg.to] ?? seg.to,
    mode: ROUTE_MODE_LABELS[seg.mode] ?? seg.mode,
    lengthKm: seg.lengthKm.toFixed(1),
    confidence: CONFIDENCE_LABELS[seg.confidence] ?? seg.confidence,
    daysLabel,
  }));

  const summary = `共 ${rows.length} 段，总里程约 ${Math.round(result.lengthKm)} km，整体置信度：${CONFIDENCE_LABELS[result.confidence] ?? result.confidence}，程限耗时：${daysLabel}`;

  return {
    caption,
    summary,
    columns,
    rows,
    emptyMessage: null,
  };
}
