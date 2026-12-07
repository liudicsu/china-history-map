/**
 * CBDB 历史快照 fetcher（个人本地）。
 *
 * 锁定 HF `cbdb/cbdb-sqlite` 的 history/CBDB_20250520（不晚于单机版
 * CBDB_BJ_20260602）。sha256/bytes 只从 data-src/admin/cbdb/ARCHIVE.json 读取。
 * /workspace/data-cache/cbdb/ 下已有匹配哈希的 7z 时优先就近拷贝（不进 seedDirs）；
 * 否则查可选私有种子 data-src/fetch-frozen/cbdb/（gitignore），最后才 HTTP。
 *
 * 解压得到 CBDB_20250520.db 后，导出 ADDR_CODES / ADDR_BELONGS_DATA 为 CSV，
 * 并断言 ARCHIVE.json 中的实测计数。CC BY-NC-SA 4.0：只进 admin/econ-nc，禁止 core。
 */

import { spawnSync } from 'node:child_process';
import { copyFile, mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { isMain } from '../lib/cli';
import { ROOT_DIR } from '../lib/io';
import {
  downloadPinned,
  sha256Hex,
  type PinnedDownloadOptions,
  type PinnedFile,
} from '../lib/pinned-download';

export const CBDB_DATASET = 'cbdb';
export const CBDB_SNAPSHOT = 'CBDB_20250520';
export const CBDB_STANDALONE_CEILING = 'CBDB_BJ_20260602';
export const CBDB_URL =
  'https://huggingface.co/datasets/cbdb/cbdb-sqlite/resolve/main/history/CBDB_20250520/CBDB_20250520.7z';
export const CBDB_FILE = 'CBDB_20250520.7z';
export const CBDB_DB_FILE = 'CBDB_20250520.db';
export const CBDB_ARCHIVE_DIR = 'data-src/admin/cbdb';
export const CBDB_OUT_DIR = 'data-raw/cbdb';
export const CBDB_EXPORT_DIR = 'data-raw/cbdb/exports';
/** Workspace cache: match-only copy source; never listed in seedDirs. */
export const CBDB_CACHE_DIR = '/workspace/data-cache/cbdb';
/** Optional private seed (not committed). */
export const CBDB_FROZEN_DIR = 'data-src/fetch-frozen/cbdb';

/** Measured on CBDB_20250520.db (DATA §1.1 legacy counts differ — see ARCHIVE). */
export const CBDB_EXPECTED_COUNTS = {
  ADDR_CODES: 30_074,
  ADDR_CODES_with_coords: 15_479,
  ADDR_CODES_CHGIS_PT_ID: 10_990,
  ADDR_BELONGS_DATA: 37_133,
} as const;

export const CBDB_EXPORT_TABLES = ['ADDR_CODES', 'ADDR_BELONGS_DATA'] as const;

export interface CbdbArchive extends PinnedFile {
  snapshot: string;
  standaloneCeiling: string;
  withinStandalone: boolean;
  innerFile: string;
  counts: typeof CBDB_EXPECTED_COUNTS;
}

export interface CbdbFetchOptions extends PinnedDownloadOptions {
  force?: boolean;
}

export function cbdbArchivePath(rootDir: string = ROOT_DIR): string {
  return join(rootDir, CBDB_ARCHIVE_DIR, 'ARCHIVE.json');
}

export async function readCbdbPin(rootDir: string = ROOT_DIR): Promise<CbdbArchive> {
  const archivePath = cbdbArchivePath(rootDir);
  let raw: string;
  try {
    raw = await readFile(archivePath, 'utf8');
  } catch {
    throw new Error(
      `缺少 ${CBDB_ARCHIVE_DIR}/ARCHIVE.json —— 请先锁定 CBDB 历史快照的 sha256/bytes。`,
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw) as unknown;
  } catch (error) {
    throw new Error(
      `${CBDB_ARCHIVE_DIR}/ARCHIVE.json 不是合法 JSON：${error instanceof Error ? error.message : String(error)}`,
      { cause: error },
    );
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error(`${CBDB_ARCHIVE_DIR}/ARCHIVE.json 不是 JSON 对象`);
  }
  const archive = parsed as Record<string, unknown>;

  if (archive.dataset !== CBDB_DATASET) {
    throw new Error(`ARCHIVE.json dataset 为 ${String(archive.dataset)}，期望 ${CBDB_DATASET}`);
  }
  if (archive.snapshot !== CBDB_SNAPSHOT) {
    throw new Error(`ARCHIVE.json snapshot 为 ${String(archive.snapshot)}，期望 ${CBDB_SNAPSHOT}`);
  }
  if (archive.file !== CBDB_FILE) {
    throw new Error(`ARCHIVE.json file 为 ${String(archive.file)}，期望 ${CBDB_FILE}`);
  }
  if (typeof archive.url !== 'string') {
    throw new Error('ARCHIVE.json 缺少 url 字符串');
  }
  if (typeof archive.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(archive.sha256)) {
    throw new Error('ARCHIVE.json 缺少合法的 sha256（64 位小写 hex）');
  }
  if (typeof archive.bytes !== 'number' || !Number.isInteger(archive.bytes) || archive.bytes <= 0) {
    throw new Error('ARCHIVE.json 缺少合法的 bytes（正整数）');
  }
  if (archive.withinStandalone !== true) {
    throw new Error('ARCHIVE.json withinStandalone 必须为 true（不得锁超出单机版的周更）');
  }
  if (typeof archive.standaloneCeiling !== 'string') {
    throw new Error('ARCHIVE.json 缺少 standaloneCeiling');
  }
  if (typeof archive.innerFile !== 'string') {
    throw new Error('ARCHIVE.json 缺少 innerFile');
  }
  if (typeof archive.counts !== 'object' || archive.counts === null) {
    throw new Error('ARCHIVE.json 缺少 counts 对象');
  }
  const counts = archive.counts as Record<string, unknown>;
  for (const [key, expected] of Object.entries(CBDB_EXPECTED_COUNTS)) {
    if (counts[key] !== expected) {
      throw new Error(
        `ARCHIVE.json counts.${key} 为 ${String(counts[key])}，期望 ${expected}（与 CBDB_EXPECTED_COUNTS 不一致）`,
      );
    }
  }

  // Snapshot date YYYYMMDD from name must be ≤ standalone ceiling date.
  const snapDate = snapshotDate(CBDB_SNAPSHOT);
  const ceilingDate = snapshotDate(String(archive.standaloneCeiling));
  if (snapDate > ceilingDate) {
    throw new Error(
      `快照 ${CBDB_SNAPSHOT}（${snapDate}）晚于单机版上限 ${String(archive.standaloneCeiling)}（${ceilingDate}）`,
    );
  }

  return {
    file: CBDB_FILE,
    url: archive.url,
    sha256: archive.sha256,
    bytes: archive.bytes,
    snapshot: CBDB_SNAPSHOT,
    standaloneCeiling: String(archive.standaloneCeiling),
    withinStandalone: true,
    innerFile: String(archive.innerFile),
    counts: CBDB_EXPECTED_COUNTS,
  };
}

/** Extract trailing YYYYMMDD from CBDB_20250520 / CBDB_BJ_20260602 / cbdb_20260530. */
export function snapshotDate(name: string): number {
  const match = /(\d{8})$/.exec(name);
  if (!match) throw new Error(`无法从 ${name} 解析 YYYYMMDD`);
  return Number.parseInt(match[1]!, 10);
}

async function exists(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false;
    throw error;
  }
}

