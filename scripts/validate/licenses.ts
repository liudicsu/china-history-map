/**
 * Package license gate, DATA §1 / §1.2.
 *
 * - data-private sources are forbidden in every published package;
 * - ODbL sources and `tracedFrom: 'osm'` may only appear in the `osm` package;
 * - source license classes must be compatible with the target package matrix;
 * - each package's LICENSE.md first line must carry the package SPDX id;
 * - every JSON/GeoJSON entity source and every binary sidecar is checked;
 * - build modules that write core/admin must not import eras/osm builders.
 *
 * Accepted LICENSE.md first-line forms (DATA §1 “门禁实现” 1):
 *
 *   CC-BY-NC-4.0
 *   SPDX-License-Identifier: CC-BY-NC-4.0
 *   # CC-BY-NC-4.0 舆图千年…
 *
 * The first token on the line that looks like an SPDX identifier is used.
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { basename, dirname, extname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { PACKAGE_ID, PACKAGE_LICENSE, type PackageId } from '../../schema/enums';
import { isMain } from '../lib/cli';
import { ROOT_DIR, displayPath, isRecord, parseDataFileResult, walkFiles } from '../lib/io';
import { reportIssues, type Issue } from '../lib/issues';

type CcVersion = `${number}.${number}`;

export type SourceClass =
  | 'PD'
  | 'BY'
  | `BY-${CcVersion}`
  | 'BY-SA'
  | `BY-SA-${CcVersion}`
  | 'BY-NC'
  | `BY-NC-${CcVersion}`
  | 'BY-NC-SA'
  | `BY-NC-SA-${CcVersion}`
  | 'ADMIN'
  | 'ODbL'
  | 'PRIVATE'
  | 'FORBIDDEN'
  | 'GPL'
  | 'CITATION-ONLY'
  | 'LICENSEREF-CITATION-ONLY'
  | 'COPERNICUS-DEM'
  | 'UNKNOWN';

const PRIVATE_IDS = new Set(['hartwell', 'chinawarfare', 'qing-grain-prices', 'pref-1820-polygon']);

const BINARY_EXTENSIONS = new Set(['.pmtiles', '.pbf', '.mbtiles', '.bin', '.webp', '.png']);

function normalize(value: string): string {
  return value.toLowerCase().replace(/[_ ]+/g, '-').replace(/-+/g, '-').trim();
}

function hasNoDerivatives(license: string): boolean {
  return /(^|-)(?:nd|noderivatives)(?=-|$)/.test(license);
}

function isAcademicUseOnly(license: string): boolean {
  return /academic[\s()_[\]-]*use[\s()_[\]-]*only/i.test(license);
}

function isEulaOrProprietary(license: string): boolean {
  return /eula|proprietary|private/.test(license);
}

function hasNc(sourceClass: SourceClass): boolean {
  return /^BY-NC(?:-|$)/.test(sourceClass);
}

function hasSaOnly(sourceClass: SourceClass): boolean {
  return /^BY-SA(?:-|$)/.test(sourceClass);
}

function hasNcSa(sourceClass: SourceClass): boolean {
  return /^BY-NC-SA(?:-|$)/.test(sourceClass);
}

function hasSa(sourceClass: SourceClass): boolean {
  return hasSaOnly(sourceClass) || hasNcSa(sourceClass);
}

function isCc(sourceClass: SourceClass): boolean {
  return /^BY(?:-|$)/.test(sourceClass);
}

function withVersion(family: string, version: string | undefined): SourceClass {
  return (version ? `${family}-${version}` : family) as SourceClass;
}

/**
 * Classify a source by id prefix first, then by license family/version.
 *
 * Id prefixes are authoritative (DATA §1.2 third-party table): a `cbdb*`
 * source is BY-NC-SA even when its license string says CC0, and a `ddbc*`
 * source is BY-SA 3.0.
 */
export function classifyLicense(source: Record<string, unknown>): SourceClass {
  const id = typeof source.id === 'string' ? source.id : '';
  const license = typeof source.license === 'string' ? source.license : '';
  const normalizedId = normalize(id);
  const normalizedLicense = normalize(license);
  const compactLicense = normalizedLicense.replace(/[()]/g, '');

  if (normalizedId.startsWith('chgis') || PRIVATE_IDS.has(normalizedId)) {
    return 'PRIVATE';
  }

  if (normalizedId.startsWith('tgaz') || normalizedId.startsWith('cbdb')) {
    return 'ADMIN';
  }
  if (normalizedId.startsWith('ddbc')) return 'BY-SA-3.0';
  if (normalizedId.startsWith('gpih')) return 'CITATION-ONLY';
  if (normalizedId.startsWith('copernicus') || normalizedId.startsWith('mapterhorn-dem')) {
    return 'COPERNICUS-DEM';
  }
  if (normalizedId.startsWith('osm') || normalizedId.startsWith('openstreetmap')) {
    return 'ODbL';
  }

  if (normalizedLicense.length === 0) return 'UNKNOWN';
  if (normalizedLicense === 'licenseref-citation-only') return 'LICENSEREF-CITATION-ONLY';

  // Check the non-CC restrictions before the CC family parser so that
  // “Academic Use Only (GPL)” is reported as an academic restriction.
  if (isAcademicUseOnly(license) || isEulaOrProprietary(normalizedLicense)) {
    return 'PRIVATE';
  }
  if (hasNoDerivatives(normalizedLicense)) return 'FORBIDDEN';
  if (/(^|[-_\s])[al]?gpl([-_\s0-9.]|$)/i.test(compactLicense)) return 'GPL';
  if (/licenseref-copernicus-dem|copernicus-dem/.test(normalizedLicense)) {
    return 'COPERNICUS-DEM';
  }
  if (/odbl|openstreetmap/.test(normalizedLicense)) return 'ODbL';
  if (/cc0|pddl|wtfpl|public-?domain|(^|-)pd(-|$)/.test(normalizedLicense)) {
    return 'PD';
  }

  if (/(^|-)cc(-|$)/.test(normalizedLicense) || /(^|-)by(-|$)/.test(normalizedLicense)) {
    const version = /(\d+\.\d+)/.exec(normalizedLicense)?.[1];
    const nc = /(^|-)nc(-|$)/.test(normalizedLicense);
    const sa = /(^|-)sa(-|$)/.test(normalizedLicense);

    if (nc && sa) return withVersion('BY-NC-SA', version);
    if (nc) return withVersion('BY-NC', version);
    if (sa) return withVersion('BY-SA', version);
    return withVersion('BY', version);
  }

  return 'UNKNOWN';
}

