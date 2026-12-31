/**
 * Pure precache manifest builder for Service Worker (DESIGN §15.6 / M6 6.4).
 * Covers app shell (entry JS/CSS + static shell fonts/icons), era tables,
 * entity index, core JSON runtime data, and build-info.json.
 * Excludes large lazy JS chunks (cached on-demand at runtime), static summary
 * pages (/place/, /regime/, /story/, sitemap.xml), and large .pmtiles archives
 * (handled separately by versioned 200 MB LRU cache).
 */

export const PRECACHE_DATA_FILES: readonly string[] = [
  'data/eras/eras.json',
  'data/eras/event-dates.json',
  'data/eras/months.json',
  'data/admin/unit-index.json',
  'data/core/territory-hand.json',
  'data/core/stories.json',
  'data/core/lessons.json',
  'data/core/review-doubt.json',
  'build-info.json',
];

const PRECACHE_EXTENSIONS = /\.(?:html|js|mjs|css|woff2|woff|ttf|otf|svg|png|ico|webp)$/i;
const SHELL_STATIC_ASSET_EXTENSIONS = /\.(?:woff2|woff|ttf|otf|svg|png|ico|webp)$/i;
const EXCLUDED_FILES = new Set(['sw.js', 'sw-precache.json', 'review-summary.json', 'sitemap.xml']);
const STATIC_SUMMARY_PREFIXES = ['place/', 'regime/', 'story/'] as const;

export type BundleChunkLike = {
  type: 'chunk';
  fileName: string;
  isEntry?: boolean;
  imports?: readonly string[];
  viteMetadata?: {
    importedCss?: ReadonlySet<string> | readonly string[];
  };
};

export type BundleAssetLike = {
  type: 'asset';
  fileName: string;
};

export type BundleItemLike = BundleChunkLike | BundleAssetLike;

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

/**
 * Extract only critical app-shell assets from a Rollup/Vite OutputBundle:
 * - index.html and build-info.json
 * - Entry JS chunks (isEntry === true) and their static imports closure
 * - CSS imported directly by those entry chunks
 * - Non-JS/CSS static shell assets (fonts/icons)
 *
 * Non-entry lazy JS/MJS chunks (e.g. maplibre-gl, MapView, echarts, panels,
 * workers) and lazy component CSS are intentionally excluded from install-time
 * precache and cached on-demand at runtime instead.
 */
export function collectShellBundleAssets(bundle: Record<string, BundleItemLike>): string[] {
  const selected = new Set<string>();
  const queue: string[] = [];
  const visited = new Set<string>();

  for (const [key, item] of Object.entries(bundle)) {
    const fileName = (item.fileName || key).replace(/^\.?\//, '');
    if (!shouldPrecacheAsset(fileName)) continue;

    if (item.type === 'chunk') {
      if (item.isEntry) {
        queue.push(fileName);
      }
      continue;
    }

    if (
      fileName === 'index.html' ||
      fileName === 'build-info.json' ||
      SHELL_STATIC_ASSET_EXTENSIONS.test(fileName)
    ) {
      selected.add(fileName);
    }
  }

  while (queue.length > 0) {
    const fileName = queue.shift()!;
    if (visited.has(fileName)) continue;
    visited.add(fileName);
    const item = bundle[fileName];
    if (!item || item.type !== 'chunk') continue;
    if (shouldPrecacheAsset(fileName)) {
      selected.add(fileName);
    }
    const importedCss = item.viteMetadata?.importedCss;
    if (importedCss) {
      for (const cssFile of importedCss) {
        const normalizedCss = cssFile.replace(/^\.?\//, '');
        if (shouldPrecacheAsset(normalizedCss)) {
          selected.add(normalizedCss);
        }
      }
    }
    if (Array.isArray(item.imports)) {
      for (const dep of item.imports) {
        const normalizedDep = dep.replace(/^\.?\//, '');
        if (!visited.has(normalizedDep)) {
          queue.push(normalizedDep);
        }
      }
    }
  }

  return Array.from(selected).sort((a, b) => a.localeCompare(b));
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
