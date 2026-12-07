/**
 * TGAZ 2018 MySQL dump fetcher（个人本地）。
 *
 * sha256/bytes 只从 data-src/admin/tgaz/ARCHIVE.json 读取（Dataverse file 3370559
 * 实测锁），缺文件就报错。/workspace/data-cache/tgaz/ 下已有匹配哈希的 zip 时优先
 * 就近拷贝；否则再查可选私有种子 data-src/fetch-frozen/tgaz/（gitignore，不提交），
 * 最后才 HTTP（Harvard Dataverse）。workspace 缓存的特殊拷贝与 seedDirs 分开，
 * 避免缓存 zip 哈希不符时挡住私有种子。
 *
 * zip 就位后解出 tgaz_bak_2018.sql，经 tools/mysql2sqlite 管道转成
 * data-raw/tgaz/tgaz.sqlite。
 *
 * 注：TGAZ 的 end 是闭区间，入库换算成半开 [start, end+1) 推迟到后续 units 构建
 * 工单；本工单只落 dump/sqlite 文件，不做年份换算。
 */

import { spawn, spawnSync } from 'node:child_process';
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

export const TGAZ_DATASET = 'tgaz';
export const TGAZ_URL = 'https://dataverse.harvard.edu/api/access/datafile/3370559';
export const TGAZ_DOI = '10.7910/DVN/H3OB28';
export const TGAZ_FILE = 'tgaz_bak_2018.zip';
export const TGAZ_SQL_FILE = 'tgaz_bak_2018.sql';
export const TGAZ_SQLITE_FILE = 'tgaz.sqlite';
export const TGAZ_ARCHIVE_DIR = 'data-src/admin/tgaz';
export const TGAZ_OUT_DIR = 'data-raw/tgaz';
/** Workspace cache: match-only copy source; never listed in seedDirs. */
export const TGAZ_CACHE_DIR = '/workspace/data-cache/tgaz';
/** Optional private seed (not committed; like chgis-v6). */
export const TGAZ_FROZEN_DIR = 'data-src/fetch-frozen/tgaz';

/** DATA.md §1.1 dump stats — conversion must land these core tables. */
export const TGAZ_EXPECTED_COUNTS = {
  placename: 82_117,
  part_of: 83_400,
  prec_by: 10_231,
  spelling: 245_042,
} as const;

export interface TgazDumpOptions extends PinnedDownloadOptions {
  /** Re-unzip / re-convert even when outputs already exist. */
  force?: boolean;
}

