import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { basename, dirname, extname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { YAMLParseError, parse as parseYaml } from 'yaml';
import type { Issue } from './issues';

export const ROOT_DIR = process.env.VALIDATE_ROOT
  ? resolve(process.env.VALIDATE_ROOT)
  : resolve(dirname(fileURLToPath(import.meta.url)), '../..');

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function displayPath(filePath: string, rootDir: string = ROOT_DIR): string {
  return relative(rootDir, filePath).split(sep).join('/');
}

export function walkFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const files: string[] = [];
  const stack = [dir];

  while (stack.length > 0) {
    const current = stack.pop();
    if (!current) continue;
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const child = join(current, entry.name);
      if (entry.isDirectory()) stack.push(child);
      else if (entry.isFile()) files.push(child);
    }
  }

  return files.sort();
}

export interface ParseResult {
  data?: unknown;
  issue?: Issue;
}

function stripErrorDetail(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return message.split(/\r?\n/)[0] ?? message;
}

function jsonLineColumn(error: unknown, text: string): { line?: number; column?: number } {
  const message = error instanceof Error ? error.message : String(error);
  const lineColumn = /line (\d+) column (\d+)/i.exec(message);
  if (lineColumn) {
    return { line: Number(lineColumn[1]), column: Number(lineColumn[2]) };
  }
  const position = /position (\d+)/i.exec(message);
  if (!position) return {};
  const index = Number(position[1]);
  const before = text.slice(0, index);
  const lines = before.split(/\r\n|\r|\n/);
  return { line: lines.length, column: (lines.at(-1)?.length ?? 0) + 1 };
}

function parseIssue(file: string, kind: 'YAML' | 'JSON', error: unknown, text: string): Issue {
  let line: number | undefined;
  let column: number | undefined;

  if (kind === 'YAML' && error instanceof YAMLParseError) {
    const position = error.linePos?.[0];
    if (position) {
      line = position.line;
      column = position.col;
    }
  } else if (kind === 'JSON') {
    ({ line, column } = jsonLineColumn(error, text));
  }

  const location =
    line === undefined ? '$' : `line ${line}${column === undefined ? '' : `, column ${column}`}`;

  return {
    level: 'error',
    file,
    path: location,
    message: `${kind} 解析失败：${stripErrorDetail(error)}`,
  };
}

export function parseTextResult(text: string, file = '', extension = '.yaml'): ParseResult {
  if (extension === '.json' || extension === '.geojson') {
    try {
      return { data: JSON.parse(text) as unknown };
    } catch (error) {
      return { issue: parseIssue(file, 'JSON', error, text) };
    }
  }
  try {
    return { data: parseYaml(text) as unknown };
  } catch (error) {
    return { issue: parseIssue(file, 'YAML', error, text) };
  }
}

export function parseDataFileResult(filePath: string, rootDir: string = ROOT_DIR): ParseResult {
  const file = displayPath(filePath, rootDir);
  let text: string;
  try {
    text = readFileSync(filePath, 'utf8');
  } catch (error) {
    return {
      issue: {
        level: 'error',
        file,
        path: '$',
        message: `读取失败：${stripErrorDetail(error)}`,
      },
    };
  }
  return parseTextResult(text, file, extname(filePath).toLowerCase());
}

export function parseDataFile(filePath: string): unknown {
  const result = parseDataFileResult(filePath);
  if (result.issue) {
    const error = new Error(result.issue.message);
    Object.assign(error, { issue: result.issue });
    throw error;
  }
  return result.data;
}

/**
 * Archived official declarations (raw HTML snapshots, UN deposit PDFs and
 * their transcriptions). These are byte-pinned by sha256, so no linter,
 * formatter or content scanner may read or rewrite them.
 */
export const DECLARATION_ARCHIVE_DIR = 'data-src/basemap/declarations';

export function isDeclarationArchivePath(filePath: string, rootDir: string = ROOT_DIR): boolean {
  return isWithin(resolve(rootDir, filePath), resolve(rootDir, DECLARATION_ARCHIVE_DIR));
}

/**
 * Archived upstream licence/provenance evidence for third-party datasets
 * (e.g. geoBoundaries API metadata, metaData.txt, CITATION, blog snapshots;
 * DATA §13 L10). Byte-pinned by sha256 in each dataset's ARCHIVE.json.
 */
