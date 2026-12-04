/**
 * CHGIS V6 时序「府」级面 fetcher（个人本地）。
 *
 * sha256/bytes 只从 data-src/regimes/territory/upstream/chgis-v6/ARCHIVE.json
 * 读取（由 data:pin-sha -- --fresh 生成）；缺文件就报错并提示先跑 pin。
 * /workspace/data-cache/chgis-v6/ 下已有匹配哈希的 zip 时优先就近拷贝；
 * 否则再查可选私有种子 data-src/fetch-frozen/chgis-v6/（EULA 不对外分发，已 gitignore），
 * 最后才 HTTP（Dataverse）。workspace 缓存的特殊拷贝与 seedDirs 分开，避免缓存 zip
 * 哈希不符时挡住私有种子。
 */

import { spawnSync } from 'node:child_process';
import { copyFile, mkdir, readFile, rm, stat } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { isMain } from '../lib/cli';
import { ROOT_DIR } from '../lib/io';
import {
  downloadPinned,
  sha256Hex,
  type PinnedDownloadOptions,
  type PinnedFile,
} from '../lib/pinned-download';
import {
  CHGIS_ARCHIVE_DIR,
  CHGIS_CACHE_DIR,
  CHGIS_DATASET,
  CHGIS_DOI,
  CHGIS_FILE,
  CHGIS_OUT_DIR,
  CHGIS_URL,
} from '../tools/pin-dataset-sha';

const UNPACKED_DIR = 'unpacked';
const SHP_NAME = 'v6_time_pref_pgn_utf_wgs84.shp';
/** Optional private seed (not committed: CHGIS EULA 不对外分发). */
export const CHGIS_FROZEN_DIR = 'data-src/fetch-frozen/chgis-v6';

export async function readChgisPin(rootDir: string = ROOT_DIR): Promise<PinnedFile> {
  const archivePath = join(rootDir, CHGIS_ARCHIVE_DIR, 'ARCHIVE.json');
  let raw: string;
  try {
    raw = await readFile(archivePath, 'utf8');
  } catch {
    throw new Error(
      `缺少 ${CHGIS_ARCHIVE_DIR}/ARCHIVE.json —— 请先运行 npm run data:pin-sha -- --fresh 生成 sha256/bytes 锁（禁止手填哈希）。`,
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw) as unknown;
  } catch (error) {
    throw new Error(
      `${CHGIS_ARCHIVE_DIR}/ARCHIVE.json 不是合法 JSON：${error instanceof Error ? error.message : String(error)}`,
      { cause: error },
    );
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error(`${CHGIS_ARCHIVE_DIR}/ARCHIVE.json 不是 JSON 对象`);
  }
  const archive = parsed as Record<string, unknown>;

  if (archive.dataset !== CHGIS_DATASET) {
    throw new Error(`ARCHIVE.json dataset 为 ${String(archive.dataset)}，期望 ${CHGIS_DATASET}`);
  }
  if (archive.file !== CHGIS_FILE) {
    throw new Error(`ARCHIVE.json file 为 ${String(archive.file)}，期望 ${CHGIS_FILE}`);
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
    file: CHGIS_FILE,
    url: archive.url,
    sha256: archive.sha256,
    bytes: archive.bytes,
  };
}

export async function unpackShapefile(zipPath: string, unpackDir: string): Promise<void> {
  const shpPath = join(unpackDir, SHP_NAME);
  try {
    await stat(shpPath);
    console.log(`unpacked/ 已有 ${SHP_NAME}，跳过解压`);
    return;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }

  await mkdir(unpackDir, { recursive: true });
  console.log(`解压 ${basename(zipPath)} → unpacked/`);
  const result = spawnSync('unzip', ['-o', '-q', zipPath, '-d', unpackDir], {
    stdio: 'inherit',
    encoding: 'utf8',
  });
  if (result.error) {
    await rm(unpackDir, { recursive: true, force: true });
    throw new Error('解压需要 unzip 命令（未找到或执行失败），请安装 unzip 后重试');
  }
  if (result.status !== 0) {
    await rm(unpackDir, { recursive: true, force: true });
    throw new Error(`unzip 退出码 ${String(result.status)}，解压失败`);
  }
}

export async function runChgisFetch(options?: PinnedDownloadOptions): Promise<void> {
  const rootDir = options?.rootDir ?? ROOT_DIR;
  const pin = await readChgisPin(rootDir);
  const target = join(rootDir, CHGIS_OUT_DIR, pin.file);

  const existingOk = await (async (): Promise<boolean> => {
    try {
      return sha256Hex(await readFile(target)) === pin.sha256;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false;
      throw error;
    }
  })();

  if (!existingOk) {
    const cachePath = join(CHGIS_CACHE_DIR, pin.file);
    try {
      if (sha256Hex(await readFile(cachePath)) === pin.sha256) {
        await mkdir(join(rootDir, CHGIS_OUT_DIR), { recursive: true });
        await rm(target, { force: true });
        await copyFile(cachePath, target);
        console.log(`sha256 匹配，从本地缓存拷贝 ${cachePath}`);
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
  }

  // Workspace cache is handled above (match-only copy). Do not put CHGIS_CACHE_DIR
  // in seedDirs: pinned-download throws on sha mismatch and would block the private
  // fetch-frozen seed / HTTP. Order here: private seed, then any test/extra seeds, then HTTP.
  const seedDirs = [join(rootDir, CHGIS_FROZEN_DIR), ...(options?.seedDirs ?? [])];
  await downloadPinned(
    [pin],
    CHGIS_OUT_DIR,
    {
      name: CHGIS_DATASET,
      version: 'v6',
      doi: CHGIS_DOI,
      url: CHGIS_URL,
      license: 'LicenseRef-CHGIS-EULA',
      note: '个人本地使用；学术用途条款；不对外分发',
    },
    { ...options, rootDir, seedDirs },
  );

  await unpackShapefile(target, join(rootDir, CHGIS_OUT_DIR, UNPACKED_DIR));
}

if (isMain(import.meta.url)) {
  runChgisFetch().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
