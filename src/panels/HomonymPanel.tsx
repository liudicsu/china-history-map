import { MVP_RANGE } from '@/config';
import type { HomonymHit, SamePlaceDifferentName } from '@/workers/lookup-types';

type Props = {
  name: string;
  homonyms: HomonymHit[];
  samePlace: SamePlaceDifferentName[];
  onOpenEntity?: (id: string) => void;
};

function intersectsMvp(vf: number | null, vt: number | null): boolean {
  if (vf == null || vt == null) return false;
  return vf < MVP_RANGE[1] && vt > MVP_RANGE[0];
}

export function HomonymPanel({ name, homonyms, samePlace, onOpenEntity }: Props) {
  const inRange = homonyms.filter((h) => intersectsMvp(h.vf, h.vt));
  const outOfRange = homonyms.filter((h) => !intersectsMvp(h.vf, h.vt));

  return (
    <section className="homonym-panel" data-testid="homonym-panel" data-name={name}>
      <h3>同名异地</h3>
      {inRange.length === 0 && outOfRange.length === 0 ? (
        <p className="panel-empty" data-testid="homonym-empty">
          未发现同名异地实体
        </p>
      ) : null}
      {inRange.length > 0 ? (
        <ul data-testid="homonym-in-range">
          {inRange.map((h) => (
            <li key={h.unitId}>
              <button
                type="button"
                data-unit-id={h.unitId}
                onClick={() => onOpenEntity?.(h.unitId)}
              >
                {h.name}
                {h.modernName ? `（今${h.modernName}）` : ''}
                {h.vf != null && h.vt != null ? ` · ${h.vf}–${h.vt - 1}` : ''}
                {h.seat ? ` · ${h.seat.lng.toFixed(2)},${h.seat.lat.toFixed(2)}` : ''}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="panel-empty" data-testid="homonym-outside-hint">
          区间外：MVP [{MVP_RANGE[0]}, {MVP_RANGE[1]}) 内无其他同名异地存续
          {outOfRange.length > 0 ? `（另有 ${outOfRange.length} 条窗外记录）` : ''}
        </p>
      )}
      <h3>同地异名</h3>
      {samePlace.length === 0 ? (
        <p className="panel-empty">无同治所异名（附郭等）</p>
      ) : (
        <ul data-testid="same-place-list">
          {samePlace.map((s) => (
            <li key={s.unitId}>
              <button
                type="button"
                data-unit-id={s.unitId}
                onClick={() => onOpenEntity?.(s.unitId)}
              >
                {s.name}
                {s.vf != null && s.vt != null ? ` · ${s.vf}–${s.vt - 1}` : ''}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default HomonymPanel;
