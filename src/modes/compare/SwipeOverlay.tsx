import { useCallback, useRef, useState, type KeyboardEvent } from 'react';
import { CompareMapPane, type CompareCamera } from './CompareMapPane';
import { useCompareSession } from './store';

export function formatSwipeValueText(yearA: number, yearB: number, pos: number): string {
  const pct = Math.round(pos * 100);
  return `左侧 ${yearA} 年占 ${pct}%，右侧 ${yearB} 年占 ${100 - pct}%`;
}

export function handleSwipeSliderKey(
  event: Pick<KeyboardEvent<HTMLDivElement>, 'key' | 'preventDefault' | 'stopPropagation'>,
  actions: { nudgePos: (delta: number) => void; setPos: (pos: number) => void },
): boolean {
  switch (event.key) {
    case 'ArrowLeft':
      event.preventDefault();
      event.stopPropagation();
      actions.nudgePos(-0.05);
      return true;
    case 'ArrowRight':
      event.preventDefault();
      event.stopPropagation();
      actions.nudgePos(0.05);
      return true;
    case 'PageDown':
      event.preventDefault();
      event.stopPropagation();
      actions.nudgePos(-0.1);
      return true;
    case 'PageUp':
      event.preventDefault();
      event.stopPropagation();
      actions.nudgePos(0.1);
      return true;
    case 'Home':
      event.preventDefault();
      event.stopPropagation();
      actions.setPos(0);
      return true;
    case 'End':
      event.preventDefault();
      event.stopPropagation();
      actions.setPos(1);
      return true;
    default:
      return false;
  }
}

/** Dual MapLibre maps + CSS clip; handle ←/→ ±5%, PageUp/PageDown ±10%, Home/End 0%/100% (DESIGN §7.2). */
export function SwipeOverlay() {
  const pos = useCompareSession((s) => s.pos);
  const yearA = useCompareSession((s) => s.yearA);
  const yearB = useCompareSession((s) => s.yearB);
  const setPos = useCompareSession((s) => s.setPos);
  const nudgePos = useCompareSession((s) => s.nudgePos);
  const dragging = useRef(false);
  const [camera, setCamera] = useState<CompareCamera | null>(null);

  const onKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      handleSwipeSliderKey(event, { nudgePos, setPos });
    },
    [nudgePos, setPos],
  );

  const clientToPos = (clientX: number, el: HTMLElement) => {
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return pos;
    return Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
  };

  const pct = Math.round(pos * 100);
  const valueText = formatSwipeValueText(yearA, yearB, pos);

  return (
    <div className="compare-swipe" data-testid="compare-swipe" aria-hidden={false}>
      <CompareMapPane
        year={yearB}
        className="compare-swipe-map compare-swipe-map-b"
        testId="compare-swipe-map-b"
        label={`B ${yearB}`}
        camera={camera}
        onCamera={setCamera}
      />
      <div
        className="compare-swipe-map-a-wrap"
        data-testid="compare-swipe-clip"
        style={{ clipPath: `inset(0 ${((1 - pos) * 100).toFixed(3)}% 0 0)` }}
      >
        <CompareMapPane
          year={yearA}
          className="compare-swipe-map compare-swipe-map-a"
          testId="compare-swipe-map-a"
          label={`A ${yearA}`}
          interactive={false}
          camera={camera}
          onCamera={setCamera}
        />
      </div>
      <div
        className="compare-swipe-handle"
        data-testid="compare-swipe-handle"
        role="slider"
        tabIndex={0}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-valuetext={valueText}
        aria-label="卷帘拖柄"
        style={{ left: `${pos * 100}%` }}
        onKeyDown={onKeyDown}
        onPointerDown={(event) => {
          dragging.current = true;
          (event.target as HTMLElement).setPointerCapture(event.pointerId);
          const root = (event.currentTarget.parentElement as HTMLElement) ?? event.currentTarget;
          setPos(clientToPos(event.clientX, root));
        }}
        onPointerMove={(event) => {
          if (!dragging.current) return;
          const root = (event.currentTarget.parentElement as HTMLElement) ?? event.currentTarget;
          setPos(clientToPos(event.clientX, root));
        }}
        onPointerUp={() => {
          dragging.current = false;
        }}
      >
        <div className="compare-swipe-badges">
          <span data-testid="compare-swipe-badge-a">A {yearA}</span>
          <span data-testid="compare-swipe-badge-b">B {yearB}</span>
        </div>
      </div>
    </div>
  );
}