function isAllowedClass(pkg: PackageId, sourceClass: SourceClass): boolean {
  if (sourceClass === 'LICENSEREF-CITATION-ONLY') return true;

  switch (pkg) {
    case 'core':
      // BY-NC is allowed, but BY-NC-SA (an SA source) is not.
      return sourceClass === 'PD' || (isCc(sourceClass) && !hasSa(sourceClass));
    case 'admin':
      // BY-NC-SA is the package license; a separate BY-SA source is not.
      return (
        sourceClass === 'PD' ||
        sourceClass === 'ADMIN' ||
        (isCc(sourceClass) && !hasSaOnly(sourceClass))
      );
    case 'eras':
    case 'econ-sa':
      return sourceClass === 'PD' || (isCc(sourceClass) && !hasNc(sourceClass));
    case 'econ-nc':
      return (
        sourceClass === 'PD' ||
        sourceClass === 'ADMIN' ||
        sourceClass === 'CITATION-ONLY' ||
        (isCc(sourceClass) && !hasSaOnly(sourceClass))
      );
    case 'osm':
      return (
        sourceClass === 'PD' ||
        sourceClass === 'ODbL' ||
        (isCc(sourceClass) && !hasNc(sourceClass) && !hasSa(sourceClass))
      );
    case 'dem':
      return sourceClass === 'COPERNICUS-DEM';
  }
}

export type BuildKind = 'preview' | 'release';

export interface CheckSourcesOptions {
  file?: string;
  buildKind?: BuildKind;
  /** Override the datasets.json `gpih.clearance` value. */
  clearance?: boolean;
  datasetsPath?: string;
  /** Internal: package-level mixing is checked once in `checkPackage`. */
  skipPackageRules?: boolean;
}

function buildKindOf(options: CheckSourcesOptions): BuildKind | undefined {
  return options.buildKind ?? (process.env.BUILD_KIND as BuildKind | undefined);
}

function datasetsFile(options: CheckSourcesOptions): string {
  return options.datasetsPath ?? join(dirname(fileURLToPath(import.meta.url)), 'datasets.json');
}

function gpihCleared(options: CheckSourcesOptions): boolean {
  if (options.clearance !== undefined) return options.clearance;

  const path = datasetsFile(options);
  if (!existsSync(path)) return false;
  try {
    const parsed: unknown = JSON.parse(readFileSync(path, 'utf8'));
    const registry = isRecord(parsed) && isRecord(parsed.datasets) ? parsed.datasets : parsed;
    if (!isRecord(registry) || !isRecord(registry.gpih)) return false;
    return Boolean(registry.gpih.clearance);
  } catch {
    return false;
  }
}

interface SourceCheckResult {
  issues: Issue[];
  sourceClass: SourceClass;
}

