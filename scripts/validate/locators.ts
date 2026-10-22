import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { isMain } from '../lib/cli';
import { ROOT_DIR, displayPath, isRecord, parseDataFileResult } from '../lib/io';
import { reportIssues, type Issue } from '../lib/issues';
import {
  checkFrozenPagesCovered,
  checkWikisourceCitations,
  citationFilePaths,
  collectWikisourceCitations,
  type WikisourceCitation,
} from '../lib/wikisource-citations';
import type { WikisourceBook } from '../fetch/wikisource';
import type { WikisourceLocator } from '../../schema/types';

const BOOKS_FILE = 'data-src/wikisource-books.yaml';
const GENERATED_FILE = 'data-src/wikisource-locators.generated.yaml';

function loadBooks(issues: Issue[]): WikisourceBook[] {
  const filePath = join(ROOT_DIR, BOOKS_FILE);
  const result = parseDataFileResult(filePath);
  if (result.issue) {
    issues.push(result.issue);
    return [];
  }
  const parsed = result.data;
  const books = Array.isArray(parsed)
    ? parsed
    : isRecord(parsed) && Array.isArray(parsed.books)
      ? parsed.books
      : undefined;
  if (!books) {
    issues.push({
      level: 'error',
      file: BOOKS_FILE,
      path: '$',
      message: '维基文库书目须为数组',
    });
    return [];
  }
  return books as WikisourceBook[];
}

function loadLocators(issues: Issue[]): WikisourceLocator[] {
  const filePath = join(ROOT_DIR, GENERATED_FILE);
  const result = parseDataFileResult(filePath);
  if (result.issue) {
    issues.push(result.issue);
    return [];
  }
  if (!Array.isArray(result.data)) {
    issues.push({
      level: 'error',
      file: GENERATED_FILE,
      path: '$',
      message: '生成表格式无效：须为数组',
    });
    return [];
  }
  return result.data as WikisourceLocator[];
}

function loadCitations(issues: Issue[]): WikisourceCitation[] {
  const citations: WikisourceCitation[] = [];
  for (const filePath of citationFilePaths(ROOT_DIR)) {
    const result = parseDataFileResult(filePath, ROOT_DIR);
    if (result.issue) {
      issues.push(result.issue);
      continue;
    }
    citations.push(...collectWikisourceCitations(result.data, displayPath(filePath, ROOT_DIR)));
  }
  return citations;
}

export function main(): void {
  if (!existsSync(join(ROOT_DIR, BOOKS_FILE))) {
    reportIssues('locators', []);
    return;
  }

  const issues: Issue[] = [];
  const books = loadBooks(issues);
  const locators = loadLocators(issues);
  const citations = loadCitations(issues);

  if (locators.length === 0) {
    issues.push({
      level: 'error',
      file: GENERATED_FILE,
      path: '$',
      message: '生成表为空：至少要覆盖已锁定的卷',
    });
  }

  issues.push(...checkFrozenPagesCovered({ books, locators }));
  issues.push(...checkWikisourceCitations({ books, locators, citations }));

  reportIssues('locators', issues);
}

if (isMain(import.meta.url)) main();
