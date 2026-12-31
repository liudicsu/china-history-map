import {
  createElement,
  lazy,
  type ComponentProps,
  type ComponentType,
  type ElementType,
  type LazyExoticComponent,
  type ReactElement,
} from 'react';

const failedLoadRetries = new WeakMap<object, () => void>();
const failedLinks = new Set<HTMLLinkElement>();

if (typeof document !== 'undefined') {
  // Vite 会保留加载失败的预加载/样式 link；不移除会导致重试时跳过该资源。
  document.addEventListener(
    'error',
    (event) => {
      const target = event.target;
      if (
        target instanceof HTMLLinkElement &&
        (target.rel === 'stylesheet' || target.rel === 'modulepreload')
      ) {
        failedLinks.add(target);
      }
    },
    true,
  );
}

const pendingCssRetries = new Map<string, Promise<void>>();

function restoreFailedPreloadLinks(): Promise<void> {
  // Vite 会把已预加载过的 URL 记为 seen，重新 import 时不会再次加载失败的 CSS。
  // 因此重试时自行移除失败 link，并重新加载对应样式。
  for (const link of failedLinks) {
    link.remove();
    if (link.rel !== 'stylesheet' || pendingCssRetries.has(link.href)) continue;
    const href = link.href;
    const replacement = document.createElement('link');
    replacement.rel = 'stylesheet';
    replacement.crossOrigin = link.crossOrigin;
    replacement.href = href;
    if (link.nonce) replacement.nonce = link.nonce;
    const promise = new Promise<void>((resolve, reject) => {
      replacement.addEventListener('load', () => resolve(), { once: true });
      replacement.addEventListener(
        'error',
        () => reject(new Error(`Unable to preload CSS for ${href}`)),
        { once: true },
      );
    }).finally(() => {
      pendingCssRetries.delete(href);
    });
    // 避免在尚未等待时产生未处理的 rejection；实际错误由下方 allSettled 处理。
    void promise.catch(() => undefined);
    pendingCssRetries.set(href, promise);
    document.head.appendChild(replacement);
  }
  failedLinks.clear();

  const promises = Array.from(pendingCssRetries.values());
  return Promise.allSettled(promises).then((results) => {
    for (const result of results) {
      if (result.status === 'rejected') throw result.reason;
    }
  });
}

/** 重建抛出该错误的失败懒加载组件；React.lazy 本身会永久缓存 rejected Promise。 */
export function resetFailedLazy(error: unknown): void {
  if (typeof error === 'object' && error !== null) {
    const reset = failedLoadRetries.get(error);
    if (reset) reset();
  }
}

// React 的 lazy 类型本身使用 any 约束来兼容任意组件 props。
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function createRetryableLazy<T extends ComponentType<any>>(
  load: () => Promise<{ default: T }>,
): (props: ComponentProps<T>) => ReactElement {
  type Entry = {
    Component: LazyExoticComponent<T>;
    failed: boolean;
    retry: boolean;
  };

  const createEntry = (): Entry => {
    const entry: Entry = {
      failed: false,
      retry: false,
      Component: lazy(async () => {
        try {
          if (!entry.retry) return await load();
          const [moduleResult, cssResult] = await Promise.allSettled([
            Promise.resolve().then(load),
            restoreFailedPreloadLinks(),
          ]);
          if (moduleResult.status === 'rejected') throw moduleResult.reason;
          if (cssResult.status === 'rejected') throw cssResult.reason;
          return moduleResult.value;
        } catch (error) {
          entry.failed = true;
          if (typeof error === 'object' && error !== null) {
            failedLoadRetries.set(error, () => {
              if (current !== entry || !entry.failed) return;
              current = createEntry();
              current.retry = true;
            });
          }
          throw error;
        }
      }),
    };
    return entry;
  };

  let current = createEntry();

  return function RetryableLazy(props: ComponentProps<T>): ReactElement {
    return createElement(current.Component as ElementType, props as object);
  };
}
