/**
 * Production Service Worker registration scoped strictly to site base path (M6 6.4).
 * TR-207 (P1-3): distinguish first install vs version upgrade on controllerchange;
 * notify page for an optional dismissible refresh prompt without forced reload.
 */

export const SW_UPDATE_EVENT = 'chm:sw-update-available';

export type SwRegistrationOptions = {
  baseUrl?: string;
  origin?: string;
  isProd?: boolean;
  onUpdateAvailable?: () => void;
};

export function resolveSwRegistrationPaths(
  baseUrl: string,
  origin: string,
): {
  scriptUrl: string;
  scope: string;
} {
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  const scopeUrl = new URL(normalizedBase, origin);
  const scriptUrl = new URL('sw.js', scopeUrl);
  return {
    scriptUrl: scriptUrl.href,
    scope: scopeUrl.pathname,
  };
}

function collectLoadedScopedAssets(scopePathname: string, origin: string): string[] {
  if (typeof performance === 'undefined' || typeof performance.getEntriesByType !== 'function') {
    return [];
  }
  const seen = new Set<string>();
  const prefix = `${scopePathname}assets/`;
  for (const entry of performance.getEntriesByType('resource')) {
    if (!entry || typeof entry.name !== 'string') continue;
    try {
      const parsed = new URL(entry.name);
      if (parsed.origin !== origin) continue;
      if (!parsed.pathname.startsWith(prefix)) continue;
      if (parsed.pathname.endsWith('.map') || parsed.pathname.endsWith('.pmtiles')) continue;
      seen.add(parsed.href);
    } catch {
      // Ignore malformed entry URLs.
    }
  }
  return Array.from(seen);
}

function notifySwWarmUsedAssets(
  worker: ServiceWorker | null | undefined,
  scopePathname: string,
  origin: string,
): void {
  if (!worker) return;
  const urls = collectLoadedScopedAssets(scopePathname, origin);
  if (urls.length === 0) return;
  try {
    worker.postMessage({ type: 'CHM_WARM_USED_ASSETS', urls });
  } catch {
    // Ignore postMessage failures safely.
  }
}

export function registerServiceWorker(
  opts: SwRegistrationOptions = {},
): Promise<ServiceWorkerRegistration | null> {
  const isProd = opts.isProd ?? import.meta.env.PROD;
  if (!isProd) return Promise.resolve(null);
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return Promise.resolve(null);
  }
  if (!('serviceWorker' in navigator)) return Promise.resolve(null);

  const baseUrl = opts.baseUrl ?? import.meta.env.BASE_URL ?? '/';
  const origin = opts.origin ?? window.location.origin;
  const { scriptUrl, scope } = resolveSwRegistrationPaths(baseUrl, origin);
  let hasController = Boolean(navigator.serviceWorker.controller);
  let notified = false;

  return navigator.serviceWorker
    .register(scriptUrl, { scope })
    .then((registration) => {
      const warmCurrent = () => {
        const target = navigator.serviceWorker.controller ?? registration.active;
        notifySwWarmUsedAssets(target, scope, origin);
      };
      const onControllerChange = () => {
        warmCurrent();
        if (!hasController) {
          hasController = true;
          return;
        }
        if (notified) return;
        notified = true;
        if (typeof navigator.serviceWorker.removeEventListener === 'function') {
          navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
        }
        opts.onUpdateAvailable?.();
        if (typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
          window.dispatchEvent(new CustomEvent(SW_UPDATE_EVENT));
        }
      };
      if (registration.active) {
        warmCurrent();
      }
      navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);
      registration.addEventListener('updatefound', () => {
        const installing = registration.installing;
        if (!installing) return;
        installing.addEventListener('statechange', () => {
          if (installing.state === 'activated') {
            warmCurrent();
          }
        });
      });
      return registration;
    })
    .catch(() => null);
}
