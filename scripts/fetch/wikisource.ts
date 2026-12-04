/**
 * Wikisource fetcher (M0 0.11).
 *
 * Fetches pinned revisions through the MediaWiki `action=parse` API, strips
 * HTML to plain text, throttles to at most one request per second and records
 * revision ids plus SHA-256 hashes in data-raw/MANIFEST.json. Pages without a
 * pinned revid are skipped; the fetcher never asks for the latest revision.
 *
 * A `.cache-index.json` file inside the output directory remembers the revid,
 * hash and fetch time for every page, so unchanged pages are reused without a
 * request even when only the output directory was restored from CI cache.
 * When that cache misses, a pinned page is satisfied from the committed
 * `data-src/wikisource-frozen/` seed as long as the seed file's SHA-256 matches
 * the pin. That seed is the CI-stable content for pins: Pages/data:fetch no
 * longer needs a live `action=parse` of the oldid, so template/skin chrome
 * drift on Wikisource cannot break the pinned hash check.
 * Every pinned page must carry the SHA-256 of its stripped text (after
 * navigation-arrow and #toc chrome are removed). Missing or invalid sha256 is detected
 * for ALL books before any request under the default policy; regenerate with
 * `npm run data:pin-sha -- --fresh` after changing revids or stripHtml.
 * HTTP 429/503 responses and network failures are retried with Retry-After or
 * exponential-backoff delays (up to five attempts per page); other statuses
 * fail immediately.
 *
 * @see docs/TASKS_FOR_OPENCODE.md §0.11
 * @see docs/DATA.md §4
 */

import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { parse as parseYaml } from 'yaml';
import { createThrottle, fetchWithRetry } from './http-retry';
import type { FetchImpl, RequestThrottle } from './http-retry';
import { isMain } from '../lib/cli';
import { ROOT_DIR } from '../lib/io';

export { retryDelayMs } from './http-retry';
export type { FetchImpl } from './http-retry';

const API_URL = 'https://zh.wikisource.org/w/api.php';
const THROTTLE_MS = 1000;
const SHA256_PATTERN = /^[0-9a-f]{64}$/;
export const FROZEN_WIKISOURCE_DIR = 'data-src/wikisource-frozen';

export interface WikisourcePage {
  name: string;
  wikisourceTitle: string;
  revid: number | null;
  sha256?: string;
}

export interface WikisourceBook {
  title: string;
  wikisourceTitle: string;
  pages: WikisourcePage[];
  revid?: number | null;
  noText?: boolean;
}

export interface FetchBookOptions {
  fetchImpl?: FetchImpl;
  outDir?: string;
  /** Override committed frozen seed root (tests). Default: <repo>/data-src/wikisource-frozen. */
  frozenDir?: string;
  manifestPath?: string;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  random?: () => number;
  throttle?: RequestThrottle;
  shaPolicy?: 'require' | 'record';
}

export interface RunWikisourceFetchOptions extends FetchBookOptions {
  books?: WikisourceBook[];
}

export interface FetchBookResult {
  written: {
    title: string;
    page: string;
    revid: number;
    sha256: string;
    path: string;
  }[];
  cached: {
    title: string;
    page: string;
    revid: number;
    sha256: string;
    path: string;
  }[];
  skipped: { title: string; page: string; reason: string }[];
}

interface ManifestEntry {
  name: string;
  url: string;
  revid: number;
  sha256: string;
  fetchedAt: string;
  path: string;
}

interface Manifest {
  entries: ManifestEntry[];
  [key: string]: unknown;
}

interface CacheIndexEntry {
  revid: number;
  sha256: string;
  fetchedAt: string;
  url: string;
}

interface CacheIndex {
  version: 1;
  entries: Record<string, CacheIndexEntry>;
}

interface ParseResponse {
  parse?: {
    title?: string;
    revid?: number;
    text?: string;
  };
  error?: {
    code?: string;
    info?: string;
  };
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

export function decodeEntities(text: string): string {
  return text.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match, entity: string) => {
    if (entity.startsWith('#')) {
      const hexadecimal = entity[1]?.toLowerCase() === 'x';
      const digits = hexadecimal ? entity.slice(2) : entity.slice(1);
      const codePoint = Number.parseInt(digits, hexadecimal ? 16 : 10);
      if (Number.isFinite(codePoint)) {
        try {
          return String.fromCodePoint(codePoint);
        } catch {
          return match;
        }
      }
      return match;
    }
    return NAMED_ENTITIES[entity.toLowerCase()] ?? match;
  });
}

