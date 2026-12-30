import { existsSync, readFileSync } from 'node:fs';
import { extname, isAbsolute, join, relative } from 'node:path';
import { isMain } from '../lib/cli';
import {
  ROOT_DIR,
  displayPath,
  isArchivePath,
  isRecord,
  parseDataFileResult,
  parseTextResult,
  walkFiles,
} from '../lib/io';
import { reportIssues, type Issue } from '../lib/issues';
import { collectStringEntries, type StringEntry } from '../lib/values';

export interface StyleAllow {
  file: string;
  path: string;
  value: string;
  reason: string;
  id?: string;
  key?: Record<string, string>;
}

export interface StyleTerm {
  term: string;
  level: 'error' | 'warn';
  suggest?: string;
  except?: string[];
  allow?: StyleAllow[];
}

interface Match {
  start: number;
  end: number;
  text: string;
  term: StyleTerm;
  order: number;
}

export interface TermsLoadResult {
  terms: StyleTerm[];
  issues: Issue[];
}

function checkAllowEntry(a: unknown): string | null {
  if (!isRecord(a)) return '条目不是对象';
  for (const field of ['file', 'path', 'value', 'reason'] as const) {
    const value = a[field];
    if (typeof value !== 'string' || value.length === 0) return `${field} 必须是非空字符串`;
  }
  const hasId = a.id !== undefined;
  const hasKey = a.key !== undefined;
  if (hasId && hasKey) return 'id 与 key 二选一，不能同时出现';
  if (!hasId && !hasKey) return '缺少 id 或 key（二选一）';
  if (hasId) {
    const id = a.id;
    if (typeof id !== 'string' || id.length === 0) return 'id 必须是非空字符串';
    return null;
  }
  const key = a.key;
  if (!isRecord(key)) return 'key 必须是非空对象（不能是数组、null 或其他类型）';
  const pairs = Object.entries(key);
  if (pairs.length === 0) return 'key 不能是空对象';
  if (!pairs.every(([, value]) => typeof value === 'string' && value.length > 0))
    return 'key 的所有值都必须是非空字符串';
  return null;
}

export function loadTermsWithIssues(
  filePath: string = join(ROOT_DIR, 'data-src', 'lint', 'terms.yaml'),
): TermsLoadResult {
  if (!existsSync(filePath)) return { terms: [], issues: [] };
  const result = parseDataFileResult(filePath);
  if (result.issue) return { terms: [], issues: [result.issue] };
  const parsed = result.data;
  if (!Array.isArray(parsed)) {
    return {
      terms: [],
      issues: [
        { level: 'error', file: displayPath(filePath), path: '$', message: '词条表顶层必须是列表' },
      ],
    };
  }

  const terms: StyleTerm[] = [];
  const issues: Issue[] = [];
  parsed.forEach((entry, termIndex) => {
    if (!isRecord(entry) || typeof entry.term !== 'string') return;
    const level = entry.level === 'warn' ? 'warn' : 'error';
    const term: StyleTerm = { term: entry.term, level };
    if (typeof entry.suggest === 'string') term.suggest = entry.suggest;
    if (Array.isArray(entry.except)) {
      term.except = entry.except.filter((value): value is string => typeof value === 'string');
    }
    if (entry.allow !== undefined) {
      if (Array.isArray(entry.allow)) {
        const allows: StyleAllow[] = [];
        entry.allow.forEach((allowEntry, allowIndex) => {
          const failure = checkAllowEntry(allowEntry);
          if (failure === null) {
            if (!isRecord(allowEntry)) return;
            const allow: StyleAllow = {
              file: allowEntry.file as string,
              path: allowEntry.path as string,
              value: allowEntry.value as string,
              reason: allowEntry.reason as string,
            };
            if (typeof allowEntry.id === 'string' && allowEntry.id.length > 0) {
              allow.id = allowEntry.id;
            } else {
              allow.key = allowEntry.key as Record<string, string>;
            }
            allows.push(allow);
          } else {
            issues.push({
              level: 'error',
              file: displayPath(filePath),
              path: `$[${termIndex}].allow[${allowIndex}]`,
              message: `词条「${entry.term}」的 allow 条目格式错误：${failure}`,
            });
          }
        });
        term.allow = allows;
      } else {
        issues.push({
          level: 'error',
          file: displayPath(filePath),
          path: `$[${termIndex}].allow`,
          message: `词条「${entry.term}」的 allow 必须是列表`,
        });
      }
    }
    if (term.term.length === 0) return;
    terms.push(term);
  });

  return { terms, issues };
}

