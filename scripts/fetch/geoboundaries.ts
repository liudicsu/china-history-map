/**
 * geoBoundaries gbOpen CHN ADM2 fetcher.
 *
 * The release files are Git LFS objects, so they must be fetched from
 * media.githubusercontent.com. The archive under data-src holds the committed
 * upstream evidence (metadata, citation and API snapshot); it is verified
 * before any download so a changed or incomplete archive fails loudly.
 */

import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { isMain } from '../lib/cli';
import { ROOT_DIR } from '../lib/io';
import {
  downloadPinned,
  sha256Hex,
  type PinnedDownloadOptions,
  type PinnedFile,
} from '../lib/pinned-download';

export const GB_COMMIT = '9469f09592ced973a3448cf66b6100b741b64c0d';
export const GB_REPO = 'wmgeolab/geoBoundaries';
export const GB_RELEASE_PATH = 'releaseData/gbOpen/CHN/ADM2';
export const GB_BOUNDARY_ID = 'CHN-ADM2-17275852';
export const GB_OUT_DIR = 'data-raw/geoboundaries/CHN-ADM2';
export const GB_ARCHIVE_DIR = 'data-src/basemap/upstream/geoboundaries-chn-adm2';
/** Geometry (and optional copies) for CI when Actions cache misses (TR-133). */
export const GB_FROZEN_DIR = 'data-src/fetch-frozen/geoboundaries/CHN-ADM2';

export function geoBoundariesUrl(file: string): string {
  return `https://media.githubusercontent.com/media/${GB_REPO}/${GB_COMMIT}/${GB_RELEASE_PATH}/${file}`;
}

export const GB_FILES: (PinnedFile & { role: 'geometry' | 'metadata' | 'citation' })[] = [
  {
    file: 'geoBoundaries-CHN-ADM2.geojson',
    role: 'geometry',
    url: geoBoundariesUrl('geoBoundaries-CHN-ADM2.geojson'),
    sha256: '2b68d8a808742fc6d7acd769584db960d8fc2c25b9f1d20e3e98c72e9f1c4d34',
    bytes: 7618692,
  },
  {
    file: 'geoBoundaries-CHN-ADM2_simplified.geojson',
    role: 'geometry',
    url: geoBoundariesUrl('geoBoundaries-CHN-ADM2_simplified.geojson'),
    sha256: '8c7dfa8e40842f9162453d9b0b614276a48bf635559ba371c7982cb288e7b303',
    bytes: 7018287,
  },
  {
    file: 'geoBoundaries-CHN-ADM2-metaData.json',
    role: 'metadata',
    url: geoBoundariesUrl('geoBoundaries-CHN-ADM2-metaData.json'),
    sha256: '7f609da61c856d022a9bf83b35fb271d78ebb5855ad2c1cdff337e51acdec58a',
    bytes: 1101,
  },
  {
    file: 'geoBoundaries-CHN-ADM2-metaData.txt',
    role: 'metadata',
    url: geoBoundariesUrl('geoBoundaries-CHN-ADM2-metaData.txt'),
    sha256: '993958d6d7bb2f1c57a0a156d295c5f4363cf9f374383626102812fedee4f29f',
    bytes: 1267,
  },
  {
    file: 'CITATION-AND-USE-geoBoundaries.txt',
    role: 'citation',
    url: geoBoundariesUrl('CITATION-AND-USE-geoBoundaries.txt'),
    sha256: 'f6ea7572bea6036c4cdcacf8c0ca7bf09098d4e600d19546d7432533e9a290d5',
    bytes: 4316,
  },
];

interface ArchiveEntry {
  file?: unknown;
  kind?: unknown;
  sha256?: unknown;
  bytes?: unknown;
  [key: string]: unknown;
}

