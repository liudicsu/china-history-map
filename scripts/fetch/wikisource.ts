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
import { isMain } from '../lib/cli';
import { ROOT_DIR } from '../lib/io';

const API_URL = 'https://zh.wikisource.org/w/api.php';
const USER_AGENT = 'china-history-map/0.1 (https://github.com/liudicsu/china-history-map)';
const THROTTLE_MS = 1000;
const MAX_ATTEMPTS = 5;
const MAX_RETRY_DELAY_MS = 120_000;

export interface WikisourcePage {
  name: string;
  wikisourceTitle: string;
  revid: number | null;
}

export interface WikisourceBook {
  title: string;
  wikisourceTitle: string;
  pages: WikisourcePage[];
  revid?: number | null;
  noText?: boolean;
}

export type FetchImpl = (url: string, init?: RequestInit) => Promise<Response>;

export interface FetchBookOptions {
  fetchImpl?: FetchImpl;
  outDir?: string;
  manifestPath?: string;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  random?: () => number;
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

/** Strip MediaWiki HTML to readable plain text (no tags, edit links or references). */
export function stripHtml(html: string): string {
  let text = html;
  text = text.replace(/<!--[\s\S]*?-->/g, '');
  text = text.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, '');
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

  return `${lines.join('\n')}\n`;
}

function safeSegment(value: string): string {
  return value.replace(/[\\/]+/g, '_').trim() || '_';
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

function capDelay(ms: number): { ms: number; capped: boolean } {
  if (ms > MAX_RETRY_DELAY_MS) return { ms: MAX_RETRY_DELAY_MS, capped: true };
  return { ms, capped: false };
}

function exponentialDelay(attempt: number, random: () => number): { ms: number; capped: boolean } {
  const base = 2000 * 2 ** (attempt - 1);
  const delay = base + Math.floor(random() * base);
  return capDelay(Math.max(THROTTLE_MS, delay));
}

function retryDelayInfo(
  response: Response,
  attempt: number,
  random: () => number,
  now: () => number,
): { ms: number; capped: boolean } {
  const header = response.headers.get('retry-after');
  if (header !== null) {
    const value = header.trim();
    if (/^\d+$/.test(value)) {
      return capDelay(Math.max(THROTTLE_MS, Number.parseInt(value, 10) * 1000));
    }
    const date =
      /^[A-Za-z]{3},? .*\d{2}:\d{2}:\d{2}( GMT)?$/.test(value) && Number.isFinite(Date.parse(value))
        ? Date.parse(value)
        : Number.NaN;
    if (Number.isFinite(date)) {
      return capDelay(Math.max(THROTTLE_MS, date - now()));
    }
  }
  return exponentialDelay(attempt, random);
}

/** Compute the delay before retrying a response that carried `attempt` failures. */
export function retryDelayMs(
  response: Response,
  attempt: number,
  random: () => number,
  now: () => number,
): number {
  return retryDelayInfo(response, attempt, random, now).ms;
}

async function fetchWithRetry(
  url: string,
  page: WikisourcePage,
  fetchImpl: FetchImpl,
  sleep: (ms: number) => Promise<void>,
  random: () => number,
  now: () => number,
): Promise<Response> {
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    let response: Response;
    try {
      response = await fetchImpl(url, {
        headers: {
          'User-Agent': USER_AGENT,
          Accept: 'application/json',
        },
      });
    } catch (error) {
      if (!(error instanceof TypeError)) throw error;
      if (attempt === MAX_ATTEMPTS) {
        throw new Error(
          `wikisource: ${page.wikisourceTitle}: network error after ${MAX_ATTEMPTS} attempts: ${
            error.message
          }`,
          { cause: error },
        );
      }
      const { ms, capped } = exponentialDelay(attempt, random);
      if (capped) {
        console.warn(`wikisource: retry delay capped at ${MAX_RETRY_DELAY_MS} ms`);
      }
      console.warn(
        `wikisource: ${page.wikisourceTitle} network error, retry ${attempt}/${
          MAX_ATTEMPTS - 1
        } in ${ms} ms`,
      );
      await sleep(ms);
      continue;
    }

    if (response.ok) return response;

    if (response.status !== 429 && response.status !== 503) {
      throw new Error(`wikisource: ${page.wikisourceTitle} returned HTTP ${response.status}`);
    }

    if (attempt === MAX_ATTEMPTS) {
      throw new Error(
        `wikisource: ${page.wikisourceTitle} returned HTTP ${response.status} after ${MAX_ATTEMPTS} attempts`,
      );
    }

    const { ms, capped } = retryDelayInfo(response, attempt, random, now);
    if (capped) {
      console.warn(`wikisource: retry delay capped at ${MAX_RETRY_DELAY_MS} ms`);
    }
    console.warn(
      `wikisource: ${page.wikisourceTitle} HTTP ${response.status}, retry ${attempt}/${
        MAX_ATTEMPTS - 1
      } in ${ms} ms`,
    );
    await sleep(ms);
  }

  throw new Error(`wikisource: ${page.wikisourceTitle}: exhausted retries`);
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
  const result: FetchBookResult = { written: [], cached: [], skipped: [] };

  if (book.noText) {
    console.log(`wikisource: skip ${book.title}: noText: true`);
    return result;
  }

  const manifest = await readManifest(manifestPath);
  const cacheIndexPath = join(outDir, '.cache-index.json');
  const cacheIndex = await readCacheIndex(cacheIndexPath);
  let requests = 0;

  for (const page of book.pages) {
    if (page.revid === null || page.revid === undefined) {
      console.warn(
        `wikisource: skip ${book.title}/${page.name}: revid is null (unpinned latest revisions are not fetched)`,
      );
      result.skipped.push({ title: book.title, page: page.name, reason: 'revid is null' });
      continue;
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

    if (requests > 0) await sleep(THROTTLE_MS);
    requests += 1;

    const url = apiUrl(page.revid);
    const response = await fetchWithRetry(url, page, fetchImpl, sleep, random, now);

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
    await mkdir(dirname(filePath), { recursive: true });
    await writeFile(filePath, text, 'utf8');

    const digest = sha256(text);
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

export async function runWikisourceFetch(options: FetchBookOptions = {}): Promise<void> {
  const books = await loadBooks();
  for (const book of books) {
    await fetchBook(book, options);
  }
}

if (isMain(import.meta.url)) {
  runWikisourceFetch().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
