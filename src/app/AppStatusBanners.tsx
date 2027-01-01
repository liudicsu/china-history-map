import { Suspense, useEffect, useState } from 'react';
import { ErrorBoundary } from '@/app/ErrorBoundary';
import { createRetryableLazy } from '@/app/retryable-lazy';
import { OfflineBanner } from '@/offline/OfflineBanner';

const SwUpdateNotice = createRetryableLazy(() =>
  import('@/offline/SwUpdateNotice').then((m) => ({ default: m.SwUpdateNotice })),
);

const SW_UPDATE_EVENT_NAME = 'chm:sw-update-available';

/**
 * 离线横幅与 Service Worker 更新提示容器：
 * - OfflineBanner 必须静态随入口包预缓存，确保断网瞬间与离线刷新时无需联网即可立即显示；
 * - SwUpdateNotice 仅在联网检测到新版本时按需懒加载。
 */
export function AppStatusBanners() {
  const [swUpdateAvailable, setSwUpdateAvailable] = useState(false);

  useEffect(() => {
    const onSwUpdate = () => setSwUpdateAvailable(true);
    window.addEventListener(SW_UPDATE_EVENT_NAME, onSwUpdate);
    return () => {
      window.removeEventListener(SW_UPDATE_EVENT_NAME, onSwUpdate);
    };
  }, []);

  return (
    <>
      <OfflineBanner />
      {swUpdateAvailable ? (
        <ErrorBoundary title="更新提示加载失败" variant="inline" resetKey="sw-update">
          <Suspense fallback={null}>
            <SwUpdateNotice initialVisible />
          </Suspense>
        </ErrorBoundary>
      ) : null}
    </>
  );
}
