/**
 * CHGIS V6 时序府州面 fetcher（Dataverse doi:10.7910/DVN/I0Q7SM）。
 *
 * 大数据不入 git：zip 与解压产物全部落在 `data-raw/chgis-v6/`（gitignored），
 * 抓取记录进 `data-raw/MANIFEST.json`。pinned sha256/bytes 来自
 * `data-src/regimes/territory/upstream/chgis-v6/ARCHIVE.json`，只能由 pin 脚本
 * 按字节计算回填（`npm run data:pin-sha -- --fresh --datasets`），禁止手写 sha
 * 数字。
 *
 * 按需拉取（重要）：CHGIS 不进默认抓取（`npm run data:fetch` 默认跳过它，
 * CI 不会下载 31MB）；本地显式跑 `npm run data:fetch -- --only=chgis-v6`。
 * dissolve 测试用夹具，不依赖真实数据。
 *
 * 来源优先：本地缓存（env `CHGIS_V6_CACHE` 指向文件或目录，或默认
 * `/workspace/data-cache/chgis-v6/`，或已抓取的 data-raw 副本）sha256
 * 匹配时直接按字节复制入库，否则从 Dataverse 官方 URL 下载；两条路都校验
 * ARCHIVE.json 里的 pinned sha256/bytes，任何不符即失败。
 */

import { spawn } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { isMain } from '../lib/cli';
import { ROOT_DIR } from '../lib/io';
import {
  downloadPinned,
  sha256Hex,
  type PinnedDownloadOptions,
  type PinnedDownloadResult,
  type PinnedFile,
} from '../lib/pinned-download';

export const CHGIS_DATASET = 'chgis-v6';
export const CHGIS_PERSISTENT_ID = 'doi:10.7910/DVN/I0Q7SM';
export const CHGIS_DOI = '10.7910/DVN/I0Q7SM';
export const CHGIS_URL = 'https://dataverse.harvard.edu/api/access/datafile/2966510';
export const CHGIS_ZIP_NAME = 'v6_time_pref_pgn_utf_wgs84.zip';
export const CHGIS_OUT_DIR = 'data-raw/chgis-v6';
export const CHGIS_UNPACKED_DIR = `${CHGIS_OUT_DIR}/unpacked`;
export const CHGIS_ARCHIVE_PATH = 'data-src/regimes/territory/upstream/chgis-v6/ARCHIVE.json';
export const CHGIS_DEFAULT_CACHE_DIR = '/workspace/data-cache/chgis-v6';
export const CHGIS_NOTE =
  'CHGIS V6 府州级时序面（Dataverse doi:10.7910/DVN/I0Q7SM）；仅个人本地使用；sha256/bytes 由 pin 脚本按字节计算回填。';

export interface DatasetPin {
  sha256: string;
  bytes: number;
}

export interface DatasetArchive extends DatasetPin {
  dataset: string;
  url: string;
  doi: string;
  file: string;
  retrievedAt: string;
  note: string;
}

const SHA256_HEX = /^[0-9a-f]{64}$/;

