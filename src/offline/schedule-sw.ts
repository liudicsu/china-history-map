export type RegisterSwImporter = () => Promise<{
  registerServiceWorker: () => Promise<ServiceWorkerRegistration | null>;
}>;

export interface ScheduleSwOptions {
  isProd?: boolean;
  importer?: RegisterSwImporter;
  onError?: (error: unknown) => void;
}

/**
 * 在页面 load 之后延迟动态导入并注册 Service Worker，不阻塞首屏入口包体积与渲染瀑布；
 * 动态 import 失败时由 .catch() 静默兜底并返回 null。
 */
export function scheduleServiceWorkerRegistration(
  options: ScheduleSwOptions = {},
): Promise<ServiceWorkerRegistration | null> {
  const isProd = options.isProd ?? import.meta.env.PROD;
  if (!isProd) return Promise.resolve(null);
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return Promise.resolve(null);
  }
  if (!('serviceWorker' in navigator)) return Promise.resolve(null);

  const importer = options.importer ?? (() => import('@/offline/register-sw'));
  const run = () =>
    Promise.resolve()
      .then(importer)
      .then((m) => m.registerServiceWorker())
      .catch((error: unknown) => {
        options.onError?.(error);
        return null;
      });

  if (typeof document !== 'undefined' && document.readyState === 'complete') {
    return run();
  }

  return new Promise((resolve) => {
    window.addEventListener(
      'load',
      () => {
        void run().then(resolve);
      },
      { once: true },
    );
  });
}
