import { existsSync, readFileSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import * as OpenCC from 'opencc-js';
import { isMain } from '../lib/cli';
import {
  ROOT_DIR,
  contentDocumentsWithIssues,
  displayPath,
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

export function defaultQuotesRoots(repoRoot: string = ROOT_DIR): readonly string[] {
  return [
    join(repoRoot, 'data-raw', 'wikisource'),
    join(repoRoot, 'data-src', 'wikisource-frozen'),
  ];
}

function resolveQuoteTextFile(
  book: string,
  page: string,
  rootDir: string | readonly string[],
):
  | { ok: true; textFile: string }
  | { ok: false; reason: 'bad-locator' | 'missing-file'; textFile?: string } {
  const roots = Array.isArray(rootDir) ? rootDir : [rootDir];
  if (roots.length === 0) return { ok: false, reason: 'missing-file' };

  let primaryTextFile: string | undefined;
  for (const candidate of roots) {
    const root = resolve(candidate);
    const textFile = resolve(root, book, `${page}.txt`);
    if (!textFile.startsWith(`${root}${sep}`)) return { ok: false, reason: 'bad-locator' };
    primaryTextFile ??= textFile;
    if (existsSync(textFile)) return { ok: true, textFile };
  }

  return { ok: false, reason: 'missing-file', textFile: primaryTextFile };
}

export function checkQuote(
  quote: string,
  location: QuoteLocation,
  rootDir: string | readonly string[] = defaultQuotesRoots(),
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

  const resolved = resolveQuoteTextFile(location.book, page, rootDir);
  if (!resolved.ok) {
    return resolved.textFile
      ? { ok: false, reason: resolved.reason, textFile: resolved.textFile }
      : { ok: false, reason: resolved.reason };
  }
  const textFile = resolved.textFile;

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

/** Drop Wikisource conversion markup `-{x}-` only; keep every other character. */
function stripConversionMarkup(text: string): string {
  return text.replace(/-\{([^{}]*)\}-/g, '$1');
}

/**
 * Approximate source index for each normalizeText character (per-codepoint).
 * OpenCC can differ from whole-string normalizeText; callers must refine.
 */
function buildNormalizeIndexMap(source: string): { norm: string; map: number[] } {
  let norm = '';
  const map: number[] = [];
  for (let index = 0; index < source.length; index += 1) {
    const piece = normalizeText(source[index]!);
    for (let offset = 0; offset < piece.length; offset += 1) {
      norm += piece[offset]!;
      map.push(index);
    }
  }
  return { norm, map };
}

/**
 * Within a local window, find spans whose normalizeText equals target.
 * Prefers the shortest span (verbatim characters only as far as needed).
 */
function findShortestNormalizedSpan(
  source: string,
  target: string,
  windowStart: number,
  windowEnd: number,
): string | null {
  const found: string[] = [];
  const lo = Math.max(0, windowStart);
  const hi = Math.min(source.length, windowEnd);
  for (let start = lo; start < hi; start += 1) {
    for (let end = start; end < hi; end += 1) {
      const slice = source.slice(start, end + 1);
      const normalized = normalizeText(slice);
      if (normalized === target) found.push(slice);
      if (normalized.length > target.length) break;
    }
  }
  if (found.length === 0) return null;
  found.sort((a, b) => a.length - b.length || a.localeCompare(b));
  return found[0]!;
}

/**
 * Locate the unique verbatim span in `haystack` whose normalizeText equals
 * normalizeText(quote). OpenCC / punctuation / whitespace may be used to
 * SEARCH; the returned string is character-identical in haystack (after
 * stripConversionMarkup at most). When the same verbatim span occurs more
 * than once, that string is still returned (content-unique). Returns null
 * when missing or when distinct verbatim candidates disagree.
 */
export function locateNormalizedQuoteSpan(haystack: string, quote: string): string | null {
  const source = stripConversionMarkup(haystack);
  const target = normalizeText(quote);
  if (target.length === 0) return null;

  const fullNorm = normalizeText(source);
  const starts: number[] = [];
  let from = 0;
  while (from <= fullNorm.length - target.length) {
    const index = fullNorm.indexOf(target, from);
    if (index < 0) break;
    starts.push(index);
    from = index + 1;
  }
  if (starts.length === 0) return null;

  const { map } = buildNormalizeIndexMap(source);
  const excerpts = new Set<string>();
  const pad = Math.max(48, target.length * 3);

  for (const startNorm of starts) {
    const endNorm = startNorm + target.length - 1;
    const approxStart = map[Math.min(startNorm, map.length - 1)] ?? 0;
    const approxEnd = map[Math.min(endNorm, map.length - 1)] ?? approxStart;
    // Also try a whole-file scan window when the per-char map diverges badly
    let span = findShortestNormalizedSpan(source, target, approxStart - pad, approxEnd + pad + 1);
    if (span === null) {
      span = findShortestNormalizedSpan(source, target, 0, source.length);
    }
    if (span !== null) excerpts.add(span);
  }

  if (excerpts.size === 1) return [...excerpts][0]!;
  return null;
}

export interface VerbatimExcerptResult {
  excerpt: string;
  textFile: string;
}

/**
 * When checkQuote would succeed, return the unique verbatim frozen span for
 * evidence.excerpt (not the entity quote string).
 */
export function extractVerbatimExcerpt(
  quote: string,
  location: QuoteLocation,
  rootDir: string | readonly string[] = defaultQuotesRoots(),
): VerbatimExcerptResult | null {
  const checked = checkQuote(quote, location, rootDir);
  if (!checked.ok || !checked.textFile) return null;

  const raw = readFileSync(checked.textFile, 'utf8');
  const haystack =
    location.heading !== undefined ? (findSection(raw, location.heading).section ?? '') : raw;
  const excerpt = locateNormalizedQuoteSpan(haystack, quote);
  if (excerpt === null) return null;
  return { excerpt, textFile: checked.textFile };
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

function quoteIssueForLocation(
  quote: string,
  location: QuoteLocation,
  label: string,
  file: string,
  path: string,
  rootDir: string | readonly string[],
  noTextNames: Set<string>,
  allowMissing: boolean,
): Issue | null {
  if (noTextNames.has(normalizeText(location.book))) {
    return {
      level: 'error',
      file,
      path,
      message: `《${location.book}》维基文库无文本（noText），不能作为逐字引文来源，只能注卷页`,
    };
  }

  const result = checkQuote(quote, location, rootDir);
  if (result.ok) return null;

  if (result.reason === 'missing-file') {
    const hint = `（干净检出后请先运行 ${MISSING_SOURCE_HINT}）`;
    return {
      level: allowMissing ? 'warn' : 'error',
      file,
      path,
      message: allowMissing
        ? `原文缺失（已按 QUOTES_ALLOW_MISSING=1 降级为警告）：${label}${hint}`
        : `原文缺失：${label}${hint}`,
    };
  }

  if (result.reason === 'empty-quote') {
    return { level: 'error', file, path, message: '引文为空' };
  }

  if (result.reason === 'bad-locator') {
    return {
      level: 'error',
      file,
      path,
      message: `引文 locator 无效或标题不是唯一整行（bad-locator）：${label}`,
    };
  }

  if (result.reason === 'section-not-found') {
    return {
      level: 'error',
      file,
      path,
      message: `引文章节未找到（section not found）：${label}`,
    };
  }

  return { level: 'error', file, path, message: `引文未在原文中找到：${label}` };
}

function quoteIssue(
  quote: string,
  locator: unknown,
  file: string,
  path: string,
  rootDir: string | readonly string[],
  noTextNames: Set<string>,
  allowMissing: boolean,
): Issue | null {
  if (!locator) {
    return {
      level: 'error',
      file,
      path,
      message: '引文缺少 locator（应形如 <书名>·<篇名> 或 {book,page,heading,textBasis}）',
    };
  }

  const location = parseLocatorValue(locator);
  if (!location) {
    return {
      level: 'error',
      file,
      path,
      message: `引文 locator 格式无效：${formatLocator(locator)}`,
    };
  }

  return quoteIssueForLocation(
    quote,
    location,
    formatLocator(locator),
    file,
    path,
    rootDir,
    noTextNames,
    allowMissing,
  );
}

export function eraExpectQuoteIssues(
  data: unknown,
  file: string,
  rootDir: string | readonly string[],
  noTextNames: Set<string>,
  allowMissing: boolean,
): Issue[] {
  const issues: Issue[] = [];
  if (!isRecord(data) || !Array.isArray(data.cases)) return issues;

  data.cases.forEach((testCase, caseIndex) => {
    if (!isRecord(testCase) || !Array.isArray(testCase.sources)) return;
    testCase.sources.forEach((source, sourceIndex) => {
      if (!isRecord(source) || typeof source.quote !== 'string') return;
      const path = `$.cases[${caseIndex}].sources[${sourceIndex}]`;

      const title = typeof source.wikisourceTitle === 'string' ? source.wikisourceTitle : undefined;
      const slashIndex = title === undefined ? -1 : title.indexOf('/');
      if (title === undefined || slashIndex <= 0 || slashIndex === title.length - 1) {
        issues.push({
          level: 'error',
          file,
          path,
          message: `引文 locator 格式无效：${formatLocator(source.wikisourceTitle)}`,
        });
        return;
      }

      const book = title.slice(0, slashIndex);
      const page = title.slice(slashIndex + 1);

      const locator = `${normalizeText(book)}·${page}`;
      const location = parseLocator(locator);
      if (!location) {
        issues.push({
          level: 'error',
          file,
          path,
          message: `引文 locator 格式无效：${formatLocator(source.wikisourceTitle)}`,
        });
        return;
      }

      const issue = quoteIssueForLocation(
        source.quote,
        location,
        `${book}·${page}`,
        file,
        path,
        rootDir,
        noTextNames,
        allowMissing,
      );
      if (issue) issues.push(issue);
    });
  });

  return issues;
}

export function main(): void {
  const rootDir: string | readonly string[] = process.env.QUOTES_ROOT
    ? resolve(process.env.QUOTES_ROOT)
    : defaultQuotesRoots();
  const allowMissing = process.env.QUOTES_ALLOW_MISSING === '1';
  const noTextBooks = loadNoTextBooks();
  const { documents, issues } = contentDocumentsWithIssues();
  if (noTextBooks.issue) issues.push(noTextBooks.issue);

  for (const document of documents) {
    visitQuotes(document.data, document.file, '$', (quote, locator, file, path) => {
      const issue = quoteIssue(
        quote,
        locator,
        file,
        path,
        rootDir,
        noTextBooks.names,
        allowMissing,
      );
      if (issue) issues.push(issue);
    });
  }

  const eraExpectPath = join(ROOT_DIR, 'tests', 'fixtures', 'era-expect.json');
  if (existsSync(eraExpectPath)) {
    const parsed = parseDataFileResult(eraExpectPath);
    if (parsed.issue) {
      issues.push(parsed.issue);
    } else {
      issues.push(
        ...eraExpectQuoteIssues(
          parsed.data,
          displayPath(eraExpectPath),
          rootDir,
          noTextBooks.names,
          allowMissing,
        ),
      );
    }
  }

  reportIssues('quotes', issues);
}

if (isMain(import.meta.url)) main();