export const UPSTREAM_ARCHIVE_DIR = 'data-src/basemap/upstream';

export const TERRITORY_UPSTREAM_ARCHIVE_DIR = 'data-src/regimes/territory/upstream';

/** Every byte-pinned archive directory that linters, formatters and scanners must skip. */
export const ARCHIVE_DIRS = [
  DECLARATION_ARCHIVE_DIR,
  UPSTREAM_ARCHIVE_DIR,
  TERRITORY_UPSTREAM_ARCHIVE_DIR,
] as const;

export function isArchivePath(filePath: string, rootDir: string = ROOT_DIR): boolean {
  const absolute = resolve(rootDir, filePath);
  return ARCHIVE_DIRS.some((dir) => isWithin(absolute, resolve(rootDir, dir)));
}

function isWithin(filePath: string, parent: string): boolean {
  return filePath === parent || filePath.startsWith(`${parent}${sep}`);
}

export function contentFilePaths(rootDir: string = ROOT_DIR): string[] {
  const dataSrc = join(rootDir, 'data-src');
  const lintDir = join(dataSrc, 'lint');
  const bibliography = join(dataSrc, 'bibliography.yaml');
  const dataExtensions = new Set(['.yaml', '.yml', '.json', '.geojson']);

  const sourceFiles = walkFiles(dataSrc).filter((filePath) => {
    if (!dataExtensions.has(extname(filePath).toLowerCase())) return false;
    if (isWithin(filePath, lintDir)) return false;
    if (isArchivePath(filePath, rootDir)) return false;
    return filePath !== bibliography;
  });

  const publicData = join(rootDir, 'public', 'data');
  const publicFiles = walkFiles(publicData).filter((filePath) => {
    if (extname(filePath).toLowerCase() !== '.json') return false;
    const name = basename(filePath);
    return name !== 'SOURCES.json' && !name.startsWith('ATTRIBUTION');
  });

  return [...sourceFiles, ...publicFiles].sort();
}

export interface ContentDocument {
  absPath: string;
  file: string;
  data: unknown;
}

export interface ContentDocumentsResult {
  documents: ContentDocument[];
  issues: Issue[];
}

export function contentDocumentsWithIssues(rootDir: string = ROOT_DIR): ContentDocumentsResult {
  const documents: ContentDocument[] = [];
  const issues: Issue[] = [];

  for (const absPath of contentFilePaths(rootDir)) {
    const result = parseDataFileResult(absPath, rootDir);
    if (result.issue) {
      issues.push(result.issue);
      continue;
    }
    documents.push({
      absPath,
      file: displayPath(absPath, rootDir),
      data: result.data,
    });
  }

  return { documents, issues };
}

export function contentDocuments(rootDir: string = ROOT_DIR): ContentDocument[] {
  return contentDocumentsWithIssues(rootDir).documents;
}

export interface LocatedEntity {
  entity: Record<string, unknown>;
  file: string;
  path: string;
}

export function findContentEntities(value: unknown, file: string, path = '$'): LocatedEntity[] {
  const found: LocatedEntity[] = [];

  const visit = (node: unknown, currentPath: string): void => {
    if (Array.isArray(node)) {
      node.forEach((item, index) => visit(item, `${currentPath}[${index}]`));
      return;
    }
    if (!isRecord(node)) return;

    if (typeof node.id === 'string' && typeof node.type === 'string') {
      found.push({ entity: node, file, path: currentPath });
    }
    for (const [key, child] of Object.entries(node)) {
      visit(child, `${currentPath}.${key}`);
    }
  };

  visit(value, path);
  return found;
}

export interface ContentEntitiesResult {
  entities: LocatedEntity[];
  issues: Issue[];
}

export function collectContentEntitiesWithIssues(
  rootDir: string = ROOT_DIR,
): ContentEntitiesResult {
  const { documents, issues } = contentDocumentsWithIssues(rootDir);
  return {
    entities: documents.flatMap((document) => findContentEntities(document.data, document.file)),
    issues,
  };
}

export function collectContentEntities(rootDir: string = ROOT_DIR): LocatedEntity[] {
  return collectContentEntitiesWithIssues(rootDir).entities;
}
