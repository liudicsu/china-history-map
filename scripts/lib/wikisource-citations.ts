import { existsSync, readdirSync } from 'node:fs';
import { extname, join, relative, sep } from 'node:path';
import { parseLocatorValue } from '../validate/quotes';
import { ROOT_DIR, contentFilePaths, isRecord, walkFiles } from './io';
import type { Issue } from './issues';
import type { WikisourceBook, WikisourcePage } from '../fetch/wikisource';
import type { WikisourceLocator } from '../../schema/types';

const TEXT_BASIS_PATTERN = /^wikisource@(\d+)$/;
const YAML_EXTENSIONS = new Set(['.json', '.yaml', '.yml']);

export interface WikisourceCitation {
  file: string;
  path: string;
  book?: string;
  page?: string;
  heading?: string;
  revid?: number;
}

function textBasisRevid(textBasis: unknown): number | undefined {
  if (typeof textBasis !== 'string') return undefined;
  const match = TEXT_BASIS_PATTERN.exec(textBasis);
  if (!match) return undefined;
  const revid = Number(match[1]);
  return Number.isFinite(revid) ? revid : undefined;
}

export function collectWikisourceCitations(value: unknown, file: string): WikisourceCitation[] {
  const citations: WikisourceCitation[] = [];

  const visit = (node: unknown, path: string, parentKey?: string): void => {
    if (Array.isArray(node)) {
      node.forEach((item, index) => visit(item, `${path}[${index}]`));
      return;
    }
    if (!isRecord(node)) return;

    let quoteCitation: WikisourceCitation | undefined;
    if (typeof node.quote === 'string' && node.locator !== undefined) {
      const location = parseLocatorValue(node.locator);
      if (location) {
        quoteCitation = {
          file,
          path,
          book: location.book,
          page: location.page ?? location.chapter,
          heading: location.heading,
          revid: textBasisRevid(location.textBasis),
        };
        citations.push(quoteCitation);
      }
    }

    if (parentKey !== 'locator') {
      const revid = textBasisRevid(node.textBasis);
      if (revid !== undefined && !quoteCitation?.revid) {
        const citation: WikisourceCitation = { file, path, revid };
        if (typeof node.book === 'string') citation.book = node.book;
        if (typeof node.page === 'string') citation.page = node.page;
        citations.push(citation);
      }
    }

    for (const [key, child] of Object.entries(node)) {
      visit(child, `${path}.${key}`, key);
    }
  };

  visit(value, '$');
  return citations;
}

function isExcludedCitationFile(file: string): boolean {
  if (file === 'data-src/wikisource-books.yaml') return true;
  return /^data-src\/wikisource-locators[^/]*\.ya?ml$/.test(file);
}

