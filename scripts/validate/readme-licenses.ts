import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PACKAGE_ID, PACKAGE_LICENSE, type PackageId } from '../../schema/enums';
import { isMain } from '../lib/cli';
import { ROOT_DIR } from '../lib/io';
import { reportIssues, type Issue } from '../lib/issues';

/** One package licence statement in README (`- \`eras\`：CC BY-SA 4.0（…）`). */
export interface ReadmeLicenseLine {
  pkg: string;
  /** Licence text as written, e.g. `CC BY-SA 4.0`. */
  text: string;
  /** SPDX-style id derived from the text, e.g. `CC-BY-SA-4.0`. */
  spdx: string;
  line: number;
}

const LINE_PATTERN = /^\s*[-*]\s+`([a-z0-9-]+)`\s*[：:]\s*([^（(，,；;]+)/u;

/** Turn `CC BY-NC-SA 4.0` / `ODbL 1.0` into the SPDX form used by schema/enums.ts. */
export function licenseTextToSpdx(text: string): string {
  return text.trim().replace(/\s+/g, '-');
}

/** Parse the `## 许可` section of README into package licence statements. */
export function parseReadmeLicenses(readme: string): ReadmeLicenseLine[] {
  const lines = readme.split(/\r?\n/);
  const start = lines.findIndex((line) => /^##\s+许可\s*$/.test(line));
  if (start < 0) return [];
  const found: ReadmeLicenseLine[] = [];
  for (let index = start + 1; index < lines.length; index += 1) {
    const line = lines[index]!;
    if (/^##\s/.test(line)) break;
    const match = LINE_PATTERN.exec(line);
    if (!match) continue;
    const text = match[2]!.trim();
    found.push({ pkg: match[1]!, text, spdx: licenseTextToSpdx(text), line: index + 1 });
  }
  return found;
}

/** Every README package statement must name a known package and match PACKAGE_LICENSE. */
export function checkReadmeLicenses(readme: string, file = 'README.md'): Issue[] {
  const issues: Issue[] = [];
  const statements = parseReadmeLicenses(readme);
  if (statements.length === 0) {
    issues.push({
      level: 'error',
      file,
      path: '## 许可',
      message: 'README 缺少各数据包的许可声明',
    });
  }
  const seen = new Set<string>();
  for (const statement of statements) {
    const path = `line ${statement.line}`;
    if (!(PACKAGE_ID as readonly string[]).includes(statement.pkg)) {
      issues.push({ level: 'error', file, path, message: `未知数据包 \`${statement.pkg}\`` });
      continue;
    }
    if (seen.has(statement.pkg)) {
      issues.push({ level: 'error', file, path, message: `数据包 \`${statement.pkg}\` 重复声明` });
    }
    seen.add(statement.pkg);
    const expected = PACKAGE_LICENSE[statement.pkg as PackageId];
    if (statement.spdx !== expected) {
      issues.push({
        level: 'error',
        file,
        path,
        message: `README 写 \`${statement.pkg}\` 为 ${statement.text}，与 schema/enums.ts 的 ${expected} 不符`,
      });
    }
  }
  return issues;
}

const ATTRIBUTION_ROW = /^\|\s*`([a-z0-9-]+)`\s*\|\s*([^|]+?)\s*\|\s*$/;

/** Package table rows (`| \`eras\` | CC-BY-SA-4.0 |`) of a generated attribution document. */
export function parseAttributionLicenses(markdown: string): Map<string, string> {
  const rows = new Map<string, string>();
  for (const line of markdown.split(/\r?\n/)) {
    const match = ATTRIBUTION_ROW.exec(line);
    if (match) rows.set(match[1]!, match[2]!);
  }
  return rows;
}

/**
 * The generated attribution documents (scripts/build/attribution.ts) must list every package with
 * its PACKAGE_LICENSE, and README must agree with them (both are checked against schema/enums.ts).
 */
export function checkAttributionLicenses(markdown: string, file: string): Issue[] {
  const issues: Issue[] = [];
  const rows = parseAttributionLicenses(markdown);
  for (const pkg of PACKAGE_ID) {
    const listed = rows.get(pkg);
    if (listed !== PACKAGE_LICENSE[pkg]) {
      issues.push({
        level: 'error',
        file,
        path: `\`${pkg}\``,
        message: `署名文档写 \`${pkg}\` 为 ${listed ?? '（缺失）'}，与 schema/enums.ts 的 ${PACKAGE_LICENSE[pkg]} 不符；请重跑 scripts/build/attribution.ts`,
      });
    }
  }
  return issues;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Whether a parsed SOURCES.json document (array or object format) contains at least one source entry. */
export function sourcesJsonHasEntries(parsed: unknown): boolean {
  if (Array.isArray(parsed)) {
    return parsed.some(
      (record) => isRecord(record) && Array.isArray(record.sources) && record.sources.length > 0,
    );
  }
  if (!isRecord(parsed)) return false;
  if (Array.isArray(parsed.sources) && parsed.sources.length > 0) return true;
  if (Array.isArray(parsed.files)) {
    return parsed.files.some(
      (record) => isRecord(record) && Array.isArray(record.sources) && record.sources.length > 0,
    );
  }
  return false;
}

/** Return every package whose `public/data/<pkg>/SOURCES.json` exists and has at least one source entry. */
export function nonEmptySourcePackages(rootDir: string = ROOT_DIR): PackageId[] {
  const found: PackageId[] = [];
  for (const pkg of PACKAGE_ID) {
    const sourcesPath = join(rootDir, 'public', 'data', pkg, 'SOURCES.json');
    if (!existsSync(sourcesPath)) continue;
    try {
      const parsed: unknown = JSON.parse(readFileSync(sourcesPath, 'utf8'));
      if (sourcesJsonHasEntries(parsed)) found.push(pkg);
    } catch {
      // Malformed JSON is reported by the licenses validator; skip here.
    }
  }
  return found;
}

const PACKAGE_HEADING = /^##\s+`([a-z0-9-]+)`\s+—\s+/;

/** Parse per-package section bodies (`## `<pkg>` — ...`) of an attribution document. */
export function parseAttributionSections(markdown: string): Map<string, string> {
  const sections = new Map<string, string>();
  const lines = markdown.split(/\r?\n/);
  let currentPkg: string | null = null;
  let buffer: string[] = [];

  const flush = (): void => {
    if (currentPkg !== null) {
      sections.set(currentPkg, buffer.join('\n').trim());
    }
  };

  for (const line of lines) {
    const heading = PACKAGE_HEADING.exec(line);
    if (heading) {
      flush();
      currentPkg = heading[1]!;
      buffer = [];
      continue;
    }
    if (/^##\s/.test(line)) {
      flush();
      currentPkg = null;
      buffer = [];
      continue;
    }
    if (currentPkg !== null) buffer.push(line);
  }
  flush();
  return sections;
}

/**
 * Forbid the `（尚无数据）` placeholder in attribution/license docs for any package whose
 * `SOURCES.json` is non-empty (TR-196 P0-2).
 */
export function checkAttributionNoEmptyPlaceholders(
  markdown: string,
  nonEmptyPackages: Iterable<PackageId>,
  file: string,
): Issue[] {
  const issues: Issue[] = [];
  const sections = parseAttributionSections(markdown);
  for (const pkg of nonEmptyPackages) {
    const body = sections.get(pkg);
    if (body === undefined || body.includes('（尚无数据）')) {
      issues.push({
        level: 'error',
        file,
        path: '`' + pkg + '`',
        message:
          '数据包 `' +
          pkg +
          '` 的 SOURCES.json 非空，但署名文档仍为“（尚无数据）”或缺失段落；请重跑 scripts/build/attribution.ts',
      });
    }
  }
  return issues;
}

export const ATTRIBUTION_DOCS = ['docs/DATA_LICENSES.md', 'public/data/ATTRIBUTION.md'] as const;

export function main(): void {
  const issues: Issue[] = [];
  const readmePath = join(ROOT_DIR, 'README.md');
  if (existsSync(readmePath)) {
    issues.push(...checkReadmeLicenses(readFileSync(readmePath, 'utf8')));
  }
  const nonEmptyPackages = nonEmptySourcePackages(ROOT_DIR);
  for (const doc of ATTRIBUTION_DOCS) {
    const path = join(ROOT_DIR, doc);
    if (existsSync(path)) {
      const markdown = readFileSync(path, 'utf8');
      issues.push(...checkAttributionLicenses(markdown, doc));
      issues.push(...checkAttributionNoEmptyPlaceholders(markdown, nonEmptyPackages, doc));
    }
  }
  reportIssues('readme-licenses', issues);
}

if (isMain(import.meta.url)) main();
