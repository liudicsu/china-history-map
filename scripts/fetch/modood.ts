/**
 * modood 区划代码 fetcher + 民政部 2024 名称（O4）。
 *
 * 代码：modood/Administrative-divisions-of-China@2.7.0（WTFPL，统计用区划 2023-06-30）。
 * 名称：yescallop/areacodes data/2024.txt（CC0，整理自民政部 2024 年底县级以上代码）。
 * 二者年份不一致处记入 place-crosswalk.csv。不能宣称上游许可或授权已清。
 *
 * 只走 --only=modood，不进默认 data:fetch。
 * /workspace/data-cache/{modood,mca-names}/ 为 match-only，不进 seedDirs。
 */

import { copyFile, mkdir, readFile, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { isMain } from '../lib/cli';
import { ROOT_DIR } from '../lib/io';
import {
  downloadPinned,
  sha256Hex,
  type PinnedDownloadOptions,
  type PinnedFile,
} from '../lib/pinned-download';

export const MODOOD_DATASET = 'modood';
export const MODOOD_TAG = '2.7.0';
export const MODOOD_ARCHIVE_DIR = 'data-src/admin/modood';
export const MODOOD_OUT_DIR = 'data-raw/modood';
export const MODOOD_FROZEN_DIR = 'data-src/fetch-frozen/modood';
export const MODOOD_CACHE_DIR = '/workspace/data-cache/modood';

export const MCA_NAMES_DATASET = 'mca-names-2024';
export const MCA_NAMES_ARCHIVE_DIR = 'data-src/admin/mca-names';
export const MCA_NAMES_OUT_DIR = 'data-raw/mca-names';
export const MCA_NAMES_FROZEN_DIR = 'data-src/fetch-frozen/mca-names';
export const MCA_NAMES_CACHE_DIR = '/workspace/data-cache/mca-names';
export const MCA_NAMES_FILE = '2024.txt';
export const MCA_NAMES_COUNTY_COUNT = 2846;

export type ModoodArchiveFile = PinnedFile;

export interface ModoodArchive {
  dataset: string;
  tag: string;
  commit: string;
  license: string;
  files: ModoodArchiveFile[];
}

export interface McaNamesArchive extends PinnedFile {
  dataset: string;
  commit: string;
  license: string;
  asOf: string;
  countyCount: number;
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export async function readModoodPin(rootDir: string = ROOT_DIR): Promise<ModoodArchive> {
  const archivePath = join(rootDir, MODOOD_ARCHIVE_DIR, 'ARCHIVE.json');
  let raw: string;
  try {
    raw = await readFile(archivePath, 'utf8');
  } catch {
    throw new Error(`缺少 ${MODOOD_ARCHIVE_DIR}/ARCHIVE.json —— 请先锁定 modood 的 sha256/bytes。`);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw) as unknown;
  } catch (error) {
    throw new Error(
      `${MODOOD_ARCHIVE_DIR}/ARCHIVE.json 不是合法 JSON：${error instanceof Error ? error.message : String(error)}`,
      { cause: error },
    );
  }
  if (!isRecord(parsed)) throw new Error(`${MODOOD_ARCHIVE_DIR}/ARCHIVE.json 不是 JSON 对象`);
  if (parsed.dataset !== MODOOD_DATASET) {
    throw new Error(`ARCHIVE.json dataset 为 ${String(parsed.dataset)}，期望 ${MODOOD_DATASET}`);
  }
  if (parsed.tag !== MODOOD_TAG) {
    throw new Error(`ARCHIVE.json tag 为 ${String(parsed.tag)}，期望 ${MODOOD_TAG}`);
  }
  if (parsed.license !== 'WTFPL') {
    throw new Error(`ARCHIVE.json license 为 ${String(parsed.license)}，期望 WTFPL`);
  }
  if (!Array.isArray(parsed.files) || parsed.files.length === 0) {
    throw new Error('ARCHIVE.json files 必须为非空数组');
  }
  const files: ModoodArchiveFile[] = [];
  for (const item of parsed.files) {
    if (!isRecord(item)) throw new Error('ARCHIVE.json files 中存在非对象条目');
    if (typeof item.file !== 'string' || typeof item.url !== 'string') {
      throw new Error('ARCHIVE.json file 条目缺少 file/url');
    }
    if (typeof item.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(item.sha256)) {
      throw new Error(`ARCHIVE.json ${item.file} sha256 非法`);
    }
    if (typeof item.bytes !== 'number' || !Number.isFinite(item.bytes)) {
      throw new Error(`ARCHIVE.json ${item.file} bytes 非法`);
    }
    files.push({
      file: item.file,
      url: item.url,
      sha256: item.sha256,
      bytes: item.bytes,
    });
  }
  return {
    dataset: MODOOD_DATASET,
    tag: MODOOD_TAG,
    commit: String(parsed.commit),
    license: 'WTFPL',
    files,
  };
}

export async function readMcaNamesPin(rootDir: string = ROOT_DIR): Promise<McaNamesArchive> {
  const archivePath = join(rootDir, MCA_NAMES_ARCHIVE_DIR, 'ARCHIVE.json');
  let raw: string;
  try {
    raw = await readFile(archivePath, 'utf8');
  } catch {
    throw new Error(
      `缺少 ${MCA_NAMES_ARCHIVE_DIR}/ARCHIVE.json —— 请先锁定 2024 民政部名称的 sha256/bytes。`,
    );
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw) as unknown;
  } catch (error) {
    throw new Error(
      `${MCA_NAMES_ARCHIVE_DIR}/ARCHIVE.json 不是合法 JSON：${error instanceof Error ? error.message : String(error)}`,
      { cause: error },
    );
  }
  if (!isRecord(parsed)) throw new Error(`${MCA_NAMES_ARCHIVE_DIR}/ARCHIVE.json 不是 JSON 对象`);
  if (parsed.dataset !== MCA_NAMES_DATASET) {
    throw new Error(`ARCHIVE.json dataset 为 ${String(parsed.dataset)}，期望 ${MCA_NAMES_DATASET}`);
  }
  if (parsed.file !== MCA_NAMES_FILE) {
    throw new Error(`ARCHIVE.json file 为 ${String(parsed.file)}，期望 ${MCA_NAMES_FILE}`);
  }
  if (typeof parsed.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(parsed.sha256)) {
    throw new Error('ARCHIVE.json sha256 非法');
  }
  if (typeof parsed.bytes !== 'number') throw new Error('ARCHIVE.json bytes 非法');
  if (typeof parsed.url !== 'string') throw new Error('ARCHIVE.json url 非法');
  if (parsed.countyCount !== MCA_NAMES_COUNTY_COUNT) {
    throw new Error(
      `ARCHIVE.json countyCount 为 ${String(parsed.countyCount)}，期望 ${MCA_NAMES_COUNTY_COUNT}`,
    );
  }
  if (parsed.license !== 'CC0-1.0') {
    throw new Error(`ARCHIVE.json license 为 ${String(parsed.license)}，期望 CC0-1.0`);
  }
  return {
    dataset: MCA_NAMES_DATASET,
    file: MCA_NAMES_FILE,
    url: parsed.url,
    sha256: parsed.sha256,
    bytes: parsed.bytes,
    commit: String(parsed.commit),
    license: 'CC0-1.0',
    asOf: String(parsed.asOf),
    countyCount: MCA_NAMES_COUNTY_COUNT,
  };
}