function checkSourceEntry(
  pkg: PackageId,
  source: Record<string, unknown>,
  file: string,
  path: string,
  options: CheckSourcesOptions,
): SourceCheckResult {
  const issues: Issue[] = [];
  const id = typeof source.id === 'string' ? source.id : '';
  const license = typeof source.license === 'string' ? source.license : '';
  const sourceClass = classifyLicense(source);
  const label = id || license || '(无 id/license)';

  switch (sourceClass) {
    case 'PRIVATE':
      if (isAcademicUseOnly(license)) {
        issues.push({
          level: 'error',
          file,
          path,
          message: `Academic Use Only 不允许进入数据包：${label}`,
        });
      } else if (isEulaOrProprietary(normalize(license))) {
        issues.push({
          level: 'error',
          file,
          path,
          message: `EULA 或专有许可不允许进入数据包：${label}`,
        });
      } else {
        issues.push({
          level: 'error',
          file,
          path,
          message: `禁止公开的来源（CHGIS/data-private）：${label}`,
        });
      }
      break;
    case 'FORBIDDEN':
      issues.push({
        level: 'error',
        file,
        path,
        message: `ND 许可不允许改编：${label}`,
      });
      break;
    case 'GPL':
      issues.push({
        level: 'error',
        file,
        path,
        message: `GPL/LGPL/AGPL 许可不允许进入数据包：${label}`,
      });
      break;
    case 'UNKNOWN':
      issues.push({
        level: 'error',
        file,
        path,
        message: license ? `无法识别的许可：${label}` : `未声明许可：${label}`,
      });
      break;
    default:
      break;
  }

  if (
    sourceClass === 'LICENSEREF-CITATION-ONLY' &&
    typeof source.quote === 'string' &&
    source.quote.trim().length > 0
  ) {
    issues.push({
      level: 'error',
      file,
      path,
      message: `LicenseRef-citation-only 来源只能引用事实（书名、章节），不得带 quote：${label}`,
    });
  }

  if (sourceClass === 'ODbL' && pkg !== 'osm') {
    issues.push({
      level: 'error',
      file,
      path,
      message: `ODbL 来源只允许出现在 osm 包：${label}`,
    });
  }

  if (sourceClass === 'COPERNICUS-DEM' && pkg !== 'dem') {
    issues.push({
      level: 'error',
      file,
      path,
      message: `Copernicus DEM 来源只允许出现在 dem 包：${label}`,
    });
  }

  if (sourceClass === 'CITATION-ONLY' && pkg !== 'econ-nc') {
    issues.push({
      level: 'error',
      file,
      path,
      message: `CITATION-ONLY 来源只允许出现在 econ-nc 包：${label}`,
    });
  }

  if (
    sourceClass === 'CITATION-ONLY' &&
    buildKindOf(options) === 'release' &&
    !gpihCleared(options)
  ) {
    issues.push({
      level: 'error',
      file,
      path,
      message: `GPIH 在 DATA §13 L5 关闭前不得用于 release 构建（datasets.json gpih.clearance 未关闭）：${label}`,
    });
  }

  if (
    !['PRIVATE', 'FORBIDDEN', 'GPL', 'UNKNOWN'].includes(sourceClass) &&
    !isAllowedClass(pkg, sourceClass)
  ) {
    issues.push({
      level: 'error',
      file,
      path,
      message: `来源类别 ${sourceClass} 与 ${pkg} 包许可不兼容：${label}`,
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
      message: `tracedFrom: osm 只允许出现在 osm 包：${label}`,
    });
  }

  return { issues, sourceClass };
}

function checkPackageMixing(pkg: PackageId, classes: SourceClass[], file: string): Issue[] {
  const issues: Issue[] = [];
  const unique = [...new Set(classes)];
  const ncSources = unique.filter(hasNc);
  const saSources = unique.filter(hasSaOnly);
  const ccNcOrSa = unique.filter((sourceClass) => hasNc(sourceClass) || hasSa(sourceClass));
  const hasOdbl = unique.includes('ODbL');

  if (ncSources.length > 0 && saSources.length > 0) {
    issues.push({
      level: 'error',
      file,
      path: '$',
      message: `同一 ${pkg} 包内不得混用 NC 与 SA 来源：${[...ncSources, ...saSources].join(', ')}`,
    });
  }

  if (hasOdbl && ccNcOrSa.length > 0) {
    issues.push({
      level: 'error',
      file,
      path: '$',
      message: `ODbL 不得与任何 CC NC/SA 来源同包：${ccNcOrSa.join(', ')}`,
    });
  }

  return issues;
}

function sourceRecords(records: unknown): Record<string, unknown>[] {
  if (Array.isArray(records)) return records.filter(isRecord);
  if (!isRecord(records)) return [];
  if (Array.isArray(records.sources)) return [records];
  if (Array.isArray(records.files)) return records.files.filter(isRecord);
  return [];
}

function recordSources(records: unknown): Record<string, unknown>[] {
  return sourceRecords(records).flatMap((record) =>
    Array.isArray(record.sources) ? record.sources.filter(isRecord) : [],
  );
}

export function checkSourcesJson(
  pkg: PackageId,
  records: unknown,
  options: CheckSourcesOptions = {},
): Issue[] {
  const issues: Issue[] = [];
  const classes: SourceClass[] = [];

  sourceRecords(records).forEach((record, recordIndex) => {
    const recordFile = typeof record.file === 'string' ? record.file : `${pkg}/SOURCES.json`;
    const file = options.file ?? recordFile;
    const sources = Array.isArray(record.sources) ? record.sources : [];

    sources.forEach((source, sourceIndex) => {
      if (!isRecord(source)) return;
      const path = `$[${recordIndex}].sources[${sourceIndex}]`;
      const result = checkSourceEntry(pkg, source, file, path, options);
      issues.push(...result.issues);
      classes.push(result.sourceClass);
    });
  });

  if (!options.skipPackageRules) {
    issues.push(...checkPackageMixing(pkg, classes, options.file ?? `${pkg}/SOURCES.json`));
  }

  return issues;
}

