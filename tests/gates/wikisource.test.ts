import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  fetchBook,
  loadBooks,
  type FetchImpl,
  type WikisourceBook,
} from '../../scripts/fetch/wikisource';

const fixturePath = resolve(import.meta.dirname, '../fixtures/wikisource-api/parse-123.json');

let workDir: string;

beforeEach(async () => {
  workDir = await mkdtemp(join(tmpdir(), 'wikisource-'));
});

afterEach(async () => {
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

function options(fetchImpl: FetchImpl, sleep: (ms: number) => Promise<void> = async () => {}) {
  return {
    fetchImpl,
    outDir: join(workDir, 'wikisource'),
    manifestPath: join(workDir, 'MANIFEST.json'),
    sleep,
  };
}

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
    expect(result.skipped).toEqual([
      { title: '测试书', page: '未锁定', reason: 'revid is null' },
    ]);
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
      name: '哀公九年',
      wikisourceTitle: '春秋左氏傳/哀公',
    });
    expect(books.find((book) => book.title === '庆元条法事类')?.noText).toBe(true);
    expect(books.find((book) => book.title === '宋刑统')?.noText).toBe(true);
  });
});
