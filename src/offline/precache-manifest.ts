/**
 * Pure precache manifest builder for Service Worker (DESIGN §15.6 / M6 6.4).
 * Covers app shell, era tables, entity index, and build-info.json; excludes
 * large .pmtiles archives (handled separately by 200 MB LRU cache) and
 * non-runtime artifacts.
 */

export const PRECACHE_DATA_FILES: readonly string[] = [
  'data/eras/eras.json',
  'data/eras/event-dates.json',
  'data/eras/months.json',
  'data/admin/unit-index.json',
  'build-info.json',
];

const PRECACHE_EXTENSIONS = /\.(?:html|js|mjs|css|woff2|woff|ttf|otf|svg|png|ico|webp)$/i;
const EXCLUDED_FILES = new Set(['sw.js', 'sw-precache.json', 'review-summary.json', 'sitemap.xml']);
const STATIC_SUMMARY_PREFIXES = ['place/', 'regime/', 'story/'] as const;

export function shouldPrecacheAsset(fileName: string): boolean {
  const normalized = fileName.replace(/^\.?\//, '');
  if (!normalized || EXCLUDED_FILES.has(normalized) || normalized.startsWith('.vite/'))
    return false;
  if (
    normalized.endsWith('.map') ||
    normalized.endsWith('.pmtiles') ||
    normalized.endsWith('.zip')
  ) {
    return false;
  }
  if (normalized === 'index.html' || normalized === 'build-info.json') return true;
  if (normalized.startsWith('data/')) return false;
  if (STATIC_SUMMARY_PREFIXES.some((prefix) => normalized.startsWith(prefix))) return false;
  return PRECACHE_EXTENSIONS.test(normalized);
}

export function buildPrecacheList(
  bundleFileNames: readonly string[],
  extraDataFiles: readonly string[] = PRECACHE_DATA_FILES,
): string[] {
  const set = new Set<string>(['./', 'index.html']);
  for (const fileName of bundleFileNames) {
    const normalized = fileName.replace(/^\.?\//, '');
    if (shouldPrecacheAsset(normalized)) {
      set.add(normalized);
    }
  }
  for (const dataFile of extraDataFiles) {
    const normalized = dataFile.replace(/^\.?\//, '');
    if (normalized && !normalized.endsWith('.pmtiles')) {
      set.add(normalized);
    }
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b));
}

/**
 * Deterministic short FNV-1a 32-bit hash for cache versioning (zero Node crypto dependency).
 */
export function computePrecacheVersion(entries: readonly string[], commit: string): string {
  const shortCommit = (commit || 'dev').replace(/[^a-zA-Z0-9]/g, '').slice(0, 8) || 'dev';
  let hash = 0x811c9dc5;
  const payload = entries.join('\n');
  for (let i = 0; i < payload.length; i += 1) {
    hash ^= payload.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `chm-v1-${shortCommit}-${hash.toString(16).padStart(8, '0')}`;
}
