/**
 * Package license gate, DATA §1 / §1.2.
 *
 * - data-private sources are forbidden in every published package;
 * - ODbL sources and `tracedFrom: 'osm'` may only appear in the `osm` package;
 * - source license classes must be compatible with the target package matrix.
 */
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { PACKAGE_ID, type PackageId } from '../../schema/enums';
import { isMain } from '../lib/cli';
import {
  ROOT_DIR,
  displayPath,
  isRecord,
  parseDataFileResult,
  walkFiles,
} from '../lib/io';
import { reportIssues, type Issue } from '../lib/issues';

export type SourceClass =
  | 'PD'
  | 'BY'
  | 'BY-SA-3.0'
  | 'BY-SA-4.0'
  | 'BY-NC'
  | 'BY-NC-SA'
  | 'ADMIN'
  | 'ODbL'
  | 'PRIVATE'
  | 'ND'
  | 'GPL'
  | 'UNKNOWN';

const ALLOWED_CLASSES: Record<PackageId, SourceClass[]> = {
  core: ['PD', 'BY', 'BY-NC'],
  admin: ['PD', 'BY', 'BY-NC', 'BY-NC-SA', 'ADMIN'],
  eras: ['PD', 'BY', 'BY-SA-3.0'],
  'econ-sa': ['PD', 'BY', 'BY-SA-3.0', 'BY-SA-4.0'],
  'econ-nc': ['PD', 'BY', 'BY-NC', 'BY-NC-SA', 'ADMIN'],
  osm: ['PD', 'BY', 'ODbL'],
};

const PRIVATE_IDS = new Set([
  'hartwell',
  'chinawarfare',
  'qing-grain-prices',
  'pref-1820-polygon',
]);

function normalize(value: string): string {
  return value.toLowerCase().replace(/[_ ]+/g, '-').replace(/-+/g, '-').trim();
}

function hasNoDerivatives(license: string): boolean {
  return /(^|-)(?:nd|noderivatives)(?=-|$)/.test(license);
}

function isPrivateLicense(license: string): boolean {
  return /eula|proprietary|private|academic-use-only/.test(license);
}

export function classifyLicense(source: Record<string, unknown>): SourceClass {
  const id = typeof source.id === 'string' ? source.id : '';
  const license = typeof source.license === 'string' ? source.license : '';
  const normalizedId = normalize(id);
  const normalizedLicense = normalize(license);

  if (normalizedId.startsWith('chgis') || PRIVATE_IDS.has(normalizedId)) {
    return 'PRIVATE';
  }

  if (normalizedId.startsWith('tgaz')) return 'ADMIN';
  if (normalizedId.startsWith('cbdb')) return 'ADMIN';
  if (normalizedId.startsWith('ddbc')) return 'BY-SA-3.0';
  if (
    normalizedId.startsWith('osm') ||
    normalizedId.startsWith('openstreetmap')
  ) {
    return 'ODbL';
  }

  if (normalizedLicense.length === 0) return 'UNKNOWN';
  if (hasNoDerivatives(normalizedLicense)) return 'ND';
  if (/gpl/.test(normalizedLicense)) return 'GPL';
  if (isPrivateLicense(normalizedLicense)) return 'PRIVATE';

  if (/odbl|openstreetmap/.test(normalizedLicense)) return 'ODbL';
  if (/(^|-)pd(?:-|$)|pddl|wtfpl|cc0|public-?domain/.test(normalizedLicense)) return 'PD';
  if (/by-nc-sa|nc-sa/.test(normalizedLicense)) return 'BY-NC-SA';
  if (/by-nc|(^|-)nc(?:-|$)/.test(normalizedLicense)) return 'BY-NC';
  if (/by-sa.*3/.test(normalizedLicense)) return 'BY-SA-3.0';
  if (/by-sa/.test(normalizedLicense)) return 'BY-SA-4.0';
  if (/cc-by|(^|-)by(?:-|$)/.test(normalizedLicense)) return 'BY';

  return 'UNKNOWN';
}

function sourceRecords(records: unknown): Record<string, unknown>[] {
  if (Array.isArray(records)) return records.filter(isRecord);
  if (!isRecord(records)) return [];
  if (Array.isArray(records.sources)) return [records];
  if (Array.isArray(records.files)) return records.files.filter(isRecord);
  return [];
}

const CHGIS_ID = /^chgis/i;

function isChgisId(value: unknown): value is string {
  return typeof value === 'string' && CHGIS_ID.test(value);
}

/**
 * Rule A: CHGIS may only be used for post-hoc comparison, never as a basis
 * for a published artifact (DATA §1, §3.3 point 3, §3.4 point 5).
 */
