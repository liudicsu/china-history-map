import { existsSync, readFileSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import * as OpenCC from 'opencc-js';
import { isMain } from '../lib/cli';
import {
  ROOT_DIR,
  contentDocumentsWithIssues,
  isRecord,
  parseDataFileResult,
} from '../lib/io';
import { reportIssues, type Issue } from '../lib/issues';

let converter: ((text: string) => string) | undefined;

function toSimplified(text: string): string {
  converter ??= OpenCC.Converter({ from: 't', to: 'cn' });
  return converter(text);
}

export function normalizeText(text: string): string {
  return toSimplified(text)
    .replace(/[\s\p{P}]/gu, '')
    .replace(/[!-/:-@[-`{-~]/g, '');
}

export interface QuoteLocation {
  book: string;
  chapter: string;
}

export interface QuoteCheckResult {
  ok: boolean;
  reason?: 'missing-file' | 'not-found' | 'bad-locator' | 'empty-quote';
  textFile?: string;
}

export function parseLocator(locator: string): QuoteLocation | null {
  const parts = locator.split('·').map((part) => part.trim());
  if (parts.length < 2 || !parts[0] || !parts[1]) return null;
  return { book: parts[0], chapter: parts[1] };
}

export interface NoTextBookSet {
  names: Set<string>;
  issue?: Issue;
}

export function loadNoTextBooks(
  filePath: string = join(ROOT_DIR, 'data-src', 'wikisource-books.yaml'),
): NoTextBookSet {
  if (!existsSync(filePath)) return { names: new Set() };

  const result = parseDataFileResult(filePath);
  if (result.issue) return { names: new Set(), issue: result.issue };

  const parsed = result.data;
  const books = Array.isArray(parsed)
    ? parsed
    : isRecord(parsed) && Array.isArray(parsed.books)
      ? parsed.books
      : [];
  const names = new Set<string>();

  for (const book of books) {
    if (!isRecord(book) || book.noText !== true) continue;
    if (typeof book.title === 'string') names.add(normalizeText(book.title));
    if (typeof book.wikisourceTitle === 'string') {
      names.add(normalizeText(book.wikisourceTitle));
    }
  }

  return { names };
}

export function checkQuote(
  quote: string,
  location: QuoteLocation,
  rootDir: string = join(ROOT_DIR, 'data-raw', 'wikisource'),
): QuoteCheckResult {
  const normalizedQuote = normalizeText(quote);
  if (normalizedQuote.length === 0) return { ok: false, reason: 'empty-quote' };

  if (
    !location.book ||
    !location.chapter ||
    location.book.includes('/') ||
    location.chapter.includes('/') ||
    location.book.includes('..') ||
    location.chapter.includes('..')
  ) {
    return { ok: false, reason: 'bad-locator' };
  }

  const root = resolve(rootDir);
  const textFile = resolve(root, location.book, `${location.chapter}.txt`);
  if (!textFile.startsWith(`${root}${sep}`)) return { ok: false, reason: 'bad-locator' };
  if (!existsSync(textFile)) return { ok: false, reason: 'missing-file', textFile };

  const text = normalizeText(readFileSync(textFile, 'utf8'));
  if (text.includes(normalizedQuote)) return { ok: true, textFile };
  return { ok: false, reason: 'not-found', textFile };
}

function visitQuotes(
  node: unknown,
  file: string,
  path: string,
  callback: (quote: string, locator: string | undefined, file: string, path: string) => void,
): void {
  if (Array.isArray(node)) {
    node.forEach((item, index) => visitQuotes(item, file, `${path}[${index}]`, callback));
    return;
  }
  if (!isRecord(node)) return;

  if (typeof node.quote === 'string') {
    const locator = typeof node.locator === 'string' ? node.locator : undefined;
    callback(node.quote, locator, file, path);
  }
  for (const [key, child] of Object.entries(node)) {
    visitQuotes(child, file, `${path}.${key}`, callback);
  }
}

export function main(): void {
  const rootDir = process.env.QUOTES_ROOT
    ? resolve(process.env.QUOTES_ROOT)
    : join(ROOT_DIR, 'data-raw', 'wikisource');
  const allowMissing = process.env.QUOTES_ALLOW_MISSING === '1';
  const noTextBooks = loadNoTextBooks();
  const { documents, issues } = contentDocumentsWithIssues();
  if (noTextBooks.issue) issues.push(noTextBooks.issue);

  for (const document of documents) {
    visitQuotes(document.data, document.file, '$', (quote, locator, file, path) => {
      if (!locator) {
        issues.push({
          level: 'error',
          file,
          path,
          message: '引文缺少 locator（应形如 <书名>·<篇名>）',
        });
        return;
      }
      const location = parseLocator(locator);
      if (!location) {
        issues.push({
          level: 'error',
          file,
          path,
          message: `引文 locator 格式无效：${locator}`,
        });
        return;
      }

      if (noTextBooks.names.has(normalizeText(location.book))) {
        issues.push({
          level: 'error',
          file,
          path,
          message: `《${location.book}》维基文库无文本（noText），不能作为逐字引文来源，只能注卷页`,
        });
        return;
      }

      const result = checkQuote(quote, location, rootDir);
      if (result.ok) return;

      if (result.reason === 'missing-file') {
        issues.push({
          level: allowMissing ? 'warn' : 'error',
          file,
          path,
          message: allowMissing
            ? `原文缺失（已按 QUOTES_ALLOW_MISSING=1 降级为警告）：${locator}`
            : `原文缺失：${locator}`,
        });
        return;
      }

      if (result.reason === 'empty-quote') {
        issues.push({ level: 'error', file, path, message: '引文为空' });
        return;
      }

      issues.push({
        level: 'error',
        file,
        path,
        message: `引文未在原文中找到：${locator}`,
      });
    });
  }

  reportIssues('quotes', issues);
}

if (isMain(import.meta.url)) main();
