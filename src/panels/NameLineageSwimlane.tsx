import { MVP_RANGE } from '@/config';
import type { DerivedChange, LineageSegment } from '@/workers/lookup-types';

type Props = {
  lineage: LineageSegment[];
  changes: DerivedChange[];
  year: number;
  onSelectYear?: (year: number) => void;
  onSelectUnit?: (unitId: string) => void;
};

const ROW_START = MVP_RANGE[0];
const ROW_END = MVP_RANGE[1];
const SPAN = ROW_END - ROW_START;

function leftPct(vf: number): number {
  return ((Math.max(vf, ROW_START) - ROW_START) / SPAN) * 100;
}

function widthPct(vf: number, vt: number): number {
  const a = Math.max(vf, ROW_START);
  const b = Math.min(vt, ROW_END);
  if (b <= a) return 0;
  return ((b - a) / SPAN) * 100;
}

function connectorBetween(
  a: LineageSegment,
  b: LineageSegment,
  changes: DerivedChange[],
): '│' | '⇢' | null {
  const rename = changes.find(
    (c) =>
      c.kind === 'rename' &&
      ((c.from.includes(a.unitId) && c.to.includes(b.unitId)) ||
        (c.from.includes(b.unitId) && c.to.includes(a.unitId))),
  );
  if (rename) return '│';
  const reparent = changes.find(
    (c) =>
      c.kind === 'reparent' &&
      c.year === b.vf &&
      (c.from.includes(a.unitId) || c.to.includes(a.unitId) || true),
  );
  // Only show ⇢ between lineage name blocks when a rename didn't apply and years abut
  // with a reparent at the boundary involving either id — rare for same-level lineage.
  if (!rename && a.vt === b.vf) {
    const rp = changes.find((c) => c.kind === 'reparent' && c.year === b.vf);
    if (rp) return '⇢';
  }
  void reparent;
  return null;
}

export function NameLineageSwimlane({ lineage, changes, year, onSelectYear, onSelectUnit }: Props) {
  const sorted = [...lineage].sort(
    (a, b) => (a.vf ?? 0) - (b.vf ?? 0) || a.unitId.localeCompare(b.unitId),
  );
  const level = sorted[0]?.level ?? 'unit';
  const cursorLeft = ((Math.min(Math.max(year, ROW_START), ROW_END - 1) - ROW_START) / SPAN) * 100;

  return (
    <section
      className="name-lineage-swimlane"
      data-testid="name-lineage-swimlane"
      data-level={level}
    >
      <div className="swimlane-row-label">{levelLabel(level)}</div>
      <div className="swimlane-track" data-testid="swimlane-track">
        {sorted.map((seg, i) => {
          if (seg.vf == null || seg.vt == null) return null;
          const left = leftPct(seg.vf);
          const width = widthPct(seg.vf, seg.vt);
          if (width <= 0) return null;
          const active = seg.vf <= year && year < seg.vt;
          const next = sorted[i + 1];
          const conn =
            next && next.vf != null && seg.vt != null ? connectorBetween(seg, next, changes) : null;
          return (
            <div key={seg.unitId} className="swimlane-block-wrap">
              <button
                type="button"
                className={`swimlane-block${active ? ' is-active' : ''}`}
                style={{ left: `${left}%`, width: `${width}%` }}
                data-testid={`swimlane-block-${seg.unitId}`}
                data-name={seg.name}
                data-active={active ? 'true' : 'false'}
                title={`${seg.name} [${seg.vf}, ${seg.vt})`}
                onClick={() => {
                  onSelectUnit?.(seg.unitId);
                  if (seg.vf != null) onSelectYear?.(Math.max(seg.vf, ROW_START));
                }}
              >
                <span className="swimlane-block-label">{seg.name}</span>
              </button>
              {conn && next?.vf != null ? (
                <span
                  className="swimlane-connector"
                  style={{ left: `${leftPct(next.vf)}%` }}
                  data-testid={`swimlane-connector-${seg.unitId}-${next.unitId}`}
                  data-conn={conn}
                >
                  {conn}
                </span>
              ) : null}
            </div>
          );
        })}
        <div
          className="swimlane-cursor"
          style={{ left: `${cursorLeft}%` }}
          data-testid="swimlane-cursor"
          aria-hidden
        />
      </div>
      <div className="swimlane-axis">
        <span>{ROW_START}</span>
        <span>{ROW_END - 1}</span>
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

export default NameLineageSwimlane;
