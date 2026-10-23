import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parse as parseYaml, stringify as stringifyYaml } from 'yaml';
import { afterEach, describe, expect, it } from 'vitest';
import type { WikisourceLocator } from '../../schema/types';
import type { FetchImpl, WikisourceBook } from '../../scripts/fetch/wikisource';
import { loadBooks } from '../../scripts/fetch/wikisource';
import {
  checkFrozenPagesCovered,
  checkWikisourceCitations,
  citationFilePaths,
  collectWikisourceCitations,
  type WikisourceCitation,
} from '../../scripts/lib/wikisource-citations';
import { parseDataFileResult } from '../../scripts/lib/io';
import {
  generateLocators,
  renderLocatorsYaml,
  runWikisourceIndex,
  updateBooksWithFrozenPages,
  type IndexedBookPages,
} from '../../scripts/fetch/wikisource-index';

const BOOKS: WikisourceBook[] = [
  {
    title: '测试书',
    wikisourceTitle: '測試書',
    pages: [],
  },
  {
    title: '根页书',
    wikisourceTitle: '根頁書',
    pages: [],
  },
];

const REVIDS: Record<string, number> = {
  '測試書/卷一': 101,
  '測試書/卷二': 102,
  '測試書/未锁定': 1001,
  根頁書: 201,
};

let workDir: string | undefined;

async function tempDir(): Promise<string> {
  workDir = await mkdtemp(join(tmpdir(), 'locator-map-'));
  return workDir;
}

afterEach(async () => {
  if (workDir) await rm(workDir, { recursive: true, force: true });
  workDir = undefined;
});

function json(payload: unknown): Response {
  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });
}

function makeFakeFetch(calls: string[] = []): FetchImpl {
  let allPagesCalls = 0;
  let revisionCalls = 0;

  return async (url) => {
    calls.push(url);
    const target = new URL(url);
    const action = target.searchParams.get('action');

    if (action === 'query' && target.searchParams.get('list') === 'allpages') {
      allPagesCalls += 1;
      const prefix = target.searchParams.get('apprefix') ?? '';
      if (prefix === '測試書/') {
        if (allPagesCalls === 1) {
          return json({
            batchcomplete: true,
            continue: { apcontinue: '測試書/卷二', continue: '-||' },
            query: { allpages: [{ ns: 0, title: '測試書/卷一' }] },
          });
        }
        return json({
          batchcomplete: true,
          query: { allpages: [{ ns: 0, title: '測試書/卷二' }] },
        });
      }
      return json({ batchcomplete: true, query: { allpages: [] } });
    }

    if (action === 'query' && target.searchParams.get('prop') === 'links') {
      return json({
        batchcomplete: true,
        query: { pages: [{ title: '根頁書', links: [] }] },
      });
    }

    if (action === 'query' && target.searchParams.get('prop') === 'revisions') {
      revisionCalls += 1;
      const titles = (target.searchParams.get('titles') ?? '').split('|');
      if (revisionCalls === 1) {
        return json({
          batchcomplete: true,
          continue: { rvcontinue: 'next', continue: '-||' },
          query: {
            pages: titles.map((title) => ({
              title,
              revisions: [{ revid: REVIDS[title] }],
            })),
          },
        });
      }
      return json({
        batchcomplete: true,
        query: {
          pages: titles.map((title) => ({
            title,
            revisions: [{ revid: REVIDS[title] }],
          })),
        },
      });
    }

    if (action === 'parse') {
      if (target.searchParams.has('page')) {
        return json({
          error: { code: 'invalidparammix', info: 'page and oldid can not be used together' },
        });
      }
      const oldid = Number(target.searchParams.get('oldid'));
      const title = Object.entries(REVIDS).find(([, revid]) => revid === oldid)?.[0] ?? null;
      if (title === '測試書/卷一') {
        return json({
          parse: {
            title,
            revid: oldid,
            sections: [
              { index: '1', line: '第一节' },
              { index: '2', line: '第二节' },
            ],
          },
        });
      }
      if (title === '根頁書') {
        return json({
          parse: { title, revid: oldid, sections: [{ index: '1', line: '根节' }] },
        });
      }
      if (title === '測試書/未锁定') {
        return json({
          parse: { title, revid: oldid, sections: [{ index: '1', line: '锁定节' }] },
        });
      }
      return json({ parse: { title, revid: oldid, sections: [] } });
    }

    throw new Error(`unexpected request: ${url}`);
  };
}

