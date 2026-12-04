import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  fetchBook,
  findMissingPinnedShas,
  loadBooks,
  resolveFrozenWikisourcePath,
  retryDelayMs,
  runWikisourceFetch,
  stripHtml,
  type FetchImpl,
  type WikisourceBook,
} from '../../scripts/fetch/wikisource';
import { applyPinnedShas } from '../../scripts/tools/pin-wikisource-sha';

const fixturePath = resolve(import.meta.dirname, '../fixtures/wikisource-api/parse-123.json');
const nativeSetTimeout = globalThis.setTimeout;

let workDir: string;
let fixtureSha: string;

function hashText(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

async function computeFixtureSha(): Promise<string> {
  const fixture = JSON.parse(await readFile(fixturePath, 'utf8')) as {
    parse: { text: string };
  };
  return hashText(stripHtml(fixture.parse.text));
}

beforeEach(async () => {
  workDir = await mkdtemp(join(tmpdir(), 'wikisource-'));
  fixtureSha = await computeFixtureSha();
});

afterEach(async () => {
  vi.useRealTimers();
  await rm(workDir, { recursive: true, force: true });
});

async function fixtureResponse(revid: number): Promise<Response> {
  const fixture = JSON.parse(await readFile(fixturePath, 'utf8')) as {
    parse: { revid: number; text: string };
  };
  fixture.parse.revid = revid;
  return new Response(JSON.stringify(fixture), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });
}

async function fixtureBody(revid: number): Promise<string> {
  const fixture = JSON.parse(await readFile(fixturePath, 'utf8')) as {
    parse: { revid: number; text: string };
  };
  fixture.parse.revid = revid;
  return JSON.stringify(fixture);
}

async function waitUntil(cond: () => boolean): Promise<void> {
  for (let i = 0; i < 10_000; i += 1) {
    if (cond()) {
      return;
    }
    await new Promise<void>((resolveImmediate) => setImmediate(resolveImmediate));
  }
  throw new Error('waitUntil: condition was not met within 10000 iterations');
}

function options(fetchImpl: FetchImpl, sleep: (ms: number) => Promise<void> = async () => {}) {
  return {
    fetchImpl,
    outDir: join(workDir, 'wikisource'),
    manifestPath: join(workDir, 'MANIFEST.json'),
    sleep,
  };
}

function cacheOptions(fetchImpl: FetchImpl) {
  return {
    fetchImpl,
    outDir: join(workDir, 'wikisource'),
    manifestPath: join(workDir, 'MANIFEST.json'),
  };
}

let bookWithOnePage: WikisourceBook;

beforeEach(() => {
  bookWithOnePage = {
    title: '测试书',
    wikisourceTitle: '測試書',
    pages: [{ name: '卷一', wikisourceTitle: '測試書/卷一', revid: 123, sha256: fixtureSha }],
  };
});

function booksWithMissingPin(): WikisourceBook[] {
  return [
    {
      title: '书一',
      wikisourceTitle: '書一',
      pages: [
        { name: '卷一', wikisourceTitle: '書一/卷一', revid: 123, sha256: fixtureSha },
        { name: '卷二', wikisourceTitle: '書一/卷二', revid: 124, sha256: fixtureSha },
      ],
    },
    {
      title: '书二',
      wikisourceTitle: '書二',
      pages: [
        { name: '卷一', wikisourceTitle: '書二/卷一', revid: 125, sha256: fixtureSha },
        { name: '卷二', wikisourceTitle: '書二/卷二', revid: 126 },
      ],
    },
  ];
}

