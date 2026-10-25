/**
 * 岛屿代表点与来源门禁（DATA §1.3，docs/review/basemap.md §islands-cn）。
 * dev/preview/release 一律报 error，与 BUILD_KIND 无关。
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { Feature, MultiPolygon, Polygon } from 'geojson';
import { loadBaselines } from '../lib/baselines';
import { loadDash9, loadIslands } from '../lib/basemap';
import { isMain } from '../lib/cli';
import { ROOT_DIR, isRecord, parseDataFileResult } from '../lib/io';
import {
  checkIslandAuthority,
  checkIslandProvinceLocks,
  checkIslandSourceFiles,
  loadIslandSources,
} from '../lib/island-sources';
import { reportIssues, type Issue } from '../lib/issues';
import { shouldSkip } from './basemap';

const COUNTRY_FILE = join('data-build', 'basemap', 'country.geojson');
const PROVINCE_FILE = join('data-build', 'basemap', 'province.geojson');

/** 读 data-build 中的面图层；缺失或格式错误记 error 并返回 undefined。 */
function loadFaces(
  file: string,
  issues: Issue[],
): Feature<Polygon | MultiPolygon, { code?: unknown }>[] | undefined {
  const path = join(ROOT_DIR, file);
  if (!existsSync(path)) {
    issues.push({
      level: 'error',
      file,
      path: '$',
      message: `缺少 ${file}，先运行 npm run data:build`,
    });
    return undefined;
  }
  const parsed = parseDataFileResult(path, ROOT_DIR);
  if (parsed.issue) {
    issues.push(parsed.issue);
    return undefined;
  }
  if (!isRecord(parsed.data) || !Array.isArray(parsed.data.features)) {
    issues.push({ level: 'error', file, path: '$', message: `${file} 须为 FeatureCollection` });
    return undefined;
  }
  return parsed.data.features.filter(
    (feature): feature is Feature<Polygon | MultiPolygon, { code?: unknown }> => {
      if (!isRecord(feature)) return false;
      if (!isRecord(feature.geometry)) return false;
      return feature.geometry.type === 'Polygon' || feature.geometry.type === 'MultiPolygon';
    },
  );
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function main(): void {
  if (shouldSkip()) {
    console.log('islands: 无底图源（缺少 data-src/basemap/islands.yaml），跳过');
    reportIssues('islands', []);
    return;
  }
  const issues: Issue[] = [];
  let islands;
  let dash9;
  let sources;
  try {
    islands = loadIslands();
  } catch (error) {
    issues.push({
      level: 'error',
      file: 'data-src/basemap/islands.yaml',
      path: '$',
      message: errorMessage(error),
    });
  }
  const baselines = loadBaselines();
  issues.push(...baselines.issues);
  try {
    sources = loadIslandSources();
  } catch (error) {
    issues.push({
      level: 'error',
      file: 'data-src/basemap/island-sources.yaml',
      path: '$',
      message: errorMessage(error),
    });
  }
  try {
    dash9 = loadDash9();
  } catch (error) {
    issues.push({
      level: 'error',
      file: 'data-src/basemap/dash9.geojson',
      path: '$',
      message: errorMessage(error),
    });
  }

  const country = loadFaces(COUNTRY_FILE, issues);
  const province = loadFaces(PROVINCE_FILE, issues);

  if (islands && baselines.data && sources && dash9 && country) {
    issues.push(
      ...checkIslandAuthority({
        islands,
        baselines: baselines.data,
        sources,
        dash9,
        country,
      }),
    );
  }
  if (islands && province) issues.push(...checkIslandProvinceLocks(islands, province));
  if (sources) issues.push(...checkIslandSourceFiles(sources, ROOT_DIR));

  reportIssues('islands', issues);
}

if (isMain(import.meta.url)) main();