function pinnedBooks(): WikisourceBook[] {
  return [
    {
      title: '测试书',
      wikisourceTitle: '測試書',
      pages: [
        { name: '卷一', wikisourceTitle: '測試書/卷一', revid: 101 },
        { name: '卷二', wikisourceTitle: '測試書/卷二', revid: 102 },
      ],
    },
  ];
}

function locator(overrides: Partial<WikisourceLocator> = {}): WikisourceLocator {
  return {
    book: '左传',
    chapter: '哀公',
    wikisourceTitle: '春秋左氏傳/哀公',
    page: '哀公',
    revid: 7908334,
    heading: '哀公九年',
    sectionIndex: 1,
    ...overrides,
  };
}

function citation(overrides: Partial<WikisourceCitation> = {}): WikisourceCitation {
  return {
    file: 'tests/fixtures/good/citation-zuozhuan.yaml',
    path: '$[0]',
    book: '左传',
    page: '哀公',
    heading: '哀公九年',
    ...overrides,
  };
}

const CITATION_BOOKS: WikisourceBook[] = [
  {
    title: '左传',
    wikisourceTitle: '春秋左氏傳',
    pages: [{ name: '哀公', wikisourceTitle: '春秋左氏傳/哀公', revid: 7908334 }],
  },
  {
    title: '公羊传',
    wikisourceTitle: '春秋公羊傳',
    pages: [{ name: '隐公', wikisourceTitle: '春秋公羊傳/隐公', revid: 555 }],
  },
  {
    title: '未锁书',
    wikisourceTitle: '未鎖書',
    pages: [{ name: '卷一', wikisourceTitle: '未鎖書/卷一', revid: null }],
  },
  {
    title: '无文书',
    wikisourceTitle: '無文書',
    noText: true,
    pages: [{ name: '卷一', wikisourceTitle: '無文書/卷一', revid: 123 }],
  },
];

const CITATION_LOCATORS: WikisourceLocator[] = [
  locator(),
  locator({
    book: '公羊传',
    chapter: '隐公',
    page: '隐公',
    wikisourceTitle: '春秋公羊傳/隐公',
    revid: 555,
    heading: '隐公元年',
  }),
  locator({
    book: '无文书',
    chapter: '卷一',
    page: '卷一',
    wikisourceTitle: '無文書/卷一',
    revid: 123,
    heading: null,
  }),
];