export async function readTgazPin(rootDir: string = ROOT_DIR): Promise<PinnedFile> {
  const archivePath = join(rootDir, TGAZ_ARCHIVE_DIR, 'ARCHIVE.json');
  let raw: string;
  try {
    raw = await readFile(archivePath, 'utf8');
  } catch {
    throw new Error(
      `缺少 ${TGAZ_ARCHIVE_DIR}/ARCHIVE.json —— 请先生成 TGAZ dump 的 sha256/bytes 锁。`,
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw) as unknown;
  } catch (error) {
    throw new Error(
      `${TGAZ_ARCHIVE_DIR}/ARCHIVE.json 不是合法 JSON：${error instanceof Error ? error.message : String(error)}`,
      { cause: error },
    );
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error(`${TGAZ_ARCHIVE_DIR}/ARCHIVE.json 不是 JSON 对象`);
  }
  const archive = parsed as Record<string, unknown>;

  if (archive.dataset !== TGAZ_DATASET) {
    throw new Error(`ARCHIVE.json dataset 为 ${String(archive.dataset)}，期望 ${TGAZ_DATASET}`);
  }
  if (archive.file !== TGAZ_FILE) {
    throw new Error(`ARCHIVE.json file 为 ${String(archive.file)}，期望 ${TGAZ_FILE}`);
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

  return {
    file: TGAZ_FILE,
    url: archive.url,
    sha256: archive.sha256,
    bytes: archive.bytes,
  };
}

async function ensureSql(
  zipPath: string,
  outDir: string,
  force: boolean,
  log: (m: string) => void,
): Promise<string> {
  const sqlPath = join(outDir, TGAZ_SQL_FILE);
  if (!force) {
    try {
      await stat(sqlPath);
      log(`${TGAZ_SQL_FILE} 已存在，跳过解压`);
      return sqlPath;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
  }

  await mkdir(outDir, { recursive: true });
  log(`解压 ${basename(zipPath)} → ${TGAZ_OUT_DIR}/`);
  const result = spawnSync('unzip', ['-o', '-q', zipPath, '-d', outDir], {
    stdio: 'inherit',
    encoding: 'utf8',
  });
  if (result.error) {
    throw new Error('解压需要 unzip 命令（未找到或执行失败），请安装 unzip 后重试');
  }
  if (result.status !== 0) {
    throw new Error(`unzip 退出码 ${String(result.status)}，解压失败`);
  }
  try {
    await stat(sqlPath);
  } catch {
    throw new Error(`zip 内未找到 ${TGAZ_SQL_FILE}`);
  }
  return sqlPath;
}

/** DATA §1.1: MySQL dump carries SPATIAL KEY / geometry that sqlite3 rejects. */
export function preprocessMysqlDumpForSqlite(sql: string): string {
  // Drop SPATIAL KEY clauses (MySQL GIS indexes).
  let out = sql.replace(/,?\s*SPATIAL KEY\s+`?[^`(]+`?\s*\([^)]*\)/gi, '');
  // Map geometry columns to BLOB so CREATE TABLE succeeds.
  out = out.replace(/\bgeometry\b/gi, 'BLOB');
  return out;
}

interface ConversionResult {
  status: number | null;
  stderr: string;
}

function convertSqlToSqlite(
  awkPath: string,
  sqlPath: string,
  sqlitePath: string,
): Promise<ConversionResult> {
  return new Promise((resolveConversion) => {
    const awk = spawn('awk', ['-f', awkPath, sqlPath], { stdio: ['ignore', 'pipe', 'pipe'] });
    const sqlite = spawn('sqlite3', [sqlitePath], { stdio: ['pipe', 'ignore', 'pipe'] });
    let stderr = '';
    let awkStatus: number | null = null;
    let sqliteStatus: number | null = null;
    let settled = false;

    const finish = (): void => {
      if (settled || awkStatus === null || sqliteStatus === null) return;
      settled = true;
      resolveConversion({ status: awkStatus === 0 ? sqliteStatus : awkStatus, stderr });
    };

    awk.stderr?.on('data', (chunk: Buffer) => {
      stderr += chunk.toString();
    });
    sqlite.stderr?.on('data', (chunk: Buffer) => {
      stderr += chunk.toString();
    });
    awk.on('error', (error) => {
      stderr += error.message;
      awkStatus = -1;
      if (!sqlite.killed) sqlite.kill('SIGTERM');
      finish();
    });
    sqlite.on('error', (error) => {
      stderr += error.message;
      sqliteStatus = -1;
      finish();
    });
    awk.stdout.pipe(sqlite.stdin);
    awk.on('close', (status) => {
      awkStatus = status;
      if (!sqlite.stdin.destroyed) sqlite.stdin.end();
      finish();
    });
    sqlite.on('close', (status) => {
      sqliteStatus = status;
      finish();
    });
  });
}

async function assertCoreCounts(sqlitePath: string): Promise<void> {
  const { spawnSync: sync } = await import('node:child_process');
  for (const [table, expected] of Object.entries(TGAZ_EXPECTED_COUNTS)) {
    const result = sync('sqlite3', [sqlitePath, `SELECT COUNT(*) FROM ${table};`], {
      encoding: 'utf8',
    });
    if (result.status !== 0) {
      throw new Error(
        `TGAZ sqlite 缺表或无法查询 ${table}：${(result.stderr || result.stdout || '').trim()}`,
      );
    }
    const count = Number.parseInt(String(result.stdout).trim(), 10);
    if (count !== expected) {
      throw new Error(`TGAZ sqlite ${table} 计数 ${count}，期望 ${expected}（DATA §1.1）`);
    }
  }
}

export async function runTgazDumpFetch(options: TgazDumpOptions = {}): Promise<void> {
  const rootDir = options.rootDir ?? ROOT_DIR;
  const log = options.log ?? ((message: string) => console.log(message));
  const pin = await readTgazPin(rootDir);
  const outDir = join(rootDir, TGAZ_OUT_DIR);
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
    const cachePath = join(TGAZ_CACHE_DIR, pin.file);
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

  // Workspace cache is handled above (match-only copy). Do not put TGAZ_CACHE_DIR
  // in seedDirs: pinned-download throws on sha mismatch and would block the private
  // fetch-frozen seed / HTTP. Order here: private seed, then any extra seeds, then HTTP.
  const seedDirs = [join(rootDir, TGAZ_FROZEN_DIR), ...(options.seedDirs ?? [])];
  await downloadPinned(
    [pin],
    TGAZ_OUT_DIR,
    {
      name: TGAZ_DATASET,
      version: '2018',
      doi: TGAZ_DOI,
      url: TGAZ_URL,
      license: 'CC BY-NC 4.0',
      note: 'TGAZ 2018 MySQL dump；Dataverse 标 CC0，按 API 从严 CC BY-NC 4.0（admin/econ-nc only）',
    },
    { ...options, rootDir, seedDirs, log },
  );

  const sqlPath = await ensureSql(target, outDir, options.force === true, log);

  const sqlitePath = join(outDir, TGAZ_SQLITE_FILE);
  if (!options.force) {
    try {
      await stat(sqlitePath);
      log(`${TGAZ_SQLITE_FILE} 已存在，跳过 SQL → SQLite 转换`);
      return;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
  }

  const mysql2sqlitePath = join(rootDir, 'tools', 'mysql2sqlite');
  try {
    await stat(mysql2sqlitePath);
  } catch {
    throw new Error('缺少 tools/mysql2sqlite，先运行 bash scripts/setup-tools.sh');
  }

  const preprocessedPath = join(outDir, `${TGAZ_SQL_FILE}.sqlite-ready`);
  log('tgaz: 预处理 SQL（去掉 SPATIAL KEY / geometry→BLOB）');
  const rawSql = await readFile(sqlPath, 'utf8');
  await writeFile(preprocessedPath, preprocessMysqlDumpForSqlite(rawSql), 'utf8');

  await rm(sqlitePath, { force: true });
  log('tgaz: 转换 SQL → SQLite');
  const conversion = await convertSqlToSqlite(mysql2sqlitePath, preprocessedPath, sqlitePath);
  if (conversion.stderr.trim()) {
    log(`tgaz: mysql2sqlite/sqlite3 警告：${conversion.stderr.trim().slice(0, 500)}`);
  }
  if (conversion.status !== 0 || !(await exists(sqlitePath))) {
    await rm(sqlitePath, { force: true });
    throw new Error(`TGAZ SQL 转换失败${conversion.stderr ? `：${conversion.stderr.trim()}` : ''}`);
  }
  await assertCoreCounts(sqlitePath);
  log(`tgaz: 完成 ${sqlitePath}（placename/part_of/prec_by/spelling 计数与 DATA §1.1 一致）`);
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

if (isMain(import.meta.url)) {
  runTgazDumpFetch().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