describe('wikisource @m0', () => {
  it('fetches a pinned revision, strips HTML and upserts MANIFEST', async () => {
    const book: WikisourceBook = {
      title: '测试书',
      wikisourceTitle: '測試書',
      pages: [{ name: '卷一', wikisourceTitle: '測試書/卷一', revid: 123, sha256: fixtureSha }],
    };
    const calls: { url: string; init?: RequestInit }[] = [];
    const fetchImpl: FetchImpl = async (url, init) => {
      calls.push({ url, init });
      return fixtureResponse(123);
    };

    const result = await fetchBook(book, options(fetchImpl));

    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toContain('action=parse');
    expect(calls[0]?.url).toContain('oldid=123');
    const headers = new Headers(calls[0]?.init?.headers);
    expect(headers.get('user-agent')).toBe(
      'china-history-map/0.1 (https://github.com/liudicsu/china-history-map)',
    );

    const filePath = join(workDir, 'wikisource', '测试书', '卷一.txt');
    const text = await readFile(filePath, 'utf8');
    expect(text).toContain('第一段&內容。');
    expect(text).toContain('第二段');
    expect(text).toContain('換行。');
    expect(text).not.toContain('<');
    expect(text).not.toContain('編輯');
    expect(text).not.toContain('[1]');
    expect(text).not.toContain('註腳不應保留');

    const manifest = JSON.parse(await readFile(join(workDir, 'MANIFEST.json'), 'utf8')) as {
      entries: {
        name: string;
        url: string;
        revid: number;
        sha256: string;
        fetchedAt: string;
        path: string;
      }[];
    };
    expect(manifest.entries).toHaveLength(1);
    const entry = manifest.entries[0];
    expect(entry).toMatchObject({
      name: 'wikisource',
      revid: 123,
      path: 'wikisource/测试书/卷一.txt',
    });
    expect(entry?.url).toContain('oldid=123');
    expect(entry?.sha256).toBe(createHash('sha256').update(text, 'utf8').digest('hex'));
    expect(typeof entry?.fetchedAt).toBe('string');
    expect(result.written).toHaveLength(1);
  });

  it('skips pages whose revid is null instead of fetching latest', async () => {
    const book: WikisourceBook = {
      title: '测试书',
      wikisourceTitle: '測試書',
      pages: [
        { name: '未锁定', wikisourceTitle: '測試書/未锁定', revid: null },
        { name: '卷一', wikisourceTitle: '測試書/卷一', revid: 123, sha256: fixtureSha },
      ],
    };
    const calls: string[] = [];
    const fetchImpl: FetchImpl = async (url) => {
      calls.push(url);
      return fixtureResponse(123);
    };

    const result = await fetchBook(book, options(fetchImpl));

    expect(calls).toHaveLength(1);
    expect(calls[0]).toContain('oldid=123');
    expect(result.skipped).toEqual([{ title: '测试书', page: '未锁定', reason: 'revid is null' }]);
    await expect(stat(join(workDir, 'wikisource', '测试书', '未锁定.txt'))).rejects.toThrow();
    await expect(stat(join(workDir, 'wikisource', '测试书', '卷一.txt'))).resolves.toBeTruthy();
  });

  it('skips noText books without making a request', async () => {
    const book: WikisourceBook = {
      title: '庆元条法事类',
      wikisourceTitle: '慶元條法事類',
      noText: true,
      pages: [{ name: '卷一', wikisourceTitle: '慶元條法事類/卷一', revid: 123 }],
    };
    let called = false;
    const fetchImpl: FetchImpl = async () => {
      called = true;
      return fixtureResponse(123);
    };

    const result = await fetchBook(book, options(fetchImpl));

    expect(called).toBe(false);
    expect(result.written).toHaveLength(0);
    expect(result.skipped).toHaveLength(0);
  });

  it('sleeps at least one second between requests', async () => {
    const book: WikisourceBook = {
      title: '测试书',
      wikisourceTitle: '測試書',
      pages: [
        { name: '卷一', wikisourceTitle: '測試書/卷一', revid: 123, sha256: fixtureSha },
        { name: '卷二', wikisourceTitle: '測試書/卷二', revid: 124, sha256: fixtureSha },
      ],
    };
    const sleeps: number[] = [];
    let clock = 0;
    let requests = 0;
    const fetchImpl: FetchImpl = async () => {
      requests += 1;
      return fixtureResponse(requests === 1 ? 123 : 124);
    };

    await fetchBook(book, {
      ...options(fetchImpl, async (ms) => {
        sleeps.push(ms);
        clock += ms;
      }),
      now: () => clock,
    });

    expect(requests).toBe(2);
    expect(sleeps.length).toBeGreaterThanOrEqual(1);
    expect(sleeps.every((ms) => ms >= 1000)).toBe(true);
  });

  it('pins the required books and marks books absent from Wikisource', async () => {
    const books = await loadBooks();
    const titles = new Set(books.map((book) => book.title));
    for (const title of [
      '元丰九域志',
      '揽辔录',
      '南诏野史',
      '十国春秋',
      '续资治通鉴长编',
      '建炎以来系年要录',
      '宋史',
      '辽史',
      '金史',
      '新五代史',
      '左传',
    ]) {
      expect(titles.has(title), title).toBe(true);
    }
    expect(books.find((book) => book.title === '左传')?.pages[0]).toMatchObject({
      name: '哀公',
      wikisourceTitle: '春秋左氏傳/哀公',
    });
    expect(books.find((book) => book.title === '庆元条法事类')?.noText).toBe(true);
    expect(books.find((book) => book.title === '宋刑统')?.noText).toBe(true);
  });

  it('every pinned page in data-src/wikisource-books.yaml carries a sha256', async () => {
    const books = await loadBooks();
    let pinnedPages = 0;
    for (const book of books) {
      if (book.noText) continue;
      for (const page of book.pages) {
        if (page.revid === null || page.revid === undefined) continue;
        pinnedPages += 1;
        expect(page.sha256, `${book.title}/${page.name}`).toMatch(/^[0-9a-f]{64}$/);
      }
    }
    expect(pinnedPages).toBeGreaterThan(100);
  });

  it('every pinned page has a frozen seed file whose sha256 matches the pin', async () => {
    const books = await loadBooks();
    let checked = 0;
    for (const book of books) {
      if (book.noText) continue;
      for (const page of book.pages) {
        if (page.revid === null || page.revid === undefined) continue;
        expect(page.sha256, `${book.title}/${page.name}`).toMatch(/^[0-9a-f]{64}$/);
        const frozenPath = resolveFrozenWikisourcePath(book.title, page.name);
        const text = await readFile(frozenPath, 'utf8');
        expect(hashText(text), `${book.title}/${page.name}`).toBe(page.sha256);
        checked += 1;
      }
    }
    expect(checked).toBeGreaterThan(100);
  });

  it('retries HTTP 429 and honours Retry-After', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    const body = await fixtureBody(123);
    let calls = 0;
    const fetchImpl: FetchImpl = async () => {
      calls += 1;
      if (calls <= 2) {
        return new Response('', { status: 429, headers: { 'Retry-After': '3' } });
      }
      return new Response(body, {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    };

    let resolved = false;
    const promise = fetchBook(bookWithOnePage, cacheOptions(fetchImpl)).then((result) => {
      resolved = true;
      return result;
    });
    promise.catch(() => {});

    await waitUntil(() => calls === 1);
    expect(calls).toBe(1);

    await vi.advanceTimersByTimeAsync(2999);
    expect(calls).toBe(1);
    expect(resolved).toBe(false);

    await vi.advanceTimersByTimeAsync(1);
    await waitUntil(() => calls === 2);
    expect(calls).toBe(2);

    await vi.runAllTimersAsync();
    const result = await promise;

    expect(calls).toBe(3);
    expect(resolved).toBe(true);
    expect(result.written).toHaveLength(1);
    await expect(stat(join(workDir, 'wikisource', '测试书', '卷一.txt'))).resolves.toBeTruthy();
  });

  it('gives up after five HTTP 429 responses', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    let calls = 0;
    const fetchImpl: FetchImpl = async () => {
      calls += 1;
      return new Response('', { status: 429, headers: { 'Retry-After': '0' } });
    };

    const promise = fetchBook(bookWithOnePage, cacheOptions(fetchImpl));
    promise.catch(() => {});
    await waitUntil(() => calls === 1);
    expect(calls).toBe(1);
    await vi.runAllTimersAsync();

    await expect(promise).rejects.toThrow(/HTTP 429 after 5 attempts/);
    expect(calls).toBe(5);
  });

  it('uses the cache index and skips HTTP requests on unchanged pages', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    let calls = 0;
    const firstFetch: FetchImpl = async () => {
      calls += 1;
      return fixtureResponse(123);
    };
    const firstResult = await fetchBook(bookWithOnePage, cacheOptions(firstFetch));
    expect(calls).toBe(1);
    expect(firstResult.written).toHaveLength(1);

    const manifestBefore = JSON.parse(await readFile(join(workDir, 'MANIFEST.json'), 'utf8')) as {
      entries: { sha256: string; fetchedAt: string; path: string }[];
    };
    const sha256Before = manifestBefore.entries[0]?.sha256;

    let secondCalls = 0;
    const secondFetch: FetchImpl = async () => {
      secondCalls += 1;
      throw new Error('cache hit should not fetch');
    };
    const secondResult = await fetchBook(bookWithOnePage, cacheOptions(secondFetch));

    expect(secondCalls).toBe(0);
    expect(secondResult.cached).toHaveLength(1);
    expect(secondResult.cached[0]).toMatchObject({
      title: '测试书',
      page: '卷一',
      revid: 123,
      sha256: sha256Before,
      path: 'wikisource/测试书/卷一.txt',
    });

    const manifestAfter = JSON.parse(await readFile(join(workDir, 'MANIFEST.json'), 'utf8')) as {
      entries: { sha256: string; fetchedAt: string; path: string }[];
    };
    expect(manifestAfter.entries).toHaveLength(1);
    expect(manifestAfter.entries[0]?.sha256).toBe(sha256Before);
    expect(manifestAfter.entries[0]?.fetchedAt).toBe(manifestBefore.entries[0]?.fetchedAt);
  });

  it('refetches when cached text no longer matches the hash', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    const firstFetch: FetchImpl = async () => fixtureResponse(123);
    await fetchBook(bookWithOnePage, cacheOptions(firstFetch));

    const filePath = join(workDir, 'wikisource', '测试书', '卷一.txt');
    await writeFile(filePath, 'tampered\n', 'utf8');

    let calls = 0;
    const secondFetch: FetchImpl = async () => {
      calls += 1;
      return fixtureResponse(123);
    };
    const result = await fetchBook(bookWithOnePage, cacheOptions(secondFetch));

    expect(calls).toBe(1);
    expect(result.written).toHaveLength(1);
    const text = await readFile(filePath, 'utf8');
    expect(text).not.toBe('tampered\n');
    expect(text).toContain('第一段');
  });

  it('refetches when the pinned revid changes', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    const firstFetch: FetchImpl = async () => fixtureResponse(123);
    await fetchBook(bookWithOnePage, cacheOptions(firstFetch));

    const changedBook: WikisourceBook = {
      ...bookWithOnePage,
      pages: [{ name: '卷一', wikisourceTitle: '測試書/卷一', revid: 124, sha256: fixtureSha }],
    };
    let calls = 0;
    const secondFetch: FetchImpl = async () => {
      calls += 1;
      return fixtureResponse(124);
    };
    const result = await fetchBook(changedBook, cacheOptions(secondFetch));

    expect(calls).toBe(1);
    expect(result.written).toHaveLength(1);
    expect(result.written[0]?.revid).toBe(124);
    const manifest = JSON.parse(await readFile(join(workDir, 'MANIFEST.json'), 'utf8')) as {
      entries: { revid: number }[];
    };
    expect(manifest.entries[0]?.revid).toBe(124);
  });

  it('computes retry delays from Retry-After headers and exponential backoff', () => {
    expect(
      retryDelayMs(
        new Response('', { status: 429, headers: { 'Retry-After': '7' } }),
        1,
        () => 0,
        () => 0,
      ),
    ).toBe(7000);

    const now = Date.UTC(2026, 0, 1, 0, 0, 0);
    const future = new Date(now + 10_000).toUTCString();
    expect(
      retryDelayMs(
        new Response('', { status: 429, headers: { 'Retry-After': future } }),
        1,
        () => 0,
        () => now,
      ),
    ).toBe(10_000);

    expect(
      retryDelayMs(
        new Response('', { status: 503 }),
        1,
        () => 0,
        () => 0,
      ),
    ).toBe(2000);
    expect(
      retryDelayMs(
        new Response('', { status: 503 }),
        3,
        () => 0.5,
        () => 0,
      ),
    ).toBe(12000);

    expect(
      retryDelayMs(
        new Response('', { status: 503, headers: { 'Retry-After': '1.5' } }),
        1,
        () => 0,
        () => 0,
      ),
    ).toBe(2000);
    expect(
      retryDelayMs(
        new Response('', { status: 503, headers: { 'Retry-After': 'soon' } }),
        2,
        () => 0,
        () => 0,
      ),
    ).toBe(4000);
  });

  it('does not retry HTTP 404', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    let calls = 0;
    const fetchImpl: FetchImpl = async () => {
      calls += 1;
      return new Response('', { status: 404 });
    };

    await expect(fetchBook(bookWithOnePage, cacheOptions(fetchImpl))).rejects.toThrow(/HTTP 404/);
    expect(calls).toBe(1);
  });

  it('keeps a global one-second throttle across books and retries', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    const starts: number[] = [];
    let calls = 0;
    const fetchImpl: FetchImpl = async (url) => {
      calls += 1;
      starts.push(Date.now());
      if (calls === 3) {
        return new Response('', { status: 429, headers: { 'Retry-After': '0' } });
      }
      const revid = Number(new URL(url).searchParams.get('oldid'));
      return fixtureResponse(revid);
    };
    const books: WikisourceBook[] = [
      {
        title: '书一',
        wikisourceTitle: '書一',
        pages: [
          { name: '卷一', wikisourceTitle: '書一/卷一', revid: 123, sha256: fixtureSha },
          { name: '卷二', wikisourceTitle: '書一/卷二', revid: 124, sha256: fixtureSha },
        ],
      },
      {
        title: '书二',
        wikisourceTitle: '書二',
        pages: [
          { name: '卷一', wikisourceTitle: '書二/卷一', revid: 125, sha256: fixtureSha },
          { name: '卷二', wikisourceTitle: '書二/卷二', revid: 126, sha256: fixtureSha },
        ],
      },
    ];

    const promise = runWikisourceFetch({
      books,
      fetchImpl,
      outDir: join(workDir, 'wikisource'),
      manifestPath: join(workDir, 'MANIFEST.json'),
    });
    promise.catch(() => {});
    let settled = false;
    promise.finally(() => {
      settled = true;
    });
    for (let index = 0; index < 1000 && !settled; index += 1) {
      await vi.runAllTimersAsync();
      await new Promise<void>((resolveDelay) => nativeSetTimeout(resolveDelay, 1));
    }
    expect(settled).toBe(true);
    await promise;

    expect(calls).toBe(5);
    for (let index = 1; index < starts.length; index += 1) {
      expect(starts[index]! - starts[index - 1]!).toBeGreaterThanOrEqual(1000);
    }
  });

  it('rejects a pinned page without sha256 before making a request', async () => {
    let called = false;
    const fetchImpl: FetchImpl = async () => {
      called = true;
      return fixtureResponse(123);
    };
    const book: WikisourceBook = {
      title: '测试书',
      wikisourceTitle: '測試書',
      pages: [{ name: '卷一', wikisourceTitle: '測試書/卷一', revid: 123 }],
    };

    await expect(fetchBook(book, options(fetchImpl))).rejects.toThrow(/missing or invalid sha256/);
    expect(called).toBe(false);
  });

  it('rejects fetched text whose sha256 differs from the pinned value', async () => {
    const wrongSha = hashText('other');
    const book: WikisourceBook = {
      title: '测试书',
      wikisourceTitle: '測試書',
      pages: [{ name: '卷一', wikisourceTitle: '測試書/卷一', revid: 123, sha256: wrongSha }],
    };
    const fetchImpl: FetchImpl = async () => fixtureResponse(123);

    await expect(fetchBook(book, options(fetchImpl))).rejects.toThrow(/does not match pinned/);

    const filePath = join(workDir, 'wikisource', '测试书', '卷一.txt');
    await expect(stat(filePath)).rejects.toThrow();

    const manifestPath = join(workDir, 'MANIFEST.json');
    let manifestExists = true;
    try {
      await stat(manifestPath);
    } catch {
      manifestExists = false;
    }
    if (manifestExists) {
      const manifest = JSON.parse(await readFile(manifestPath, 'utf8')) as {
        entries: { path?: string; file?: string }[];
      };
      for (const entry of manifest.entries) {
        expect(entry.path ?? '').not.toContain('卷一.txt');
        expect(entry.file ?? '').not.toContain('卷一.txt');
      }
    }

    const cacheIndexPath = join(workDir, 'wikisource', '.cache-index.json');
    let cacheExists = true;
    try {
      await stat(cacheIndexPath);
    } catch {
      cacheExists = false;
    }
    if (cacheExists) {
      const cacheIndex = JSON.parse(await readFile(cacheIndexPath, 'utf8')) as {
        entries?: Record<string, unknown>;
      };
      expect(Object.keys(cacheIndex.entries ?? {})).not.toContain('测试书/卷一.txt');
    }
  });

  it('uses the committed frozen seed without HTTP when the cache misses', async () => {
    const frozenDir = join(workDir, 'frozen');
    const frozenPath = resolveFrozenWikisourcePath('测试书', '卷一', frozenDir);
    await mkdir(join(workDir, 'frozen', '测试书'), { recursive: true });
    const body = stripHtml(
      (JSON.parse(await readFile(fixturePath, 'utf8')) as { parse: { text: string } }).parse.text,
    );
    await writeFile(frozenPath, body, 'utf8');

    let calls = 0;
    const fetchImpl: FetchImpl = async () => {
      calls += 1;
      throw new Error('frozen seed should not fetch');
    };
    const result = await fetchBook(bookWithOnePage, {
      ...cacheOptions(fetchImpl),
      frozenDir,
    });
    expect(calls).toBe(0);
    expect(result.cached).toHaveLength(1);
    expect(result.written).toHaveLength(0);
    await expect(readFile(join(workDir, 'wikisource', '测试书', '卷一.txt'), 'utf8')).resolves.toBe(
      body,
    );
  });

  it('rejects a frozen seed whose sha differs from the pin without fetching', async () => {
    const frozenDir = join(workDir, 'frozen');
    await mkdir(join(workDir, 'frozen', '测试书'), { recursive: true });
    await writeFile(
      resolveFrozenWikisourcePath('测试书', '卷一', frozenDir),
      'not-the-pinned-text\n',
      'utf8',
    );
    let calls = 0;
    const fetchImpl: FetchImpl = async () => {
      calls += 1;
      throw new Error('frozen mismatch should not fetch');
    };
    await expect(
      fetchBook(bookWithOnePage, { ...cacheOptions(fetchImpl), frozenDir }),
    ).rejects.toThrow(/frozen text sha256 .* does not match pinned/);
    expect(calls).toBe(0);
  });

  it('rejects a cache hit whose pinned sha differs without fetching again', async () => {
    await fetchBook(
      bookWithOnePage,
      options(async () => fixtureResponse(123)),
    );

    let calls = 0;
    const secondFetch: FetchImpl = async () => {
      calls += 1;
      return fixtureResponse(123);
    };
    const changedPin: WikisourceBook = {
      ...bookWithOnePage,
      pages: [
        {
          name: '卷一',
          wikisourceTitle: '測試書/卷一',
          revid: 123,
          sha256: hashText('other'),
        },
      ],
    };

    await expect(fetchBook(changedPin, options(secondFetch))).rejects.toThrow(
      /cached text sha256 .* does not match pinned/,
    );
    expect(calls).toBe(0);
  });

  it('records sha256 when no pin is present under the record policy', async () => {
    const book: WikisourceBook = {
      title: '测试书',
      wikisourceTitle: '測試書',
      pages: [{ name: '卷一', wikisourceTitle: '測試書/卷一', revid: 123 }],
    };
    const result = await fetchBook(book, {
      ...options(async () => fixtureResponse(123)),
      shaPolicy: 'record',
    });

    expect(result.written).toHaveLength(1);
    expect(result.written[0]?.sha256).toBe(fixtureSha);
  });

  it('applies pinned shas while preserving comments and page order', () => {
    const headerLine =
      '# 每个已锁定 revid 的页面必须带 sha256（去 HTML、去掉维基文库翻页导航箭头后正文的 SHA-256）；缺失或不符时 data:fetch 报错。';
    const oldA = 'a'.repeat(64);
    const oldC = 'c'.repeat(64);
    const newB = 'b'.repeat(64);
    const oldD = 'd'.repeat(64);
    const yamlText = `# keep this comment
- title: 书
  wikisourceTitle: 書
  pages:
    - name: 甲
      wikisourceTitle: 書/甲
      revid: 1
      sha256: ${oldA}
    - name: 乙
      wikisourceTitle: 書/乙
      revid: 2
    - name: 丙
      wikisourceTitle: 書/丙
      revid: 3
      sha256: ${oldC}
    - name: 未锁
      wikisourceTitle: 書/未锁
      revid: null
      sha256: ${oldD}
`;
    const shas = new Map<string, string>([
      ['书\u0000甲', newB],
      ['书\u0000乙', newB],
      ['书\u0000丙', oldC],
    ]);

    const result = applyPinnedShas(yamlText, shas);

    expect(result.added).toBe(1);
    expect(result.changed).toBe(1);
    expect(result.unchanged).toBe(1);
    expect(result.removed).toBe(1);
    expect(result.text.startsWith(headerLine)).toBe(true);
    expect(result.text).toContain('# keep this comment');
    expect(result.text.match(/每个已锁定 revid/g)).toHaveLength(1);
    expect(result.text).not.toContain(oldA);
    expect(result.text).not.toContain(oldD);
    expect(result.text).toMatch(/revid: 1\n\s+sha256: b{64}/);
    expect(result.text).toMatch(/revid: 2\n\s+sha256: b{64}/);

    const second = applyPinnedShas(result.text, shas);
    expect(second.text.match(/每个已锁定 revid/g)).toHaveLength(1);
  });

  it('pre-checks sha256 across all books before any request', async () => {
    let calls = 0;
    const fetchImpl: FetchImpl = async () => {
      calls += 1;
      return fixtureResponse(123);
    };
    const outDir = join(workDir, 'wikisource');

    await expect(
      runWikisourceFetch({
        books: booksWithMissingPin(),
        fetchImpl,
        outDir,
        manifestPath: join(workDir, 'MANIFEST.json'),
      }),
    ).rejects.toThrow(/1 pinned page\(s\) missing or invalid sha256.*书二\/卷二/);

    expect(calls).toBe(0);
    await expect(stat(join(outDir, '.cache-index.json'))).rejects.toThrow();
    await expect(stat(join(outDir, '书一', '卷一.txt'))).rejects.toThrow();
  });

  it('findMissingPinnedShas ignores noText books and unpinned pages and flags invalid shas', () => {
    const books: WikisourceBook[] = [
      {
        title: '无文本',
        wikisourceTitle: '無文本',
        noText: true,
        pages: [{ name: '卷一', wikisourceTitle: '無文本/卷一', revid: 1 }],
      },
      {
        title: '书',
        wikisourceTitle: '書',
        pages: [
          { name: '未锁', wikisourceTitle: '書/未锁', revid: null },
          { name: '坏', wikisourceTitle: '書/坏', revid: 2, sha256: 'ABC' },
          { name: '大写', wikisourceTitle: '書/大写', revid: 3, sha256: 'A'.repeat(64) },
          { name: '好', wikisourceTitle: '書/好', revid: 4, sha256: 'a'.repeat(64) },
        ],
      },
    ];

    expect(findMissingPinnedShas(books)).toEqual(['书/坏', '书/大写']);
  });

  it('record policy skips the pre-check', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    let calls = 0;
    const fetchImpl: FetchImpl = async (url) => {
      calls += 1;
      const revid = Number(new URL(url).searchParams.get('oldid'));
      return fixtureResponse(revid);
    };

    const promise = runWikisourceFetch({
      books: booksWithMissingPin(),
      fetchImpl,
      outDir: join(workDir, 'wikisource'),
      manifestPath: join(workDir, 'MANIFEST.json'),
      shaPolicy: 'record',
    });
    promise.catch(() => {});
    let settled = false;
    promise.finally(() => {
      settled = true;
    });
    for (let index = 0; index < 1000 && !settled; index += 1) {
      await vi.runAllTimersAsync();
      await new Promise<void>((resolveDelay) => nativeSetTimeout(resolveDelay, 1));
    }
    expect(settled).toBe(true);
    await promise;

    expect(calls).toBe(4);
  });
});
