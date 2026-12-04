import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { spawn } from 'node:child_process';
import Database from 'better-sqlite3';
import { isMain } from '../lib/cli';
import { ROOT_DIR } from '../lib/io';

export const DDBC_COMMIT = 'ff797ea05708759c3b06c750a74fd0b5cff3fa04';
export const DDBC_PATH = 'authority_time/SQL/authority_time_chinese.sql';
export const DDBC_SHA256 = '423bd0b2126011275c354307cf5416a3952e23f3a88f017f97b2c11ca36d5974';
export const DDBC_URL = `https://raw.githubusercontent.com/DILA-edu/Authority-Databases/${DDBC_COMMIT}/${DDBC_PATH}`;
/** Committed pin-matching SQL for CI when Actions cache misses (TR-133). */
export const DDBC_FROZEN_DIR = 'data-src/fetch-frozen/ddbc';
const USER_AGENT = 'china-history-map/0.1 (https://github.com/liudicsu/china-history-map)';

export type FetchImpl = (url: string, init?: RequestInit) => Promise<Response>;

export interface RunResult {
  status: number | null;
  stderr?: string;
  error?: Error;
}

export type RunImpl = (command: string, args: string[]) => Promise<RunResult>;

export interface DdbcFetchOptions {
  rootDir?: string;
  fetchImpl?: FetchImpl;
  run?: RunImpl;
}

interface ManifestEntry {
  name: string;
  url?: string;
  version?: string;
  revid?: number;
  sha256?: string;
  fetchedAt: string;
  path: string;
  derivedFrom?: string;
  tool?: string;
  [key: string]: unknown;
}

interface Manifest {
  entries: ManifestEntry[];
  [key: string]: unknown;
}

function sha256Buffer(buffer: Buffer): string {
  return createHash('sha256').update(buffer).digest('hex');
}

async function defaultRun(command: string, args: string[]): Promise<RunResult> {
  return new Promise((resolveRun) => {
    const child = spawn(command, args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let stderr = '';
    child.stderr?.on('data', (chunk: Buffer) => {
      stderr += chunk.toString();
    });
    child.on('error', (error) => resolveRun({ status: null, stderr, error }));
    child.on('close', (status) => resolveRun({ status, stderr }));
  });
}

function readManifest(path: string): Manifest {
  if (!existsSync(path)) return { entries: [] };
  try {
    const parsed: unknown = JSON.parse(readFileSync(path, 'utf8'));
    if (Array.isArray(parsed)) return { entries: parsed as ManifestEntry[] };
    if (typeof parsed === 'object' && parsed !== null) {
      const record = parsed as Record<string, unknown>;
      const entries = Array.isArray(record.entries) ? (record.entries as ManifestEntry[]) : [];
      return { ...record, entries };
    }
  } catch {
    return { entries: [] };
  }
  return { entries: [] };
}

function writeManifest(path: string, manifest: Manifest): void {
  writeFileSync(path, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
}

function upsert(manifest: Manifest, entry: ManifestEntry): void {
  const index = manifest.entries.findIndex((item) => item.name === entry.name);
  if (index >= 0) manifest.entries[index] = entry;
  else manifest.entries.push(entry);
}

function manifestPathValue(manifestPath: string, filePath: string): string {
  return relative(dirname(manifestPath), filePath).split(sep).join('/');
}

async function ensureSqlite3(run: RunImpl): Promise<void> {
  const result = await run('sqlite3', ['--version']);
  if (result.error || result.status !== 0) {
    throw new Error('缺少 sqlite3，先运行 bash scripts/setup-tools.sh');
  }
}

function pipeConversion(
  awkPath: string,
  sqlPath: string,
  sqlitePath: string,
): Promise<{ status: number | null; stderr: string }> {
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
      finish();
    });
    sqlite.on('close', (status) => {
      sqliteStatus = status;
      finish();
    });
  });
}

function sanityCheck(sqlitePath: string): void {
  const db = new Database(sqlitePath, { readonly: true });
  try {
    const tables = new Set(
      (
        db.prepare("select name from sqlite_master where type = 'table'").all() as {
          name: string;
        }[]
      ).map((row) => row.name),
    );
    for (const required of ['t_era', 't_month', 't_emperor', 't_dynasty_names']) {
      if (!tables.has(required)) {
        throw new Error(`DDBC SQLite 缺少表 ${required}`);
      }
    }
    const count = (db.prepare('select count(*) as count from t_month').get() as { count: number })
      .count;
    if (count <= 50000) {
      throw new Error(`DDBC SQLite t_month 行数异常：${count}`);
    }
  } finally {
    db.close();
  }
}

