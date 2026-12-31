import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import {
  checkQuote,
  defaultQuotesRoots,
  eraExpectQuoteIssues,
  extractVerbatimExcerpt,
  locateNormalizedQuoteSpan,
  normalizeText,
} from '../../scripts/validate/quotes';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '../..');
const require = createRequire(import.meta.url);
const tsxCli = require.resolve('tsx/cli');
const quotesScript = join(repo, 'scripts', 'validate', 'quotes.ts');
const rootDir = resolve(here, '../fixtures/wikisource');
const location = {
  book: '左传',
  page: '哀公',
  heading: '哀公九年',
  textBasis: 'wikisource@7908334',
};
const roots: string[] = [];

function makeRoot(): string {
  const root = mkdtempSync(join(tmpdir(), 'china-history-map-quotes-'));
  roots.push(root);
  mkdirSync(join(root, 'data-src'), { recursive: true });
  copyFileSync(
    join(repo, 'data-src', 'wikisource-books.yaml'),
    join(root, 'data-src', 'wikisource-books.yaml'),
  );
  writeFileSync(
    join(root, 'data-src', 'quotes.yaml'),
    '- quote: 盗徙封者\n  locator: 宋刑统·卷一\n',
    'utf8',
  );
  return root;
}

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe('quotes gate', () => {
  it('@m0 normalizes traditional characters, whitespace, and punctuation', () => {
    expect(normalizeText('秋，吳城邗，溝通江淮。')).toBe('秋吴城邗沟通江淮');
  });

  it('@m0 finds a simplified quote in the traditional source text', () => {
    expect(checkQuote('吴城邗，沟通江淮', location, rootDir).ok).toBe(true);
  });

  it('@m3 stores a verbatim frozen excerpt for a simplified/punctuated quote', () => {
    const simplified = '吴城邗，沟通江淮';
    expect(checkQuote(simplified, location, rootDir).ok).toBe(true);
    const verbatim = extractVerbatimExcerpt(simplified, location, rootDir);
    expect(verbatim).not.toBeNull();
    expect(verbatim!.excerpt).toBe('吳城邗．溝通江淮');
    expect(verbatim!.excerpt).not.toBe(simplified);
    expect(normalizeText(verbatim!.excerpt)).toBe(normalizeText(simplified));
    // excerpt must be character-identical in the frozen page (fixture)
    const page = readFileSync(join(rootDir, '左传', '哀公.txt'), 'utf8');
    expect(page.includes(verbatim!.excerpt)).toBe(true);
  });

  it('@m3 locateNormalizedQuoteSpan keeps original punctuation and rejects non-unique misses', () => {
    const haystack = '甲．乙．丙\n杭州曰鎮海．其餘';
    expect(locateNormalizedQuoteSpan(haystack, '杭州曰镇海')).toBe('杭州曰鎮海');
    expect(locateNormalizedQuoteSpan('无匹配', '杭州曰镇海')).toBeNull();
  });

  it('@m0 rejects a quote altered by one character', () => {
    expect(checkQuote('吴城邗，沟通江河', location, rootDir).ok).toBe(false);
  });

  it('@m0 rejects a substring heading as bad-locator', () => {
    const result = checkQuote(
      '吴城邗，沟通江淮',
      { book: '左传', page: '哀公', heading: '九年' },
      rootDir,
    );
    expect(result.ok).toBe(false);
    expect(result.reason).toBe('bad-locator');
  });

  it('@m0 fails when the heading is absent', () => {
    const result = checkQuote(
      '吴城邗，沟通江淮',
      { book: '左传', page: '哀公', heading: '哀公十年' },
      rootDir,
    );
    expect(result.ok).toBe(false);
    expect(result.reason).toBe('section-not-found');
  });

  it('@m0 validates the textBasis format', () => {
    const result = checkQuote(
      '吴城邗，沟通江淮',
      { book: '左传', page: '哀公', heading: '哀公九年', textBasis: '7908334' },
      rootDir,
    );
    expect(result.ok).toBe(false);
    expect(result.reason).toBe('bad-locator');
  });

  for (const allowMissing of ['0', '1']) {
    it(`@m0 reports noText books as unusable for verbatim quotes (allowMissing=${allowMissing})`, () => {
      const root = makeRoot();
      const result = spawnSync(process.execPath, [tsxCli, quotesScript], {
        cwd: repo,
        env: {
          ...process.env,
          VALIDATE_ROOT: root,
          QUOTES_ROOT: join(root, 'data-raw', 'wikisource'),
          QUOTES_ALLOW_MISSING: allowMissing,
        },
        encoding: 'utf8',
      });
      const output = `${result.stdout}${result.stderr}`;

      expect(result.status, output).toBe(1);
      expect(output).toContain(
        '《宋刑统》维基文库无文本（noText），不能作为逐字引文来源，只能注卷页',
      );
      expect(output).not.toContain('原文缺失');
    });
  }

  it('@m1 a missing source text prints the data:fetch && data:build hint', () => {
    const root = makeRoot();
    writeFileSync(
      join(root, 'data-src', 'quotes.yaml'),
      '- quote: 郑伯克段于鄢\n  locator: 左传·隐公元年\n',
      'utf8',
    );

    const runGate = (allowMissing: string | undefined): string => {
      const env: Record<string, string | undefined> = {
        ...process.env,
        VALIDATE_ROOT: root,
        QUOTES_ROOT: join(root, 'data-raw', 'wikisource'),
      };
      if (allowMissing === undefined) delete env.QUOTES_ALLOW_MISSING;
      else env.QUOTES_ALLOW_MISSING = allowMissing;
      const result = spawnSync(process.execPath, [tsxCli, quotesScript], {
        cwd: repo,
        env,
        encoding: 'utf8',
      });
      return `${result.stdout}${result.stderr}`;
    };

    const errorOutput = runGate(undefined);
    expect(errorOutput).toContain('原文缺失');
    expect(errorOutput).toContain('npm run data:fetch && npm run data:build');

    const warnOutput = runGate('1');
    expect(warnOutput).toContain('原文缺失');
    expect(warnOutput).toContain('npm run data:fetch && npm run data:build');
  });
});

