import { Suspense, useEffect, useState } from 'react';
import { ErrorBoundary } from '@/app/ErrorBoundary';
import { createRetryableLazy } from '@/app/retryable-lazy';

const OfflineBanner = createRetryableLazy(() =>
  import('@/offline/OfflineBanner').then((m) => ({ default: m.OfflineBanner })),
);
const SwUpdateNotice = createRetryableLazy(() =>
  import('@/offline/SwUpdateNotice').then((m) => ({ default: m.SwUpdateNotice })),
);

const SW_UPDATE_EVENT_NAME = 'chm:sw-update-available';

/**
 * 离线横幅与 Service Worker 更新提示的按需懒加载容器：
 * 正常在线访问且无版本更新时不加载任何离线 UI 模块。
 */
export function AppStatusBanners() {
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean'
      ? navigator.onLine
      : true,
  );
  const [swUpdateAvailable, setSwUpdateAvailable] = useState(false);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    const onSwUpdate = () => setSwUpdateAvailable(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener(SW_UPDATE_EVENT_NAME, onSwUpdate);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener(SW_UPDATE_EVENT_NAME, onSwUpdate);
    };
  }, []);

  return (
    <>
      {!isOnline ? (
        <ErrorBoundary title="离线状态提示加载失败" variant="inline" resetKey="offline">
          <Suspense fallback={null}>
            <OfflineBanner />
          </Suspense>
        </ErrorBoundary>
      ) : null}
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
