import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { readTgazApiSeed, runTgazApiFetch, stripControlChars } from '../../scripts/fetch/tgaz-api';
import {
  TGAZ_ARCHIVE_DIR,
  TGAZ_EXPECTED_COUNTS,
  TGAZ_FROZEN_DIR,
  preprocessMysqlDumpForSqlite,
  readTgazPin,
  runTgazDumpFetch,
} from '../../scripts/fetch/tgaz-dump';
import { ROOT_DIR } from '../../scripts/lib/io';
import { sha256Hex } from '../../scripts/lib/pinned-download';

const ZIP_PAYLOAD = new TextEncoder().encode('tiny-tgaz-fixture-zip-bytes');
const ZIP_SHA = sha256Hex(ZIP_PAYLOAD);

const workRoots: string[] = [];

afterEach(() => {
  while (workRoots.length > 0) {
    const root = workRoots.pop();
    if (root) rmSync(root, { recursive: true, force: true });
  }
});

function tempRoot(): string {
  const root = mkdtempSync(join(tmpdir(), 'tgaz-'));
  workRoots.push(root);
  return root;
}

function writeArchive(
  root: string,
  overrides: Partial<{ sha256: string; bytes: number }> = {},
): void {
  const archive = {
    dataset: 'tgaz',
    url: 'https://dataverse.harvard.edu/api/access/datafile/3370559',
    doi: '10.7910/DVN/H3OB28',
    file: 'tgaz_bak_2018.zip',
    sha256: overrides.sha256 ?? ZIP_SHA,
    bytes: overrides.bytes ?? ZIP_PAYLOAD.byteLength,
    retrievedAt: '2026-12-07T00:00:00.000Z',
    note: 'test fixture',
  };
  const path = join(root, TGAZ_ARCHIVE_DIR, 'ARCHIVE.json');
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(archive, null, 2)}\n`);
}

function writeSeed(root: string, ids: string[]): void {
  const path = join(root, 'data-src/admin/tgaz/API_SEED.json');
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(
    path,
    `${JSON.stringify(
      { source: 'test', cities: { fixture: { ids, note: 'test fixture' } } },
      null,
      2,
    )}\n`,
  );
}

describe('tgaz dump pin (TR-148)', () => {
  it('readTgazPin reads the committed ARCHIVE.json pin', async () => {
    const pin = await readTgazPin(ROOT_DIR);
    expect(pin.file).toBe('tgaz_bak_2018.zip');
    expect(pin.sha256).toBe('6dd8d1961936ab87a8f9598fa5b4e4c18bca79670e9282b4a2105a144d624f02');
    expect(pin.bytes).toBe(21604685);
    expect(pin.url).toBe('https://dataverse.harvard.edu/api/access/datafile/3370559');
  });

  it('readTgazPin rejects a malformed sha', async () => {
    const root = tempRoot();
    writeArchive(root, { sha256: 'not-a-sha' });
    await expect(readTgazPin(root)).rejects.toThrow(/sha256/);
  });

  it('runTgazDumpFetch fails when pinned sha does not match local zip bytes', async () => {
    const root = tempRoot();
    writeArchive(root, {
      sha256: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      bytes: ZIP_PAYLOAD.byteLength,
    });
    const zipPath = join(root, 'data-raw/tgaz/tgaz_bak_2018.zip');
    mkdirSync(dirname(zipPath), { recursive: true });
    writeFileSync(zipPath, ZIP_PAYLOAD);

    await expect(
      runTgazDumpFetch({
        rootDir: root,
        fetchImpl: async () => {
          throw new Error('network disabled in test');
        },
        log: () => {},
      }),
    ).rejects.toThrow(/network disabled/);
  });

  it('runTgazDumpFetch rejects a mismatched private seed without HTTP', async () => {
    const root = tempRoot();
    writeArchive(root);
    const seedDir = join(root, TGAZ_FROZEN_DIR);
    mkdirSync(seedDir, { recursive: true });
    writeFileSync(join(seedDir, 'tgaz_bak_2018.zip'), 'wrong-private-seed');
    let calls = 0;
    await expect(
      runTgazDumpFetch({
        rootDir: root,
        fetchImpl: async () => {
          calls += 1;
          throw new Error('mismatched seed should not fetch');
        },
        log: () => {},
      }),
    ).rejects.toThrow(/种子 sha256 不符/);
    expect(calls).toBe(0);
  });
});

describe('tgaz git hygiene (TR-148)', () => {
  function checkIgnore(path: string): ReturnType<typeof spawnSync> {
    return spawnSync('git', ['check-ignore', '-v', '--', path], {
      cwd: ROOT_DIR,
      encoding: 'utf8',
    });
  }

  function lsFiles(path: string): string {
    const listed = spawnSync('git', ['ls-files', '-z', '--', path], {
      cwd: ROOT_DIR,
      encoding: 'utf8',
    });
    expect(listed.status).toBe(0);
    return listed.stdout;
  }

  it('data-raw/tgaz (zip/sqlite/api cache) and fetch-frozen/tgaz are gitignored', () => {
    for (const path of [
      'data-raw/tgaz/tgaz_bak_2018.zip',
      'data-raw/tgaz/tgaz_bak_2018.sql',
      'data-raw/tgaz/tgaz.sqlite',
      'data-raw/tgaz/api/hvd_40076.json',
      'data-src/fetch-frozen/tgaz/tgaz_bak_2018.zip',
    ]) {
      const ignored = checkIgnore(path);
      expect(ignored.status, path).toBe(0);
    }
    const lines = readFileSync(join(ROOT_DIR, '.gitignore'), 'utf8').split(/\r?\n/);
    expect(lines).toContain('data-src/fetch-frozen/tgaz/');
  });

  it('ARCHIVE.json is tracked while zip/sqlite/API caches are not', () => {
    expect(lsFiles('data-src/admin/tgaz/ARCHIVE.json')).not.toBe('');
    expect(lsFiles('data-src/admin/tgaz/API_SEED.json')).not.toBe('');
    expect(lsFiles('data-raw')).toBe('');
    expect(lsFiles('data-src/fetch-frozen/tgaz')).toBe('');
  });
});

describe('tgaz dump preprocess (TR-148)', () => {
  it('preprocessMysqlDumpForSqlite drops SPATIAL KEY and maps geometry to BLOB', () => {
    const raw =
      'CREATE TABLE `geom` (`id` int, `g` geometry NOT NULL, SPATIAL KEY `g` (`g`), PRIMARY KEY (`id`));';
    const out = preprocessMysqlDumpForSqlite(raw);
    expect(out).not.toMatch(/SPATIAL KEY/i);
    expect(out).toMatch(/BLOB/i);
    expect(out).not.toMatch(/geometry/i);
    expect(TGAZ_EXPECTED_COUNTS.placename).toBe(82117);
  });
});

describe('tgaz api fetch (TR-148)', () => {
  it('stripControlChars removes C0 controls but keeps newlines and tabs', () => {
    const raw = 'a\u0001b\u0000c\u001Fd\te\nf\r\nf\u007Fg';
    expect(stripControlChars(raw)).toBe('abcd\te\nf\r\nfg');
    expect(stripControlChars('ok\n\t\r')).toBe('ok\n\t\r');
  });

  it('spaces API requests by at least 500 ms (injected fake now/sleep)', async () => {
    const root = tempRoot();
    writeSeed(root, ['hvd_1', 'hvd_2']);
    let clock = 0;
    const sleeps: number[] = [];
    const fetchTimes: number[] = [];

    const result = await runTgazApiFetch({
      rootDir: root,
      now: () => clock,
      sleep: async (ms) => {
        sleeps.push(ms);
        clock += ms;
      },
      fetchImpl: async (url) => {
        fetchTimes.push(clock);
        const id = url.split('/').pop() ?? '';
        return new Response(JSON.stringify({ sys_id: id }), { status: 200 });
      },
      log: () => {},
    });

    expect(result.fetched).toEqual(['hvd_1', 'hvd_2']);
    expect(fetchTimes).toHaveLength(2);
    expect(fetchTimes[1]! - fetchTimes[0]!).toBeGreaterThanOrEqual(500);
    expect(sleeps.every((ms) => ms >= 500)).toBe(true);
    expect(readFileSync(join(root, 'data-raw/tgaz/api/hvd_1.json'), 'utf8')).toContain(
      '"sys_id": "hvd_1"',
    );
  });

  it('skips HTTP when a matching cache file already exists', async () => {
    const root = tempRoot();
    writeSeed(root, ['hvd_9']);
    const cachePath = join(root, 'data-raw/tgaz/api/hvd_9.json');
    mkdirSync(dirname(cachePath), { recursive: true });
    writeFileSync(cachePath, `${JSON.stringify({ sys_id: 'hvd_9' }, null, 2)}\n`);

    let calls = 0;
    const result = await runTgazApiFetch({
      rootDir: root,
      fetchImpl: async () => {
        calls += 1;
        throw new Error('cache hit must not fetch');
      },
      log: () => {},
    });
    expect(calls).toBe(0);
    expect(result).toEqual({ fetched: [], skipped: ['hvd_9'] });
  });

  it('stops and throws with status on HTTP 403', async () => {
    const root = tempRoot();
    writeSeed(root, ['hvd_1', 'hvd_2']);
    let calls = 0;
    await expect(
      runTgazApiFetch({
        rootDir: root,
        fetchImpl: async () => {
          calls += 1;
          return new Response('forbidden', { status: 403 });
        },
        log: () => {},
      }),
    ).rejects.toThrow(/HTTP 403/);
    expect(calls).toBe(1);
  });

  it('API_SEED ids are all hvd_<digits>', async () => {
    const seed = await readTgazApiSeed(ROOT_DIR);
    const ids = Object.values(seed.cities).flatMap((city) => city.ids);
    expect(ids.length).toBeGreaterThan(0);
    for (const id of ids) {
      expect(id).toMatch(/^hvd_\d+$/);
    }
  });
});
