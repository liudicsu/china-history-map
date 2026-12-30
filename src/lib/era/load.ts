import type { EraIndex, ErasData } from './index';

let cachedEraIndex: EraIndex | null = null;
let inflightEraPromise: Promise<EraIndex | null> | null = null;

export function getCachedEraIndex(): EraIndex | null {
  return cachedEraIndex;
}

export function resetEraIndexCacheForTest(): void {
  cachedEraIndex = null;
  inflightEraPromise = null;
}

export function loadEraIndex(baseUrl: string): Promise<EraIndex | null> {
  if (cachedEraIndex) return Promise.resolve(cachedEraIndex);
  if (inflightEraPromise) return inflightEraPromise;
  inflightEraPromise = Promise.all([
    fetch(`${baseUrl}data/eras/eras.json`).then((res) =>
      res.ok ? (res.json() as Promise<ErasData>) : null,
    ),
    import('./index'),
  ])
    .then(([data, mod]) => {
      if (!data || !Array.isArray(data.eras)) {
        inflightEraPromise = null;
        return null;
      }
      cachedEraIndex = mod.createEraIndex(data);
      return cachedEraIndex;
    })
    .catch(() => {
      inflightEraPromise = null;
      return null;
    });
  return inflightEraPromise;
}
