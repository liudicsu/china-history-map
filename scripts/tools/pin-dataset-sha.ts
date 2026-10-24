/**
 * 数据集 sha256 回填：按字节从本地缓存/下载源计算 sha256 与字节数，写入
 * `data-src/regimes/territory/upstream/chgis-v6/ARCHIVE.json`。
 *
 * 政策（policy-2026-10-24 §6）：绝不手写 sha256 数字——sha 只允许由本脚本
 * 读取实际字节（sha256Hex）后回填。
 *
 * 挂在 `data:pin-sha` 的 `--datasets` 分支：
 *   npm run data:pin-sha -- --datasets           # 用本地缓存或已抓取副本回填
 *   npm run data:pin-sha -- --fresh --datasets   # 同上（fresh 忽略 data-raw 旧副本）
 *   npm run data:pin-sha -- --datasets --download # 本地无缓存时从官方 URL 下载后回填
 *
 * 来源优先：env `CHGIS_V6_CACHE` → `/workspace/data-cache/chgis-v6/` →
 * `data-raw/chgis-v6/`（已抓取副本，默认允许）→ `--download`（联网）。
 */

import { existsSync, statSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { isMain } from '../lib/cli';
import { ROOT_DIR } from '../lib/io';
import {
  CHGIS_ARCHIVE_PATH,
  CHGIS_DATASET,
  CHGIS_DEFAULT_CACHE_DIR,
  CHGIS_DOI,
  CHGIS_NOTE,
  CHGIS_OUT_DIR,
  CHGIS_URL,
  CHGIS_ZIP_NAME,
  cacheDirCandidates,
  downloadDatasetZip,
  hashDatasetZip,
  isHexSha256,
  type DatasetArchive,
  type DatasetPin,
} from '../fetch/chgis-v6';

interface DatasetTarget {
  id: string;
  archivePath: string;
  defaultCacheDir: string;
}

const DATASETS: DatasetTarget[] = [
  {
    id: CHGIS_DATASET,
    archivePath: CHGIS_ARCHIVE_PATH,
    defaultCacheDir: CHGIS_DEFAULT_CACHE_DIR,
  },
];

export interface PinStats {
  changed: boolean;
  previous: DatasetArchive | undefined;
}

export interface RunDatasetPinOptions {
  rootDir?: string;
  cacheDirs?: string[];
  now?: () => Date;
  log?: (message: string) => void;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

async function readArchiveIfPresent(path: string): Promise<DatasetArchive | undefined> {
  try {
    const parsed = JSON.parse(await readFile(path, 'utf8')) as unknown;
    if (!isRecord(parsed)) return undefined;
    if (typeof parsed.sha256 !== 'string' || typeof parsed.bytes !== 'number') return undefined;
    return parsed as unknown as DatasetArchive;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    return undefined;
  }
}

function assertValidPin(pin: DatasetPin): void {
  if (!isHexSha256(pin.sha256) || !Number.isInteger(pin.bytes) || pin.bytes <= 0) {
    throw new Error(`拒绝写入无效指纹：sha256=${pin.sha256} bytes=${pin.bytes}`);
  }
}

/**
 * 把计算出的字节指纹写进 ARCHIVE.json。若 sha256/bytes 未变则保留原有
 * retrievedAt；否则记为本次 pin 的时间。绝不接受调用方传入的 sha 数字。
 */
export async function writeDatasetArchive(
  rootDir: string,
  pin: DatasetPin,
  options: { now?: () => Date } = {},
): Promise<PinStats> {
  assertValidPin(pin);
  const archivePath = join(rootDir, CHGIS_ARCHIVE_PATH);
  const previous = await readArchiveIfPresent(archivePath);
  const unchanged =
    previous !== undefined && previous.sha256 === pin.sha256 && previous.bytes === pin.bytes;
  const now = options.now ?? (() => new Date());
  const archive: DatasetArchive = {
    dataset: CHGIS_DATASET,
    url: CHGIS_URL,
    doi: CHGIS_DOI,
    file: CHGIS_ZIP_NAME,
    sha256: pin.sha256,
    bytes: pin.bytes,
    retrievedAt:
      unchanged && typeof previous.retrievedAt === 'string' && previous.retrievedAt.length > 0
        ? previous.retrievedAt
        : now().toISOString(),
    note:
      previous !== undefined && typeof previous.note === 'string' && previous.note.length > 0
        ? previous.note
        : CHGIS_NOTE,
  };

  await mkdir(dirname(archivePath), { recursive: true });
  await writeFile(archivePath, `${JSON.stringify(archive, null, 2)}\n`, 'utf8');
  return { changed: !unchanged, previous };
}

/** 直接从指定 zip 文件计算并写 ARCHIVE.json（供脚本与测试复用）。 */
export async function pinDatasetFromZip(
  rootDir: string,
  zipPath: string,
  options: { now?: () => Date; log?: (message: string) => void } = {},
): Promise<PinStats> {
  const pin = await hashDatasetZip(rootDir, zipPath, options.log);
  return writeDatasetArchive(rootDir, pin, { now: options.now });
}

function findCachedZip(rootDir: string, options: CliOptions): string | null {
  const dataRawPrefix = resolve(rootDir, CHGIS_OUT_DIR);
  // 先查本地缓存（env CHGIS_V6_CACHE / 默认缓存目录 / data-raw 已抓取副本）。
  // --fresh 默认不信任 data-raw 旧副本（可能来自过期的抓取）。
  for (const dir of cacheDirCandidates(rootDir, { cacheDirs: options.cacheDirs })) {
    const isFile = existsSync(dir) && statSync(dir).isFile();
    const candidate = isFile ? dir : join(dir, CHGIS_ZIP_NAME);
    if (!existsSync(candidate) || !statSync(candidate).isFile()) continue;
    if (options.fresh && resolve(candidate).startsWith(dataRawPrefix)) continue;
    return candidate;
  }
  return null;
}

interface CliOptions {
  fresh: boolean;
  download: boolean;
  cacheDirs?: string[];
}

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    fresh: false,
    download: false,
  };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--fresh') options.fresh = true;
    else if (arg === '--download') options.download = true;
    else if (arg === '--datasets')
      continue; // 路由标志，由 pin-sha.ts 剥离后传入亦可
    else throw new Error(`未知参数：${arg}（可用：--fresh、--download、--datasets）`);
  }
  return options;
}