async function copyCacheIfMatch(
  cacheDir: string,
  pin: PinnedFile,
  target: string,
  log: (m: string) => void,
): Promise<boolean> {
  const cachePath = join(cacheDir, pin.file);
  if (!(await exists(cachePath))) return false;
  const bytes = await readFile(cachePath);
  if (bytes.byteLength !== pin.bytes) {
    throw new Error(
      `缓存 ${cachePath} 字节 ${bytes.byteLength} ≠ pin ${pin.bytes}（拒绝回落 HTTP）`,
    );
  }
  const digest = sha256Hex(bytes);
  if (digest !== pin.sha256) {
    throw new Error(`缓存 ${cachePath} sha256 ${digest} ≠ pin ${pin.sha256}（拒绝回落 HTTP）`);
  }
  await mkdir(dirname(target), { recursive: true });
  await copyFile(cachePath, target);
  log(`cache-hit ${pin.file} ← ${cacheDir}`);
  return true;
}

export async function runModoodFetch(
  options: PinnedDownloadOptions & { force?: boolean } = {},
): Promise<void> {
  const rootDir = options.rootDir ?? ROOT_DIR;
  const log = options.log ?? ((m: string) => console.log(m));
  const modoodPin = await readModoodPin(rootDir);
  const mcaPin = await readMcaNamesPin(rootDir);

  await mkdir(join(rootDir, MODOOD_OUT_DIR), { recursive: true });
  await mkdir(join(rootDir, MCA_NAMES_OUT_DIR), { recursive: true });

  const modoodRemaining: PinnedFile[] = [];
  for (const file of modoodPin.files) {
    const target = join(rootDir, MODOOD_OUT_DIR, file.file);
    if (!options.force && (await exists(target))) {
      const bytes = await readFile(target);
      if (bytes.byteLength === file.bytes && sha256Hex(bytes) === file.sha256) {
        log(`skip ${file.file}（已在 ${MODOOD_OUT_DIR}）`);
        continue;
      }
    }
    const hit = await copyCacheIfMatch(MODOOD_CACHE_DIR, file, target, log);
    if (!hit) modoodRemaining.push(file);
  }

  if (modoodRemaining.length > 0) {
    const seedDirs = [join(rootDir, MODOOD_FROZEN_DIR), ...(options.seedDirs ?? [])];
    await downloadPinned(
      modoodRemaining,
      MODOOD_OUT_DIR,
      {
        name: 'modood',
        version: MODOOD_TAG,
        license: 'WTFPL',
        note: 'codes only; names from mca-names-2024',
      },
      { ...options, rootDir, seedDirs, log },
    );
  }

  const mcaTarget = join(rootDir, MCA_NAMES_OUT_DIR, mcaPin.file);
  let needMcaHttp = true;
  if (!options.force && (await exists(mcaTarget))) {
    const bytes = await readFile(mcaTarget);
    if (bytes.byteLength === mcaPin.bytes && sha256Hex(bytes) === mcaPin.sha256) {
      log(`skip ${mcaPin.file}（已在 ${MCA_NAMES_OUT_DIR}）`);
      needMcaHttp = false;
    }
  }
  if (needMcaHttp) {
    const hit = await copyCacheIfMatch(MCA_NAMES_CACHE_DIR, mcaPin, mcaTarget, log);
    if (!hit) {
      const seedDirs = [join(rootDir, MCA_NAMES_FROZEN_DIR), ...(options.seedDirs ?? [])];
      await downloadPinned(
        [mcaPin],
        MCA_NAMES_OUT_DIR,
        {
          name: 'mca-names-2024',
          version: mcaPin.asOf,
          license: 'CC0-1.0',
          ultimateSource: 'MCA 2024 county-and-above codes',
        },
        { ...options, rootDir, seedDirs, log },
      );
    }
  }

  log(
    `modood: 完成 ${MODOOD_OUT_DIR}/ + ${MCA_NAMES_OUT_DIR}/${MCA_NAMES_FILE}（代码 WTFPL / 名称 CC0←民政部 2024；许可未清）`,
  );
}

export async function main(): Promise<void> {
  await runModoodFetch();
}

if (isMain(import.meta.url)) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
