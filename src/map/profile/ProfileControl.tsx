import { Suspense } from 'react';
import { DoubtBadge } from '@/app/DoubtBadge';
import { ErrorBoundary } from '@/app/ErrorBoundary';
import { createRetryableLazy } from '@/app/retryable-lazy';
import { findDoubtForEntity, useReviewDoubt, type ReviewDoubtItem } from '@/data/review-doubt';
import type { ProfileSeries } from './sample';

const ElevationProfile = createRetryableLazy(() =>
  import('../../charts/ElevationProfile').then((m) => ({ default: m.ElevationProfile })),
);

export function ProfileControl({
  active,
  vertexCount,
  series,
  hoverT,
  onToggle,
  onClear,
  onHoverT,
  busy,
  error,
  selectedPass = null,
  doubtMap,
}: {
  active: boolean;
  vertexCount: number;
  series: ProfileSeries | null;
  hoverT: number | null;
  onToggle: () => void;
  onClear: () => void;
  onHoverT: (t: number | null) => void;
  busy: boolean;
  error: string | null;
  selectedPass?: { id: string; name: string } | null;
  doubtMap?: ReadonlyMap<string, ReviewDoubtItem>;
}) {
  const resolvedDoubtMap = useReviewDoubt(doubtMap);
  const passDoubt = selectedPass ? findDoubtForEntity(resolvedDoubtMap, selectedPass.id) : null;
  return (
    <div className="profile-control" data-testid="profile-control">
      <div className="profile-control-row">
        <button
          type="button"
          className="profile-tool-btn"
          data-testid="profile-tool-btn"
          aria-pressed={active}
          aria-keyshortcuts="P"
          title="剖面工具（P）"
          onClick={onToggle}
        >
          剖面
        </button>
        {active || vertexCount > 0 ? (
          <button
            type="button"
            className="profile-clear-btn"
            data-testid="profile-clear-btn"
            onClick={onClear}
          >
            清除
          </button>
        ) : null}
      </div>
      {active ? (
        <p className="profile-hint" data-testid="profile-hint">
          {vertexCount < 2
            ? `在地图上点击选点（已选 ${vertexCount}）`
            : busy
              ? '正在采样高程…'
              : '可继续加点；Esc 退出'}
        </p>
      ) : null}
      {passDoubt ? <DoubtBadge item={passDoubt} compact /> : null}
      {error ? (
        <p className="profile-error" data-testid="profile-error">
          {error}
        </p>
      ) : null}
      {series && series.samples.length >= 2 ? (
        <ErrorBoundary
          title="地形剖面面板加载失败"
          variant="overlay"
          resetKey={`${series.samples.length}:${series.samples[series.samples.length - 1]?.distanceM ?? 0}`}
          onDismiss={onClear}
        >
          <Suspense fallback={null}>
            <ElevationProfile
              samples={series.samples}
              annotations={series.annotations}
              hoverT={hoverT}
              onHoverT={onHoverT}
              width={320}
              height={150}
              className="profile-chart"
            />
          </Suspense>
        </ErrorBoundary>
      ) : null}
    </div>
  );
}
