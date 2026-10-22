import { existsSync, readFileSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import * as OpenCC from 'opencc-js';
import { isMain } from '../lib/cli';
import { ROOT_DIR, contentDocumentsWithIssues, isRecord, parseDataFileResult } from '../lib/io';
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
  /** Whole-file page name for the legacy `书名·篇名` locator form. */
  chapter?: string;
  /** Wikisource page, e.g. 哀公. */
  page?: string;
  /** Exact standalone section heading, e.g. 哀公九年. */
  heading?: string;
  /** Frozen revision, formatted as `wikisource@<digits>`. */
  textBasis?: string;
}

export interface QuoteCheckResult {
  ok: boolean;
  reason?: 'missing-file' | 'not-found' | 'bad-locator' | 'empty-quote' | 'section-not-found';
  textFile?: string;
}

const TEXT_BASIS_PATTERN = /^wikisource@\d+$/;
const SECTION_HEADING_PATTERN = /^.{1,6}[0-9一二三四五六七八九十百]+年$/u;

function isSafeSegment(value: string | undefined): value is string {
  return (
    typeof value === 'string' && value.length > 0 && !value.includes('/') && !value.includes('..')
  );
}

export function parseLocator(locator: string): QuoteLocation | null {
  const parts = locator.split('·').map((part) => part.trim());
  if (parts.length < 2 || !parts[0] || !parts[1]) return null;
  return { book: parts[0], chapter: parts[1] };
}

/**
 * Parse either the legacy string locator (`书名·篇名`) or the structured form
 * `{ book, page, heading, textBasis }` used for whole-chapter Wikisource pages.
 */
export function parseLocatorValue(locator: unknown): QuoteLocation | null {
  if (typeof locator === 'string') return parseLocator(locator);
  if (!isRecord(locator)) return null;

  const book = locator.book;
  if (typeof book !== 'string' || !book) return null;

  const chapter = typeof locator.chapter === 'string' ? locator.chapter : undefined;
  const page = typeof locator.page === 'string' ? locator.page : undefined;
  const heading = typeof locator.heading === 'string' ? locator.heading : undefined;
  const textBasis = typeof locator.textBasis === 'string' ? locator.textBasis : undefined;

  if (!chapter && !page && !heading) return null;
  return { book, chapter, page, heading, textBasis };
}

export function isSectionHeading(line: string): boolean {
  const trimmed = line.trim();
  return trimmed.length > 0 && SECTION_HEADING_PATTERN.test(trimmed);
}

function splitLines(text: string): string[] {
  return text.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/);
}

interface SectionResult {
  section?: string;
  reason?: 'bad-locator' | 'section-not-found';
}

function findSection(text: string, heading: string): SectionResult {
  const lines = splitLines(text);
  const matches = lines
    .map((line, index) => (line.trim() === heading ? index : -1))
    .filter((index) => index >= 0);

  if (matches.length > 1) return { reason: 'bad-locator' };
  if (matches.length === 0) {
    return { reason: text.includes(heading) ? 'bad-locator' : 'section-not-found' };
  }

  const start = matches[0] + 1;
  let end = lines.length;
  for (let index = start; index < lines.length; index += 1) {
    if (isSectionHeading(lines[index])) {
      end = index;
      break;
    }
  }
  return { section: lines.slice(start, end).join('\n') };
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

  if (!isSafeSegment(location.book)) return { ok: false, reason: 'bad-locator' };
  if (location.textBasis !== undefined && !TEXT_BASIS_PATTERN.test(location.textBasis)) {
    return { ok: false, reason: 'bad-locator' };
  }

  const page = location.page ?? location.chapter;
  if (!isSafeSegment(page)) return { ok: false, reason: 'bad-locator' };
  if (location.heading !== undefined && !location.page) return { ok: false, reason: 'bad-locator' };

  const root = resolve(rootDir);
  const textFile = resolve(root, location.book, `${page}.txt`);
  if (!textFile.startsWith(`${root}${sep}`)) return { ok: false, reason: 'bad-locator' };
  if (!existsSync(textFile)) return { ok: false, reason: 'missing-file', textFile };

  const raw = readFileSync(textFile, 'utf8');
  if (location.heading !== undefined) {
    const section = findSection(raw, location.heading);
    if (section.reason) return { ok: false, reason: section.reason, textFile };
    if (normalizeText(section.section ?? '').includes(normalizedQuote)) {
      return { ok: true, textFile };
    }
    return { ok: false, reason: 'not-found', textFile };
  }

  if (normalizeText(raw).includes(normalizedQuote)) return { ok: true, textFile };
  return { ok: false, reason: 'not-found', textFile };
}

function formatLocator(locator: unknown): string {
  if (typeof locator === 'string') return locator;
  try {
    return JSON.stringify(locator);
  } catch {
    return String(locator);
  }
}

function visitQuotes(
  node: unknown,
  file: string,
  path: string,
  callback: (quote: string, locator: unknown, file: string, path: string) => void,
): void {
  if (Array.isArray(node)) {
    node.forEach((item, index) => visitQuotes(item, file, `${path}[${index}]`, callback));
    return;
  }
  if (!isRecord(node)) return;

  if (typeof node.quote === 'string') {
    const locator = node.locator ?? (typeof node.book === 'string' ? node : undefined);
    callback(node.quote, locator, file, path);
  }
  for (const [key, child] of Object.entries(node)) {
    visitQuotes(child, file, `${path}.${key}`, callback);
  }
}

export const MISSING_SOURCE_HINT = 'npm run data:fetch && npm run data:build';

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
          message: '引文缺少 locator（应形如 <书名>·<篇名> 或 {book,page,heading,textBasis}）',
        });
        return;
      }
      const location = parseLocatorValue(locator);
      if (!location) {
        issues.push({
          level: 'error',
          file,
          path,
          message: `引文 locator 格式无效：${formatLocator(locator)}`,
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

      const label = formatLocator(locator);
      const result = checkQuote(quote, location, rootDir);
      if (result.ok) return;

      if (result.reason === 'missing-file') {
        const hint = `（干净检出后请先运行 ${MISSING_SOURCE_HINT}）`;
        issues.push({
          level: allowMissing ? 'warn' : 'error',
          file,
          path,
          message: allowMissing
            ? `原文缺失（已按 QUOTES_ALLOW_MISSING=1 降级为警告）：${label}${hint}`
            : `原文缺失：${label}${hint}`,
        });
        return;
      }

      if (result.reason === 'empty-quote') {
        issues.push({ level: 'error', file, path, message: '引文为空' });
        return;
      }

      if (result.reason === 'bad-locator') {
        issues.push({
          level: 'error',
          file,
          path,
          message: `引文 locator 无效或标题不是唯一整行（bad-locator）：${label}`,
        });
        return;
      }

      if (result.reason === 'section-not-found') {
        issues.push({
          level: 'error',
          file,
          path,
          message: `引文章节未找到（section not found）：${label}`,
        });
        return;
      }

      issues.push({
        level: 'error',
        file,
        path,
        message: `引文未在原文中找到：${label}`,
      });
    });
  }

  reportIssues('quotes', issues);
}

if (isMain(import.meta.url)) main();
