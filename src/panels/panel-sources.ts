/**
 * Honest SourceList / ClaimsChip inputs from unit-index + lookup result.
 * Never invent chronicle quotes.
 */
import type { EntityLookupResult } from '@/workers/lookup-types';

export type PanelSourceItem = {
  id: string;
  label: string;
  locator: string;
  license?: string;
  kind: string;
  note?: string;
};

export function sourcesFromEntity(result: EntityLookupResult): PanelSourceItem[] {
  if (!result.found || !result.entry) return [];
  const items: PanelSourceItem[] = [];
  const tgaz = result.id.match(/^unit:(hvd_\d+)$/);
  if (tgaz) {
    items.push({
      id: 'tgaz',
      label: 'TGAZ / CHGIS placename',
      locator: tgaz[1]!,
      license: 'CC-BY-NC-4.0',
      kind: 'dataset',
      note: '古名与治所来自 TGAZ UnitVersion（经 unit-index）',
    });
  }
  if (result.entry.placeId) {
    items.push({
      id: 'place',
      label: '今政区对照',
      locator: result.entry.placeId,
      kind: 'derived',
      note: '今名仅在 dissolve placeId 可解时显示；今界为 2017 年近似，名称为 2024 年',
    });
  }
  for (const c of result.changes) {
    items.push({
      id: `change:${c.id}`,
      label: c.kind === 'rename' ? '改名（由谱系邻接推导）' : '改隶（由上级链接推导）',
      locator: c.id,
      kind: 'derived',
      note: `${c.derivedFrom}: ${c.note ?? ''}`.trim(),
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