function require7z(): string {
  const result = spawnSync('7z', [], { encoding: 'utf8' });
  // 7z with no args exits non-zero but proves the binary exists.
  if (result.error) {
    throw new Error('解压需要 7z 命令（未找到），请安装 p7zip-full / 7zip 后重试');
  }
  return '7z';
}

async function ensureDb(
  archive7z: string,
  outDir: string,
  innerFile: string,
  force: boolean,
  log: (m: string) => void,
): Promise<string> {
  const dbPath = join(outDir, innerFile);
  if (!force && (await exists(dbPath))) {
    log(`${innerFile} 已存在，跳过解压`);
    return dbPath;
  }

  require7z();
  await mkdir(outDir, { recursive: true });
  if (force) await rm(dbPath, { force: true });
  log(`解压 ${basename(archive7z)} → ${CBDB_OUT_DIR}/`);
  const result = spawnSync('7z', ['x', '-y', `-o${outDir}`, archive7z], {
    encoding: 'utf8',
  });
  if (result.error) {
    throw new Error(`7z 执行失败：${result.error.message}`);
  }
  if (result.status !== 0) {
    throw new Error(
      `7z 退出码 ${String(result.status)}：${(result.stderr || result.stdout || '').slice(0, 500)}`,
    );
  }
  if (!(await exists(dbPath))) {
    throw new Error(`7z 解压后未找到 ${innerFile}`);
  }
  return dbPath;
}

