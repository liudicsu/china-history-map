import { useIsMobile } from '@/mobile/useIsMobile';
import { isCompareSubModeAllowedOnMobile } from '@/mobile/layout-model';
import { useCompareSession } from './store';
import type { CompareSubMode } from './types';

const SUBS: Array<{ id: CompareSubMode; label: string; desktopOnly?: boolean }> = [
  { id: 'swipe', label: '卷帘' },
  { id: 'side', label: '并排', desktopOnly: true },
  { id: 'ghost', label: '幽灵', desktopOnly: true },
  { id: 'diff', label: '政区差异' },
];

type Props = { onClose: () => void };

export function CompareBar({ onClose }: Props) {
  const isMobile = useIsMobile();
  const yearA = useCompareSession((s) => s.yearA);
  const yearB = useCompareSession((s) => s.yearB);
  const cmp = useCompareSession((s) => s.cmp);
  const cameraSync = useCompareSession((s) => s.cameraSync);
  const setYearA = useCompareSession((s) => s.setYearA);
  const setYearB = useCompareSession((s) => s.setYearB);
  const swapYears = useCompareSession((s) => s.swapYears);
  const setCmp = useCompareSession((s) => s.setCmp);
  const setCameraSync = useCompareSession((s) => s.setCameraSync);

  const visibleSubs = isMobile ? SUBS.filter((s) => isCompareSubModeAllowedOnMobile(s.id)) : SUBS;

  return (
    <div className="compare-bar" data-testid="compare-bar">
      <label>
        A{' '}
        <input
          data-testid="compare-year-a"
          type="number"
          value={yearA}
          onChange={(e) => setYearA(Number(e.target.value))}
        />
      </label>
      <button type="button" data-testid="compare-swap" aria-label="交换 A/B" onClick={swapYears}>
        ⇄
      </button>
      <label>
        B{' '}
        <input
          data-testid="compare-year-b"
          type="number"
          value={yearB}
          onChange={(e) => setYearB(Number(e.target.value))}
        />
      </label>
      <div className="compare-submodes" role="tablist" aria-label="对比子模式">
        {visibleSubs.map((s) => (
          <button
            key={s.id}
            type="button"
            role="tab"
            data-testid={`compare-mode-${s.id}`}
            data-desktop-only={s.desktopOnly ? 'true' : undefined}
            aria-pressed={cmp === s.id}
            onClick={() => setCmp(s.id)}
          >
            {s.label}
          </button>
        ))}
      </div>
      {!isMobile && cmp === 'side' ? (
        <label>
          <input
            type="checkbox"
            checked={cameraSync}
            data-testid="compare-camera-sync"
            onChange={(e) => setCameraSync(e.target.checked)}
          />{' '}
          相机同步
        </label>
      ) : null}
      <button type="button" data-testid="compare-close" onClick={onClose}>
        关闭
      </button>
    </div>
  );
}
