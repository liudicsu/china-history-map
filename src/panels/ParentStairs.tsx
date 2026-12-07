import type { UnitIndex, UnitParentLink } from '@/map/unit-index';
import type { ParentChainStep } from '@/workers/lookup-types';

type Props = {
  parentLinks: UnitParentLink[];
  parentChainAtT: ParentChainStep[] | null;
  index: UnitIndex;
  year: number;
};

type StairSeg = { id: string; name: string; from: number; to: number; level: string };

export function ParentStairs({ parentLinks, parentChainAtT, index, year }: Props) {
  const segs: StairSeg[] = parentLinks.map((p) => {
    const e = index.units[p.id];
    return {
      id: p.id,
      name: e?.name ?? p.id,
      from: p.from,
      to: p.to,
      level: e?.level ?? 'unknown',
    };
  });
  const byLevel = new Map<string, StairSeg[]>();
  for (const s of segs) {
    const list = byLevel.get(s.level) ?? [];
    list.push(s);
    byLevel.set(s.level, list);
  }
  const levels = ['county', 'r2', 'r1'].filter((l) => byLevel.has(l));
  // Also show levels present
  for (const l of byLevel.keys()) {
    if (!levels.includes(l)) levels.push(l);
  }

  return (
    <section className="parent-stairs" data-testid="parent-stairs">
      <div className="parent-stairs-now" data-testid="parent-stairs-now">
        {parentChainAtT && parentChainAtT.length > 0 ? (
          <>
            <span>{year} 上级：</span>
            {parentChainAtT.map((p, i) => (
              <span key={p.unitId}>
                {i > 0 ? ' › ' : ''}
                {p.name}
              </span>
            ))}
          </>
        ) : (
          <span>本年无活跃上级链</span>
        )}
      </div>
      {segs.length === 0 ? (
        <p className="panel-empty">无来源上级链接</p>
      ) : (
        <ul className="parent-stairs-list">
          {segs
            .slice()
            .sort((a, b) => a.from - b.from || a.to - b.to)
            .map((s) => {
              const active = s.from <= year && year < s.to;
              return (
                <li
                  key={`${s.id}:${s.from}:${s.to}`}
                  className={active ? 'is-active' : undefined}
                  data-testid={`parent-stair-${s.id}-${s.from}`}
                >
                  <span className="parent-stairs-level">{levelLabel(s.level)}</span>
                  <span className="parent-stairs-name">{s.name}</span>
                  <span className="parent-stairs-years">
                    [{s.from}, {s.to})
                  </span>
                </li>
              );
            })}
        </ul>
      )}
    </section>
  );
}

function levelLabel(level: string): string {
  if (level === 'county') return '县';
  if (level === 'r2') return '州府';
  if (level === 'r1') return '路省';
  return level;
}

export default ParentStairs;
