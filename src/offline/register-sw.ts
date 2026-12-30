/**
 * Production Service Worker registration scoped strictly to site base path (M6 6.4).
 */

export type SwRegistrationOptions = {
  baseUrl?: string;
  origin?: string;
  isProd?: boolean;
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

  return navigator.serviceWorker
    .register(scriptUrl, { scope })
    .then((registration) => {
      registration.addEventListener('updatefound', () => {
        const installing = registration.installing;
        if (!installing) return;
        installing.addEventListener('statechange', () => {
          if (installing.state === 'activated') {
            // New SW activated cleanly; old precaches were purged in activate handler.
          }
        });
      });
      return registration;
    })
    .catch(() => null);
}