export async function runDatasetPinSha(
  argv: string[] = [],
  runOptions: RunDatasetPinOptions = {},
): Promise<void> {
  const options = parseArgs(argv);
  if (runOptions.cacheDirs !== undefined) options.cacheDirs = runOptions.cacheDirs;
  const rootDir = resolve(runOptions.rootDir ?? ROOT_DIR);
  const log = runOptions.log ?? ((message: string) => console.log(message));

  for (const target of DATASETS) {
    const cached = findCachedZip(rootDir, options);
    let pin: DatasetPin;
    let sourceLabel: string;
    if (cached) {
      pin = await hashDatasetZip(rootDir, cached, log);
      sourceLabel = cached;
    } else if (options.download) {
      log(`本地无缓存，从官方 URL 下载：${CHGIS_URL}`);
      pin = await downloadDatasetZip(rootDir);
      sourceLabel = join(CHGIS_OUT_DIR, CHGIS_ZIP_NAME);
    } else {
      throw new Error(
        `未找到 ${CHGIS_ZIP_NAME} 本地副本（env CHGIS_V6_CACHE / ${target.defaultCacheDir} / ` +
          `${join(rootDir, CHGIS_OUT_DIR)}）。可加 --download 从官方 URL 下载后回填，` +
          '绝不手写 sha。',
      );
    }

    assertValidPin(pin);
    const { changed, previous } = await writeDatasetArchive(rootDir, pin, { now: runOptions.now });
    log(
      `${target.id}：sha256=${pin.sha256} bytes=${pin.bytes} · 来源=${sourceLabel} · ` +
        `${changed ? '已更新' : '未变化'}` +
        (previous === undefined ? '（新建 ARCHIVE.json）' : ''),
    );
  }
}

if (isMain(import.meta.url)) {
  runDatasetPinSha(process.argv.slice(2))
    .then(() => {})
    .catch((error: unknown) => {
      console.error(error instanceof Error ? error.message : error);
      process.exitCode = 1;
    });
}
