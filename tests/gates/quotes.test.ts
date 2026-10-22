import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { checkQuote, normalizeText } from '../../scripts/validate/quotes';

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