function removeElementsByClass(html: string, tagName: string, classToken: string): string {
  const openPattern = new RegExp(
    `<${tagName}\\b[^>]*\\bclass=["'][^"']*${classToken}[^"']*["'][^>]*>`,
    'gi',
  );
  const tagPattern = new RegExp(`</?${tagName}\\b[^>]*>`, 'gi');

  let output = '';
  let cursor = 0;
  let open = openPattern.exec(html);

  while (open) {
    output += html.slice(cursor, open.index);
    tagPattern.lastIndex = openPattern.lastIndex;

    let depth = 1;
    let end = html.length;
    let tag = tagPattern.exec(html);
    while (tag) {
      depth += tag[0].startsWith('</') ? -1 : 1;
      if (depth === 0) {
        end = tagPattern.lastIndex;
        break;
      }
      tag = tagPattern.exec(html);
    }

    cursor = end;
    openPattern.lastIndex = end;
    open = openPattern.exec(html);
  }

  return output + html.slice(cursor);
}

function removeElementById(html: string, id: string): string {
  const openPattern = new RegExp(`<([a-z][a-z0-9]*)\\b[^>]*\\bid=["']${id}["'][^>]*>`, 'gi');
  let output = '';
  let cursor = 0;
  let open = openPattern.exec(html);

  while (open) {
    const tagName = open[1];
    const tagPattern = new RegExp(`</?${tagName}\\b[^>]*>`, 'gi');
    output += html.slice(cursor, open.index);
    tagPattern.lastIndex = openPattern.lastIndex;

    let depth = 1;
    let end = html.length;
    let tag = tagPattern.exec(html);
    while (tag) {
      depth += tag[0].startsWith('</') ? -1 : 1;
      if (depth === 0) {
        end = tagPattern.lastIndex;
        break;
      }
      tag = tagPattern.exec(html);
    }

    cursor = end;
    openPattern.lastIndex = end;
    open = openPattern.exec(html);
  }

  return output + html.slice(cursor);
}

/**
 * Wikisource prev/next navigation arrows. These characters appear only as skin
 * chrome in the pinned corpus (never mid-line in body text). The set is the
 * historical ◄► plus the later ←→ / ◀▶ replacements.
 */
export const WIKISOURCE_NAV_ARROWS = '◄►←→◀▶';

const NAV_ARROW_CLASS = '[◄►←→◀▶]';
const ONLY_NAV_ARROWS = new RegExp(`^\\s*${NAV_ARROW_CLASS}+\\s*$`);
const NAV_LABEL_LINE = new RegExp(
  `^\\s*${NAV_ARROW_CLASS}*\\s*(?:上一[卷巻頁页]|下一[卷巻頁页])\\s*${NAV_ARROW_CLASS}*\\s*$`,
);
const LEADING_NAV_ARROWS = new RegExp(`^\\s*${NAV_ARROW_CLASS}+\\s*`);
const TRAILING_NAV_ARROWS = new RegExp(`\\s*${NAV_ARROW_CLASS}+\\s*$`);

/**
 * Drop pure Wikisource navigation chrome before hashing.
 *
 * Removes arrow-only lines, "上一卷 / 下一卷" (and 巻/頁/页) label lines, and
 * leading/trailing navigation arrows on otherwise kept lines (so `卷十七 ◄`
 * and `卷十七 ←` normalize to the same `卷十七`). Mid-line arrows in body
 * text are left untouched. Does not rewrite any other characters.
 */
export function normalizeNavChrome(text: string): string {
  const lines = text.split('\n');
  if (lines.length > 0 && lines[lines.length - 1] === '') {
    lines.pop();
  }
  const kept: string[] = [];
  for (const line of lines) {
    if (ONLY_NAV_ARROWS.test(line) || NAV_LABEL_LINE.test(line)) continue;
    const stripped = line.replace(LEADING_NAV_ARROWS, '').replace(TRAILING_NAV_ARROWS, '');
    if (stripped.length === 0) continue;
    kept.push(stripped);
  }
  return `${kept.join('\n')}\n`;
}

