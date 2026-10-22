/**
 * Wikisource fetcher (M0 0.11).
 *
 * Fetches pinned revisions through the MediaWiki `action=parse` API, strips
 * HTML to plain text, throttles to at most one request per second and records
 * revision ids plus SHA-256 hashes in data-raw/MANIFEST.json. Pages without a
 * pinned revid are skipped; the fetcher never asks for the latest revision.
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
}

export interface FetchBookResult {
  written: {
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

export async function fetchBook(
  book: WikisourceBook,
  options: FetchBookOptions = {},
): Promise<FetchBookResult> {
  const outDir = options.outDir ?? resolve(ROOT_DIR, 'data-raw/wikisource');
  const manifestPath = options.manifestPath ?? resolve(ROOT_DIR, 'data-raw/MANIFEST.json');
  const fetchImpl = options.fetchImpl ?? (fetch as FetchImpl);
  const sleep = options.sleep ?? defaultSleep;
  const result: FetchBookResult = { written: [], skipped: [] };

  if (book.noText) {
    console.log(`wikisource: skip ${book.title}: noText: true`);
    return result;
  }

  const manifest = await readManifest(manifestPath);
  let requests = 0;

  for (const page of book.pages) {
    if (page.revid === null || page.revid === undefined) {
      console.warn(
        `wikisource: skip ${book.title}/${page.name}: revid is null (unpinned latest revisions are not fetched)`,
      );
      result.skipped.push({ title: book.title, page: page.name, reason: 'revid is null' });
      continue;
    }

    if (requests > 0) await sleep(THROTTLE_MS);
    requests += 1;

    const url = apiUrl(page.revid);
    const response = await fetchImpl(url, {
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'application/json',
      },
    });

    if (!response.ok) {
      throw new Error(`wikisource: ${page.wikisourceTitle} returned HTTP ${response.status}`);
    }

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
    const filePath = join(outDir, safeSegment(book.title), `${safeSegment(page.name)}.txt`);
    await mkdir(dirname(filePath), { recursive: true });
    await writeFile(filePath, text, 'utf8');

    const digest = sha256(text);
    const manifestPathValue = relative(dirname(manifestPath), filePath).split(sep).join('/');
    const entry: ManifestEntry = {
      name: 'wikisource',
      url,
      revid: page.revid,
      sha256: digest,
      fetchedAt: new Date().toISOString(),
      path: manifestPathValue,
    };
    const existing = manifest.entries.findIndex(
      (candidate) => candidate.name === 'wikisource' && candidate.path === entry.path,
    );
    if (existing >= 0) manifest.entries[existing] = entry;
    else manifest.entries.push(entry);

    result.written.push({
      title: book.title,
      page: page.name,
      revid: page.revid,
      sha256: digest,
      path: manifestPathValue,
    });
  }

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
