/**
 * Byte-pinned downloads shared by the basemap fetchers.
 *
 * Every file is verified against a literal sha256 and byte length before it is
 * moved into place, and successful downloads are recorded in
 * `data-raw/MANIFEST.json` so the build can prove exactly what was fetched.
 *
 * Optional `seedDirs` are searched before HTTP: a seed file whose sha256 matches
 * the pin is copied into place with no network. A seed whose sha256 differs from
 * the pin fails loudly (no download). Missing seeds fall through to HTTP.
 */

import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { ROOT_DIR } from './io';

const USER_AGENT = 'china-history-map/0.1 (https://github.com/liudicsu/china-history-map)';

export type FetchImpl = (url: string, init?: RequestInit) => Promise<Response>;

export interface PinnedFile {
  /** file name written under outDir */ file: string;
  url: string;
  sha256: string; // lowercase hex, 64 chars
  bytes: number;
}

export interface PinnedDownloadOptions {
  rootDir?: string; // default ROOT_DIR
  fetchImpl?: FetchImpl; // default global fetch
  log?: (message: string) => void; // default console.log
  /** Directories that may contain pin.file; checked before HTTP (TR-133). */
  seedDirs?: string[];
}

export interface ManifestFields {
  name: string;
  version: string;
  [key: string]: unknown;
}

type ManifestEntry = Record<string, unknown>;

interface Manifest {
  entries: ManifestEntry[];
  [key: string]: unknown;
}

export interface PinnedDownloadResult {
  file: string;
  sha256: string;
  path: string;
  skipped: boolean;
}

export function sha256Hex(buffer: Uint8Array): string {
  return createHash('sha256').update(buffer).digest('hex');
}

async function readManifest(path: string): Promise<Manifest> {
  try {
    const parsed = JSON.parse(await readFile(path, 'utf8')) as unknown;
    if (Array.isArray(parsed)) return { entries: parsed as ManifestEntry[] };
    if (typeof parsed === 'object' && parsed !== null) {
      const record = parsed as Record<string, unknown>;
      const entries = Array.isArray(record.entries) ? (record.entries as ManifestEntry[]) : [];
      return { ...record, entries };
    }
    return { entries: [] };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { entries: [] };
    throw error;
  }
}

async function readFileIfExists(path: string): Promise<Uint8Array | undefined> {
  try {
    return await readFile(path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw error;
  }
}

export async function downloadPinned(
  files: PinnedFile[],
  outDir: string,
  manifest: ManifestFields,
  options: PinnedDownloadOptions = {},
): Promise<PinnedDownloadResult[]> {
  const rootDir = options.rootDir ?? ROOT_DIR;
  const fetchImpl = options.fetchImpl ?? (fetch as FetchImpl);
  const log = options.log ?? ((message: string) => console.log(message));
  const manifestPath = join(rootDir, 'data-raw', 'MANIFEST.json');
  const manifestData = await readManifest(manifestPath);
  const results: PinnedDownloadResult[] = [];

  for (const pin of files) {
    const target = resolve(rootDir, outDir, pin.file);
    const path = relative(dirname(manifestPath), target).split(sep).join('/');
    let skipped = false;

    const existing = await readFileIfExists(target);
    if (existing && sha256Hex(existing) === pin.sha256) {
      skipped = true;
      log(`${pin.file} 已存在且 sha256 匹配，跳过下载`);
    } else {
      let seeded = false;
      for (const seedDir of options.seedDirs ?? []) {
        const seedPath = join(seedDir, pin.file);
        const seedData = await readFileIfExists(seedPath);
        if (!seedData) continue;
        const seedSha = sha256Hex(seedData);
        if (seedSha !== pin.sha256) {
          throw new Error(
            `${pin.file} 种子 sha256 不符：期望 ${pin.sha256}，实际 ${seedSha}（${seedPath}）`,
          );
        }
        if (seedData.byteLength !== pin.bytes) {
          throw new Error(
            `${pin.file} 种子字节数不符：期望 ${pin.bytes}，实际 ${seedData.byteLength}（${seedPath}）`,
          );
        }
        await rm(target, { force: true });
        await mkdir(dirname(target), { recursive: true });
        await writeFile(target, seedData);
        skipped = true;
        seeded = true;
        log(`${pin.file} sha256 匹配，从种子拷贝 ${seedPath}`);
        break;
      }

      if (!seeded) {
        await rm(target, { force: true });
        await mkdir(dirname(target), { recursive: true });
        log(`下载 ${pin.url}`);

        const response = await fetchImpl(pin.url, {
          headers: { 'User-Agent': USER_AGENT },
        });
        if (!response.ok) {
          throw new Error(`下载失败：${pin.url} 返回 HTTP ${response.status}`);
        }

        const data = new Uint8Array(await response.arrayBuffer());
        const actualSha256 = sha256Hex(data);
        const part = `${target}.part`;
        await writeFile(part, data);

        if (data.byteLength !== pin.bytes || actualSha256 !== pin.sha256) {
          await rm(part, { force: true });
          throw new Error(
            `${pin.file} 校验失败：期望 sha256 ${pin.sha256} / ${pin.bytes} 字节，` +
              `实际 ${actualSha256} / ${data.byteLength} 字节`,
          );
        }

        await rename(part, target);
      }
    }

    const entry: ManifestEntry = {
      ...manifest,
      file: pin.file,
      url: pin.url,
      sha256: pin.sha256,
      bytes: pin.bytes,
      fetchedAt: new Date().toISOString(),
      path,
    };
    const existingIndex = manifestData.entries.findIndex(
      (candidate) => candidate.name === manifest.name && candidate.path === path,
    );
    if (existingIndex >= 0) manifestData.entries[existingIndex] = entry;
    else manifestData.entries.push(entry);

    results.push({ file: pin.file, sha256: pin.sha256, path, skipped });
  }

  await mkdir(dirname(manifestPath), { recursive: true });
  await writeFile(manifestPath, `${JSON.stringify(manifestData, null, 2)}\n`, 'utf8');

  return results;
}