/** Strip MediaWiki HTML to readable plain text (no tags, edit links or references). */
export function stripHtml(html: string): string {
  let text = html;
  text = text.replace(/<!--[\s\S]*?-->/g, '');
  text = text.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, '');
  // MediaWiki may inject a table of contents for the same oldid when TOC templates change;
  // drop #toc so pinned hashes stay stable across skin/chrome drift.
  text = removeElementById(text, 'toc');
  text = removeElementsByClass(text, 'span', 'mw-editsection');
  text = removeElementsByClass(text, 'sup', 'reference');
  text = removeElementsByClass(text, 'ol', 'references');
  text = text.replace(/<br\s*\/?>/gi, '\n');
  text = text.replace(/<\/(p|div|h[1-6]|li|tr|blockquote|dd|dt)>/gi, '\n');
  text = text.replace(/<[^>]+>/g, '');
  text = decodeEntities(text);

  const lines = text
    .split('\n')
    .map((line) => line.replace(/[ \t\u00a0]+/g, ' ').trim())
    .filter((line) => line.length > 0);

  return normalizeNavChrome(`${lines.join('\n')}\n`);
}

function safeSegment(value: string): string {
  return value.replace(/[\\/]+/g, '_').trim() || '_';
}

/** Absolute path of a pinned page under the committed frozen seed. */
export function resolveFrozenWikisourcePath(
  bookTitle: string,
  pageName: string,
  frozenRoot: string = join(ROOT_DIR, FROZEN_WIKISOURCE_DIR),
): string {
  return join(frozenRoot, safeSegment(bookTitle), `${safeSegment(pageName)}.txt`);
}

function sha256(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

async function readManifest(path: string): Promise<Manifest> {
  try {
    const parsed = JSON.parse(await readFile(path, 'utf8')) as unknown;
    if (Array.isArray(parsed)) return { entries: parsed as ManifestEntry[] };
    if (typeof parsed === 'object' && parsed !== null) {
      const record = parsed as Record<string, unknown>;
      const entries = Array.isArray(record.entries) ? (record.entries as ManifestEntry[]) : [];
      return { ...record, entries };
    }
    return { entries: [] };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { entries: [] };
    throw error;
  }
}

async function writeManifest(path: string, manifest: Manifest): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
}