describe('wikisource locator map @m1', () => {
  it('generates the documented entry shape with numeric revids', async () => {
    const calls: string[] = [];
    const indexed = await generateLocators(BOOKS, {
      all: true,
      fetchImpl: makeFakeFetch(calls),
      sleep: async () => {},
    });
    const locators = indexed.flatMap((entry) => entry.locators);

    expect(locators).toHaveLength(4);
    for (const row of locators) {
      expect(Object.keys(row).sort()).toEqual(
        ['book', 'chapter', 'heading', 'page', 'revid', 'sectionIndex', 'wikisourceTitle'].sort(),
      );
      expect(typeof row.revid).toBe('number');
      expect(Number.isFinite(row.revid)).toBe(true);
      expect(row.book).toBeTruthy();
      expect(row.chapter).toBeTruthy();
      expect(row.wikisourceTitle).toBeTruthy();
      expect(row.page).toBeTruthy();
    }

    const first = locators.find(
      (row) => row.wikisourceTitle === '測試書/卷一' && row.heading === '第一节',
    );
    expect(first).toMatchObject({
      book: '测试书',
      chapter: '卷一',
      page: '卷一',
      revid: 101,
      heading: '第一节',
      sectionIndex: 1,
    });

    expect(locators.find((row) => row.wikisourceTitle === '測試書/卷二')).toMatchObject({
      revid: 102,
      heading: null,
      sectionIndex: 0,
    });

    const requestUrl = new URL(calls[0] ?? 'https://example.invalid/');
    expect(requestUrl.searchParams.get('maxlag')).toBe('5');
    expect(requestUrl.searchParams.get('formatversion')).toBe('2');
    expect(calls.every((call) => new URL(call).searchParams.get('maxlag') === '5')).toBe(true);
  });

  it('default mode indexes only listed pages and does not call allpages or links', async () => {
    const calls: string[] = [];
    const dir = await tempDir();
    const outPath = join(dir, 'locators.yaml');

    const { locators } = await runWikisourceIndex({
      books: pinnedBooks(),
      booksPath: join(dir, 'books.yaml'),
      outPath,
      fetchImpl: makeFakeFetch(calls),
      sleep: async () => {},
    });

    expect(locators).toHaveLength(3);
    expect(
      calls.some((call) => {
        const target = new URL(call);
        return (
          target.searchParams.get('list') === 'allpages' ||
          target.searchParams.get('prop') === 'links' ||
          target.searchParams.get('prop') === 'revisions'
        );
      }),
    ).toBe(false);
    expect(
      calls
        .filter((call) => new URL(call).searchParams.get('action') === 'parse')
        .map((call) => new URL(call).searchParams.get('oldid')),
    ).toEqual(['101', '102']);
  });

  it('freezes a revid: null page to its current revision', async () => {
    const calls: string[] = [];
    const dir = await tempDir();
    const booksPath = join(dir, 'books.yaml');
    const outPath = join(dir, 'locators.yaml');
    const books: WikisourceBook[] = [
      {
        title: '测试书',
        wikisourceTitle: '測試書',
        pages: [{ name: '未锁定', wikisourceTitle: '測試書/未锁定', revid: null }],
      },
    ];
    await writeFile(booksPath, stringifyYaml(books, { lineWidth: 0 }), 'utf8');

    const { indexed } = await runWikisourceIndex({
      books,
      booksPath,
      outPath,
      freezeBooks: true,
      fetchImpl: makeFakeFetch(calls),
      sleep: async () => {},
    });

    expect(indexed[0]?.pages).toEqual([{ title: '測試書/未锁定', revid: 1001 }]);
    const updated = parseYaml(await readFile(booksPath, 'utf8')) as WikisourceBook[];
    expect(updated[0]?.pages).toEqual([
      { name: '未锁定', wikisourceTitle: '測試書/未锁定', revid: 1001 },
    ]);
    const generated = parseYaml(await readFile(outPath, 'utf8')) as WikisourceLocator[];
    expect(generated).toEqual([
      expect.objectContaining({
        book: '测试书',
        wikisourceTitle: '測試書/未锁定',
        revid: 1001,
        heading: '锁定节',
      }),
    ]);
  });

  it('--book merges into the generated table and keeps other books', async () => {
    const dir = await tempDir();
    const outPath = join(dir, 'locators.yaml');
    const otherRow = locator({
      book: '根页书',
      chapter: '根頁書',
      page: '根頁書',
      wikisourceTitle: '根頁書',
      revid: 201,
      heading: '根节',
    });
    const staleRow = locator({
      book: '测试书',
      chapter: '舊卷',
      page: '舊卷',
      wikisourceTitle: '測試書/舊卷',
      revid: 999,
      heading: null,
    });
    await writeFile(outPath, renderLocatorsYaml([otherRow, staleRow]), 'utf8');

    const { locators } = await runWikisourceIndex({
      books: pinnedBooks(),
      book: '测试书',
      booksPath: join(dir, 'books.yaml'),
      outPath,
      fetchImpl: makeFakeFetch(),
      sleep: async () => {},
    });

    expect(locators.some((row) => row.book === '测试书' && row.revid === 999)).toBe(false);
    expect(locators.filter((row) => row.book === '测试书').map((row) => row.revid)).toEqual([
      101, 101, 102,
    ]);
    expect(locators.find((row) => row.book === '根页书')).toEqual(otherRow);
  });

  it('--all follows allpages and revisions continuation', async () => {
    const calls: string[] = [];
    const indexed = await generateLocators(BOOKS, {
      all: true,
      fetchImpl: makeFakeFetch(calls),
      sleep: async () => {},
    });

    const testBook = indexed.find((entry) => entry.book.title === '测试书');
    expect(testBook?.pages.map((page) => page.title)).toEqual(['測試書/卷一', '測試書/卷二']);
    expect(testBook?.pages.map((page) => page.revid)).toEqual([101, 102]);
    expect(
      calls.filter((call) => {
        const target = new URL(call);
        return (
          target.searchParams.get('list') === 'allpages' &&
          target.searchParams.get('apprefix') === '測試書/'
        );
      }),
    ).toHaveLength(2);
  });

  it('is deterministic across runs and serializes with a date-free header', async () => {
    const firstRun = await generateLocators(BOOKS, {
      all: true,
      fetchImpl: makeFakeFetch(),
      sleep: async () => {},
    });
    const secondRun = await generateLocators(BOOKS, {
      all: true,
      fetchImpl: makeFakeFetch(),
      sleep: async () => {},
    });

    const first = renderLocatorsYaml(firstRun.flatMap((entry) => entry.locators));
    const second = renderLocatorsYaml(secondRun.flatMap((entry) => entry.locators));

    expect(first).toBe(second);
    expect(first).toContain('Generated by scripts/fetch/wikisource-index.ts');
    expect(first).toContain('do not edit');
    expect(first).not.toMatch(/20\d\d-\d\d-\d\d/);
  });

  it('updates book page lists with frozen revids', async () => {
    const books: WikisourceBook[] = [
      {
        title: '测试书',
        wikisourceTitle: '測試書',
        pages: [{ name: '卷一', wikisourceTitle: '測試書/卷一', revid: 1 }],
      },
    ];
    const indexed = await generateLocators(books, {
      all: true,
      fetchImpl: makeFakeFetch(),
      sleep: async () => {},
    });
    const updated = updateBooksWithFrozenPages(books, indexed);

    expect(updated[0]?.pages).toEqual([
      { name: '卷一', wikisourceTitle: '測試書/卷一', revid: 101 },
      { name: '卷二', wikisourceTitle: '測試書/卷二', revid: 102 },
    ]);
  });

  it('keeps sha256 only when the frozen page keeps the same revid', () => {
    const shaA = 'a'.repeat(64);
    const shaB = 'b'.repeat(64);
    const shaC = 'c'.repeat(64);
    const books: WikisourceBook[] = [
      {
        title: '测试书',
        wikisourceTitle: '測試書',
        pages: [
          { name: '卷一', wikisourceTitle: '測試書/卷一', revid: 101, sha256: shaA },
          { name: '卷二', wikisourceTitle: '測試書/卷二', revid: 102, sha256: shaB },
          { name: '舊卷', wikisourceTitle: '測試書/舊卷', revid: 99, sha256: shaC },
        ],
      },
    ];
    const indexed: IndexedBookPages[] = [
      {
        book: books[0]!,
        pages: [
          { title: '測試書/卷一', revid: 101 },
          { title: '測試書/卷二', revid: 103 },
          { title: '測試書/新卷', revid: 104 },
        ],
        locators: [],
      },
    ];

    const updated = updateBooksWithFrozenPages(books, indexed);

    expect(updated[0]?.pages).toEqual([
      { name: '卷一', wikisourceTitle: '測試書/卷一', revid: 101, sha256: shaA },
      { name: '卷二', wikisourceTitle: '測試書/卷二', revid: 103 },
      { name: '新卷', wikisourceTitle: '測試書/新卷', revid: 104 },
    ]);
  });

  it('parses the committed generated file and checks every entry', async () => {
    const path = resolve(import.meta.dirname, '../../data-src/wikisource-locators.generated.yaml');
    const parsed = parseYaml(await readFile(path, 'utf8')) as unknown;
    expect(Array.isArray(parsed)).toBe(true);
    const locators = parsed as WikisourceLocator[];
    expect(locators.length).toBeGreaterThan(0);

    for (const row of locators) {
      for (const key of [
        'book',
        'chapter',
        'wikisourceTitle',
        'page',
        'revid',
        'heading',
        'sectionIndex',
      ]) {
        expect(row, `${key} missing`).toHaveProperty(key);
      }
      expect(typeof row.revid).toBe('number');
      expect(row.heading === null || typeof row.heading === 'string').toBe(true);
      expect(typeof row.sectionIndex).toBe('number');
    }
  });

  it('covers every frozen page and every M1 citation in the real repo', async () => {
    const books = await loadBooks();
    const generatedPath = resolve(
      import.meta.dirname,
      '../../data-src/wikisource-locators.generated.yaml',
    );
    const locators = parseYaml(await readFile(generatedPath, 'utf8')) as WikisourceLocator[];

    const citations: WikisourceCitation[] = [];
    for (const filePath of citationFilePaths()) {
      const result = parseDataFileResult(filePath);
      if (result.issue) throw new Error(`${filePath}: ${result.issue.message}`);
      citations.push(...collectWikisourceCitations(result.data, filePath));
    }

    expect(checkFrozenPagesCovered({ books, locators })).toEqual([]);
    expect(checkWikisourceCitations({ books, locators, citations })).toEqual([]);
  });

  it('rejects an unfrozen volume', () => {
    const issues = checkWikisourceCitations({
      books: CITATION_BOOKS,
      locators: CITATION_LOCATORS,
      citations: [citation({ page: '昭公' })],
    });
    expect(issues).toHaveLength(1);
    expect(issues[0]?.message).toContain('未冻结');
  });

  it('rejects a revid that is not in books', () => {
    const issues = checkWikisourceCitations({
      books: CITATION_BOOKS,
      locators: CITATION_LOCATORS,
      citations: [citation({ revid: 999 })],
    });
    expect(issues).toHaveLength(1);
    expect(issues[0]?.message).toContain('未冻结');
  });

  it('rejects a book/page and revid mismatch', () => {
    const issues = checkWikisourceCitations({
      books: CITATION_BOOKS,
      locators: CITATION_LOCATORS,
      citations: [citation({ revid: 555 })],
    });
    expect(issues).toHaveLength(1);
    expect(issues[0]?.message).toContain('不一致');
  });

  it('rejects a page without a pinned revid', () => {
    const issues = checkWikisourceCitations({
      books: CITATION_BOOKS,
      locators: CITATION_LOCATORS,
      citations: [citation({ book: '未锁书', page: '卷一', heading: undefined })],
    });
    expect(issues).toHaveLength(1);
    expect(issues[0]?.message).toContain('未锁定 revid');
  });

  it('rejects a noText book', () => {
    const issues = checkWikisourceCitations({
      books: CITATION_BOOKS,
      locators: CITATION_LOCATORS,
      citations: [citation({ book: '无文书', page: '卷一', heading: undefined })],
    });
    expect(issues).toHaveLength(1);
    expect(issues[0]?.message).toContain('noText');
  });

  it('rejects a citation missing from the generated table', () => {
    const issues = checkWikisourceCitations({
      books: CITATION_BOOKS,
      locators: [],
      citations: [citation()],
    });
    expect(issues).toHaveLength(1);
    expect(issues[0]?.message).toContain('生成表未覆盖');
    expect(issues[0]?.message).toContain('npm run data:index -- --book=左传');
  });

  it('rejects a heading missing from the generated table', () => {
    const issues = checkWikisourceCitations({
      books: CITATION_BOOKS,
      locators: [locator({ heading: '哀公十年' })],
      citations: [citation()],
    });
    expect(issues).toHaveLength(1);
    expect(issues[0]?.message).toContain('无此节标题');
  });
});