export function checkDataSrcSourceLicenses(rootDir: string = ROOT_DIR): Issue[] {
  const issues: Issue[] = [];
  const extensions = new Set(['.yaml', '.yml', '.json']);

  const visit = (node: unknown, path: string, file: string): void => {
    if (Array.isArray(node)) {
      node.forEach((item, index) => visit(item, `${path}[${index}]`, file));
      return;
    }
    if (!isRecord(node)) return;

    if (Array.isArray(node.sources)) {
      node.sources.forEach((element, index) => {
        if (!isRecord(element)) return;

        const id = typeof element.id === 'string' ? element.id : '';
        const elementPath = `${path}.sources[${index}]`;
        if (!Object.prototype.hasOwnProperty.call(element, 'license')) {
          issues.push({
            level: 'error',
            file,
            path: elementPath,
            message: `data-src 来源缺少 license 字段（${id || '(无 id)'}）`,
          });
          return;
        }

        const license = typeof element.license === 'string' ? element.license : '';
        const label = id || license || '(无 id/license)';
        const sourceClass = classifyLicense({ id, license });

        if (sourceClass === 'UNKNOWN') {
          issues.push({
            level: 'error',
            file,
            path: elementPath,
            message: license
              ? `data-src 来源许可无法识别：${license}（${id}）`
              : `data-src 来源未声明许可（${id}）`,
          });
        } else if (
          sourceClass === 'PRIVATE' ||
          sourceClass === 'FORBIDDEN' ||
          sourceClass === 'GPL'
        ) {
          issues.push({
            level: 'error',
            file,
            path: elementPath,
            message: `data-src 来源类别 ${sourceClass} 不允许：${id || '(无 id)'}`,
          });
        } else if (
          sourceClass === 'LICENSEREF-CITATION-ONLY' &&
          typeof element.quote === 'string' &&
          element.quote.trim().length > 0
        ) {
          issues.push({
            level: 'error',
            file,
            path: elementPath,
            message: `LicenseRef-citation-only 来源只能引用事实（书名、章节），不得带 quote：${label}`,
          });
        }
      });
    }

    for (const [key, child] of Object.entries(node)) {
      visit(child, `${path}.${key}`, file);
    }
  };

  const dataSrcDir = join(rootDir, 'data-src');
  for (const filePath of walkFiles(dataSrcDir)) {
    if (!extensions.has(extname(filePath).toLowerCase())) continue;
    const result = parseDataFileResult(filePath, rootDir);
    if (result.issue) continue;
    visit(result.data, '$', displayPath(filePath, rootDir));
  }

  return issues;
}

const CHGIS_ID = /^chgis/i;

function isChgisId(value: unknown): value is string {
  return typeof value === 'string' && CHGIS_ID.test(value);
}

/**
 * Rule A: CHGIS may only be used for post-hoc comparison, never as a basis
 * for a published artifact (DATA §1, §3.3 point 3, §3.4 point 5).
 */