async function readCacheIndex(path: string): Promise<CacheIndex> {
  const empty = (): CacheIndex => ({ version: 1, entries: {} });
  try {
    const parsed = JSON.parse(await readFile(path, 'utf8')) as unknown;
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      (parsed as { version?: unknown }).version === 1 &&
      typeof (parsed as { entries?: unknown }).entries === 'object' &&
      (parsed as { entries?: unknown }).entries !== null
    ) {
      return parsed as CacheIndex;
    }
    console.warn(`wikisource: ignoring invalid cache index ${path}`);
    return empty();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return empty();
    console.warn(
      `wikisource: cannot read cache index ${path}: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
    return empty();
  }
}

async function writeCacheIndex(path: string, index: CacheIndex): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, `${JSON.stringify(index, null, 2)}\n`, 'utf8');
}

function apiUrl(revid: number): string {
  const url = new URL(API_URL);
  url.searchParams.set('action', 'parse');
  url.searchParams.set('oldid', String(revid));
  url.searchParams.set('prop', 'text');
  url.searchParams.set('format', 'json');
  url.searchParams.set('formatversion', '2');
  return url.toString();
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolvePromise) => setTimeout(resolvePromise, ms));
}

function upsertManifestEntry(manifest: Manifest, entry: ManifestEntry): void {
  const existing = manifest.entries.findIndex(
    (candidate) => candidate.name === 'wikisource' && candidate.path === entry.path,
  );
  if (existing >= 0) manifest.entries[existing] = entry;
  else manifest.entries.push(entry);
}

export async function fetchBook(
  book: WikisourceBook,
  options: FetchBookOptions = {},
): Promise<FetchBookResult> {
  const outDir = options.outDir ?? resolve(ROOT_DIR, 'data-raw/wikisource');
  const manifestPath = options.manifestPath ?? resolve(ROOT_DIR, 'data-raw/MANIFEST.json');
  const fetchImpl = options.fetchImpl ?? (fetch as FetchImpl);
  const sleep = options.sleep ?? defaultSleep;
  const now = options.now ?? Date.now;
  const random = options.random ?? Math.random;
  const throttle = options.throttle ?? createThrottle(THROTTLE_MS, now, sleep);
  const shaPolicy = options.shaPolicy ?? 'require';
  const result: FetchBookResult = { written: [], cached: [], skipped: [] };

  if (book.noText) {
    console.log(`wikisource: skip ${book.title}: noText: true`);
    return result;
  }

  const manifest = await readManifest(manifestPath);
  const cacheIndexPath = join(outDir, '.cache-index.json');
  const cacheIndex = await readCacheIndex(cacheIndexPath);

  for (const page of book.pages) {
    if (page.revid === null || page.revid === undefined) {
      console.warn(
        `wikisource: skip ${book.title}/${page.name}: revid is null (unpinned latest revisions are not fetched)`,
      );
      result.skipped.push({ title: book.title, page: page.name, reason: 'revid is null' });
      continue;
    }

    const pinnedSha = page.sha256;
    if (shaPolicy === 'require' && !(pinnedSha && SHA256_PATTERN.test(pinnedSha))) {
      throw new Error(
        `wikisource: ${book.title}/${page.name}: missing or invalid sha256 in data-src/wikisource-books.yaml (run npm run data:pin-sha)`,
      );
    }

    const filePath = join(outDir, safeSegment(book.title), `${safeSegment(page.name)}.txt`);
    const cacheKey = relative(outDir, filePath).split(sep).join('/');
    const manifestPathValue = relative(dirname(manifestPath), filePath).split(sep).join('/');
    const cachedEntry = cacheIndex.entries[cacheKey];

    if (cachedEntry && cachedEntry.revid === page.revid) {
      let cachedText: string | null = null;
      try {
        cachedText = await readFile(filePath, 'utf8');
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      }

      if (cachedText !== null) {
        const cachedDigest = sha256(cachedText);
        if (cachedDigest === cachedEntry.sha256) {
          if (shaPolicy === 'require' && cachedDigest !== pinnedSha) {
            throw new Error(
              `wikisource: ${book.title}/${page.name}: cached text sha256 ${cachedDigest} does not match pinned ${pinnedSha}`,
            );
          }
          console.log(`wikisource: cache hit ${book.title}/${page.name} @${page.revid}`);
          upsertManifestEntry(manifest, {
            name: 'wikisource',
            url: cachedEntry.url,
            revid: page.revid,
            sha256: cachedEntry.sha256,
            fetchedAt: cachedEntry.fetchedAt,
            path: manifestPathValue,
          });
          result.cached.push({
            title: book.title,
            page: page.name,
            revid: page.revid,
            sha256: cachedEntry.sha256,
            path: manifestPathValue,
          });
          continue;
        }
        console.warn(`wikisource: cache hash mismatch for ${book.title}/${page.name}, refetching`);
      }
    }

    // Committed frozen seed: satisfy pin without HTTP when cache misses (Pages/CI).
    const frozenRoot = options.frozenDir ?? join(ROOT_DIR, FROZEN_WIKISOURCE_DIR);
    const frozenPath = join(frozenRoot, safeSegment(book.title), `${safeSegment(page.name)}.txt`);
    let frozenText: string | null = null;
    try {
      frozenText = await readFile(frozenPath, 'utf8');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
    if (frozenText !== null) {
      const frozenDigest = sha256(frozenText);
      if (shaPolicy === 'require' && pinnedSha && frozenDigest !== pinnedSha) {
        throw new Error(
          `wikisource: ${book.title}/${page.name}: frozen text sha256 ${frozenDigest} does not match pinned ${pinnedSha}`,
        );
      }
      await mkdir(dirname(filePath), { recursive: true });
      await writeFile(filePath, frozenText, 'utf8');
      const fetchedAt = new Date().toISOString();
      const seedUrl = `frozen://${page.revid}`;
      cacheIndex.entries[cacheKey] = {
        revid: page.revid,
        sha256: frozenDigest,
        fetchedAt,
        url: seedUrl,
      };
      await writeCacheIndex(cacheIndexPath, cacheIndex);
      upsertManifestEntry(manifest, {
        name: 'wikisource',
        url: seedUrl,
        revid: page.revid,
        sha256: frozenDigest,
        fetchedAt,
        path: manifestPathValue,
      });
      console.log(`wikisource: frozen seed ${book.title}/${page.name} @${page.revid}`);
      result.cached.push({
        title: book.title,
        page: page.name,
        revid: page.revid,
        sha256: frozenDigest,
        path: manifestPathValue,
      });
      continue;
    }

    const url = apiUrl(page.revid);
    const response = await fetchWithRetry(url, {
      fetchImpl,
      sleep,
      random,
      now,
      label: `wikisource: ${page.wikisourceTitle}`,
      beforeAttempt: () => throttle.wait(),
    });

    const payload = (await response.json()) as ParseResponse;
    if (payload.error) {
      throw new Error(
        `wikisource: ${page.wikisourceTitle}: ${payload.error.code ?? 'API error'} ${
          payload.error.info ?? ''
        }`.trim(),
      );
    }
    if (typeof payload.parse?.text !== 'string') {
      throw new Error(`wikisource: ${page.wikisourceTitle}: response has no parse.text`);
    }

    const text = stripHtml(payload.parse.text);
    const digest = sha256(text);
    if (shaPolicy === 'require' && digest !== pinnedSha) {
      throw new Error(
        `wikisource: ${book.title}/${page.name}: fetched text sha256 ${digest} does not match pinned ${pinnedSha} (revid ${page.revid})`,
      );
    }

    await mkdir(dirname(filePath), { recursive: true });
    await writeFile(filePath, text, 'utf8');

    const fetchedAt = new Date().toISOString();
    cacheIndex.entries[cacheKey] = {
      revid: page.revid,
      sha256: digest,
      fetchedAt,
      url,
    };
    await writeCacheIndex(cacheIndexPath, cacheIndex);

    upsertManifestEntry(manifest, {
      name: 'wikisource',
      url,
      revid: page.revid,
      sha256: digest,
      fetchedAt,
      path: manifestPathValue,
    });

    result.written.push({
      title: book.title,
      page: page.name,
      revid: page.revid,
      sha256: digest,
      path: manifestPathValue,
    });
  }

  await writeCacheIndex(cacheIndexPath, cacheIndex);
  await writeManifest(manifestPath, manifest);
  return result;
}