export function checkChgisEvidence(
  _pkg: PackageId,
  json: unknown,
  file = '',
): Issue[] {
  const issues: Issue[] = [];

  const visit = (node: unknown, path: string): void => {
    if (Array.isArray(node)) {
      node.forEach((item, index) => visit(item, `${path}[${index}]`));
      return;
    }
    if (!isRecord(node)) return;

    for (const [key, child] of Object.entries(node)) {
      const childPath = `${path}.${key}`;

      if (key === 'sources' && Array.isArray(child)) {
        child.forEach((source, index) => {
          if (!isRecord(source)) return;
          if (isChgisId(source.id)) {
            issues.push({
              level: 'error',
              file,
              path: `${childPath}[${index}].id`,
              message: `发布产物不得以 CHGIS 为依据：${source.id}`,
            });
          }
        });
      } else if (key === 'source' && isRecord(child) && isChgisId(child.id)) {
        issues.push({
          level: 'error',
          file,
          path: `${childPath}.id`,
          message: `发布产物不得以 CHGIS 为依据：${child.id}`,
        });
      } else if (key === 'evidence' && Array.isArray(child)) {
        child.forEach((evidence, index) => {
          if (!isRecord(evidence)) return;
          if (isChgisId(evidence.sourceId)) {
            issues.push({
              level: 'error',
              file,
              path: `${childPath}[${index}].sourceId`,
              message: `发布产物不得以 CHGIS 为依据：${evidence.sourceId}`,
            });
          }
        });
      } else if ((key === 'basis' || key === 'basisSources') && Array.isArray(child)) {
        child.forEach((basis, index) => {
          if (isChgisId(basis)) {
            issues.push({
              level: 'error',
              file,
              path: `${childPath}[${index}]`,
              message: `发布产物不得以 CHGIS 为依据：${basis}`,
            });
          }
        });
      } else if (key === 'method' && typeof child === 'string' && /chgis/i.test(child)) {
        issues.push({
          level: 'error',
          file,
          path: childPath,
          message: `发布产物的 method 不得引用 CHGIS：${child}`,
        });
      }

      visit(child, childPath);
    }
  };

  visit(json, '$');
  return issues;
}

function firstCoordinatePair(value: unknown): [number, number] | null {
  if (Array.isArray(value)) {
    if (
      value.length >= 2 &&
      typeof value[0] === 'number' &&
      typeof value[1] === 'number' &&
      Number.isFinite(value[0]) &&
      Number.isFinite(value[1])
    ) {
      return [value[0], value[1]];
    }
    for (const item of value) {
      const pair = firstCoordinatePair(item);
      if (pair) return pair;
    }
    return null;
  }
  if (!isRecord(value)) return null;
  if (
    typeof value.lng === 'number' &&
    typeof value.lat === 'number' &&
    Number.isFinite(value.lng) &&
    Number.isFinite(value.lat)
  ) {
    return [value.lng, value.lat];
  }
  if (
    typeof value.lon === 'number' &&
    typeof value.lat === 'number' &&
    Number.isFinite(value.lon) &&
    Number.isFinite(value.lat)
  ) {
    return [value.lon, value.lat];
  }
  if ('coordinates' in value) {
    const pair = firstCoordinatePair(value.coordinates);
    if (pair) return pair;
  }
  if ('geometry' in value) {
    const pair = firstCoordinatePair(value.geometry);
    if (pair) return pair;
  }
  return null;
}

function wallCoordinate(wall: Record<string, unknown>): [number, number] | null {
  for (const key of ['anchor', 'geometry', 'grid', 'bbox'] as const) {
    const pair = firstCoordinatePair(wall[key]);
    if (pair) return pair;
  }
  return null;
}

function wallEntities(value: unknown, path = '$'): { wall: Record<string, unknown>; path: string }[] {
  const found: { wall: Record<string, unknown>; path: string }[] = [];

  const visit = (node: unknown, currentPath: string): void => {
    if (Array.isArray(node)) {
      node.forEach((item, index) => visit(item, `${currentPath}[${index}]`));
      return;
    }
    if (!isRecord(node)) return;
    if (node.type === 'wall') found.push({ wall: node, path: currentPath });
    for (const [key, child] of Object.entries(node)) {
      visit(child, `${currentPath}.${key}`);
    }
  };

  visit(value, path);
  return found;
}

/**
 * Rule B (DATA §1.2 rule 5′): within one period and one 1° cell a wall type
 * must not mix OSM-derived and non-OSM geometry.
 */
export function checkWallMixing(walls: unknown, file = ''): Issue[] {
  const groups = new Map<string, { pkgs: Set<string>; paths: string[] }>();

  for (const { wall, path } of wallEntities(walls)) {
    const period = typeof wall.period === 'string' ? wall.period : '';
    const coordinate = wallCoordinate(wall);
    const geomRef = wall.geomRef;
    const pkg = isRecord(geomRef) && typeof geomRef.pkg === 'string' ? geomRef.pkg : '';
    if (!period || !coordinate || !pkg) continue;

    const [lng, lat] = coordinate;
    const key = `${period}|${Math.floor(lng)}|${Math.floor(lat)}`;
    const group = groups.get(key) ?? { pkgs: new Set<string>(), paths: [] };
    group.pkgs.add(pkg);
    group.paths.push(path);
    groups.set(key, group);
  }

  const issues: Issue[] = [];
  for (const [key, group] of groups) {
    if (group.pkgs.size <= 1) continue;
    issues.push({
      level: 'error',
      file,
      path: group.paths[0] ?? '$',
      message: `同一 period + 1° 网格的墙体混用来源：${[...group.pkgs].sort().join(', ')}（${key}）`,
    });
  }
  return issues;
}