export function isHexSha256(value: string): boolean {
  return SHA256_HEX.test(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** 读取并校验 pin 产物；ARCHIVE.json 缺失或 sha/bytes 非法时立即失败。 */
export function loadDatasetArchive(rootDir: string = ROOT_DIR): DatasetArchive {
  const path = join(rootDir, CHGIS_ARCHIVE_PATH);
  if (!existsSync(path)) {
    throw new Error(
      `缺少 ${CHGIS_ARCHIVE_PATH}：请先跑 npm run data:pin-sha -- --fresh --datasets（禁止手写 sha）`,
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(path, 'utf8')) as unknown;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`${CHGIS_ARCHIVE_PATH} 无法解析：${message}`, { cause: error });
  }
  if (!isRecord(parsed)) {
    throw new Error(`${CHGIS_ARCHIVE_PATH} 不是 JSON 对象`);
  }
  const doc = parsed;

  const sha256 = typeof doc.sha256 === 'string' ? doc.sha256.trim().toLowerCase() : '';
  if (!isHexSha256(sha256)) {
    throw new Error(
      `${CHGIS_ARCHIVE_PATH} 缺少有效的 sha256：请先跑 npm run data:pin-sha -- --fresh --datasets（禁止手写 sha）`,
    );
  }
  const bytes = doc.bytes;
  if (typeof bytes !== 'number' || !Number.isInteger(bytes) || bytes <= 0) {
    throw new Error(
      `${CHGIS_ARCHIVE_PATH} 缺少有效的 bytes：请先跑 npm run data:pin-sha -- --fresh --datasets`,
    );
  }

  return {
    dataset: typeof doc.dataset === 'string' ? doc.dataset : CHGIS_DATASET,
    url: typeof doc.url === 'string' ? doc.url : CHGIS_URL,
    doi: typeof doc.doi === 'string' ? doc.doi : CHGIS_DOI,
    file: typeof doc.file === 'string' ? doc.file : CHGIS_ZIP_NAME,
    sha256,
    bytes,
    retrievedAt: typeof doc.retrievedAt === 'string' ? doc.retrievedAt : '',
    note: typeof doc.note === 'string' ? doc.note : CHGIS_NOTE,
  };
}

export function loadDatasetPin(rootDir: string = ROOT_DIR): DatasetPin {
  const archive = loadDatasetArchive(rootDir);
  return { sha256: archive.sha256, bytes: archive.bytes };
}

export interface CacheSource {
  path: string;
  sha256: string;
  bytes: number;
}

export function cacheDirCandidates(rootDir: string, options?: { cacheDirs?: string[] }): string[] {
  if (options?.cacheDirs) return options.cacheDirs;
  const env = process.env.CHGIS_V6_CACHE;
  const envDirs = env ? [env] : [];
  // 优先级：env CHGIS_V6_CACHE → 默认缓存目录 → 已抓取的 data-raw 副本。
  return [...envDirs, CHGIS_DEFAULT_CACHE_DIR, join(rootDir, CHGIS_OUT_DIR)];
}

interface CacheProbe {
  path: string;
  bytes: number;
}

function probeFileInDir(dir: string): CacheProbe | undefined {
  if (existsSync(dir) && statSync(dir).isFile()) {
    return { path: dir, bytes: statSync(dir).size };
  }
  const candidate = join(dir, CHGIS_ZIP_NAME);
  if (existsSync(candidate) && statSync(candidate).isFile()) {
    return { path: candidate, bytes: statSync(candidate).size };
  }
  return undefined;
}

/** 按 pinned sha 在候选缓存目录里找一份字节匹配的 zip；找到即返回其路径。 */
export async function resolveCacheSource(
  rootDir: string,
  pin: DatasetPin,
  options?: { cacheDirs?: string[]; log?: (message: string) => void },
): Promise<CacheSource | undefined> {
  const log = options?.log ?? ((message: string) => console.log(message));
  for (const dir of cacheDirCandidates(rootDir, options)) {
    const probe = probeFileInDir(dir);
    if (!probe) continue;
    const data = await readFile(probe.path);
    const actualSha256 = sha256Hex(data);
    if (actualSha256 === pin.sha256 && data.byteLength === pin.bytes) {
      log(`本地缓存命中：${probe.path}`);
      return { path: probe.path, sha256: actualSha256, bytes: data.byteLength };
    }
    log(`忽略缓存（sha 不符）：${probe.path}`);
  }
  return undefined;
}

export async function runUnzip(zipPath: string, unpackedDir: string): Promise<void> {
  await mkdir(unpackedDir, { recursive: true });
  await new Promise<void>((resolvePromise, reject) => {
    const child = spawn('unzip', ['-o', '-q', zipPath, '-d', unpackedDir], {
      stdio: 'ignore',
    });
    child.on('error', reject);
    child.on('exit', (code) => {
      if (code === 0) resolvePromise();
      else reject(new Error(`unzip 失败（exit ${code}）：${zipPath} -> ${unpackedDir}`));
    });
  });
  if (!existsSync(join(unpackedDir, CHGIS_ZIP_NAME.replace(/\.zip$/, '.shp')))) {
    throw new Error(`解压结果缺少 shapefile：${unpackedDir}`);
  }
}

export type ChgisFetchResult = PinnedDownloadResult & {
  source: 'cache' | 'network';
  unpacked: boolean;
};

export interface RunChgisFetchOptions extends PinnedDownloadOptions {
  /** 覆盖默认缓存查找路径（env CHGIS_V6_CACHE / 默认目录 / data-raw）。 */
  cacheDirs?: string[];
  /** 默认 true：抓取后 unzip 到 data-raw/chgis-v6/unpacked/。 */
  unzip?: boolean;
  unzipImpl?: typeof runUnzip;
}

export async function runChgisFetch(options: RunChgisFetchOptions = {}): Promise<ChgisFetchResult> {
  const rootDir = options.rootDir ?? ROOT_DIR;
  const pin = loadDatasetPin(rootDir);
  const pinned: PinnedFile[] = [
    {
      file: CHGIS_ZIP_NAME,
      url: CHGIS_URL,
      sha256: pin.sha256,
      bytes: pin.bytes,
    },
  ];

  const cache = await resolveCacheSource(rootDir, pin, {
    cacheDirs: options.cacheDirs,
    log: options.log ?? ((message: string) => console.log(message)),
  });

  let fetchImpl = options.fetchImpl;
  let source: ChgisFetchResult['source'] = 'network';
  if (cache !== undefined) {
    source = 'cache';
    fetchImpl = async (): Promise<Response> => {
      const data = await readFile(cache.path);
      return new Response(new Uint8Array(data) as unknown as BodyInit, { status: 200 });
    };
  }

  const [result] = await downloadPinned(
    pinned,
    CHGIS_OUT_DIR,
    {
      name: CHGIS_DATASET,
      version: CHGIS_PERSISTENT_ID,
      doi: CHGIS_DOI,
      persistentId: CHGIS_PERSISTENT_ID,
      citation:
        'CHGIS, Version 6. (c) Fairbank Center for Chinese Studies of Harvard University and ' +
        'the Center for Historical Geographical Studies at Fudan University, 2016.',
    },
    { ...options, fetchImpl },
  );

  let unpacked = false;
  if (options.unzip !== false) {
    const zipPath = join(rootDir, CHGIS_OUT_DIR, CHGIS_ZIP_NAME);
    const unpackImpl = options.unzipImpl ?? runUnzip;
    await unpackImpl(zipPath, join(rootDir, CHGIS_UNPACKED_DIR));
    unpacked = true;
  }

  return { ...result, source, unpacked };
}

/** 供 pin 脚本兜底使用：从官方 URL 下载 zip 到 data-raw，返回按字节计算的指纹。 */
export async function downloadDatasetZip(rootDir: string = ROOT_DIR): Promise<DatasetPin> {
  const response = await fetch(CHGIS_URL, {
    headers: { 'User-Agent': 'china-history-map/0.1 (personal local use; CHGIS V6 via Dataverse)' },
  });
  if (!response.ok) {
    throw new Error(`下载失败：${CHGIS_URL} 返回 HTTP ${response.status}`);
  }
  const targetPath = join(rootDir, CHGIS_OUT_DIR, CHGIS_ZIP_NAME);
  await mkdir(dirname(targetPath), { recursive: true });
  await writeFile(targetPath, new Uint8Array(await response.arrayBuffer()));
  return await hashDatasetZip(rootDir, targetPath);
}

/** 按字节计算 zip 指纹。 */
export async function hashDatasetZip(
  rootDir: string,
  zipPath: string,
  log?: (message: string) => void,
): Promise<DatasetPin> {
  if (log) log(`按字节计算 sha256：${zipPath}`);
  const data = await readFile(zipPath);
  return { sha256: sha256Hex(data), bytes: data.byteLength };
}

if (isMain(import.meta.url)) {
  const only = process.argv.find((arg) => arg.startsWith('--only='));
  const rootDir = resolve(ROOT_DIR);
  runChgisFetch({ rootDir })
    .then((result) => {
      console.log(
        `chgis-v6：来源=${result.source}（${result.skipped ? '已存在，跳过' : '已写入'}），` +
          `sha256=${result.sha256}，${result.unpacked ? '已解压' : '未解压'}`,
      );
      if (only) console.log(`--only=${only} 完成`);
    })
    .catch((error: unknown) => {
      console.error(error instanceof Error ? error.message : error);
      process.exitCode = 1;
    });
}
