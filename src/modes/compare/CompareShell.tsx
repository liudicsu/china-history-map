import type { LookupStore } from '@/workers/lookup-types';
import { useMapCommands } from '@/store/map-commands';
import { useEffect } from 'react';
import { CompareBar } from './CompareBar';
import { DiffPanel } from './DiffPanel';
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

  // Ghost / diff / default map year follows B; swipe keeps B visible under handle.
  useEffect(() => {
    if (cmp === 'side') return;
    go({ year: yearB });
  }, [cmp, yearB, go]);

  return (
    <div className="compare-shell" data-testid="compare-shell">
      <CompareBar onClose={onClose} />
      {cmp === 'swipe' ? <SwipeOverlay /> : null}
      {cmp === 'side' ? (
        <div className="compare-side" data-testid="compare-side">
          <div className="compare-side-pane" data-testid="compare-side-a">
            <strong>A {yearA}</strong>
            <p>左图例（共享底图；并排以年份标牌区分）。可解锁相机同步。</p>
            <button type="button" onClick={() => go({ year: yearA })}>
              地图跳到 A 年
            </button>
          </div>
          <div className="compare-side-pane" data-testid="compare-side-b">
            <strong>B {yearB}</strong>
            <p>右图例。支持「同年两地」：先设 A=B，再各自定位。</p>
            <button type="button" onClick={() => go({ year: yearB })}>
              地图跳到 B 年
            </button>
          </div>
        </div>
      ) : null}
      {cmp === 'ghost' ? (
        <div className="compare-ghost-legend" data-testid="compare-ghost-legend">
          幽灵边界：地图为 B={yearB}；A={yearA} 边界以朱红虚线示意（本票不新造政区面；有 dissolve
          面时再叠真实轮廓）。
        </div>
      ) : null}
      {cmp === 'diff' ? <DiffPanel store={store} /> : null}
    </div>
  );
}
