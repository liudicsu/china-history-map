import type { LookupStore } from '@/workers/lookup-types';
import { useMapCommands } from '@/store/map-commands';
import { useEffect } from 'react';
import { CompareBar } from './CompareBar';
import { DiffPanel } from './DiffPanel';
import { SideBySide } from './SideBySide';
import { SwipeOverlay } from './SwipeOverlay';
import { useCompareSession } from './store';
import './compare.css';

type Props = {
  store: LookupStore | null;
  onClose: () => void;
};

export function CompareShell({ store, onClose }: Props) {
  const cmp = useCompareSession((s) => s.cmp);
  const yearA = useCompareSession((s) => s.yearA);
  const yearB = useCompareSession((s) => s.yearB);
  const go = useMapCommands((s) => s.go);
  const setCompareGhostYear = useMapCommands((s) => s.setCompareGhostYear);

  // Ghost / diff: main map follows B; swipe/side own dual maps.
  useEffect(() => {
    if (cmp === 'swipe' || cmp === 'side') return;
    go({ year: yearB });
  }, [cmp, yearB, go]);

  useEffect(() => {
    if (cmp === 'ghost') {
      setCompareGhostYear(yearA);
      return () => setCompareGhostYear(null);
    }
    setCompareGhostYear(null);
    return () => setCompareGhostYear(null);
  }, [cmp, yearA, setCompareGhostYear]);

  const dual = cmp === 'swipe' || cmp === 'side';

  return (
    <div
      className={`compare-shell${dual ? ' compare-shell-dual' : ''}`}
      data-testid="compare-shell"
      data-cmp={cmp}
    >
      <CompareBar onClose={onClose} />
      {cmp === 'swipe' ? <SwipeOverlay /> : null}
      {cmp === 'side' ? <SideBySide /> : null}
      {cmp === 'ghost' ? (
        <div className="compare-ghost-legend" data-testid="compare-ghost-legend">
          幽灵边界：底图为 B={yearB}；A={yearA}{' '}
          的既有疆域/政区轮廓以朱红虚线叠加（缺线划单元宁缺，不新造面）。
        </div>
      ) : null}
      {cmp === 'diff' ? <DiffPanel store={store} /> : null}
    </div>
  );
}
