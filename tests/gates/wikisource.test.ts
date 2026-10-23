import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  fetchBook,
  loadBooks,
  retryDelayMs,
  type FetchImpl,
  type WikisourceBook,
} from '../../scripts/fetch/wikisource';

const fixturePath = resolve(import.meta.dirname, '../fixtures/wikisource-api/parse-123.json');

let workDir: string;

beforeEach(async () => {
  workDir = await mkdtemp(join(tmpdir(), 'wikisource-'));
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

const bookWithOnePage: WikisourceBook = {
  title: '测试书',
  wikisourceTitle: '測試書',
  pages: [{ name: '卷一', wikisourceTitle: '測試書/卷一', revid: 123 }],
};

describe('wikisource @m0', () => {
  it('fetches a pinned revision, strips HTML and upserts MANIFEST', async () => {
    const book: WikisourceBook = {
      title: '测试书',
      wikisourceTitle: '測試書',
      pages: [{ name: '卷一', wikisourceTitle: '測試書/卷一', revid: 123 }],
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
        { name: '卷一', wikisourceTitle: '測試書/卷一', revid: 123 },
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
        { name: '卷一', wikisourceTitle: '測試書/卷一', revid: 123 },
        { name: '卷二', wikisourceTitle: '測試書/卷二', revid: 124 },
      ],
    };
    const sleeps: number[] = [];
    let requests = 0;
    const fetchImpl: FetchImpl = async () => {
      requests += 1;
      return fixtureResponse(requests === 1 ? 123 : 124);
    };

    await fetchBook(
      book,
      options(fetchImpl, async (ms) => {
        sleeps.push(ms);
      }),
    );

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
      pages: [{ name: '卷一', wikisourceTitle: '測試書/卷一', revid: 124 }],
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
});
