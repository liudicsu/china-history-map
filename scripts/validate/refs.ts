import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';
import { isMain } from '../lib/cli';
import { ROOT_DIR, contentDocuments, isRecord } from '../lib/io';
import { reportIssues, type Issue } from '../lib/issues';

export function loadBibliographyIds(
  filePath: string = join(ROOT_DIR, 'data-src', 'bibliography.yaml'),
): string[] {
  if (!existsSync(filePath)) return [];
  const parsed = parseYaml(readFileSync(filePath, 'utf8')) as unknown;
  const entries = Array.isArray(parsed)
    ? parsed
    : isRecord(parsed) && Array.isArray(parsed.entries)
      ? parsed.entries
      : [];
  return entries.flatMap((entry) =>
    isRecord(entry) && typeof entry.id === 'string' ? [entry.id] : [],
  );
}

export function loadDatasetIds(
  filePath: string = join(dirname(fileURLToPath(import.meta.url)), 'datasets.json'),
): string[] {
  if (!existsSync(filePath)) return [];
  const parsed = JSON.parse(readFileSync(filePath, 'utf8')) as unknown;
  const registry =
    isRecord(parsed) && isRecord(parsed.datasets) ? parsed.datasets : parsed;
  return isRecord(registry) ? Object.keys(registry) : [];
}

function checkSourceRefs(
  node: unknown,
  file: string,
  path: string,
  knownIds: Set<string>,
  issues: Issue[],
): void {
  if (Array.isArray(node)) {
    node.forEach((item, index) => checkSourceRefs(item, file, `${path}[${index}]`, knownIds, issues));
    return;
  }
  if (!isRecord(node)) return;

  for (const [key, child] of Object.entries(node)) {
    if (key === 'sources' && Array.isArray(child)) {
      child.forEach((source, index) => {
        if (!isRecord(source) || typeof source.id !== 'string') return;
        if (!knownIds.has(source.id)) {
          issues.push({
            level: 'error',
            file,
            path: `${path}.sources[${index}].id`,
            message: `来源 id 未登记：${source.id}`,
          });
        }
      });
    } else if (key === 'source' && isRecord(child) && typeof child.id === 'string') {
      if (!knownIds.has(child.id)) {
        issues.push({
          level: 'error',
          file,
          path: `${path}.source.id`,
          message: `来源 id 未登记：${child.id}`,
        });
      }
    }
    checkSourceRefs(child, file, `${path}.${key}`, knownIds, issues);
  }
}

export function checkRefs(value: unknown, file: string, knownIds: Iterable<string>): Issue[] {
  const issues: Issue[] = [];
  checkSourceRefs(value, file, '$', new Set(knownIds), issues);
  return issues;
}

export function main(): void {
  const knownIds = new Set([...loadBibliographyIds(), ...loadDatasetIds()]);
  const issues = contentDocuments().flatMap((document) =>
    checkRefs(document.data, document.file, knownIds),
  );
  reportIssues('refs', issues);
}

if (isMain(import.meta.url)) main();
