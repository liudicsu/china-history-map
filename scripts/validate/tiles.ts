/**
 * TASKS M2 2.5 — units.pmtiles size gates + territory-units.pmtiles verify.
 * File ≤ 60 MB; each tile ≤ 500 KB. Existing territory-units.pmtiles must pass
 * `pmtiles verify` (refuse SQLite mbtiles residuals).
 */
import { execFileSync } from 'node:child_process';
import { existsSync, openSync, readSync, closeSync, statSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { isMain } from '../lib/cli';
import { ROOT_DIR } from '../lib/io';
import {
  TILE_MAX_BYTES,
  TERRITORY_UNITS_PMTILES,
  UNITS_MAX_BYTES,
  UNITS_PMTILES,
} from '../build/blocks';

const require = createRequire(import.meta.url);

export interface TileSizeIssue {
  level: 'error' | 'warning';
  path: string;
  message: string;
}

function findPmtilesCli(): string {
  const candidates = ['/home/box/.local/bin/pmtiles', '/usr/local/bin/pmtiles', '/usr/bin/pmtiles'];
  for (const c of candidates) {
    if (existsSync(c)) return c;
  }
  try {
    return execFileSync('which', ['pmtiles'], { encoding: 'utf8' }).trim();
  } catch {
    throw new Error('缺少 pmtiles CLI；请先运行 bash scripts/setup-tools.sh');
  }
}

function lon2tile(lon: number, z: number): number {
  return Math.floor(((lon + 180) / 360) * 2 ** z);
}

function lat2tile(lat: number, z: number): number {
  return Math.floor(
    ((1 -
      Math.log(Math.tan((lat * Math.PI) / 180) + 1 / Math.cos((lat * Math.PI) / 180)) / Math.PI) /
      2) *
      2 ** z,
  );
}

function assertPmtilesMagic(path: string): string | null {
  const magic = readFileSync(path).subarray(0, 7).toString('utf8');
  if (magic !== 'PMTiles') {
    return `文件头不是 PMTiles（got ${JSON.stringify(magic)}）；疑似 tippecanoe mbtiles 残片`;
  }
  return null;
}

/** Iterate tiles in header bounds via pmtiles JS; return max tile byte length. */
export async function maxTileBytes(
  path: string,
): Promise<{ maxBytes: number; maxId: string; count: number }> {
  const { PMTiles } = require('pmtiles') as {
    PMTiles: new (source: {
      getKey: () => string;
      getBytes: (offset: number, length: number) => Promise<{ data: ArrayBuffer }>;
    }) => {
      getHeader: () => Promise<{
        minZoom: number;
        maxZoom: number;
        minLon: number;
        minLat: number;
        maxLon: number;
        maxLat: number;
      }>;
      getZxy: (z: number, x: number, y: number) => Promise<{ data?: ArrayBuffer } | undefined>;
    };
  };
  const fd = openSync(path, 'r');
  try {
    const source = {
      getKey: () => path,
      getBytes: async (offset: number, length: number) => {
        const buf = Buffer.alloc(length);
        readSync(fd, buf, 0, length, offset);
        return {
          data: buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
        };
      },
    };
    const p = new PMTiles(source);
    const h = await p.getHeader();
    let maxBytes = 0;
    let maxId = '';
    let count = 0;
    for (let z = h.minZoom; z <= h.maxZoom; z += 1) {
      const x0 = lon2tile(h.minLon, z);
      const x1 = lon2tile(h.maxLon, z);
      const y0 = lat2tile(h.maxLat, z);
      const y1 = lat2tile(h.minLat, z);
      for (let x = x0; x <= x1; x += 1) {
        for (let y = y0; y <= y1; y += 1) {
          const t = await p.getZxy(z, x, y);
          if (!t?.data) continue;
          const size = t.data.byteLength;
          count += 1;
          if (size > maxBytes) {
            maxBytes = size;
            maxId = `${z}/${x}/${y}`;
          }
        }
      }
    }
    return { maxBytes, maxId, count };
  } finally {
    closeSync(fd);
  }
}

export async function validateUnitsPmtiles(
  rootDir: string = ROOT_DIR,
  options: { pmtilesPath?: string } = {},
): Promise<TileSizeIssue[]> {
  const issues: TileSizeIssue[] = [];
  const path = options.pmtilesPath ?? join(rootDir, 'public/data/admin', UNITS_PMTILES);
  if (!existsSync(path)) {
    issues.push({
      level: 'warning',
      path,
      message: 'units.pmtiles 不存在（可能尚无 dissolve 面）；跳过体积门禁',
    });
    return issues;
  }
  const magicErr = assertPmtilesMagic(path);
  if (magicErr) {
    issues.push({ level: 'error', path, message: magicErr });
    return issues;
  }
  const size = statSync(path).size;
  if (size > UNITS_MAX_BYTES) {
    issues.push({
      level: 'error',
      path,
      message: `units.pmtiles ${(size / (1024 * 1024)).toFixed(2)} MB > 60 MB`,
    });
  } else {
    issues.push({
      level: 'warning',
      path,
      message: `units.pmtiles ${(size / (1024 * 1024)).toFixed(3)} MB ≤ 60 MB`,
    });
  }
  const pmtilesCli = findPmtilesCli();
  try {
    execFileSync(pmtilesCli, ['verify', path], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch (error) {
    issues.push({
      level: 'error',
      path,
      message: `pmtiles verify 失败：${error instanceof Error ? error.message : String(error)}`,
    });
    return issues;
  }

  const { maxBytes, maxId, count } = await maxTileBytes(path);
  if (maxBytes > TILE_MAX_BYTES) {
    issues.push({
      level: 'error',
      path,
      message: `瓦片 ${maxId} = ${maxBytes} B > 500 KB（共检查 ${count} 块）`,
    });
  } else {
    issues.push({
      level: 'warning',
      path,
      message: `最大瓦片 ${maxId} = ${maxBytes} B ≤ 500 KB（共 ${count} 块）`,
    });
  }
  return issues;
}

/** Existing territory-units.pmtiles must be a real PMTiles archive (verify). */
export function validateTerritoryUnitsPmtiles(rootDir: string = ROOT_DIR): TileSizeIssue[] {
  const issues: TileSizeIssue[] = [];
  const path = join(rootDir, 'public/data/admin', TERRITORY_UNITS_PMTILES);
  if (!existsSync(path)) {
    issues.push({
      level: 'warning',
      path,
      message: 'territory-units.pmtiles 不存在（可接受：无政权 dissolve 时由构建写合法空归档）',
    });
    return issues;
  }
  const magicErr = assertPmtilesMagic(path);
  if (magicErr) {
    issues.push({ level: 'error', path, message: magicErr });
    return issues;
  }
  const pmtilesCli = findPmtilesCli();
  try {
    execFileSync(pmtilesCli, ['verify', path], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    issues.push({
      level: 'warning',
      path,
      message: `pmtiles verify OK（${(statSync(path).size / 1024).toFixed(1)} KB）`,
    });
  } catch (error) {
    issues.push({
      level: 'error',
      path,
      message: `pmtiles verify 失败：${error instanceof Error ? error.message : String(error)}`,
    });
  }
  return issues;
}

export async function main(): Promise<void> {
  const issues = [...(await validateUnitsPmtiles()), ...validateTerritoryUnitsPmtiles()];
  for (const issue of issues) {
    console.log(`${issue.level}: ${issue.path}: ${issue.message}`);
  }
  const errors = issues.filter((i) => i.level === 'error');
  console.log(`tiles: ${errors.length} error(s), ${issues.length - errors.length} warning(s)`);
  if (errors.length > 0) process.exitCode = 1;
}

if (isMain(import.meta.url)) {
  main();
}
