import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { parse as parseYaml } from 'yaml';
import { describe, expect, it } from 'vitest';
import type { WikisourceLocator } from '../../schema/types';
import type { FetchImpl, WikisourceBook } from '../../scripts/fetch/wikisource';
import {
  generateLocators,
  renderLocatorsYaml,
  updateBooksWithFrozenPages,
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
  根頁書: 201,
};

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
            pages: titles.slice(0, 1).map((title) => ({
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
      // Like MediaWiki: `page` and `oldid` are mutually exclusive (invalidparammix).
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
      return json({ parse: { title, revid: oldid, sections: [] } });
    }

    throw new Error(`unexpected request: ${url}`);
  };
}

describe('wikisource locator map @m1', () => {
  it('generates the documented entry shape with numeric revids', async () => {
    const calls: string[] = [];
    const indexed = await generateLocators(BOOKS, {
      fetchImpl: makeFakeFetch(calls),
      sleep: async () => {},
    });
    const locators = indexed.flatMap((entry) => entry.locators);

    expect(locators).toHaveLength(4);
    for (const locator of locators) {
      expect(Object.keys(locator).sort()).toEqual(
        ['book', 'chapter', 'heading', 'page', 'revid', 'sectionIndex', 'wikisourceTitle'].sort(),
      );
      expect(typeof locator.revid).toBe('number');
      expect(Number.isFinite(locator.revid)).toBe(true);
      expect(locator.book).toBeTruthy();
      expect(locator.chapter).toBeTruthy();
      expect(locator.wikisourceTitle).toBeTruthy();
      expect(locator.page).toBeTruthy();
    }

    const first = locators.find(
      (locator) => locator.wikisourceTitle === '測試書/卷一' && locator.heading === '第一节',
    );
    expect(first).toMatchObject({
      book: '测试书',
      chapter: '卷一',
      page: '卷一',
      revid: 101,
      heading: '第一节',
      sectionIndex: 1,
    });

    expect(locators.find((locator) => locator.wikisourceTitle === '測試書/卷二')).toMatchObject({
      revid: 102,
      heading: null,
      sectionIndex: 0,
    });

    const requestUrl = new URL(calls[0] ?? 'https://example.invalid/');
    expect(requestUrl.searchParams.get('maxlag')).toBe('5');
    expect(requestUrl.searchParams.get('formatversion')).toBe('2');
    expect(calls.every((call) => new URL(call).searchParams.get('maxlag') === '5')).toBe(true);
  });

  it('follows allpages and revisions continuation', async () => {
    const calls: string[] = [];
    const indexed = await generateLocators(BOOKS, {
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
      fetchImpl: makeFakeFetch(),
      sleep: async () => {},
    });
    const secondRun = await generateLocators(BOOKS, {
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
      fetchImpl: makeFakeFetch(),
      sleep: async () => {},
    });
    const updated = updateBooksWithFrozenPages(books, indexed);

    expect(updated[0]?.pages).toEqual([
      { name: '卷一', wikisourceTitle: '測試書/卷一', revid: 101 },
      { name: '卷二', wikisourceTitle: '測試書/卷二', revid: 102 },
    ]);
  });

  it('parses the committed generated file and checks every entry', async () => {
    const path = resolve(import.meta.dirname, '../../data-src/wikisource-locators.generated.yaml');
    const parsed = parseYaml(await readFile(path, 'utf8')) as unknown;
    expect(Array.isArray(parsed)).toBe(true);
    const locators = parsed as WikisourceLocator[];

    for (const locator of locators) {
      for (const key of [
        'book',
        'chapter',
        'wikisourceTitle',
        'page',
        'revid',
        'heading',
        'sectionIndex',
      ]) {
        expect(locator, `${key} missing`).toHaveProperty(key);
      }
      expect(typeof locator.revid).toBe('number');
      expect(locator.heading === null || typeof locator.heading === 'string').toBe(true);
      expect(typeof locator.sectionIndex).toBe('number');
    }
  });
});
