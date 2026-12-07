/**
 * TGAZ 规范记录 API fetcher（六城关键记录，增量缓存）。
 *
 * 对 API_SEED.json 里每个 sys_id 抓 https://chgis.hudci.org/tgaz/placename/json/<sys_id>，
 * 响应体在 JSON.parse 前先剥掉 C0 控制字符（保留 \n \r \t），节流 ≤ 2 req/s
 * （createThrottle(500, …)）。403/429 直接带状态码抛错停止（不换 UA、不绕过）。
 * 结果缓存到 data-raw/tgaz/api/<sys_id>.json：缓存文件存在且解析为对象且 sys_id
 * 相符就跳过 HTTP（force 可强制重抓）。
 */

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { isMain } from '../lib/cli';
import { ROOT_DIR } from '../lib/io';
import { createThrottle, USER_AGENT, type FetchImpl } from './http-retry';

export const TGAZ_API_BASE = 'https://chgis.hudci.org/tgaz/placename/json';
export const TGAZ_API_SEED_PATH = 'data-src/admin/tgaz/API_SEED.json';
export const TGAZ_API_CACHE_DIR = 'data-raw/tgaz/api';
export const TGAZ_API_MIN_GAP_MS = 500;

/** Strip C0 ASCII control chars (plus DEL) but keep \n \r \t. */
export function stripControlChars(text: string): string {
  let out = '';
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    const c0 = code <= 0x08 || code === 0x0b || code === 0x0c || (code >= 0x0e && code <= 0x1f);
    if (c0 || code === 0x7f) continue;
    out += text[i];
  }
  return out;
}

export interface TgazApiCity {
  ids: string[];
  note: string;
}

export interface TgazApiSeed {
  source: string;
  cities: Record<string, TgazApiCity>;
}

export function tgazApiSeedPath(rootDir: string = ROOT_DIR): string {
  return join(rootDir, TGAZ_API_SEED_PATH);
}

export async function readTgazApiSeed(rootDir: string = ROOT_DIR): Promise<TgazApiSeed> {
  const seedPath = tgazApiSeedPath(rootDir);
  let raw: string;
  try {
    raw = await readFile(seedPath, 'utf8');
  } catch {
    throw new Error(
      `缺少 ${TGAZ_API_SEED_PATH} —— 请先按 docs/research/A_admin_placenames_eras.md §1.1.3 生成种子。`,
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw) as unknown;
  } catch (error) {
    throw new Error(
      `${TGAZ_API_SEED_PATH} 不是合法 JSON：${error instanceof Error ? error.message : String(error)}`,
      { cause: error },
    );
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error(`${TGAZ_API_SEED_PATH} 不是 JSON 对象`);
  }
  const seed = parsed as Record<string, unknown>;
  if (typeof seed.source !== 'string' || typeof seed.cities !== 'object' || seed.cities === null) {
    throw new Error(`${TGAZ_API_SEED_PATH} 缺少 source 字符串或 cities 对象`);
  }
  for (const [city, value] of Object.entries(seed.cities as Record<string, unknown>)) {
    const entry = value as { ids?: unknown };
    if (!Array.isArray(entry?.ids) || entry.ids.some((id) => typeof id !== 'string')) {
      throw new Error(`${TGAZ_API_SEED_PATH} cities.${city}.ids 必须是字符串数组`);
    }
  }
  return seed as unknown as TgazApiSeed;
}

/** Unique seed ids in stable city order. */
export async function tgazApiSeedIds(rootDir: string = ROOT_DIR): Promise<string[]> {
  const seed = await readTgazApiSeed(rootDir);
  const ids = new Set<string>();
  for (const city of Object.values(seed.cities)) {
    for (const id of city.ids) ids.add(id);
  }
  return [...ids];
}

export interface TgazApiFetchOptions {
  rootDir?: string;
  fetchImpl?: FetchImpl;
  /** Re-fetch even when a matching cache file exists. */
  force?: boolean;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  log?: (message: string) => void;
}

export interface TgazApiFetchResult {
  fetched: string[];
  skipped: string[];
}

async function readCachedSysId(path: string): Promise<Record<string, unknown> | null> {
  let raw: string;
  try {
    raw = await readFile(path, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return null;
  } catch {
    return null;
  }
}

export async function runTgazApiFetch(
  options: TgazApiFetchOptions = {},
): Promise<TgazApiFetchResult> {
  const rootDir = options.rootDir ?? ROOT_DIR;
  const fetchImpl = options.fetchImpl ?? (fetch as FetchImpl);
  const log = options.log ?? ((message: string) => console.log(message));
  const now = options.now ?? Date.now;
  const sleep =
    options.sleep ?? ((ms: number) => new Promise((resolve) => setTimeout(resolve, ms)));
  const throttle = createThrottle(TGAZ_API_MIN_GAP_MS, now, sleep);
  const cacheDir = join(rootDir, TGAZ_API_CACHE_DIR);
  const ids = await tgazApiSeedIds(rootDir);

  const result: TgazApiFetchResult = { fetched: [], skipped: [] };

  for (const id of ids) {
    const cachePath = join(cacheDir, `${id}.json`);

    if (!options.force) {
      const cached = await readCachedSysId(cachePath);
      if (cached !== null && cached.sys_id === id) {
        result.skipped.push(id);
        continue;
      }
    }

    await throttle.wait();
    const url = `${TGAZ_API_BASE}/${id}`;
    const response = await fetchImpl(url, {
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'application/json',
      },
    });
    if (response.status === 403 || response.status === 429) {
      throw new Error(`TGAZ API ${url} 返回 HTTP ${response.status}，停止抓取（不换 UA 重试）`);
    }
    if (!response.ok) {
      throw new Error(`TGAZ API ${url} 返回 HTTP ${response.status}`);
    }

    const text = stripControlChars(await response.text());
    let parsed: unknown;
    try {
      parsed = JSON.parse(text) as unknown;
    } catch (error) {
      throw new Error(
        `TGAZ API ${id} 响应不是合法 JSON：${error instanceof Error ? error.message : String(error)}`,
        { cause: error },
      );
    }
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      throw new Error(`TGAZ API ${id} 响应不是 JSON 对象`);
    }
    const record = parsed as Record<string, unknown>;
    if (record.sys_id !== id) {
      throw new Error(`TGAZ API ${id} 响应 sys_id 为 ${String(record.sys_id)}`);
    }

    await mkdir(dirname(cachePath), { recursive: true });
    await writeFile(cachePath, `${JSON.stringify(record, null, 2)}\n`, 'utf8');
    result.fetched.push(id);
    log(`tgaz-api: ${id} → ${TGAZ_API_CACHE_DIR}/${id}.json`);
  }

  log(`tgaz-api: 完成 fetched=${result.fetched.length} skipped=${result.skipped.length}`);
  return result;
}

if (isMain(import.meta.url)) {
  runTgazApiFetch().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
