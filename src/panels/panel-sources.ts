/**
 * Honest SourceList / ClaimsChip inputs from unit-index + lookup result.
 * Never invent chronicle quotes.
 */
import type { DerivedChange, EntityLookupResult } from '@/workers/lookup-types';

export type PanelSourceItem = {
  id: string;
  label: string;
  locator: string;
  license?: string;
  kind: string;
  note?: string;
};

/** 读者可见的推导依据说明（内部标识 seat-lineage-abut / parent-link-boundary 不直接展示）。 */
export function derivedFromLabel(derivedFrom: DerivedChange['derivedFrom']): string {
  return derivedFrom === 'seat-lineage-abut'
    ? '据治所谱系前后相接推导'
    : '据上级隶属关系的变更推导';
}

export function sourcesFromEntity(result: EntityLookupResult): PanelSourceItem[] {
  if (!result.found || !result.entry) return [];
  const items: PanelSourceItem[] = [];
  const tgaz = result.id.match(/^unit:(hvd_\d+)$/);
  if (tgaz) {
    items.push({
      id: 'tgaz',
      label: 'TGAZ / CHGIS 历史地名',
      locator: tgaz[1]!,
      license: 'CC-BY-NC-4.0',
      kind: '数据集',
      note: '古名与治所来自 TGAZ 历史地名资料',
    });
  }
  if (result.entry.placeId) {
    items.push({
      id: 'place',
      label: '今政区对照',
      locator: result.entry.placeId,
      kind: '推导',
      note: '今名仅在能够对应到今政区时显示；今界为 2017 年近似，名称为 2024 年',
    });
  }
  for (const c of result.changes) {
    items.push({
      id: `change:${c.id}`,
      label: c.kind === 'rename' ? '改名（由谱系邻接推导）' : '改隶（由上级链接推导）',
      locator: c.id,
      kind: '推导',
      note: `${derivedFromLabel(c.derivedFrom)}${c.note ? '：' + c.note : ''}`,
    });
  }
  return items;
}

export type ClaimChip = {
  id: string;
  label: string;
};

export function claimsFromEntity(result: EntityLookupResult): ClaimChip[] {
  if (!result.found || !result.entry) return [];
  const chips: ClaimChip[] = [];
  if (result.entry.level) {
    chips.push({ id: 'level', label: levelLabel(result.entry.level) });
  }
  if (result.id.startsWith('unit:hvd_')) {
    chips.push({ id: 'tgaz', label: 'TGAZ 有出处' });
  }
  if (result.entry.placeId) {
    chips.push({ id: 'modern', label: '有今地对照' });
  } else {
    chips.push({ id: 'no-modern', label: '无今名对照' });
  }
  if (result.changes.some((c) => c.derivedFrom === 'seat-lineage-abut')) {
    chips.push({ id: 'rename-derived', label: '改名由邻接谱系推导' });
  }
  return chips;
}

function levelLabel(level: string): string {
  if (level === 'county') return '县';
  if (level === 'r2') return '州府';
  if (level === 'r1') return '路省';
  return level;
}