export interface CheckSourcesOptions {
  file?: string;
}

export function checkSourcesJson(
  pkg: PackageId,
  records: unknown,
  options: CheckSourcesOptions = {},
): Issue[] {
  const issues: Issue[] = [];
  const allowed = ALLOWED_CLASSES[pkg];

  sourceRecords(records).forEach((record, recordIndex) => {
    const recordFile =
      typeof record.file === 'string' ? record.file : `${pkg}/SOURCES.json`;
    const file = options.file ?? recordFile;
    const sources = Array.isArray(record.sources) ? record.sources : [];

    sources.forEach((source, sourceIndex) => {
      if (!isRecord(source)) return;
      const path = `$[${recordIndex}].sources[${sourceIndex}]`;
      const id = typeof source.id === 'string' ? source.id : '';
      const license = typeof source.license === 'string' ? source.license : '';
      const sourceClass = classifyLicense(source);

      if (sourceClass === 'PRIVATE') {
        issues.push({
          level: 'error',
          file,
          path,
          message: `禁止公开的来源：${id || license}`,
        });
        return;
      }

      if (sourceClass === 'ND') {
        issues.push({
          level: 'error',
          file,
          path,
          message: `ND 许可不允许改编：${id || license}`,
        });
        return;
      }

      if (sourceClass === 'GPL') {
        issues.push({
          level: 'error',
          file,
          path,
          message: `GPL 许可不允许进入数据包：${id || license}`,
        });
        return;
      }

      if (sourceClass === 'UNKNOWN') {
        issues.push({
          level: 'error',
          file,
          path,
          message: `未知许可：${id || '(无 id)'} / ${license || '(无 license)'}`,
        });
        return;
      }

      if (sourceClass === 'ODbL' && pkg !== 'osm') {
        issues.push({
          level: 'error',
          file,
          path,
          message: `ODbL 来源只允许出现在 osm 包：${id || license}`,
        });
        return;
      }

      if (!allowed.includes(sourceClass)) {
        issues.push({
          level: 'error',
          file,
          path,
          message: `来源类别 ${sourceClass} 与 ${pkg} 包许可不兼容：${id || license}`,
        });
      }

      if (
        typeof source.tracedFrom === 'string' &&
        normalize(source.tracedFrom) === 'osm' &&
        pkg !== 'osm'
      ) {
        issues.push({
          level: 'error',
          file,
          path,
          message: `tracedFrom: osm 只允许出现在 osm 包：${id || license}`,
        });
      }
    });
  });

  return issues;
}

export function loadAndCheck(pkg: PackageId, filePath: string): Issue[] {
  const result = parseDataFileResult(filePath);
  if (result.issue) return [{ ...result.issue, file: filePath }];
  return [
    ...checkSourcesJson(pkg, result.data, { file: filePath }),
    ...checkChgisEvidence(pkg, result.data, filePath),
  ];
}

export function main(): void {
  const dataDir = join(ROOT_DIR, 'public', 'data');
  const issues: Issue[] = [];

  if (existsSync(dataDir) && statSync(dataDir).isDirectory()) {
    const packages = readdirSync(dataDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();

    for (const name of packages) {
      const packageDir = join(dataDir, name);
      if (!(PACKAGE_ID as readonly string[]).includes(name)) {
        issues.push({
          level: 'error',
          file: packageDir,
          path: '$',
          message: `未知数据包目录：${name}`,
        });
        continue;
      }

      const pkg = name as PackageId;
      const sourcesPath = join(packageDir, 'SOURCES.json');
      if (existsSync(sourcesPath)) issues.push(...loadAndCheck(pkg, sourcesPath));

      const dataFiles = readdirSync(packageDir).filter((entry) => entry !== '.gitkeep');
      if (dataFiles.length > 0 && !existsSync(join(packageDir, 'LICENSE.md'))) {
        issues.push({
          level: 'error',
          file: packageDir,
          path: '$',
          message: `${name} 包含数据文件但缺少 LICENSE.md`,
        });
      }

      const jsonFiles = walkFiles(packageDir).filter((filePath) => {
        const lower = filePath.toLowerCase();
        if (!lower.endsWith('.json') && !lower.endsWith('.geojson')) return false;
        return filePath !== sourcesPath;
      });

      for (const filePath of jsonFiles) {
        const result = parseDataFileResult(filePath);
        if (result.issue) {
          issues.push(result.issue);
          continue;
        }
        const file = displayPath(filePath);
        issues.push(...checkChgisEvidence(pkg, result.data, file));
        issues.push(...checkWallMixing(result.data, file));
      }
    }
  }

  reportIssues('licenses', issues);
}

if (isMain(import.meta.url)) main();
