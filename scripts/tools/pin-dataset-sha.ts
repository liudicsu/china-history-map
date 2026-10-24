/**
 * CHGIS V6 哈希锁（pin sha256+bytes）。
 *
 * 顺序寻找 v6_time_pref_pgn_utf_wgs84.zip：data-raw/ → /workspace/data-cache/ →
 * 首次下载。任何来源都必须先算出真实 sha256/bytes 才写
 * data-src/regimes/territory/upstream/chgis-v6/ARCHIVE.json；禁止手填数字。
 */

import { copyFile, mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { isMain } from '../lib/cli';
import { ROOT_DIR } from '../lib/io';
import { sha256Hex } from '../lib/pinned-download';

export const CHGIS_DATASET = 'chgis-v6';
export const CHGIS_URL = 'https://dataverse.harvard.edu/api/access/datafile/2966510';
export const CHGIS_DOI = '10.7910/DVN/I0Q7SM';
export const CHGIS_FILE = 'v6_time_pref_pgn_utf_wgs84.zip';
export const CHGIS_OUT_DIR = 'data-raw/chgis-v6';
export const CHGIS_ARCHIVE_DIR = 'data-src/regimes/territory/upstream/chgis-v6';
export const CHGIS_CACHE_DIR = '/workspace/data-cache/chgis-v6';
export const CHGIS_NOTE =
  'CHGIS V6 时序「府」级点/面（Harvard Dataverse doi:10.7910/DVN/I0Q7SM）；' +
  '仅个人本地使用（学术用途条款），几何可作北宋疆域骨架，不对外分发。';

export interface ChgisArchive {
  dataset: string;
  url: string;
  doi: string;
  file: string;
  sha256: string;
  bytes: number;
  retrievedAt: string;
  note: string;
}

interface ExistingArchive {
  sha256?: unknown;
  retrievedAt?: unknown;
}

export function chgisArchivePath(rootDir: string = ROOT_DIR): string {
  return join(rootDir, CHGIS_ARCHIVE_DIR, 'ARCHIVE.json');
}

const USER_AGENT = 'china-history-map/0.1 (https://github.com/liudicsu/china-history-map)';

async function hashFile(path: string): Promise<string | undefined> {
  try {
    await stat(path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw error;
  }
  const data = await readFile(path);
  return sha256Hex(data);
}

async function downloadZip(target: string): Promise<string> {
  console.log(`下载 ${CHGIS_URL}`);
  const response = await fetch(CHGIS_URL, { headers: { 'User-Agent': USER_AGENT } });
  if (!response.ok) {
    throw new Error(`下载失败：${CHGIS_URL} 返回 HTTP ${response.status}`);
  }
  const data = new Uint8Array(await response.arrayBuffer());
  const part = `${target}.part`;
  await mkdir(dirname(target), { recursive: true });
  await writeFile(part, data);
  const sha256 = sha256Hex(data);
  await rename(part, target);
  return sha256;
}

export async function runChgisPin(rootDir: string = ROOT_DIR): Promise<ChgisArchive> {
  const raw = resolve(rootDir, CHGIS_OUT_DIR, CHGIS_FILE);
  const cached = join(CHGIS_CACHE_DIR, CHGIS_FILE);

  let sha256 = await hashFile(raw);
  if (sha256) {
    console.log(`${CHGIS_FILE} 已在 ${CHGIS_OUT_DIR}/，直接计算哈希`);
  } else {
    sha256 = await hashFile(cached);
    if (sha256) {
      await mkdir(dirname(raw), { recursive: true });
      await copyFile(cached, raw);
      console.log(`${CHGIS_FILE} 取自 ${CHGIS_CACHE_DIR}/，计算哈希`);
    } else {
      sha256 = await downloadZip(raw);
    }
  }

  const bytes = (await stat(raw)).size;

  let retrievedAt = new Date().toISOString();
  try {
    const existing = JSON.parse(
      await readFile(chgisArchivePath(rootDir), 'utf8'),
    ) as ExistingArchive;
    if (existing.sha256 === sha256 && typeof existing.retrievedAt === 'string') {
      retrievedAt = existing.retrievedAt;
    }
  } catch {
    // 首次运行没有旧 ARCHIVE.json，retrievedAt 用当前时间。
  }

  const archive: ChgisArchive = {
    dataset: CHGIS_DATASET,
    url: CHGIS_URL,
    doi: CHGIS_DOI,
    file: CHGIS_FILE,
    sha256,
    bytes,
    retrievedAt,
    note: CHGIS_NOTE,
  };

  await mkdir(dirname(chgisArchivePath(rootDir)), { recursive: true });
  await writeFile(chgisArchivePath(rootDir), `${JSON.stringify(archive, null, 2)}\n`, 'utf8');
  console.log(`pin: ${CHGIS_ARCHIVE_DIR}/ARCHIVE.json sha256=${sha256} bytes=${bytes}`);

  return archive;
}

if (isMain(import.meta.url)) {
  runChgisPin().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