export async function runDdbcFetch(options: DdbcFetchOptions = {}): Promise<void> {
  const rootDir = options.rootDir ?? ROOT_DIR;
  const fetchImpl = options.fetchImpl ?? fetch;
  const run = options.run ?? defaultRun;
  const ddbcDir = join(rootDir, 'data-raw', 'ddbc');
  const sqlPath = join(ddbcDir, 'authority_time_chinese.sql');
  const sqlitePath = join(ddbcDir, 'time.sqlite');
  const manifestPath = join(rootDir, 'data-raw', 'MANIFEST.json');
  const mysql2sqlitePath = join(rootDir, 'tools', 'mysql2sqlite');
  const fetchedAt = new Date().toISOString();

  mkdirSync(ddbcDir, { recursive: true });
  const manifest = readManifest(manifestPath);

  let digest: string;
  if (existsSync(sqlPath) && sha256Buffer(readFileSync(sqlPath)) === DDBC_SHA256) {
    digest = DDBC_SHA256;
    console.log('ddbc-time: SQL 已存在且 sha256 匹配，跳过下载');
  } else {
    const frozenPath = join(rootDir, DDBC_FROZEN_DIR, 'authority_time_chinese.sql');
    if (existsSync(frozenPath)) {
      const frozen = readFileSync(frozenPath);
      const frozenDigest = sha256Buffer(frozen);
      if (frozenDigest !== DDBC_SHA256) {
        throw new Error(
          `DDBC SQL 种子 sha256 不符：期望 ${DDBC_SHA256}，实际 ${frozenDigest}（${frozenPath}）`,
        );
      }
      if (existsSync(sqlPath)) unlinkSync(sqlPath);
      writeFileSync(sqlPath, frozen);
      digest = DDBC_SHA256;
      console.log(`ddbc-time: sha256 匹配，从种子拷贝 ${frozenPath}`);
    } else {
      if (existsSync(sqlPath)) unlinkSync(sqlPath);
      console.log(`ddbc-time: 下载 ${DDBC_URL}`);
      const response = await fetchImpl(DDBC_URL, {
        headers: { 'User-Agent': USER_AGENT },
      });
      if (!response.ok) {
        throw new Error(`下载 DDBC SQL 失败：HTTP ${response.status}`);
      }
      const buffer = Buffer.from(await response.arrayBuffer());
      writeFileSync(sqlPath, buffer);
      digest = sha256Buffer(buffer);
      if (digest !== DDBC_SHA256) {
        unlinkSync(sqlPath);
        throw new Error(`DDBC SQL sha256 不符：期望 ${DDBC_SHA256}，实际 ${digest}`);
      }
    }
  }

  upsert(manifest, {
    name: 'ddbc-time',
    url: DDBC_URL,
    version: DDBC_COMMIT,
    sha256: digest,
    fetchedAt,
    path: manifestPathValue(manifestPath, sqlPath),
  });

  if (!existsSync(mysql2sqlitePath)) {
    throw new Error('缺少 tools/mysql2sqlite，先运行 bash scripts/setup-tools.sh');
  }
  await ensureSqlite3(run);

  if (existsSync(sqlitePath)) unlinkSync(sqlitePath);
  console.log('ddbc-time: 转换 SQL → SQLite');
  const conversion = await pipeConversion(mysql2sqlitePath, sqlPath, sqlitePath);
  if (conversion.status !== 0 || !existsSync(sqlitePath)) {
    throw new Error(`DDBC SQL 转换失败${conversion.stderr ? `：${conversion.stderr.trim()}` : ''}`);
  }

  sanityCheck(sqlitePath);

  upsert(manifest, {
    name: 'ddbc-time-sqlite',
    path: manifestPathValue(manifestPath, sqlitePath),
    derivedFrom: manifestPathValue(manifestPath, sqlPath),
    tool: 'mysql2sqlite',
    fetchedAt,
  });

  mkdirSync(dirname(manifestPath), { recursive: true });
  writeManifest(manifestPath, manifest);
  console.log(`ddbc-time: 完成 ${sqlitePath}`);
}

if (isMain(import.meta.url)) {
  runDdbcFetch().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
