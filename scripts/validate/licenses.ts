/**
 * Package license gate, DATA §1 / §1.2.
 *
 * - data-private sources are forbidden in every published package;
 * - ODbL sources and `tracedFrom: 'osm'` may only appear in the `osm` package;
 * - source license classes must be compatible with the target package matrix.
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { PACKAGE_ID, type PackageId } from '../../schema/enums';
import { isMain } from '../lib/cli';
import { ROOT_DIR, isRecord } from '../lib/io';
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

function isPrivateSource(id: string, license: string): boolean {
  const normalizedId = normalize(id);
  return (
    PRIVATE_IDS.has(normalizedId) ||
    normalizedId.startsWith('chgis') ||
    /eula|proprietary|private|academic-use-only/i.test(license)
  );
}

export function classifyLicense(source: Record<string, unknown>): SourceClass {
  const id = typeof source.id === 'string' ? source.id : '';
  const license = typeof source.license === 'string' ? source.license : '';
  const normalizedId = normalize(id);
  const normalizedLicense = normalize(license);

  if (isPrivateSource(id, license)) return 'PRIVATE';

  if (normalizedId === 'tgaz' || normalizedId === 'tgaz-api') return 'ADMIN';
  if (normalizedId === 'cbdb') return 'ADMIN';
  if (normalizedId === 'ddbc-time') return 'BY-SA-3.0';

  if (
    /odbl|openstreetmap/.test(normalizedLicense) ||
    /^(osm|openstreetmap)(?:-|$)/.test(normalizedId)
  ) {
    return 'ODbL';
  }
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
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(filePath, 'utf8')) as unknown;
  } catch (error) {
    return [
      {
        level: 'error',
        file: filePath,
        path: '$',
        message: `无法读取 SOURCES.json：${error instanceof Error ? error.message : String(error)}`,
      },
    ];
  }
  return checkSourcesJson(pkg, parsed, { file: filePath });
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
    }
  }

  reportIssues('licenses', issues);
}

if (isMain(import.meta.url)) main();
