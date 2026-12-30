import type { UnitIndex } from '@/map/unit-index';
import { normalizeCompareSubModeForViewport } from '@/mobile/layout-model';
import { useIsMobile } from '@/mobile/useIsMobile';
import { useMapCommands } from '@/store/map-commands';
import { useEffect } from 'react';
import { CompareBar } from './CompareBar';
import { DiffPanel } from './DiffPanel';
import { SideBySide } from './SideBySide';
import { SwipeOverlay } from './SwipeOverlay';
import { useCompareSession } from './store';
import './compare.css';

type Props = {
  index: UnitIndex | null;
  onClose: () => void;
};

export function CompareShell({ index, onClose }: Props) {
  const isMobile = useIsMobile();
  const cmp = useCompareSession((s) => s.cmp);
  const setCmp = useCompareSession((s) => s.setCmp);
  const yearA = useCompareSession((s) => s.yearA);
  const yearB = useCompareSession((s) => s.yearB);
  const go = useMapCommands((s) => s.go);
  const setCompareGhostYear = useMapCommands((s) => s.setCompareGhostYear);

  const effectiveCmp = normalizeCompareSubModeForViewport(cmp, isMobile);

  // DESIGN §14: mobile only offers swipe curtain and admin diff, never side-by-side.
  useEffect(() => {
    if (effectiveCmp !== cmp) setCmp(effectiveCmp);
  }, [effectiveCmp, cmp, setCmp]);

  // Ghost / diff: main map follows B; swipe/side own dual maps.
  useEffect(() => {
    if (effectiveCmp === 'swipe' || effectiveCmp === 'side') return;
    go({ year: yearB });
  }, [effectiveCmp, yearB, go]);

  useEffect(() => {
    if (effectiveCmp === 'ghost') {
      setCompareGhostYear(yearA);
      return () => setCompareGhostYear(null);
    }
    setCompareGhostYear(null);
    return () => setCompareGhostYear(null);
  }, [effectiveCmp, yearA, setCompareGhostYear]);

  const dual = effectiveCmp === 'swipe' || effectiveCmp === 'side';

  return (
    <div
      className={`compare-shell${dual ? ' compare-shell-dual' : ''}`}
      data-testid="compare-shell"
      data-cmp={effectiveCmp}
    >
      <CompareBar onClose={onClose} />
      {effectiveCmp === 'swipe' ? <SwipeOverlay /> : null}
      {effectiveCmp === 'side' ? <SideBySide /> : null}
      {effectiveCmp === 'ghost' ? (
        <div className="compare-ghost-legend" data-testid="compare-ghost-legend">
          幽灵边界：底图为 B={yearB}；A={yearA}{' '}
          的既有疆域/政区轮廓以朱红虚线叠加（缺线划单元宁缺，不新造面）。
        </div>
      ) : null}
      {effectiveCmp === 'diff' ? <DiffPanel index={index} /> : null}
    </div>
  );
}
