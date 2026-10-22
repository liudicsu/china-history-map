/**
 * Dataset attribution shared by the map attribution control (runtime) and the
 * attribution generator (`scripts/build/attribution.ts`).
 *
 * The single source of truth is the licence registry
 * `scripts/validate/datasets.json`: each dataset may carry an `attribution`
 * array of lines that must be shown wherever its data is shown (DATA §1.2
 * 第 7 条“按当前可见图层动态列出来源”; geoBoundaries 单行署名见 DATA §13 L10).
 * geoBoundaries attribution (verbatim): geoBoundaries（Runfola et al. 2020）；原始数据：国家测绘地理信息局 1:400 万基础地理数据
 */
import registry from '../../scripts/validate/datasets.json';

export type DatasetRegistry = Record<string, { attribution?: readonly string[] } & object>;

export const DATASETS: DatasetRegistry = registry as DatasetRegistry;

/** Attribution lines registered for one dataset id (empty when none). */
export function datasetAttribution(
  id: string,
  datasets: DatasetRegistry = DATASETS,
): readonly string[] {
  const entry = Object.prototype.hasOwnProperty.call(datasets, id) ? datasets[id] : undefined;
  const lines = entry?.attribution;
  return Array.isArray(lines) ? lines.filter((line) => typeof line === 'string') : [];
}

/**
 * Attribution lines for every source behind the currently visible layers,
 * de-duplicated in first-seen order. The map attribution control renders
 * these (one per line); unknown ids contribute nothing.
 */
export function mapAttribution(
  sourceIds: Iterable<string>,
  datasets: DatasetRegistry = DATASETS,
): string[] {
  const seen = new Set<string>();
  const lines: string[] = [];
  for (const id of sourceIds) {
    for (const line of datasetAttribution(id, datasets)) {
      if (seen.has(line)) continue;
      seen.add(line);
      lines.push(line);
    }
  }
  return lines;
}

/** Source ids of the standard basemap (`core/basemap.pmtiles`, DATA §1.3). */
export const BASEMAP_SOURCE_IDS = ['geoboundaries-chn-adm2', 'naturalearth'] as const;