describe('era-expect.json quote gate', () => {
  const file = 'tests/fixtures/era-expect.json';
  const noTextNames = new Set<string>();
  const eraData = { cases: [{ id: 'y1', sources: [] as unknown[] }] };

  function eraRoot(pageFile: string, content: string): string {
    const root = mkdtempSync(join(tmpdir(), 'china-history-map-quotes-era-'));
    roots.push(root);
    mkdirSync(dirname(join(root, pageFile)), { recursive: true });
    writeFileSync(join(root, pageFile), content, 'utf8');
    return root;
  }

  function source(overrides: Record<string, unknown>): Record<string, unknown> {
    return { work: '宋史', wikisourceTitle: '宋史/卷486', ...overrides };
  }

  function dataWith(...sources: unknown[]): unknown {
    return { ...eraData, cases: [{ id: 'y1', sources }] };
  }

  it('@m0 accepts a fixture quote found in the source text', () => {
    const root = eraRoot('宋史/卷486.txt', '秋，吳城邗，溝通江淮。\n');
    const data = dataWith(source({ quote: '吴城邗，沟通江淮' }));
    expect(eraExpectQuoteIssues(data, file, root, noTextNames, false)).toEqual([]);
  });

  it('@m0 reports a fixture quote altered by one character', () => {
    const root = eraRoot('宋史/卷486.txt', '秋，吳城邗，溝通江淮。\n');
    const data = dataWith(source({ quote: '吴城邗，沟通江河' }));
    expect(eraExpectQuoteIssues(data, file, root, noTextNames, false)).toEqual([
      {
        level: 'error',
        file: 'tests/fixtures/era-expect.json',
        path: '$.cases[0].sources[0]',
        message: '引文未在原文中找到：宋史·卷486',
      },
    ]);
  });

  it('@m0 reports a missing era-expect source file (as a warning when allowMissing)', () => {
    const root = eraRoot('宋史/卷486.txt', '秋，吳城邗，溝通江淮。\n');
    const data = dataWith(source({ wikisourceTitle: '宋史/卷487', quote: '吴城邗' }));

    const issues = eraExpectQuoteIssues(data, file, root, noTextNames, false);
    expect(issues).toEqual([
      {
        level: 'error',
        file: 'tests/fixtures/era-expect.json',
        path: '$.cases[0].sources[0]',
        message:
          '原文缺失：宋史·卷487（干净检出后请先运行 npm run data:fetch && npm run data:build）',
      },
    ]);

    const warnings = eraExpectQuoteIssues(data, file, root, noTextNames, true);
    expect(warnings).toEqual([
      {
        level: 'warn',
        file: 'tests/fixtures/era-expect.json',
        path: '$.cases[0].sources[0]',
        message:
          '原文缺失（已按 QUOTES_ALLOW_MISSING=1 降级为警告）：宋史·卷487（干净检出后请先运行 npm run data:fetch && npm run data:build）',
      },
    ]);
  });

  it('@m0 reports an invalid era-expect wikisourceTitle as a locator error', () => {
    const root = eraRoot('宋史/卷486.txt', '秋，吳城邗，溝通江淮。\n');
    const data = dataWith(source({ wikisourceTitle: '宋史卷486', quote: '吳城邗' }));
    expect(eraExpectQuoteIssues(data, file, root, noTextNames, false)).toEqual([
      {
        level: 'error',
        file: 'tests/fixtures/era-expect.json',
        path: '$.cases[0].sources[0]',
        message: '引文 locator 格式无效：宋史卷486',
      },
    ]);
  });

  it('@m0 ignores era-expect sources without a quote', () => {
    const root = eraRoot('宋史/卷486.txt', '秋，吳城邗，溝通江淮。\n');
    const data = dataWith(source({}), source({ wikisourceTitle: '宋史/卷487' }));
    expect(eraExpectQuoteIssues(data, file, root, noTextNames, false)).toEqual([]);
  });

  it('@m0 reports a noText book from the era-expect fixture (via the simplified name)', () => {
    const root = eraRoot('資治通鑑/卷192.txt', '武德九年（丙戌，公元六二六年）\n');
    const data = dataWith(
      source({
        work: '資治通鑑',
        wikisourceTitle: '資治通鑑/卷192',
        quote: '武德九年（丙戌，公元六二六年）',
      }),
    );
    expect(
      eraExpectQuoteIssues(data, file, root, new Set([normalizeText('資治通鑑')]), false),
    ).toEqual([
      {
        level: 'error',
        file: 'tests/fixtures/era-expect.json',
        path: '$.cases[0].sources[0]',
        message: '《资治通鉴》维基文库无文本（noText），不能作为逐字引文来源，只能注卷页',
      },
    ]);
  });

  it('@m0 resolves a traditional fixture book title through the simplified snapshot directory', () => {
    const root = eraRoot('资治通鉴/卷192.txt', '武德九年（丙戌，公元六二六年）\n');
    const data = dataWith(
      source({
        work: '資治通鑑',
        wikisourceTitle: '資治通鑑/卷192',
        quote: '武德九年（丙戌，公元六二六年）',
      }),
    );
    expect(eraExpectQuoteIssues(data, file, root, noTextNames, false)).toEqual([]);
  });

  it('@m0 validates the era-expect.json fixture through the quotes script', () => {
    const root = mkdtempSync(join(tmpdir(), 'china-history-map-quotes-era-expect-'));
    roots.push(root);
    mkdirSync(join(root, 'tests', 'fixtures'), { recursive: true });
    mkdirSync(join(root, 'data-raw', 'wikisource', '宋史'), { recursive: true });
    writeFileSync(
      join(root, 'tests', 'fixtures', 'era-expect.json'),
      `${JSON.stringify({
        cases: [
          {
            id: 'y486',
            sources: [{ work: '宋史', wikisourceTitle: '宋史/卷486', quote: '吴城邗江不见于原文' }],
          },
        ],
      })}\n`,
      'utf8',
    );
    writeFileSync(
      join(root, 'data-raw', 'wikisource', '宋史', '卷486.txt'),
      '秋，吳城邗，溝通江淮。\n',
      'utf8',
    );

    const result = spawnSync(process.execPath, [tsxCli, quotesScript], {
      cwd: repo,
      env: {
        ...process.env,
        VALIDATE_ROOT: root,
        QUOTES_ROOT: join(root, 'data-raw', 'wikisource'),
      },
      encoding: 'utf8',
    });
    const output = `${result.stdout}${result.stderr}`;

    expect(result.status, output).toBe(1);
    expect(output).toContain('引文未在原文中找到');
    expect(output).toContain('tests/fixtures/era-expect.json');
  });
});