export function loadTerms(
  filePath: string = join(ROOT_DIR, 'data-src', 'lint', 'terms.yaml'),
): StyleTerm[] {
  return loadTermsWithIssues(filePath).terms;
}

function isRegexTerm(term: string): boolean {
  return term.length > 2 && term.startsWith('/') && term.endsWith('/');
}

function isExemptPath(fieldPath: string): boolean {
  return fieldPath.split(/[.[\]]+/).some((segment) => segment === 'quote' || segment === 'exonyms');
}

interface QuoteSpan {
  openIndex: number;
  contentStart: number;
  contentEnd: number;
}

const QUOTE_PAIRS = [
  ['“', '”'],
  ['「', '」'],
  ['『', '』'],
  ['‘', '’'],
] as const;

function quotedSpans(text: string): QuoteSpan[] {
  const spans: QuoteSpan[] = [];
  for (const [open, close] of QUOTE_PAIRS) {
    let index = text.indexOf(open);
    while (index !== -1) {
      const closeIndex = text.indexOf(close, index + open.length);
      if (closeIndex === -1) break;
      spans.push({
        openIndex: index,
        contentStart: index + open.length,
        contentEnd: closeIndex,
      });
      index = text.indexOf(open, closeIndex + close.length);
    }
  }
  return spans;
}

function hasAttributionPrefix(prefix: string, quoted: boolean): boolean {
  if (quoted) return /(?:人称|时称|旧称|史称|称)$/.test(prefix);
  return /人称$/.test(prefix);
}

function isAttributionExempt(text: string, match: Match, spans: QuoteSpan[]): boolean {
  for (const span of spans) {
    if (match.start >= span.contentStart && match.end <= span.contentEnd) {
      if (hasAttributionPrefix(text.slice(0, span.openIndex), true)) return true;
    }
  }
  return hasAttributionPrefix(text.slice(0, match.start), false);
}

function levelRank(level: StyleTerm['level']): number {
  return level === 'error' ? 2 : 1;
}

function findMatches(text: string, term: StyleTerm, order: number): Match[] {
  const matches: Match[] = [];

  if (isRegexTerm(term.term)) {
    let expression: RegExp;
    try {
      expression = new RegExp(term.term.slice(1, -1), 'gu');
    } catch {
      return matches;
    }
    let match = expression.exec(text);
    while (match !== null) {
      if (match[0].length === 0) {
        expression.lastIndex += 1;
        match = expression.exec(text);
        continue;
      }
      matches.push({
        start: match.index,
        end: match.index + match[0].length,
        text: match[0],
        term,
        order,
      });
      match = expression.exec(text);
    }
    return matches;
  }

  let index = text.indexOf(term.term);
  while (index !== -1) {
    matches.push({
      start: index,
      end: index + term.term.length,
      text: term.term,
      term,
      order,
    });
    index = text.indexOf(term.term, index + Math.max(1, term.term.length));
  }
  return matches;
}

/**
 * Pinpoint allowlist: a term is skipped only when file, index-free field path
 * and the full string value match one `allow` entry, plus either the top-level
 * record id or every key field value. Other terms are still checked there.
 */
function isAllowed(term: StyleTerm, text: string, context?: LintContext): boolean {
  if (!context || !term.allow) return false;
  return term.allow.some(
    (allow) =>
      context.file === allow.file &&
      context.normPath === allow.path &&
      text === allow.value &&
      ((allow.id !== undefined && context.id === allow.id) ||
        (allow.key !== undefined &&
          Object.entries(allow.key).every(([key, value]) => {
            const recordValue = context.record?.[key];
            return (
              (typeof recordValue === 'string' || typeof recordValue === 'number') &&
              String(recordValue) === value
            );
          }))),
  );
}

/**
 * TR-191：历史异名。`altNames[]` 中 `kind: colloquial` 的条目是数据模型里明确标注的
 * 他称（如 regime:liu-qi 的「伪齐」、regime:zhang-chu 的「伪楚」），与 `exonyms` 同类，照录不报。
 * 只豁免 `altNames[i].name` 且该条 kind 恰为 colloquial；其他 kind（alias / formal 等）与
 * 同记录的叙述字段照常检查。
 */
function isColloquialAltName(fieldPath: string, context?: LintContext): boolean {
  const match = fieldPath.match(/(?:^|\.)altNames\[(\d+)\]\.name$/);
  if (!match || !context?.record) return false;
  const altNames = context.record.altNames;
  if (!Array.isArray(altNames)) return false;
  const item: unknown = altNames[Number(match[1])];
  return isRecord(item) && item.kind === 'colloquial' && typeof item.name === 'string';
}

