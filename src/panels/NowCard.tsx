import type { EntityLookupResult, ParentChainStep } from '@/workers/lookup-types';

type Props = {
  year: number;
  result: EntityLookupResult;
  nameAtT: string;
  parents: ParentChainStep[] | null;
};

export function NowCard({ year, result, nameAtT, parents }: Props) {
  const entry = result.entry;
  const modern = entry?.placeId
    ? (parents?.find((p) => p.unitId === result.id)?.modernName ??
      result.lineage.find((s) => s.unitId === result.id)?.modernName)
    : null;
  const parentNames = (parents ?? []).filter((p) => p.unitId !== result.id).map((p) => p.name);
  return (
    <section className="now-card" data-testid="now-card">
      <div className="now-card-year" data-testid="now-card-year">
        当前（{year}）
      </div>
      <div className="now-card-name" data-testid="now-card-name">
        {nameAtT}
      </div>
      <div className="now-card-meta">
        {entry?.level ? <span>{levelLabel(entry.level)}</span> : null}
        {entry?.vf != null && entry.vt != null ? (
          <span>
            · 存续 {entry.vf}–{entry.vt - 1}
          </span>
        ) : null}
        {modern ? <span> · 今{modern}</span> : null}
      </div>
      <div className="now-card-parents" data-testid="now-card-parents">
        {parentNames.length > 0
          ? `属 ${parentNames.join(' · ')}`
          : '本年来源上级链为空或不在存续窗'}
      </div>
    </section>
  );
}

function levelLabel(level: string): string {
  if (level === 'county') return '县';
  if (level === 'r2') return '州府';
  if (level === 'r1') return '路省';
  return level;
}

export default NowCard;
