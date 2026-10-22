import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isMain } from '../lib/cli';
import {
  ROOT_DIR,
  contentDocumentsWithIssues,
  isRecord,
  parseDataFileResult,
} from '../lib/io';
import { reportIssues, type Issue } from '../lib/issues';

export interface IdLoadResult {
  ids: string[];
  issue?: Issue;
}

export function loadBibliographyWithIssues(
  filePath: string = join(ROOT_DIR, 'data-src', 'bibliography.yaml'),
): IdLoadResult {
  if (!existsSync(filePath)) return { ids: [] };
  const result = parseDataFileResult(filePath);
  if (result.issue) return { ids: [], issue: result.issue };
  const parsed = result.data;
  const entries = Array.isArray(parsed)
    ? parsed
    : isRecord(parsed) && Array.isArray(parsed.entries)
      ? parsed.entries
      : [];
  return {
    ids: entries.flatMap((entry) =>
      isRecord(entry) && typeof entry.id === 'string' ? [entry.id] : [],
    ),
  };
}

export function loadDatasetWithIssues(
  filePath: string = join(dirname(fileURLToPath(import.meta.url)), 'datasets.json'),
): IdLoadResult {
  if (!existsSync(filePath)) return { ids: [] };
  const result = parseDataFileResult(filePath);
  if (result.issue) return { ids: [], issue: result.issue };
  const parsed = result.data;
  const registry =
    isRecord(parsed) && isRecord(parsed.datasets) ? parsed.datasets : parsed;
  return { ids: isRecord(registry) ? Object.keys(registry) : [] };
}

export function loadBibliographyIds(
  filePath: string = join(ROOT_DIR, 'data-src', 'bibliography.yaml'),
): string[] {
  return loadBibliographyWithIssues(filePath).ids;
}

export function loadDatasetIds(
  filePath: string = join(dirname(fileURLToPath(import.meta.url)), 'datasets.json'),
): string[] {
  return loadDatasetWithIssues(filePath).ids;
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
  const bibliography = loadBibliographyWithIssues();
  const datasets = loadDatasetWithIssues();
  const knownIds = new Set([...bibliography.ids, ...datasets.ids]);
  const { documents, issues } = contentDocumentsWithIssues();
  if (bibliography.issue) issues.push(bibliography.issue);
  if (datasets.issue) issues.push(datasets.issue);
  issues.push(
    ...documents.flatMap((document) =>
      checkRefs(document.data, document.file, knownIds),
    ),
  );
  reportIssues('refs', issues);
}

if (isMain(import.meta.url)) main();