let frozenCorpus: string | null = null;

/**
 * TR-191：仓库冻结原典正文（data-src/wikisource-frozen/**\/*.txt）拼接后的去空白文本，懒加载一次。
 */
function loadFrozenCorpus(): string {
  if (frozenCorpus !== null) return frozenCorpus;
  const dir = join(ROOT_DIR, 'data-src', 'wikisource-frozen');
  frozenCorpus = walkFiles(dir)
    .filter((filePath) => extname(filePath).toLowerCase() === '.txt')
    .map((filePath) => readFileSync(filePath, 'utf8'))
    .join('\n')
    .replace(/\s+/g, '');
  return frozenCorpus;
}

/**
 * TR-191：编者注释中以「」照录的逐字原典引文。命中位于「」之内，且整段引文（长于命中词本身）
 * 去空白后能在冻结原典中逐字找到时，视为原典原文照录，不报。引文内容恰为该词本身、
 * 或在冻结原典中找不到的「」内容，仍照常报警。
 */
function isVerbatimFrozenQuote(text: string, match: Match, spans: QuoteSpan[]): boolean {
  for (const span of spans) {
    if (text[span.openIndex] !== '「') continue;
    if (match.start < span.contentStart || match.end > span.contentEnd) continue;
    const quoted = text.slice(span.contentStart, span.contentEnd).replace(/\s+/g, '');
    if (quoted.length <= match.text.replace(/\s+/g, '').length) continue;
    if (loadFrozenCorpus().includes(quoted)) return true;
  }
  return false;
}

export interface LintContext {
  file: string;
  id?: string;
  normPath: string;
  record?: Record<string, unknown>;
}

export function lintValue(
  text: string,
  fieldPath: string,
  terms: StyleTerm[],
  context?: LintContext,
): Issue[] {
  if (isExemptPath(fieldPath)) return [];
  if (isColloquialAltName(fieldPath, context)) return [];

  const keyMatch = fieldPath.match(/([^.[\]]+)(?:\[\d+\])?$/);
  const key = keyMatch ? keyMatch[1] : fieldPath;
  const spans = quotedSpans(text);

  const matches: Match[] = [];
  for (const [order, term] of terms.entries()) {
    if (term.except?.includes(key)) continue;
    if (isAllowed(term, text, context)) continue;
    for (const match of findMatches(text, term, order)) {
      if (isAttributionExempt(text, match, spans)) continue;
      if (isVerbatimFrozenQuote(text, match, spans)) continue;
      matches.push(match);
    }
  }
  if (matches.length === 0) return [];

  matches.sort(
    (a, b) =>
      a.start - b.start ||
      b.end - b.start - (a.end - a.start) ||
      levelRank(b.term.level) - levelRank(a.term.level) ||
      a.order - b.order,
  );

  const clusters: Match[][] = [];
  let current: Match[] = [];
  let currentEnd = -1;

  for (const match of matches) {
    if (current.length === 0 || match.start < currentEnd) {
      current.push(match);
      currentEnd = Math.max(currentEnd, match.end);
    } else {
      clusters.push(current);
      current = [match];
      currentEnd = match.end;
    }
  }
  if (current.length > 0) clusters.push(current);

  return clusters.map((cluster) => {
    const best = cluster.reduce((winner, candidate) => {
      const levelDifference = levelRank(candidate.term.level) - levelRank(winner.term.level);
      if (levelDifference !== 0) return levelDifference > 0 ? candidate : winner;
      const winnerLength = winner.end - winner.start;
      const candidateLength = candidate.end - candidate.start;
      if (candidateLength !== winnerLength) {
        return candidateLength > winnerLength ? candidate : winner;
      }
      return candidate.order < winner.order ? candidate : winner;
    });

    const suggestion = best.term.suggest ? `；建议：${best.term.suggest}` : '';
    return {
      level: best.term.level,
      file: '',
      path: fieldPath,
      message: `用语「${best.text}」命中 ${best.term.term}${suggestion}`,
    };
  });
}