export function citationFilePaths(rootDir: string = ROOT_DIR): string[] {
  const fixturesDir = join(rootDir, 'tests', 'fixtures');
  const goodDir = join(fixturesDir, 'good');

  const directFixtures = existsSync(fixturesDir)
    ? readdirSync(fixturesDir, { withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => join(fixturesDir, entry.name))
        .filter((filePath) => YAML_EXTENSIONS.has(extname(filePath).toLowerCase()))
    : [];

  const goodFixtures = walkFiles(goodDir).filter((filePath) =>
    YAML_EXTENSIONS.has(extname(filePath).toLowerCase()),
  );

  return [...contentFilePaths(rootDir), ...directFixtures, ...goodFixtures]
    .map((filePath) => relative(rootDir, filePath).split(sep).join('/'))
    .filter((file) => !isExcludedCitationFile(file))
    .filter((file, index, files) => files.indexOf(file) === index)
    .sort()
    .map((file) => join(rootDir, file));
}

function pageShortName(page: WikisourcePage, book: WikisourceBook): string {
  const prefix = `${book.wikisourceTitle}/`;
  const title = page.wikisourceTitle;
  if (title.startsWith(prefix)) return title.slice(prefix.length);
  return page.name;
}

interface ResolvedPage {
  book: WikisourceBook;
  page: WikisourcePage;
}

function findByRevid(books: WikisourceBook[], revid: number): ResolvedPage | undefined {
  for (const book of books) {
    for (const page of book.pages) {
      if (page.revid === revid) return { book, page };
    }
  }
  return undefined;
}

function findByBookPage(
  books: WikisourceBook[],
  bookName: string,
  pageName: string,
): ResolvedPage | undefined {
  for (const book of books) {
    if (book.title !== bookName && book.wikisourceTitle !== bookName) continue;
    for (const page of book.pages) {
      if (pageShortName(page, book) === pageName || page.name === pageName) {
        return { book, page };
      }
    }
  }
  return undefined;
}

function describeCitation(citation: WikisourceCitation): string {
  const parts: string[] = [];
  if (citation.book) parts.push(`书名=${citation.book}`);
  if (citation.page) parts.push(`页=${citation.page}`);
  if (citation.revid !== undefined) parts.push(`revid=${citation.revid}`);
  return parts.length > 0 ? parts.join('，') : '未给出书名/页/revid';
}

function samePage(left: ResolvedPage, right: ResolvedPage): boolean {
  return (
    left.book === right.book &&
    left.page === right.page &&
    left.page.wikisourceTitle === right.page.wikisourceTitle
  );
}

export interface CheckWikisourceCitationsOptions {
  books: WikisourceBook[];
  locators: WikisourceLocator[];
  citations: WikisourceCitation[];
}

export function checkWikisourceCitations({
  books,
  locators,
  citations,
}: CheckWikisourceCitationsOptions): Issue[] {
  const issues: Issue[] = [];

  for (const citation of citations) {
    const push = (message: string): void => {
      issues.push({
        level: 'error',
        file: citation.file,
        path: citation.path,
        message,
      });
    };

    let resolvedByRevid: ResolvedPage | undefined;
    if (citation.revid !== undefined) {
      resolvedByRevid = findByRevid(books, citation.revid);
      if (!resolvedByRevid) {
        push(`引用的维基文库卷未冻结：${describeCitation(citation)}`);
        continue;
      }
    }

    let resolvedByBookPage: ResolvedPage | undefined;
    if (citation.book && citation.page) {
      resolvedByBookPage = findByBookPage(books, citation.book, citation.page);
      if (!resolvedByBookPage) {
        push(`引用的维基文库卷未冻结：${describeCitation(citation)}`);
        continue;
      }
    }

    if (resolvedByRevid && resolvedByBookPage && !samePage(resolvedByRevid, resolvedByBookPage)) {
      push(
        `书名/页与 revid 不一致：${describeCitation(citation)}（revid 指向 ${resolvedByRevid.page.wikisourceTitle}）`,
      );
      continue;
    }

    const resolved = resolvedByRevid ?? resolvedByBookPage;
    if (!resolved) {
      push(`引用的维基文库卷未冻结：${describeCitation(citation)}`);
      continue;
    }

    const { book, page } = resolved;
    if (book.noText) {
      push(`维基文库无文本（noText），不能作为引用：${book.title}`);
      continue;
    }

    if (typeof page.revid !== 'number' || !Number.isFinite(page.revid)) {
      push(`未锁定 revid：${page.wikisourceTitle}`);
      continue;
    }

    const pageRows = locators.filter(
      (row) => row.wikisourceTitle === page.wikisourceTitle && row.revid === page.revid,
    );
    if (pageRows.length === 0) {
      push(
        `生成表未覆盖：${page.wikisourceTitle}@${page.revid}（运行 npm run data:index -- --book=${book.title}）`,
      );
      continue;
    }

    if (citation.heading !== undefined) {
      const hasHeading = pageRows.some((row) => row.heading === citation.heading);
      if (!hasHeading) {
        push(`生成表中无此节标题：${citation.heading}（${page.wikisourceTitle}@${page.revid}）`);
      }
    }
  }

  return issues;
}

export interface CheckFrozenPagesCoveredOptions {
  books: WikisourceBook[];
  locators: WikisourceLocator[];
}

export function checkFrozenPagesCovered({
  books,
  locators,
}: CheckFrozenPagesCoveredOptions): Issue[] {
  const issues: Issue[] = [];
  const file = 'data-src/wikisource-locators.generated.yaml';

  const pinned = new Set<string>();
  for (const book of books) {
    if (book.noText) continue;
    for (const page of book.pages) {
      if (typeof page.revid !== 'number' || !Number.isFinite(page.revid)) continue;
      const key = `${page.wikisourceTitle}\u0000${page.revid}`;
      pinned.add(key);
      const covered = locators.some(
        (row) => row.wikisourceTitle === page.wikisourceTitle && row.revid === page.revid,
      );
      if (!covered) {
        issues.push({
          level: 'error',
          file,
          path: `$[${book.title}/${page.name}]`,
          message: `冻结卷未生成定位表：${page.wikisourceTitle}@${page.revid}`,
        });
      }
    }
  }

  locators.forEach((row, index) => {
    const key = `${row.wikisourceTitle}\u0000${row.revid}`;
    if (!pinned.has(key)) {
      issues.push({
        level: 'error',
        file,
        path: `$[${index}]`,
        message: `生成表含未锁定或过期行：${row.wikisourceTitle}@${row.revid}`,
      });
    }
  });

  return issues;
}