describe('quotes wikisource-frozen read-only fallback (TR-203)', () => {
  it('falls back from missing data-raw/wikisource to data-src/wikisource-frozen and still fails on mismatch', () => {
    const root = mkdtempSync(join(tmpdir(), 'china-history-map-quotes-fallback-'));
    roots.push(root);
    mkdirSync(join(root, 'data-src', 'wikisource-frozen', '宋史'), { recursive: true });
    writeFileSync(
      join(root, 'data-src', 'wikisource-frozen', '宋史', '卷486.txt'),
      '秋，吳城邗，溝通江淮。\n',
      'utf8',
    );
    const candidates = defaultQuotesRoots(root);
    expect(
      checkQuote('秋，吴城邗，沟通江淮。', { book: '宋史', chapter: '卷486' }, candidates),
    ).toMatchObject({
      ok: true,
      textFile: join(root, 'data-src', 'wikisource-frozen', '宋史', '卷486.txt'),
    });
    expect(
      checkQuote('此句不存在于原文', { book: '宋史', chapter: '卷486' }, candidates),
    ).toMatchObject({
      ok: false,
      reason: 'not-found',
    });
    expect(
      checkQuote('秋，吴城邗，沟通江淮。', { book: '宋史', chapter: '卷999' }, candidates),
    ).toMatchObject({
      ok: false,
      reason: 'missing-file',
    });
  });

  it('CLI falls back to data-src/wikisource-frozen when QUOTES_ROOT is unset and still rejects bad quotes', () => {
    const root = mkdtempSync(join(tmpdir(), 'china-history-map-quotes-cli-fallback-'));
    roots.push(root);
    mkdirSync(join(root, 'data-src', 'wikisource-frozen', '宋史'), { recursive: true });
    writeFileSync(
      join(root, 'data-src', 'wikisource-frozen', '宋史', '卷486.txt'),
      '秋，吳城邗，溝通江淮。\n',
      'utf8',
    );
    writeFileSync(
      join(root, 'data-src', 'quotes.yaml'),
      '- quote: 秋，吴城邗，沟通江淮。\n  locator: 宋史·卷486\n',
      'utf8',
    );

    const env: Record<string, string | undefined> = { ...process.env, VALIDATE_ROOT: root };
    delete env.QUOTES_ROOT;
    delete env.QUOTES_ALLOW_MISSING;

    const okRes = spawnSync(process.execPath, [tsxCli, quotesScript], {
      cwd: repo,
      env,
      encoding: 'utf8',
    });
    expect(okRes.status, `${okRes.stdout}${okRes.stderr}`).toBe(0);

    writeFileSync(
      join(root, 'data-src', 'quotes.yaml'),
      '- quote: 篡改后的不存在引文\n  locator: 宋史·卷486\n',
      'utf8',
    );
    const badRes = spawnSync(process.execPath, [tsxCli, quotesScript], {
      cwd: repo,
      env,
      encoding: 'utf8',
    });
    const badOut = `${badRes.stdout}${badRes.stderr}`;
    expect(badRes.status, badOut).toBe(1);
    expect(badOut).toContain('引文未在原文中找到');
  });
});