function extractTsxStrings(text: string): StringEntry[] {
  const entries: StringEntry[] = [];
  const literal = /'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|`(?:\\.|[^`\\])*`/g;
  let literalMatch = literal.exec(text);
  while (literalMatch !== null) {
    entries.push({
      value: literalMatch[0].slice(1, -1),
      path: `$.literal[${entries.length}]`,
      key: 'literal',
    });
    literalMatch = literal.exec(text);
  }

  const jsxText = />([^<>{}]+)</g;
  let jsxMatch = jsxText.exec(text);
  while (jsxMatch !== null) {
    entries.push({
      value: jsxMatch[1],
      path: `$.jsx[${entries.length}]`,
      key: 'jsx',
    });
    jsxMatch = jsxText.exec(text);
  }

  return entries;
}

function lintEntries(
  entries: StringEntry[],
  file: string,
  terms: StyleTerm[],
  getContext?: (entry: StringEntry, data: unknown, filePath: string) => LintContext | undefined,
  data?: unknown,
): Issue[] {
  return entries.flatMap((entry) => {
    const context = getContext?.(entry, data, file);
    return lintValue(entry.value, entry.path, terms, context).map((issue) => ({ ...issue, file }));
  });
}

function buildContextForDataFile(
  entry: StringEntry,
  data: unknown,
  filePath: string,
): LintContext | undefined {
  if (!Array.isArray(data)) return undefined;
  const topLevelIndexMatch = entry.path.match(/^\$\[(\d+)\]/);
  if (!topLevelIndexMatch) return undefined;
  const topLevelIndex = Number(topLevelIndexMatch[1]);
  const topLevelEntry = data[topLevelIndex];
  if (!isRecord(topLevelEntry)) return undefined;
  const id = topLevelEntry.id;

  const normPath = entry.path.replace(/^\$\[\d+\]\.?/, '').replace(/\[\d+\]/g, '[]');

  const context: LintContext = {
    file: normalizeFilePath(filePath),
    normPath,
    record: topLevelEntry,
  };
  if (typeof id === 'string') context.id = id;
  return context;
}

function normalizeFilePath(filePath: string): string {
  const rel = isAbsolute(filePath) ? relative(ROOT_DIR, filePath) : filePath;
  return rel.split('\\').join('/');
}

export function lintYamlText(
  text: string,
  file: string,
  terms: StyleTerm[] = loadTerms(),
): Issue[] {
  const result = parseTextResult(text, file, '.yaml');
  if (result.issue) return [result.issue];
  const data = result.data;
  const entries = collectStringEntries(data);
  return lintEntries(entries, file, terms, buildContextForDataFile, data);
}

export function lintFile(filePath: string, terms: StyleTerm[] = loadTerms()): Issue[] {
  const extension = extname(filePath).toLowerCase();
  if (extension === '.tsx') {
    return lintEntries(extractTsxStrings(readFileSync(filePath, 'utf8')), filePath, terms);
  }
  if (extension === '.md') {
    const entry: StringEntry = {
      value: readFileSync(filePath, 'utf8'),
      path: '$',
      key: 'markdown',
    };
    return lintEntries([entry], filePath, terms);
  }
  const result = parseDataFileResult(filePath);
  if (result.issue) return [result.issue];
  const data = result.data;
  const entries = collectStringEntries(data);
  return lintEntries(entries, filePath, terms, buildContextForDataFile, data);
}

/**
 * Files scanned by style-lint: data-src content (excluding data-src/lint and
 * the byte-pinned archives, ARCHIVE_DIRS) plus src/**\/*.tsx.
 */
export function styleLintFilePaths(rootDir: string = ROOT_DIR): string[] {
  const dataSrc = join(rootDir, 'data-src');
  const lintDir = join(dataSrc, 'lint');
  const dataExtensions = new Set(['.yaml', '.yml', '.json', '.geojson', '.md']);

  const dataFiles = walkFiles(dataSrc).filter((filePath) => {
    if (!dataExtensions.has(extname(filePath).toLowerCase())) return false;
    if (isArchivePath(filePath, rootDir)) return false;
    return !filePath.startsWith(`${lintDir}/`) && filePath !== lintDir;
  });
  const sourceFiles = walkFiles(join(rootDir, 'src')).filter(
    (filePath) => extname(filePath).toLowerCase() === '.tsx',
  );
  return [...dataFiles, ...sourceFiles];
}

export function main(): void {
  const termsResult = loadTermsWithIssues();
  const terms = termsResult.terms;
  const issues: Issue[] = [...termsResult.issues];
  issues.push(
    ...styleLintFilePaths().flatMap((filePath) =>
      lintFile(filePath, terms).map((issue) => ({
        ...issue,
        file: displayPath(filePath),
      })),
    ),
  );

  reportIssues('style-lint', issues);
}

if (isMain(import.meta.url)) main();
