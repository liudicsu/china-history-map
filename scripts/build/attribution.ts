import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { PACKAGE_ID, PACKAGE_LICENSE } from '../../schema/enums';
import {
  DATASETS,
  datasetAttribution,
  mapAttribution,
  type DatasetRegistry,
} from '../../src/lib/attribution';

export interface SourceEntry {
  id: string;
  license: string;
  url?: string;
  version?: string;
  sha256?: string;
}

export interface SourcesDocument {
  file: string;
  sources: SourceEntry[];
  builtAt?: string;
  script?: string;
}

export interface PackageAttribution {
  name: string;
  license: string;
  hasSources: boolean;
  files: SourcesDocument[];
}

export interface CollectedAttribution {
  packages: PackageAttribution[];
}

// Package licences come from the single source of truth (schema/enums.ts, DATA §1.2).
const PACKAGE_DEFINITIONS = PACKAGE_ID.map((name) => ({ name, license: PACKAGE_LICENSE[name] }));

const PACKAGE_LICENSES = new Map<string, string>(
  PACKAGE_DEFINITIONS.map((definition) => [definition.name, definition.license]),
);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readString(record: Record<string, unknown>, key: string): string | undefined {
  const value = record[key];
  return typeof value === 'string' ? value : undefined;
}

function compareStrings(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

function uniqueSorted(values: Iterable<string>): string[] {
  return [...new Set(values)].sort(compareStrings);
}

function parseSourceEntry(value: unknown, context: string): SourceEntry {
  if (!isRecord(value)) {
    throw new Error(`${context}: source entry must be an object`);
  }

  const id = readString(value, 'id');
  const license = readString(value, 'license');
  if (!id) throw new Error(`${context}: source.id is required`);
  if (!license) throw new Error(`${context}: source.license is required`);

  const source: SourceEntry = { id, license };
  const url = readString(value, 'url');
  const version = readString(value, 'version');
  const sha256 = readString(value, 'sha256');
  if (url) source.url = url;
  if (version) source.version = version;
  if (sha256) source.sha256 = sha256;
  return source;
}

function parseSourcesDocument(value: unknown, context: string): SourcesDocument {
  if (!isRecord(value)) {
    throw new Error(`${context}: file record must be an object`);
  }

  const file = readString(value, 'file');
  if (!file) throw new Error(`${context}: file is required`);

  const rawSources = value.sources;
  if (!Array.isArray(rawSources)) {
    throw new Error(`${context}: sources must be an array`);
  }

  const document: SourcesDocument = {
    file,
    sources: rawSources.map((entry, index) =>
      parseSourceEntry(entry, `${context}.sources[${index}]`),
    ),
  };
  const builtAt = readString(value, 'builtAt');
  const script = readString(value, 'script');
  if (builtAt) document.builtAt = builtAt;
  if (script) document.script = script;
  return document;
}

function normalizePublicRelPath(raw: string): string {
  return raw.replace(/^public\/data\//, '');
}

function readPackage(dataDir: string, name: string): PackageAttribution {
  const license = PACKAGE_LICENSES.get(name) ?? 'UNKNOWN';
  const sourcesPath = join(dataDir, name, 'SOURCES.json');

  if (!existsSync(sourcesPath)) {
    return { name, license, hasSources: false, files: [] };
  }

  const parsed: unknown = JSON.parse(readFileSync(sourcesPath, 'utf8'));
  let files: SourcesDocument[];

  if (Array.isArray(parsed)) {
    files = parsed
      .map((entry, index) => parseSourcesDocument(entry, `${sourcesPath}[${index}]`))
      .sort((a, b) => compareStrings(a.file, b.file));
  } else if (isRecord(parsed) && Array.isArray(parsed.sources)) {
    const sources = parsed.sources.map((entry, index) =>
      parseSourceEntry(entry, `${sourcesPath}.sources[${index}]`),
    );
    const builtAt = readString(parsed, 'builtAt');
    const script = readString(parsed, 'script');
    const listedFiles: string[] = [];
    if (isRecord(parsed.walls)) {
      const wallFile = readString(parsed.walls, 'file');
      const wallMap = readString(parsed.walls, 'map');
      if (wallFile) listedFiles.push(normalizePublicRelPath(wallFile));
      if (wallMap) listedFiles.push(normalizePublicRelPath(wallMap));
    }
    if (listedFiles.length === 0) {
      const singleFile = readString(parsed, 'file');
      listedFiles.push(singleFile ? normalizePublicRelPath(singleFile) : `${name}/SOURCES.json`);
    }
    files = uniqueSorted(listedFiles).map((file) => {
      const document: SourcesDocument = { file, sources };
      if (builtAt) document.builtAt = builtAt;
      if (script) document.script = script;
      return document;
    });
  } else {
    throw new Error(`${sourcesPath}: expected an array of file records or an object with sources`);
  }

  const hasSources = files.some((document) => document.sources.length > 0);
  return { name, license, hasSources, files };
}

export function collectSources(rootDir: string): CollectedAttribution {
  const dataDir = join(rootDir, 'public', 'data');
  const known = new Set<string>(PACKAGE_DEFINITIONS.map((definition) => definition.name));
  const packageNames: string[] = PACKAGE_DEFINITIONS.map((definition) => definition.name);

  if (existsSync(dataDir) && statSync(dataDir).isDirectory()) {
    const discovered = readdirSync(dataDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort(compareStrings);

    for (const name of discovered) {
      if (!known.has(name)) {
        packageNames.push(name);
        known.add(name);
      }
    }
  }

  return {
    packages: packageNames.map((name) => readPackage(dataDir, name)),
  };
}

function escapeCell(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

function code(value: string): string {
  return `\`${escapeCell(value)}\``;
}

interface AggregatedSource {
  id: string;
  license: string;
  url?: string;
  version?: string;
  files: Set<string>;
}

function aggregateSources(files: SourcesDocument[]): AggregatedSource[] {
  const aggregated = new Map<string, AggregatedSource>();

  for (const document of files) {
    for (const source of document.sources) {
      const key = [source.id, source.license, source.url ?? '', source.version ?? ''].join(
        '\u0000',
      );
      const existing = aggregated.get(key);
      if (existing) {
        existing.files.add(document.file);
      } else {
        aggregated.set(key, {
          id: source.id,
          license: source.license,
          ...(source.url ? { url: source.url } : {}),
          ...(source.version ? { version: source.version } : {}),
          files: new Set([document.file]),
        });
      }
    }
  }

  return [...aggregated.values()].sort((a, b) => {
    return (
      compareStrings(a.id, b.id) ||
      compareStrings(a.license, b.license) ||
      compareStrings(a.url ?? '', b.url ?? '') ||
      compareStrings(a.version ?? '', b.version ?? '')
    );
  });
}

export function renderAttribution(
  collected: CollectedAttribution,
  datasets: DatasetRegistry = DATASETS,
): string {
  const lines: string[] = [];

  lines.push('# 数据许可与署名 / Data Licenses and Attribution', '');
  lines.push(
    '本站是**汇编作品**（collection）：代码以 MIT 许可发布，数据按来源许可分包发布（`public/data/<pkg>/`）。各包保留自己的许可，只在运行时作为独立图层或文件叠加显示，不在源数据层合并改编。详见 `docs/DATA.md` §1 与 §1.2。',
    '',
  );
  lines.push(
    '> 本文件由 `scripts/build/attribution.ts` 根据各包 `SOURCES.json` 自动生成，请勿手工编辑。',
    '',
  );
  lines.push('## 数据包与许可 / Packages and licenses', '');
  lines.push('| 数据包 / Package | 许可 / License |', '| --- | --- |');

  for (const pkg of collected.packages) {
    lines.push(`| ${code(pkg.name)} | ${escapeCell(pkg.license)} |`);
  }
  lines.push('');
  lines.push('## 仅引事实的二手著作 / Citation-only secondary works', '');
  lines.push(
    '`LicenseRef-citation-only`：受版权保护的现代研究著作，只引用个别事实，注明书名、章节（页码未核时注明“页码待核”），不录原文。这类来源的 SourceRef 不得带 `quote`（`licenses` 门禁检查，含 `data-src/` 中的来源）；它不改变任何数据包的许可，所有数据包都可以引用。',
    '',
  );

  const attributed = Object.keys(datasets)
    .sort(compareStrings)
    .filter((id) => datasetAttribution(id, datasets).length > 0);
  if (attributed.length > 0) {
    lines.push('## 必须显示的署名 / Required attribution', '');
    lines.push(
      '以下数据集只要在地图或页面上显示，就必须同时显示其全部署名行（地图右下角署名控件按可见图层取用，`src/lib/attribution.ts`；来源登记 `scripts/validate/datasets.json`）。',
      '',
    );
    for (const id of attributed) {
      lines.push(
        `- ${code(id)}：${datasetAttribution(id, datasets)
          .map((line) => escapeCell(line))
          .join('；')}`,
      );
    }
    lines.push('');
  }

  const hasOsmData = collected.packages.some((pkg) => pkg.name === 'osm' && pkg.hasSources);
  if (hasOsmData) {
    lines.push('> 本数据包含 OpenStreetMap 数据：© OpenStreetMap contributors (ODbL 1.0)', '');
  }

  for (const pkg of collected.packages) {
    lines.push(`## ${code(pkg.name)} — ${escapeCell(pkg.license)}`, '');

    if (!pkg.hasSources) {
      lines.push('（尚无数据）', '');
      continue;
    }

    if (pkg.name === 'osm') {
      lines.push('© OpenStreetMap contributors (ODbL 1.0)', '');
    }

    const scripts = uniqueSorted(
      pkg.files.flatMap((document) => (document.script ? [document.script] : [])),
    );
    const buildTimes = uniqueSorted(
      pkg.files.flatMap((document) => (document.builtAt ? [document.builtAt] : [])),
    );

    if (scripts.length > 0) {
      lines.push(`- 构建脚本 / script: ${scripts.map((script) => code(script)).join(', ')}`);
    }
    if (buildTimes.length > 0) {
      lines.push(`- 构建时间 / builtAt: ${buildTimes.map((value) => code(value)).join(', ')}`);
    }
    if (scripts.length > 0 || buildTimes.length > 0) {
      lines.push('');
    }

    const sources = aggregateSources(pkg.files);
    if (sources.length === 0) {
      lines.push('_（无登记来源）_', '');
      continue;
    }

    lines.push(
      '| 来源 id / Source | 许可 / License | URL | 版本 / Version | 使用文件 / Files |',
      '| --- | --- | --- | --- | --- |',
    );

    for (const source of sources) {
      const files = uniqueSorted(source.files)
        .map((file) => code(file))
        .join('<br>');
      lines.push(
        `| ${code(source.id)} | ${escapeCell(source.license)} | ${
          source.url ? escapeCell(source.url) : '—'
        } | ${source.version ? escapeCell(source.version) : '—'} | ${files} |`,
      );
    }
    lines.push('');

    const credits = mapAttribution(
      sources.map((source) => source.id),
      datasets,
    );
    if (credits.length > 0) {
      lines.push(...renderCreditLines(credits.map((line) => escapeCell(line))), '');
    }
  }

  return `${lines.join('\n').trimEnd()}\n`;
}

/**
 * Render the package attribution line(s).
 *
 * attribution-consistency.ts rejects a line that mentions both geoBoundaries and a plain
 * CC BY licence (geoBoundaries is PDDL-1.0). When the joined credits would trip that rule,
 * the plain CC BY credits move to their own attribution line; otherwise output is unchanged.
 */
const PLAIN_CC_BY = /CC\s*[-\s]?BY(?!\s*[-\s]\s*(?:NC|SA|ND)\b)/i;

export function renderCreditLines(credits: readonly string[]): string[] {
  const joined = credits.join('；');
  const conflict =
    joined.toLowerCase().includes('geoboundaries') &&
    credits.some((line) => PLAIN_CC_BY.test(line));
  if (!conflict) return [`署名 / Attribution：${joined}`];

  const plain = credits.filter((line) => !PLAIN_CC_BY.test(line));
  const ccBy = credits.filter((line) => PLAIN_CC_BY.test(line));
  const out: string[] = [];
  if (plain.length > 0) out.push(`署名 / Attribution：${plain.join('；')}`);
  if (ccBy.length > 0) out.push(`署名 / Attribution：${ccBy.join('；')}`);
  return out;
}

interface CliOptions {
  root: string;
  outDocs?: string | true;
  outPublic?: string | true;
}

function usage(): void {
  console.log(`Usage: tsx scripts/build/attribution.ts [options]

  --root=<dir>        Project root (default: current directory)
  --out-docs[=<file>] Output for docs/DATA_LICENSES.md
  --out-public[=<file>] Output for public/data/ATTRIBUTION.md
  --help, -h          Show this help`);
}

function parseArgs(argv: string[]): CliOptions {
  let root = process.cwd();
  let outDocs: string | true | undefined;
  let outPublic: string | true | undefined;

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--root' || arg === '--out-docs' || arg === '--out-public') {
      const next = argv[index + 1];
      const hasValue = next !== undefined && !next.startsWith('--');

      if (arg === '--root') {
        if (!hasValue) throw new Error('--root requires a directory');
        root = next ?? '';
        index += 1;
      } else if (arg === '--out-docs') {
        outDocs = hasValue ? next : true;
        if (hasValue) index += 1;
      } else {
        outPublic = hasValue ? next : true;
        if (hasValue) index += 1;
      }
    } else if (arg.startsWith('--root=')) {
      root = arg.slice('--root='.length);
    } else if (arg.startsWith('--out-docs=')) {
      outDocs = arg.slice('--out-docs='.length);
    } else if (arg.startsWith('--out-public=')) {
      outPublic = arg.slice('--out-public='.length);
    } else {
      throw new Error(`Unknown option: ${arg}`);
    }
  }

  if (!root) throw new Error('--root cannot be empty');
  return { root: resolve(root), outDocs, outPublic };
}

function resolveOutput(value: string | true | undefined, fallback: string): string {
  return typeof value === 'string' && value.length > 0 ? resolve(value) : fallback;
}

export function main(argv: string[] = process.argv.slice(2)): void {
  if (argv.includes('--help') || argv.includes('-h')) {
    usage();
    return;
  }

  let options: CliOptions;
  try {
    options = parseArgs(argv);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    usage();
    process.exitCode = 1;
    return;
  }

  runAttributionBuild(options.root, {
    outDocs: resolveOutput(options.outDocs, join(options.root, 'docs', 'DATA_LICENSES.md')),
    outPublic: resolveOutput(
      options.outPublic,
      join(options.root, 'public', 'data', 'ATTRIBUTION.md'),
    ),
  });
}

export function runAttributionBuild(
  rootDir: string = process.cwd(),
  outputs?: { outDocs?: string; outPublic?: string },
): void {
  const collected = collectSources(rootDir);
  const markdown = renderAttribution(collected);
  const docsPath = outputs?.outDocs ?? join(rootDir, 'docs', 'DATA_LICENSES.md');
  const publicPath = outputs?.outPublic ?? join(rootDir, 'public', 'data', 'ATTRIBUTION.md');

  for (const outputPath of [docsPath, publicPath]) {
    mkdirSync(dirname(outputPath), { recursive: true });
    writeFileSync(outputPath, markdown, 'utf8');
    console.log(`wrote ${outputPath}`);
  }
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