export function checkChgisEvidence(_pkg: PackageId, json: unknown, file = ''): Issue[] {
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

function wallEntities(
  value: unknown,
  path = '$',
): { wall: Record<string, unknown>; path: string }[] {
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

interface LocatedSource {
  source: Record<string, unknown>;
  path: string;
}

function collectEntitySources(value: unknown, path = '$'): LocatedSource[] {
  const found: LocatedSource[] = [];

  const visit = (node: unknown, currentPath: string): void => {
    if (Array.isArray(node)) {
      node.forEach((item, index) => visit(item, `${currentPath}[${index}]`));
      return;
    }
    if (!isRecord(node)) return;

    for (const [key, child] of Object.entries(node)) {
      const childPath = `${currentPath}.${key}`;

      if (key === 'sources' && Array.isArray(child)) {
        child.forEach((source, index) => {
          if (isRecord(source)) {
            found.push({ source, path: `${childPath}[${index}]` });
          }
        });
      } else if (key === 'source' && isRecord(child)) {
        found.push({ source: child, path: childPath });
      }

      visit(child, childPath);
    }
  };

  visit(value, path);
  return found;
}

function extractSpdx(firstLine: string): string | null {
  const trimmed = firstLine.trim();
  if (!trimmed) return null;

  const explicit = /^SPDX-License-Identifier:\s*(\S+)/i.exec(trimmed);
  if (explicit?.[1]) return explicit[1].replace(/["'`]+$/g, '');

  const withoutHeading = trimmed.replace(/^#+\s*/, '');
  for (const rawToken of withoutHeading.split(/[\s,;]+/)) {
    const token = rawToken.replace(/^[()[\],;:'"`]+|[()[\],;:'"`。]+$/g, '');
    if (
      /^(?:LicenseRef-[A-Za-z0-9.-]+|(?:CC|ODbL|PDDL|CC0|MIT|GPL|LGPL|AGPL|Apache|BSD|MPL|ISC)-[A-Za-z0-9.+-]+)$/i.test(
        token,
      )
    ) {
      return token;
    }
  }

  return null;
}

function checkLicenseFile(pkg: PackageId, licensePath: string, file: string): Issue[] {
  const text = readFileSync(licensePath, 'utf8');
  const firstLine = text.split(/\r?\n/, 1)[0] ?? '';
  const spdx = extractSpdx(firstLine);
  const expected = PACKAGE_LICENSE[pkg];

  if (!spdx) {
    return [
      {
        level: 'error',
        file,
        path: 'LICENSE.md:1',
        message: `LICENSE.md 首行缺少 SPDX 标识，应为 ${expected}`,
      },
    ];
  }

  if (spdx.toLowerCase() !== expected.toLowerCase()) {
    return [
      {
        level: 'error',
        file,
        path: 'LICENSE.md:1',
        message: `LICENSE.md 首行 SPDX 标识 ${spdx} 与 ${pkg} 包许可 ${expected} 不符`,
      },
    ];
  }

  return [];
}

function isDataFile(filePath: string): boolean {
  const name = basename(filePath);
  if (name === '.gitkeep' || name === 'LICENSE.md' || name === 'SOURCES.json') {
    return false;
  }
  return !name.endsWith('.sources.json');
}

function sidecarCandidates(filePath: string): string[] {
  const extension = extname(filePath);
  return [
    `${filePath}.sources.json`,
    extension
      ? `${filePath.slice(0, filePath.length - extension.length)}.sources.json`
      : `${filePath}.sources.json`,
  ];
}

function findSidecar(filePath: string): string | null {
  for (const candidate of sidecarCandidates(filePath)) {
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

export type CheckPackageOptions = CheckSourcesOptions;

export function checkPackage(
  pkg: PackageId,
  packageDir: string,
  options: CheckPackageOptions = {},
): Issue[] {
  const issues: Issue[] = [];
  const allFiles = walkFiles(packageDir);
  const dataFiles = allFiles.filter(isDataFile);
  const packageFile = displayPath(packageDir);

  const licensePath = join(packageDir, 'LICENSE.md');
  if (dataFiles.length > 0 && !existsSync(licensePath)) {
    issues.push({
      level: 'error',
      file: packageFile,
      path: '$',
      message: `${pkg} 包含数据文件但缺少 LICENSE.md`,
    });
  } else if (existsSync(licensePath)) {
    issues.push(...checkLicenseFile(pkg, licensePath, packageFile));
  }

  const sourcesPath = join(packageDir, 'SOURCES.json');
  const registered = new Map<string, Record<string, unknown>>();
  const allClasses: SourceClass[] = [];

  if (!existsSync(sourcesPath)) {
    if (dataFiles.length > 0) {
      issues.push({
        level: 'error',
        file: packageFile,
        path: '$',
        message: `${pkg} 包含数据文件但缺少 SOURCES.json`,
      });
    }
  } else {
    const result = parseDataFileResult(sourcesPath);
    if (result.issue) {
      issues.push(result.issue);
    } else {
      issues.push(
        ...checkSourcesJson(pkg, result.data, {
          ...options,
          file: displayPath(sourcesPath),
          skipPackageRules: true,
        }),
      );

      for (const source of recordSources(result.data)) {
        const id = typeof source.id === 'string' ? source.id : '';
        if (id && !registered.has(id)) registered.set(id, source);
        allClasses.push(classifyLicense(source));
      }
    }
  }

  const jsonFiles = allFiles.filter((filePath) => {
    const lower = filePath.toLowerCase();
    if (!lower.endsWith('.json') && !lower.endsWith('.geojson')) return false;
    if (filePath === sourcesPath) return false;
    return !basename(filePath).endsWith('.sources.json');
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

    const union = new Map<string, LocatedSource>();
    for (const located of collectEntitySources(result.data)) {
      const id = typeof located.source.id === 'string' ? located.source.id : '';
      if (!id) {
        issues.push({
          level: 'error',
          file,
          path: located.path,
          message: '来源缺少 id',
        });
        continue;
      }
      const existing = union.get(id);
      if (!existing || (!existing.source.license && located.source.license)) {
        union.set(id, located);
      }
    }

    for (const [id, located] of union) {
      const registeredSource = registered.get(id);
      if (!registeredSource) {
        issues.push({
          level: 'error',
          file,
          path: located.path,
          message: `实体来源未在 SOURCES.json 登记：${id}`,
        });
      }

      const effective = registeredSource
        ? { ...registeredSource, ...located.source }
        : located.source;
      const resultSource = checkSourceEntry(pkg, effective, file, located.path, options);
      issues.push(...resultSource.issues);
      allClasses.push(resultSource.sourceClass);
    }
  }

  for (const filePath of allFiles) {
    const extension = extname(filePath).toLowerCase();
    if (!BINARY_EXTENSIONS.has(extension)) continue;

    const sidecar = findSidecar(filePath);
    if (!sidecar) {
      issues.push({
        level: 'error',
        file: displayPath(filePath),
        path: '$',
        message: `二进制产物缺少旁注文件 <name>.sources.json：${displayPath(filePath)}`,
      });
      continue;
    }

    const result = parseDataFileResult(sidecar);
    if (result.issue) {
      issues.push(result.issue);
      continue;
    }
    if (!isRecord(result.data) || !Array.isArray(result.data.sources)) {
      issues.push({
        level: 'error',
        file: displayPath(sidecar),
        path: '$',
        message: '旁注文件格式应为 { file, sources: [...], builtAt, script }',
      });
      continue;
    }

    issues.push(
      ...checkSourcesJson(pkg, result.data, {
        ...options,
        file: displayPath(sidecar),
        skipPackageRules: true,
      }),
    );
    issues.push(...checkChgisEvidence(pkg, result.data, displayPath(sidecar)));

    for (const source of recordSources(result.data)) {
      allClasses.push(classifyLicense(source));
    }
  }

  issues.push(...checkPackageMixing(pkg, allClasses, packageFile));
  return issues;
}

export function loadAndCheck(
  pkg: PackageId,
  filePath: string,
  options: CheckSourcesOptions = {},
): Issue[] {
  const result = parseDataFileResult(filePath);
  if (result.issue) return [{ ...result.issue, file: filePath }];
  return [
    ...checkSourcesJson(pkg, result.data, { ...options, file: filePath }),
    ...checkChgisEvidence(pkg, result.data, filePath),
  ];
}

const SCRIPT_EXTENSION = /\.(?:ts|tsx|mts|cts)$/i;

interface PathReference {
  text: string;
  line: number;
  /** Concrete public/data/eras or public/data/osm path. */
  erasOrOsm: boolean;
  /** public/data/<interpolated package>/... — may resolve to eras/osm at runtime. */
  dynamicPackage: boolean;
  dataPrivate: boolean;
}

interface BuildModule {
  file: string;
  relativePath: string;
  text: string;
  lines: string[];
  literals: string[];
  imports: string[];
  references: PathReference[];
}

interface FoldedText {
  text: string;
  dynamic: boolean;
}

const DYNAMIC_PART: FoldedText = { text: '${}', dynamic: true };

function unwrapExpression(expression: ts.Expression): ts.Expression {
  let current = expression;
  while (
    ts.isParenthesizedExpression(current) ||
    ts.isAsExpression(current) ||
    ts.isSatisfiesExpression(current) ||
    ts.isNonNullExpression(current) ||
    ts.isTypeAssertionExpression(current)
  ) {
    current = current.expression;
  }
  return current;
}

function constInitializers(sourceFile: ts.SourceFile): Map<string, ts.Expression> {
  const initializers = new Map<string, ts.Expression>();

  const visit = (node: ts.Node): void => {
    if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      node.initializer &&
      ts.isVariableDeclarationList(node.parent) &&
      (node.parent.flags & ts.NodeFlags.Const) !== 0
    ) {
      initializers.set(node.name.text, node.initializer);
    }
    ts.forEachChild(node, visit);
  };

  visit(sourceFile);
  return initializers;
}

function resolveArrayLiteral(
  expression: ts.Expression,
  initializers: Map<string, ts.Expression>,
  seen: Set<string>,
): ts.ArrayLiteralExpression | undefined {
  const unwrapped = unwrapExpression(expression);
  if (ts.isArrayLiteralExpression(unwrapped)) return unwrapped;
  if (ts.isIdentifier(unwrapped)) {
    const name = unwrapped.text;
    const initializer = initializers.get(name);
    if (!initializer || seen.has(name)) return undefined;
    const next = new Set(seen);
    next.add(name);
    return resolveArrayLiteral(initializer, initializers, next);
  }
  return undefined;
}

function foldText(
  expression: ts.Expression,
  initializers: Map<string, ts.Expression>,
  seen: Set<string> = new Set<string>(),
): FoldedText {
  const unwrapped = unwrapExpression(expression);

  if (ts.isStringLiteral(unwrapped) || ts.isNoSubstitutionTemplateLiteral(unwrapped)) {
    return { text: unwrapped.text, dynamic: false };
  }

  if (ts.isTemplateExpression(unwrapped)) {
    let text = unwrapped.head.text;
    let dynamic = false;
    for (const span of unwrapped.templateSpans) {
      const folded = foldText(span.expression, initializers, seen);
      text += `${folded.text}${span.literal.text}`;
      dynamic ||= folded.dynamic;
    }
    return { text, dynamic };
  }

  if (
    ts.isBinaryExpression(unwrapped) &&
    unwrapped.operatorToken.kind === ts.SyntaxKind.PlusToken
  ) {
    const left = foldText(unwrapped.left, initializers, seen);
    const right = foldText(unwrapped.right, initializers, seen);
    return {
      text: `${left.text}${right.text}`,
      dynamic: left.dynamic || right.dynamic,
    };
  }

  if (ts.isIdentifier(unwrapped)) {
    const name = unwrapped.text;
    const initializer = initializers.get(name);
    if (!initializer || seen.has(name)) return DYNAMIC_PART;
    const next = new Set(seen);
    next.add(name);
    return foldText(initializer, initializers, next);
  }

  if (ts.isCallExpression(unwrapped)) {
    const callee = unwrapped.expression;

    if (ts.isPropertyAccessExpression(callee) && callee.name.text === 'join') {
      const array = resolveArrayLiteral(callee.expression, initializers, seen);
      if (array) {
        const separator = unwrapped.arguments[0]
          ? foldText(unwrapped.arguments[0], initializers, seen)
          : { text: ',', dynamic: false };
        const parts = array.elements.map((element) =>
          ts.isSpreadElement(element) ? DYNAMIC_PART : foldText(element, initializers, seen),
        );
        return {
          text: parts.map((part) => part.text).join(separator.text),
          dynamic: separator.dynamic || parts.some((part) => part.dynamic),
        };
      }
    }

    const name = calleeName(callee);
    if (name === 'join' || name === 'resolve') {
      const parts = unwrapped.arguments.map((argument) => foldText(argument, initializers, seen));
      return {
        text: parts.map((part) => part.text).join('/'),
        dynamic: parts.some((part) => part.dynamic),
      };
    }
  }

  return DYNAMIC_PART;
}

function calleeName(expression: ts.Expression): string | undefined {
  if (ts.isIdentifier(expression)) return expression.text;
  if (ts.isPropertyAccessExpression(expression)) return expression.name.text;
  return undefined;
}

function pathReference(text: string, line: number, literal = false): PathReference {
  const normalized = text.replace(/\\/g, '/').toLowerCase();
  const dataMarker = 'public/data/';
  const dataIndex = normalized.indexOf(dataMarker);
  const afterData =
    dataIndex === -1
      ? ''
      : (normalized.slice(dataIndex + dataMarker.length).split(/[:\s]/)[0] ?? '');
  const placeholderAfterData = afterData.includes('${}');
  const packageBase = normalized.endsWith('public/data') || normalized.endsWith('public/data/');
  return {
    text,
    line,
    erasOrOsm: /public\/data\/(?:eras|osm)(?:[^a-z0-9_-]|$)/.test(normalized),
    dynamicPackage: placeholderAfterData || (!literal && packageBase),
    dataPrivate: normalized.includes('data-private'),
  };
}

function isBinaryPlus(node: ts.Node): node is ts.BinaryExpression {
  return ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken;
}

function isJoinOrResolveCall(node: ts.Node): node is ts.CallExpression {
  return (
    ts.isCallExpression(node) &&
    (calleeName(node.expression) === 'join' || calleeName(node.expression) === 'resolve')
  );
}

function transparentParent(node: ts.Node): ts.Node | undefined {
  let parent = node.parent;
  while (
    parent &&
    (ts.isParenthesizedExpression(parent) ||
      ts.isAsExpression(parent) ||
      ts.isSatisfiesExpression(parent) ||
      ts.isNonNullExpression(parent) ||
      ts.isTypeAssertionExpression(parent))
  ) {
    parent = parent.parent;
  }
  return parent;
}

function isOutermostChainNode(node: ts.Node): boolean {
  const parent = transparentParent(node);
  if (!parent) return true;
  if (isBinaryPlus(node) && isBinaryPlus(parent)) return false;
  if (isJoinOrResolveCall(node) && isJoinOrResolveCall(parent)) return false;
  return true;
}

interface ModuleAnalysis {
  literals: string[];
  imports: string[];
  references: PathReference[];
}

function analyzeModule(text: string, file: string): ModuleAnalysis {
  const scriptKind = /\.tsx$/i.test(file) ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const sourceFile = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, scriptKind);
  const literals: string[] = [];
  const imports = new Set<string>();
  const references: PathReference[] = [];
  const initializers = constInitializers(sourceFile);

  const addReference = (value: string, node: ts.Node, literal = false): void => {
    const line = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1;
    references.push(pathReference(value, line, literal));
  };

  const visit = (node: ts.Node): void => {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      const specifier = node.moduleSpecifier;
      if (
        specifier &&
        (ts.isStringLiteral(specifier) || ts.isNoSubstitutionTemplateLiteral(specifier))
      ) {
        imports.add(specifier.text);
      }
    }

    if (ts.isCallExpression(node)) {
      const name = calleeName(node.expression);
      const isDynamicImport = node.expression.kind === ts.SyntaxKind.ImportKeyword;
      if ((name === 'require' || isDynamicImport) && node.arguments[0]) {
        const specifier = foldText(node.arguments[0], initializers);
        if (!specifier.dynamic) imports.add(specifier.text);
      }

      if (isJoinOrResolveCall(node) && isOutermostChainNode(node)) {
        addReference(foldText(node, initializers).text, node);
      }
    }

    if (isBinaryPlus(node) && isOutermostChainNode(node)) {
      addReference(foldText(node, initializers).text, node);
    }

    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
      literals.push(node.text);
      addReference(node.text, node, true);
    } else if (ts.isTemplateExpression(node)) {
      const folded = foldText(node, initializers);
      literals.push(folded.text);
      addReference(folded.text, node);
    }

    ts.forEachChild(node, visit);
  };

  visit(sourceFile);
  return { literals, imports: [...imports], references };
}

function annotationPackages(text: string): Set<string> {
  const packages = new Set<string>();
  const pattern = /@writes\s+([^\n*]+)/gi;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text)) !== null) {
    for (const token of (match[1] ?? '').split(/[,\s|]+/)) {
      if (token) packages.add(token.toLowerCase());
    }
  }
  return packages;
}

function writesPackage(module: BuildModule, pkg: string, annotations: Set<string>): boolean {
  return (
    annotations.has(pkg) ||
    module.literals.some((literal) => literal.includes(`public/data/${pkg}`))
  );
}

function hasDynamicPkgAllow(module: BuildModule, line: number): boolean {
  const lineText = module.lines[line - 1] ?? '';
  return /\/\/\s*licenses-allow-dynamic-pkg:\s*\S+/.test(lineText);
}

function isErasOrOsmPath(rootDir: string, filePath: string): boolean {
  const relativePath = relative(rootDir, filePath).split(sep).join('/').toLowerCase();
  const segments = relativePath.split('/');
  const first = segments[0] ?? '';
  const base = (segments.at(-1) ?? '').replace(SCRIPT_EXTENSION, '');
  return (
    first.startsWith('eras') ||
    first.startsWith('osm') ||
    base.startsWith('eras') ||
    base.startsWith('osm')
  );
}

function resolveImport(
  fromFile: string,
  specifier: string,
  modules: Map<string, BuildModule>,
): string | undefined {
  if (!specifier.startsWith('.')) return undefined;

  const base = resolve(dirname(fromFile), specifier);
  const candidates = [base];

  if (/\.[cm]?[jt]sx?$/.test(base)) {
    for (const extension of ['.ts', '.tsx', '.mts', '.cts']) {
      candidates.push(base.replace(/\.[cm]?[jt]sx?$/, extension));
    }
  } else {
    for (const extension of ['.ts', '.tsx', '.mts', '.cts']) {
      candidates.push(`${base}${extension}`);
    }
    for (const extension of ['.ts', '.tsx', '.mts', '.cts']) {
      candidates.push(join(base, `index${extension}`));
    }
  }

  for (const candidate of candidates) {
    const resolved = resolve(candidate);
    if (modules.has(resolved)) return resolved;
  }
  return undefined;
}

/**
 * Static build import-graph isolation (DATA §1.2, §1 “门禁实现” 6).
 * `rootDir` is the `scripts/build` directory.
 *
 * Besides import specifiers, path expressions are folded: const string
 * initializers, template literals, `+` concatenation, array `.join(sep)` and
 * join()/resolve() calls. Concrete public/data/eras or public/data/osm paths
 * are errors in core/admin writer graphs; a `public/data/${pkg}/...` template
 * or an unresolved package segment is treated as a dynamic package and is also
 * suspicious, unless that line carries
 * `// licenses-allow-dynamic-pkg: <reason>`. Any string form containing
 * `data-private` is an error in every build module.
 */
export function checkBuildImports(rootDir: string): Issue[] {
  if (!existsSync(rootDir) || !statSync(rootDir).isDirectory()) return [];

  const modules = new Map<string, BuildModule>();
  for (const file of walkFiles(rootDir)) {
    if (!SCRIPT_EXTENSION.test(file)) continue;
    const text = readFileSync(file, 'utf8');
    const resolved = resolve(file);
    const analysis = analyzeModule(text, file);
    modules.set(resolved, {
      file: resolved,
      relativePath: relative(rootDir, resolved).split(sep).join('/'),
      text,
      lines: text.split(/\r?\n/),
      literals: analysis.literals,
      imports: analysis.imports,
      references: analysis.references,
    });
  }

  const issues: Issue[] = [];
  const annotationsByFile = new Map<string, Set<string>>();
  for (const [file, module] of modules) {
    annotationsByFile.set(file, annotationPackages(module.text));
  }

  for (const module of modules.values()) {
    if (module.references.some((reference) => reference.dataPrivate)) {
      issues.push({
        level: 'error',
        file: module.relativePath,
        path: '$',
        message: '构建模块不得引用 data-private',
      });
    }
  }

  for (const [startFile, startModule] of modules) {
    const startAnnotations = annotationsByFile.get(startFile) ?? new Set<string>();
    const writesCore = writesPackage(startModule, 'core', startAnnotations);
    const writesAdmin = writesPackage(startModule, 'admin', startAnnotations);
    if (!writesCore && !writesAdmin) continue;

    const targetPackage = writesCore ? 'core' : 'admin';
    const queue = [startFile];
    const visited = new Set<string>();
    const reported = new Set<string>();

    while (queue.length > 0) {
      const currentFile = queue.shift();
      if (!currentFile || visited.has(currentFile)) continue;
      visited.add(currentFile);

      const current = modules.get(currentFile);
      if (!current) continue;
      const annotations = annotationsByFile.get(currentFile) ?? new Set<string>();
      const writesEras = writesPackage(current, 'eras', annotations);
      const writesOsm = writesPackage(current, 'osm', annotations);
      const concreteErasOsm = current.references.some((reference) => reference.erasOrOsm);
      const suspiciousDynamic = current.references.some(
        (reference) => reference.dynamicPackage && !hasDynamicPkgAllow(current, reference.line),
      );
      const referencesErasOsm = concreteErasOsm || suspiciousDynamic;
      const pathIsErasOsm = isErasOrOsmPath(rootDir, currentFile);

      if (
        (writesEras || writesOsm || pathIsErasOsm || referencesErasOsm) &&
        !reported.has(currentFile)
      ) {
        reported.add(currentFile);
        const detail =
          concreteErasOsm || writesEras || writesOsm || pathIsErasOsm
            ? '不得引用 eras/osm 构建模块或产物'
            : '不得使用动态拼出的 public/data/<pkg> 路径（如确需，加 // licenses-allow-dynamic-pkg: <reason>）';
        issues.push({
          level: 'error',
          file: startModule.relativePath,
          path: '$',
          message: `写 ${targetPackage} 的构建模块${detail}：${current.relativePath}`,
        });
      }

      for (const specifier of current.imports) {
        const target = resolveImport(currentFile, specifier, modules);
        if (target && !visited.has(target)) queue.push(target);
      }
    }
  }

  return issues;
}

export function main(): void {
  const dataDir = join(ROOT_DIR, 'public', 'data');
  const issues: Issue[] = [];

  if (existsSync(dataDir) && statSync(dataDir).isDirectory()) {
    const packages =
      walkFiles(dataDir).length > 0
        ? [
            ...new Set(
              walkFiles(dataDir).map((filePath) => relative(dataDir, filePath).split(sep)[0] ?? ''),
            ),
          ]
            .filter(Boolean)
            .sort()
        : [];

    for (const name of packages) {
      const packageDir = join(dataDir, name);
      if (!statSync(packageDir).isDirectory()) continue;
      if (!(PACKAGE_ID as readonly string[]).includes(name)) {
        issues.push({
          level: 'error',
          file: packageDir,
          path: '$',
          message: `未知数据包目录：${name}`,
        });
        continue;
      }

      issues.push(...checkPackage(name as PackageId, packageDir));
    }
  }

  issues.push(...checkBuildImports(join(ROOT_DIR, 'scripts', 'build')));
  issues.push(...checkDataSrcSourceLicenses(ROOT_DIR));
  reportIssues('licenses', issues);
}

if (isMain(import.meta.url)) main();
