import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  CBDB_ARCHIVE_DIR,
  CBDB_EXPECTED_COUNTS,
  CBDB_EXPORT_TABLES,
  CBDB_FILE,
  CBDB_FROZEN_DIR,
  CBDB_SNAPSHOT,
  assertCbdbCounts,
  cbdbArchivePath,
  exportCbdbTables,
  readCbdbPin,
  runCbdbFetch,
  snapshotDate,
} from '../../scripts/fetch/cbdb';
import { ROOT_DIR } from '../../scripts/lib/io';
import { sha256Hex } from '../../scripts/lib/pinned-download';

const ZIP_PAYLOAD = new TextEncoder().encode('tiny-cbdb-fixture-7z-bytes');
const ZIP_SHA = sha256Hex(ZIP_PAYLOAD);

const workRoots: string[] = [];

afterEach(() => {
  while (workRoots.length > 0) {
    const root = workRoots.pop();
    if (root) rmSync(root, { recursive: true, force: true });
  }
});

function tempRoot(): string {
  const root = mkdtempSync(join(tmpdir(), 'cbdb-'));
  workRoots.push(root);
  return root;
}

function writeArchive(
  root: string,
  overrides: Partial<{
    sha256: string;
    bytes: number;
    snapshot: string;
    withinStandalone: boolean;
    counts: Record<string, number>;
  }> = {},
): void {
  const archive = {
    dataset: 'cbdb',
    snapshot: overrides.snapshot ?? CBDB_SNAPSHOT,
    standaloneCeiling: 'CBDB_BJ_20260602',
    withinStandalone: overrides.withinStandalone ?? true,
    url: 'https://huggingface.co/datasets/cbdb/cbdb-sqlite/resolve/main/history/CBDB_20250520/CBDB_20250520.7z',
    repo: 'cbdb/cbdb-sqlite',
    path: 'history/CBDB_20250520/CBDB_20250520.7z',
    file: CBDB_FILE,
    innerFile: 'CBDB_20250520.db',
    sha256: overrides.sha256 ?? ZIP_SHA,
    bytes: overrides.bytes ?? ZIP_PAYLOAD.byteLength,
    retrievedAt: '2026-12-07T04:41:00.000Z',
    counts: overrides.counts ?? { ...CBDB_EXPECTED_COUNTS },
    note: 'test fixture',
  };
  const path = cbdbArchivePath(root);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(archive, null, 2)}\n`);
}

describe('cbdb snapshot dating (TR-149)', () => {
  it('snapshotDate parses CBDB_20250520 and CBDB_BJ_20260602', () => {
    expect(snapshotDate('CBDB_20250520')).toBe(20250520);
    expect(snapshotDate('CBDB_BJ_20260602')).toBe(20260602);
    expect(snapshotDate('CBDB_20250520')).toBeLessThanOrEqual(snapshotDate('CBDB_BJ_20260602'));
  });
});

describe('cbdb pin hygiene (TR-149)', () => {
  it('readCbdbPin rejects a missing ARCHIVE.json', async () => {
    const root = tempRoot();
    await expect(readCbdbPin(root)).rejects.toThrow(/ARCHIVE\.json/);
  });

  it('readCbdbPin rejects a malformed sha', async () => {
    const root = tempRoot();
    writeArchive(root, { sha256: 'not-a-sha' });
    await expect(readCbdbPin(root)).rejects.toThrow(/sha256/);
  });

  it('readCbdbPin rejects withinStandalone=false', async () => {
    const root = tempRoot();
    writeArchive(root, { withinStandalone: false });
    await expect(readCbdbPin(root)).rejects.toThrow(/withinStandalone/);
  });

  it('readCbdbPin rejects counts that disagree with CBDB_EXPECTED_COUNTS', async () => {
    const root = tempRoot();
    writeArchive(root, {
      counts: { ...CBDB_EXPECTED_COUNTS, ADDR_CODES: 1 },
    });
    await expect(readCbdbPin(root)).rejects.toThrow(/ADDR_CODES/);
  });

  it('runCbdbFetch rejects a private seed whose sha256 does not match (no HTTP fallback)', async () => {
    const root = tempRoot();
    writeArchive(root, { sha256: ZIP_SHA, bytes: ZIP_PAYLOAD.byteLength });
    const frozen = join(root, CBDB_FROZEN_DIR);
    mkdirSync(frozen, { recursive: true });
    writeFileSync(join(frozen, CBDB_FILE), 'wrong-seed-bytes');

    let fetched = false;
    await expect(
      runCbdbFetch({
        rootDir: root,
        seedDirs: [],
        fetchImpl: async () => {
          fetched = true;
          return new Response(ZIP_PAYLOAD, { status: 200 });
        },
        log: () => {},
      }),
    ).rejects.toThrow(/种子 sha256 不符/);
    expect(fetched).toBe(false);
  });
});

describe('cbdb git hygiene (TR-149)', () => {
  it('data-raw/ is gitignored and ARCHIVE.json is tracked', () => {
    const ignore = readFileSync(join(ROOT_DIR, '.gitignore'), 'utf8');
    expect(ignore).toMatch(/^data-raw\//m);
    expect(ignore).toContain('data-src/fetch-frozen/cbdb/');

    expect(`${CBDB_ARCHIVE_DIR}/ARCHIVE.json`).toMatch(/data-src\/admin\/cbdb\/ARCHIVE\.json/);

    const dataRaw = spawnSync(
      'git',
      ['check-ignore', '-v', '--', 'data-raw/cbdb/CBDB_20250520.7z'],
      {
        cwd: ROOT_DIR,
        encoding: 'utf8',
      },
    );
    expect(dataRaw.status).toBe(0);
    expect(dataRaw.stdout).toMatch(/data-raw\//);
  });

  it('gitignore hard-blocks data-src/fetch-frozen/cbdb/', () => {
    const ignored = spawnSync(
      'git',
      ['check-ignore', '-v', '--', 'data-src/fetch-frozen/cbdb/CBDB_20250520.7z'],
      { cwd: ROOT_DIR, encoding: 'utf8' },
    );
    expect(ignored.status).toBe(0);
    expect(ignored.stdout).toMatch(/fetch-frozen\/cbdb\//);
  });
});

describe('cbdb export tables (TR-149)', () => {
  it('exportCbdbTables writes ADDR_CODES and ADDR_BELONGS_DATA csv from a tiny sqlite', async () => {
    const root = tempRoot();
    const dbPath = join(root, 'tiny.db');
    const init = spawnSync(
      'sqlite3',
      [
        dbPath,
        `CREATE TABLE ADDR_CODES (c_addr_id INTEGER, c_name TEXT, x_coord FLOAT, y_coord FLOAT, CHGIS_PT_ID INTEGER);
         INSERT INTO ADDR_CODES VALUES (1, 'a', 1.0, 2.0, 9);
         CREATE TABLE ADDR_BELONGS_DATA (c_addr_id INTEGER, c_belongs INTEGER);
         INSERT INTO ADDR_BELONGS_DATA VALUES (1, 2);`,
      ],
      { encoding: 'utf8' },
    );
    expect(init.status).toBe(0);

    const exportDir = join(root, 'exports');
    const written = await exportCbdbTables(dbPath, exportDir, () => {});
    expect(written).toHaveLength(2);
    for (const table of CBDB_EXPORT_TABLES) {
      const csv = readFileSync(join(exportDir, `${table}.csv`), 'utf8');
      expect(csv.split('\n')[0]).toMatch(/c_addr_id/);
      expect(csv).toContain('1');
    }
  });

  it('assertCbdbCounts rejects wrong ADDR_CODES count', async () => {
    const root = tempRoot();
    const dbPath = join(root, 'tiny.db');
    spawnSync(
      'sqlite3',
      [
        dbPath,
        `CREATE TABLE ADDR_CODES (c_addr_id INTEGER, x_coord FLOAT, y_coord FLOAT, CHGIS_PT_ID INTEGER);
         CREATE TABLE ADDR_BELONGS_DATA (c_addr_id INTEGER);`,
      ],
      { encoding: 'utf8' },
    );
    await expect(assertCbdbCounts(dbPath)).rejects.toThrow(/ADDR_CODES/);
  });
});

describe('cbdb expected counts lock (TR-149)', () => {
  it('documents measured CBDB_20250520 counts (not DATA.md legacy)', () => {
    expect(CBDB_EXPECTED_COUNTS.ADDR_CODES).toBe(30074);
    expect(CBDB_EXPECTED_COUNTS.ADDR_BELONGS_DATA).toBe(37133);
    // DATA §1.1 legacy 30160 / 37180 must not be hard-coded as the pin.
    expect(CBDB_EXPECTED_COUNTS.ADDR_CODES).not.toBe(30160);
    expect(CBDB_EXPECTED_COUNTS.ADDR_BELONGS_DATA).not.toBe(37180);
  });
});