const retryWorkDirs: string[] = [];

async function retryTempDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'locator-map-retry-'));
  retryWorkDirs.push(dir);
  return dir;
}

afterEach(async () => {
  await Promise.all(
    retryWorkDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })),
  );
});

describe('wikisource index retries @m0', () => {
  async function indexWith(
    fetchImpl: FetchImpl,
    sleep: (ms: number) => Promise<void> = async () => {},
  ) {
    const dir = await retryTempDir();
    return runWikisourceIndex({
      books: pinnedBooks(),
      booksPath: join(dir, 'books.yaml'),
      outPath: join(dir, 'locators.yaml'),
      fetchImpl,
      sleep,
    });
  }

  function leadingResponses(
    base: FetchImpl,
    count: number,
    response: () => Response,
  ): { fetchImpl: FetchImpl; calls: () => number } {
    let calls = 0;
    const fetchImpl: FetchImpl = async (url, init) => {
      calls += 1;
      if (calls <= count) return response();
      return base(url, init);
    };
    return { fetchImpl, calls: () => calls };
  }

  it('retries two 429 responses before succeeding', async () => {
    const normalCalls: string[] = [];
    const normal = await indexWith(makeFakeFetch(normalCalls));

    const retryCalls: string[] = [];
    const wrapped = leadingResponses(
      makeFakeFetch(retryCalls),
      2,
      () => new Response('', { status: 429 }),
    );
    const retried = await indexWith(wrapped.fetchImpl);

    expect(retried.locators).toEqual(normal.locators);
    expect(wrapped.calls()).toBe(normalCalls.length + 2);
  });

  it('rejects after five 429 responses', async () => {
    let calls = 0;
    const fetchImpl: FetchImpl = async () => {
      calls += 1;
      return new Response('', { status: 429 });
    };

    await expect(indexWith(fetchImpl)).rejects.toThrow(/HTTP 429 after 5 attempts/);
    expect(calls).toBe(5);
  });

  it('honours Retry-After on a MediaWiki request', async () => {
    const sleeps: number[] = [];
    const wrapped = leadingResponses(
      makeFakeFetch(),
      1,
      () => new Response('', { status: 429, headers: { 'Retry-After': '7' } }),
    );

    await indexWith(wrapped.fetchImpl, async (ms) => {
      sleeps.push(ms);
    });

    expect(sleeps).toContain(7000);
  });

  it('retries a maxlag body once and then succeeds', async () => {
    const wrapped = leadingResponses(makeFakeFetch(), 1, () =>
      json({ error: { code: 'maxlag', info: 'lag' } }),
    );

    const result = await indexWith(wrapped.fetchImpl);

    expect(result.locators).toHaveLength(3);
    expect(wrapped.calls()).toBe(3);
  });
});