function sqliteCount(dbPath: string, sql: string): number {
  const result = spawnSync('sqlite3', [dbPath, sql], { encoding: 'utf8' });
  if (result.status !== 0) {
    throw new Error(`sqlite3 查询失败：${(result.stderr || result.stdout || '').trim()}`);
  }
  const n = Number.parseInt(String(result.stdout).trim(), 10);
  if (!Number.isFinite(n)) throw new Error(`sqlite3 返回非数字：${String(result.stdout).trim()}`);
  return n;
}

export async function assertCbdbCounts(dbPath: string): Promise<void> {
  const checks: [keyof typeof CBDB_EXPECTED_COUNTS, string][] = [
    ['ADDR_CODES', 'SELECT COUNT(*) FROM ADDR_CODES;'],
    [
      'ADDR_CODES_with_coords',
      'SELECT COUNT(*) FROM ADDR_CODES WHERE x_coord IS NOT NULL AND y_coord IS NOT NULL AND x_coord != 0 AND y_coord != 0;',
    ],
    [
      'ADDR_CODES_CHGIS_PT_ID',
      'SELECT COUNT(*) FROM ADDR_CODES WHERE CHGIS_PT_ID IS NOT NULL AND CHGIS_PT_ID != 0;',
    ],
    ['ADDR_BELONGS_DATA', 'SELECT COUNT(*) FROM ADDR_BELONGS_DATA;'],
  ];
  for (const [key, sql] of checks) {
    const count = sqliteCount(dbPath, sql);
    const expected = CBDB_EXPECTED_COUNTS[key];
    if (count !== expected) {
      throw new Error(`CBDB ${key} 计数 ${count}，期望 ${expected}（ARCHIVE / DATA 实测锁）`);
    }
  }
}

export async function exportCbdbTables(
  dbPath: string,
  exportDir: string,
  log: (m: string) => void = console.log,
): Promise<string[]> {
  await mkdir(exportDir, { recursive: true });
  const written: string[] = [];
  for (const table of CBDB_EXPORT_TABLES) {
    const outPath = join(exportDir, `${table}.csv`);
    // sqlite3 -header -csv
    const result = spawnSync('sqlite3', ['-header', '-csv', dbPath, `SELECT * FROM ${table};`], {
      encoding: 'utf8',
      maxBuffer: 256 * 1024 * 1024,
    });
    if (result.status !== 0) {
      throw new Error(`导出 ${table} 失败：${(result.stderr || '').trim()}`);
    }
    await writeFile(outPath, result.stdout, 'utf8');
    written.push(outPath);
    log(`cbdb: 导出 ${table} → ${CBDB_EXPORT_DIR}/${table}.csv`);
  }
  return written;
}

export async function runCbdbFetch(options: CbdbFetchOptions = {}): Promise<void> {
  const rootDir = options.rootDir ?? ROOT_DIR;
  const log = options.log ?? ((message: string) => console.log(message));
  const pin = await readCbdbPin(rootDir);
  const outDir = join(rootDir, CBDB_OUT_DIR);
  const target = join(outDir, pin.file);

  const existingOk = await (async (): Promise<boolean> => {
    try {
      return sha256Hex(await readFile(target)) === pin.sha256;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false;
      throw error;
    }
  })();

  if (!existingOk) {
    const cachePath = join(CBDB_CACHE_DIR, pin.file);
    try {
      if (sha256Hex(await readFile(cachePath)) === pin.sha256) {
        await mkdir(outDir, { recursive: true });
        await rm(target, { force: true });
        await copyFile(cachePath, target);
        log(`sha256 匹配，从本地缓存拷贝 ${cachePath}`);
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
  }

  // Workspace cache is match-only above. Do not put CBDB_CACHE_DIR in seedDirs.
  const seedDirs = [join(rootDir, CBDB_FROZEN_DIR), ...(options.seedDirs ?? [])];
  await downloadPinned(
    [pin],
    CBDB_OUT_DIR,
    {
      name: CBDB_DATASET,
      version: CBDB_SNAPSHOT,
      url: CBDB_URL,
      license: 'CC BY-NC-SA 4.0',
      note: `CBDB ${CBDB_SNAPSHOT}；≤单机版 ${CBDB_STANDALONE_CEILING}；admin/econ-nc only`,
    },
    { ...options, rootDir, seedDirs, log },
  );

  const dbPath = await ensureDb(target, outDir, pin.innerFile, options.force === true, log);
  await assertCbdbCounts(dbPath);
  await exportCbdbTables(dbPath, join(rootDir, CBDB_EXPORT_DIR), log);
  log(`cbdb: 完成 ${dbPath}（计数与 ARCHIVE 实测一致；已导出 ADDR_CODES / ADDR_BELONGS_DATA）`);
}

if (isMain(import.meta.url)) {
  runCbdbFetch().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
