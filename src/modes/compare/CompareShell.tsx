import type { UnitIndex } from '@/map/unit-index';
import { normalizeCompareSubModeForViewport } from '@/mobile/layout-model';
import { useIsMobile } from '@/mobile/useIsMobile';
import { TryExamples } from '@/onboarding/TryExamples';
import type { TryExample } from '@/onboarding/examples';
import { useMapCommands } from '@/store/map-commands';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { CompareBar } from './CompareBar';
import { DiffPanel } from './DiffPanel';
import { SideBySide } from './SideBySide';
import { SwipeOverlay } from './SwipeOverlay';
import { useCompareSession } from './store';
import { syncCompareSwipeOffset } from './compare-layout';
import './compare.css';

type Props = {
  index: UnitIndex | null;
  guidedOnboardingVisible?: boolean;
  onClose: () => void;
  onSelectExample?: (example: TryExample) => void;
};

export function CompareShell({
  index,
  guidedOnboardingVisible = false,
  onClose,
  onSelectExample,
}: Props) {
  const shellRef = useRef<HTMLDivElement>(null);
  const isMobile = useIsMobile();
  const cmp = useCompareSession((s) => s.cmp);
  const setCmp = useCompareSession((s) => s.setCmp);
  const yearA = useCompareSession((s) => s.yearA);
  const yearB = useCompareSession((s) => s.yearB);
  const openCompare = useCompareSession((s) => s.open);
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

  useLayoutEffect(() => {
    if ((effectiveCmp === 'swipe' || effectiveCmp === 'diff') && shellRef.current) {
      return syncCompareSwipeOffset(shellRef.current, {
        guidedBubble: guidedOnboardingVisible,
      });
    }
  }, [effectiveCmp, isMobile, guidedOnboardingVisible]);

  const dual = effectiveCmp === 'swipe' || effectiveCmp === 'side';

  const handleSelectExample = (example: TryExample) => {
    if (example.compare) {
      openCompare({
        yearA: example.compare.yearA,
        yearB: example.compare.yearB,
        cmp: normalizeCompareSubModeForViewport(example.compare.cmp, isMobile),
        pos: 0.5,
      });
    }
    onSelectExample?.(example);
  };

  return (
    <div
      ref={shellRef}
      className={`compare-shell${dual ? ' compare-shell-dual' : ''}`}
      data-testid="compare-shell"
      data-cmp={effectiveCmp}
    >
      <CompareBar onClose={onClose} />
      <TryExamples
        mode="compare"
        compact
        className="compare-try-bar"
        heading="试试看"
        onSelectExample={handleSelectExample}
      />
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