export async function loadBooks(
  path = resolve(ROOT_DIR, 'data-src/wikisource-books.yaml'),
): Promise<WikisourceBook[]> {
  const parsed = parseYaml(await readFile(path, 'utf8')) as unknown;
  const books =
    Array.isArray(parsed) || (typeof parsed === 'object' && parsed !== null && 'books' in parsed)
      ? Array.isArray(parsed)
        ? parsed
        : (parsed as { books: unknown }).books
      : undefined;
  if (!Array.isArray(books)) {
    throw new Error(`wikisource: ${path} must contain a top-level book list`);
  }
  return books as WikisourceBook[];
}

export function findMissingPinnedShas(books: WikisourceBook[]): string[] {
  const missing: string[] = [];
  for (const book of books) {
    if (book.noText) continue;
    for (const page of book.pages) {
      if (page.revid === null || page.revid === undefined) continue;
      if (typeof page.sha256 !== 'string' || !SHA256_PATTERN.test(page.sha256)) {
        missing.push(`${book.title}/${page.name}`);
      }
    }
  }
  return missing;
}

export async function runWikisourceFetch(
  options: RunWikisourceFetchOptions = {},
): Promise<FetchBookResult[]> {
  const books = options.books ?? (await loadBooks());
  if ((options.shaPolicy ?? 'require') === 'require') {
    const missing = findMissingPinnedShas(books);
    if (missing.length > 0) {
      throw new Error(
        `wikisource: ${missing.length} pinned page(s) missing or invalid sha256 in data-src/wikisource-books.yaml (run npm run data:pin-sha -- --fresh): ${missing.slice(0, 10).join(', ')}${missing.length > 10 ? ', …' : ''}`,
      );
    }
  }
  const bookOptions: FetchBookOptions & { books?: WikisourceBook[] } = { ...options };
  delete bookOptions.books;
  const throttle =
    bookOptions.throttle ??
    createThrottle(THROTTLE_MS, bookOptions.now ?? Date.now, bookOptions.sleep ?? defaultSleep);
  const results: FetchBookResult[] = [];
  for (const book of books) {
    results.push(await fetchBook(book, { ...bookOptions, throttle }));
  }
  return results;
}

if (isMain(import.meta.url)) {
  runWikisourceFetch().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
