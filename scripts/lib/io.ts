import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { basename, dirname, extname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';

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

export function parseDataFile(filePath: string): unknown {
  const extension = extname(filePath).toLowerCase();
  const text = readFileSync(filePath, 'utf8');
  if (extension === '.json' || extension === '.geojson') return JSON.parse(text) as unknown;
  return parseYaml(text) as unknown;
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

export function contentDocuments(rootDir: string = ROOT_DIR): ContentDocument[] {
  return contentFilePaths(rootDir).map((absPath) => ({
    absPath,
    file: displayPath(absPath, rootDir),
    data: parseDataFile(absPath),
  }));
}

export interface LocatedEntity {
  entity: Record<string, unknown>;
  file: string;
  path: string;
}

export function findContentEntities(
  value: unknown,
  file: string,
  path = '$',
): LocatedEntity[] {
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

export function collectContentEntities(rootDir: string = ROOT_DIR): LocatedEntity[] {
  return contentDocuments(rootDir).flatMap((document) =>
    findContentEntities(document.data, document.file),
  );
}
