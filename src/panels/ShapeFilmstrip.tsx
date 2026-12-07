import type { LineageSegment } from '@/workers/lookup-types';
import { faceExistsForUnit } from './load-lookup-store';
import type { DissolveFace } from '@/workers/lookup-types';

type Props = {
  lineage: LineageSegment[];
  year: number;
  faces: readonly DissolveFace[];
  onSelectYear?: (year: number) => void;
};

export function ShapeFilmstrip({ lineage, year, faces, onSelectYear }: Props) {
  const sorted = [...lineage].sort((a, b) => (a.vf ?? 0) - (b.vf ?? 0));
  if (sorted.length === 0) {
    return (
      <div className="shape-filmstrip" data-testid="shape-filmstrip" data-empty="true">
        <p className="panel-empty">无谱系版本可展示边界缩略</p>
      </div>
    );
  }
  return (
    <ul className="shape-filmstrip" data-testid="shape-filmstrip">
      {sorted.map((seg) => {
        const mid =
          seg.vf != null && seg.vt != null ? Math.min(seg.vt - 1, Math.max(seg.vf, year)) : year;
        const probe = seg.vf != null ? seg.vf : year;
        const hasFace = faceExistsForUnit(faces, seg.unitId, probe);
        const active = seg.vf != null && seg.vt != null && seg.vf <= year && year < seg.vt;
        return (
          <li key={seg.unitId}>
            <button
              type="button"
              className={`shape-thumb${active ? ' is-active' : ''}${hasFace ? '' : ' is-seat-only'}`}
              data-testid={`shape-thumb-${seg.unitId}`}
              data-face={hasFace ? 'true' : 'false'}
              title={hasFace ? `${seg.name} 有溶解面` : `${seg.name} 仅治所点`}
              onClick={() => {
                if (seg.vf != null) onSelectYear?.(seg.vf);
              }}
            >
              <span className="shape-thumb-icon" aria-hidden>
                {hasFace ? '▢' : '◉'}
              </span>
              <span className="shape-thumb-caption">{hasFace ? '面' : '仅治所点'}</span>
              <span className="shape-thumb-year">
                {seg.vf ?? '—'}
                {seg.name ? ` · ${seg.name}` : ''}
              </span>
            </button>
            {/* mid unused except for a11y year hint */}
            <span className="visually-hidden">{mid}</span>
          </li>
        );
      })}
    </ul>
  );
}

export default ShapeFilmstrip;
