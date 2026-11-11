import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { isMap, isScalar, isSeq, parseDocument, type Pair, type YAMLMap } from 'yaml';
import { isMain } from '../lib/cli';
import { ROOT_DIR } from '../lib/io';
import { loadBooks, runWikisourceFetch, type FetchBookResult } from '../fetch/wikisource';

const HEADER_LINE_1 =
  '# 每个已锁定 revid 的页面必须带 sha256（去 HTML、去掉维基文库翻页导航箭头后正文的 SHA-256）；缺失或不符时 data:fetch 报错。';
const HEADER_LINE_2 =
  '# 生成：npm run data:pin-sha -- --fresh（从维基文库实际抓取的内容计算，禁止手填）。';
const HEADER = `${HEADER_LINE_1}\n${HEADER_LINE_2}\n`;

function ensureHeader(text: string): string {
  if (text.startsWith(HEADER)) return text;
  if (text.includes(HEADER_LINE_1) && text.includes(HEADER_LINE_2)) return text;
  return `${HEADER}${text}`;
}

function keyName(pair: Pair): string | null {
  return isScalar(pair.key) && typeof pair.key.value === 'string' ? pair.key.value : null;
}

function scalarValue(value: unknown): string | null {
  if (typeof value === 'string') return value;
  return isScalar(value) && typeof value.value === 'string' ? value.value : null;
}

function pageKey(bookTitle: string, pageName: string): string {
  return `${bookTitle}\u0000${pageName}`;
}

export function applyPinnedShas(
  yamlText: string,
  shas: Map<string, string>,
): { text: string; added: number; changed: number; unchanged: number; removed: number } {
  const doc = parseDocument(yamlText);
  let added = 0;
  let changed = 0;
  let unchanged = 0;
  let removed = 0;

  if (isSeq(doc.contents)) {
    for (const bookNode of doc.contents.items) {
      if (!isMap(bookNode)) continue;
      const title = scalarValue(bookNode.get('title'));
      const pages = bookNode.get('pages');
      if (title === null || !isSeq(pages)) continue;

      for (const pageNode of pages.items) {
        if (!isMap(pageNode)) continue;
        const pageMap = pageNode as unknown as YAMLMap;
        const name = scalarValue(pageMap.get('name'));
        if (name === null) continue;
        const sha = shas.get(pageKey(title, name));
        const existingPair = pageMap.items.find((pair) => keyName(pair) === 'sha256');
        const existingSha = existingPair ? scalarValue(existingPair.value) : null;

        if (sha !== undefined) {
          if (existingPair === undefined) added += 1;
          else if (existingSha === sha) unchanged += 1;
          else changed += 1;

          pageMap.set('sha256', sha);
          const revidIndex = pageMap.items.findIndex((pair) => keyName(pair) === 'revid');
          const shaIndex = pageMap.items.findIndex((pair) => keyName(pair) === 'sha256');
          if (revidIndex >= 0 && shaIndex !== revidIndex + 1) {
            const [pair] = pageMap.items.splice(shaIndex, 1);
            const target = pageMap.items.findIndex((item) => keyName(item) === 'revid');
            pageMap.items.splice(target + 1, 0, pair);
          }
        } else if (existingPair !== undefined) {
          removed += 1;
          pageMap.delete('sha256');
        }
      }
    }
  }

  return {
    text: ensureHeader(doc.toString({ lineWidth: 0 })),
    added,
    changed,
    unchanged,
    removed,
  };
}

function collectShas(results: FetchBookResult[]): Map<string, string> {
  const shas = new Map<string, string>();
  for (const result of results) {
    for (const entry of [...result.written, ...result.cached]) {
      shas.set(pageKey(entry.title, entry.page), entry.sha256);
    }
  }
  return shas;
}

function readPinnedShas(yamlText: string): Map<string, string> {
  const result = new Map<string, string>();
  const doc = parseDocument(yamlText);
  if (!isSeq(doc.contents)) return result;
  for (const bookNode of doc.contents.items) {
    if (!isMap(bookNode)) continue;
    const title = scalarValue(bookNode.get('title'));
    const pages = bookNode.get('pages');
    if (title === null || !isSeq(pages)) continue;
    for (const pageNode of pages.items) {
      if (!isMap(pageNode)) continue;
      const name = scalarValue(pageNode.get('name'));
      const sha = scalarValue(pageNode.get('sha256'));
      if (name !== null && sha !== null) result.set(pageKey(title, name), sha);
    }
  }
  return result;
}

interface CliOptions {
  fresh: boolean;
  booksPath: string;
}

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    fresh: false,
    booksPath: resolve(ROOT_DIR, 'data-src/wikisource-books.yaml'),
  };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--fresh') options.fresh = true;
    else if (arg === '--books') {
      const value = argv[index + 1];
      if (value === undefined || value.startsWith('--')) {
        throw new Error('--books requires a path');
      }
      options.booksPath = resolve(value);
      index += 1;
    } else if (arg.startsWith('--books=')) {
      options.booksPath = resolve(arg.slice('--books='.length));
    } else {
      throw new Error(`unknown argument: ${arg}`);
    }
  }
  return options;
}

export async function runPinWikisource(argv: string[]): Promise<void> {
  const options = parseArgs(argv);
  const books = await loadBooks(options.booksPath);
  let outDir = resolve(ROOT_DIR, 'data-raw/wikisource');
  let manifestPath = resolve(ROOT_DIR, 'data-raw/MANIFEST.json');
  let tempDir: string | null = null;

  if (options.fresh) {
    tempDir = await mkdtemp(join(tmpdir(), 'wikisource-sha-'));
    outDir = join(tempDir, 'wikisource');
    manifestPath = join(tempDir, 'MANIFEST.json');
  }

  try {
    const results = await runWikisourceFetch({
      books,
      outDir,
      manifestPath,
      shaPolicy: 'record',
    });
    const shas = collectShas(results);
    const yamlText = await readFile(options.booksPath, 'utf8');
    const previous = readPinnedShas(yamlText);
    const applied = applyPinnedShas(yamlText, shas);

    for (const [key, sha] of shas) {
      const previousSha = previous.get(key);
      if (previousSha !== sha) {
        const [book, page] = key.split('\u0000');
        console.log(`wikisource-sha: ${book}/${page}: ${previousSha ?? '(none)'} -> ${sha}`);
      }
    }

    await writeFile(options.booksPath, applied.text, 'utf8');
    console.log(
      `wikisource-sha: added ${applied.added}, changed ${applied.changed}, unchanged ${applied.unchanged}, removed ${applied.removed}`,
    );
  } finally {
    if (tempDir !== null) await rm(tempDir, { recursive: true, force: true });
  }
}

if (isMain(import.meta.url)) {
  runPinWikisource(process.argv.slice(2)).catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
