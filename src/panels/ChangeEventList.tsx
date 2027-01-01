import type { DerivedChange } from '@/workers/lookup-types';
import { derivedFromLabel } from './panel-sources';

type Props = {
  changes: DerivedChange[];
  onSelectYear?: (year: number) => void;
};

export function ChangeEventList({ changes, onSelectYear }: Props) {
  if (changes.length === 0) {
    return (
      <div className="change-event-list" data-testid="change-event-list" data-empty="true">
        <p className="panel-empty">无已推导的改名/改隶事件（宁少勿多，不生造析置省并）。</p>
      </div>
    );
  }
  return (
    <ul className="change-event-list" data-testid="change-event-list">
      {changes.map((c) => (
        <li key={c.id}>
          <button
            type="button"
            className="change-chip"
            data-testid={`change-chip-${c.kind}-${c.year}`}
            data-kind={c.kind}
            onClick={() => onSelectYear?.(c.year)}
          >
            <span className="change-chip-year">{c.year}</span>
            <span className="change-chip-kind">{c.kind === 'rename' ? '改名' : '改隶'}</span>
            <span className="change-chip-note">
              {c.note ?? (c.kind === 'rename' ? '改名' : '改隶')}
            </span>
            <span className="change-chip-derived">{derivedFromLabel(c.derivedFrom)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

export default ChangeEventList;