interface Archive {
  commit?: unknown;
  files?: unknown;
  [key: string]: unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export async function verifyGeoBoundariesArchive(rootDir = ROOT_DIR): Promise<string[]> {
  const problems: string[] = [];
  const archiveDir = join(rootDir, GB_ARCHIVE_DIR);
  const archivePath = join(archiveDir, 'ARCHIVE.json');

  let parsed: unknown;
  try {
    parsed = JSON.parse(await readFile(archivePath, 'utf8')) as unknown;
  } catch (error) {
    return [`无法读取 ${GB_ARCHIVE_DIR}/ARCHIVE.json：${errorMessage(error)}`];
  }

  if (!isRecord(parsed)) {
    return [`${GB_ARCHIVE_DIR}/ARCHIVE.json 不是 JSON 对象`];
  }
  const archive = parsed as Archive;

  if (archive.commit !== GB_COMMIT) {
    problems.push(`ARCHIVE.json commit 为 ${String(archive.commit)}，期望 ${GB_COMMIT}`);
  }

  const files: ArchiveEntry[] = [];
  if (Array.isArray(archive.files)) {
    for (const item of archive.files) {
      if (isRecord(item)) files.push(item as ArchiveEntry);
      else problems.push('ARCHIVE.json files 中存在非对象条目');
    }
  } else {
    problems.push('ARCHIVE.json 缺少 files 数组');
  }

  const listed = new Map<string, ArchiveEntry>();

  for (const entry of files) {
    if (typeof entry.file !== 'string') {
      problems.push('ARCHIVE.json files 中存在缺少 file 名称的条目');
      continue;
    }
    listed.set(entry.file, entry);

    let data: Uint8Array;
    try {
      data = await readFile(join(archiveDir, entry.file));
    } catch {
      problems.push(`存档缺少文件：${entry.file}`);
      continue;
    }

    const actualSha256 = sha256Hex(data);
    if (typeof entry.sha256 !== 'string' || actualSha256 !== entry.sha256) {
      problems.push(
        `${entry.file} sha256 不符：记录 ${String(entry.sha256)}，实际 ${actualSha256}`,
      );
    }
    if (typeof entry.bytes !== 'number' || data.byteLength !== entry.bytes) {
      problems.push(
        `${entry.file} 字节数不符：记录 ${String(entry.bytes)}，实际 ${data.byteLength}`,
      );
    }
  }

  let dirEntries: string[];
  try {
    dirEntries = await readdir(archiveDir);
  } catch (error) {
    problems.push(`无法读取存档目录 ${GB_ARCHIVE_DIR}：${errorMessage(error)}`);
    dirEntries = [];
  }
  for (const name of dirEntries) {
    if (name === 'ARCHIVE.json') continue;
    if (!listed.has(name)) problems.push(`存档目录存在未登记文件：${name}`);
  }

  for (const pin of GB_FILES) {
    if (pin.role !== 'metadata' && pin.role !== 'citation') continue;
    const entry = listed.get(pin.file);
    if (!entry) {
      problems.push(`ARCHIVE.json 未登记 ${pin.file}`);
    } else if (entry.sha256 !== pin.sha256) {
      problems.push(`ARCHIVE.json 中 ${pin.file} 的 sha256 与固定版本不一致`);
    }
  }

  const snapshot = files.find((entry) => entry.kind === 'api-snapshot');
  if (!snapshot || snapshot.file !== 'api-gbOpen-CHN-ADM2.json') {
    problems.push('未找到 API 快照 api-gbOpen-CHN-ADM2.json');
  } else {
    let api: unknown;
    try {
      api = JSON.parse(await readFile(join(archiveDir, 'api-gbOpen-CHN-ADM2.json'), 'utf8'));
    } catch (error) {
      problems.push(`API 快照无法解析为 JSON：${errorMessage(error)}`);
    }

    if (api !== undefined) {
      if (!isRecord(api)) {
        problems.push('API 快照不是 JSON 对象');
      } else {
        if (api.boundaryID !== GB_BOUNDARY_ID) {
          problems.push(`API 快照 boundaryID 为 ${String(api.boundaryID)}，期望 ${GB_BOUNDARY_ID}`);
        }
        if (typeof api.boundaryLicense !== 'string' || !api.boundaryLicense.includes('PDDL')) {
          problems.push('API 快照 boundaryLicense 不包含 PDDL');
        }
        if (
          typeof api.gjDownloadURL !== 'string' ||
          !api.gjDownloadURL.includes(GB_COMMIT.slice(0, 7))
        ) {
          problems.push(`API 快照 gjDownloadURL 未包含提交 ${GB_COMMIT.slice(0, 7)}`);
        }
      }
    }
  }

  return problems;
}

export async function runGeoBoundariesFetch(options?: PinnedDownloadOptions): Promise<void> {
  const rootDir = options?.rootDir ?? ROOT_DIR;
  const problems = await verifyGeoBoundariesArchive(rootDir);
  if (problems.length > 0) {
    throw new Error(
      `geoBoundaries 存档校验失败：\n${problems.map((problem) => `- ${problem}`).join('\n')}`,
    );
  }

  // Metadata/citation already live under GB_ARCHIVE_DIR; geometry is in GB_FROZEN_DIR.
  const seedDirs = [
    join(rootDir, GB_FROZEN_DIR),
    join(rootDir, GB_ARCHIVE_DIR),
    ...(options?.seedDirs ?? []),
  ];
  await downloadPinned(
    GB_FILES,
    GB_OUT_DIR,
    {
      name: 'geoboundaries-chn-adm2',
      version: GB_COMMIT,
      commit: GB_COMMIT,
      boundaryId: GB_BOUNDARY_ID,
      license: 'PDDL-1.0',
    },
    { ...options, rootDir, seedDirs },
  );
}

if (isMain(import.meta.url)) {
  runGeoBoundariesFetch().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
