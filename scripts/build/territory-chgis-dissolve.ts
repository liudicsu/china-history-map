/**
 * Dissolve CHGIS V6 prefecture polygons into Northern Song territory pieces
 * for selected key years (personal-local skeleton; incomplete coverage).
 *
 * Requires: npm run data:fetch -- --only=chgis-v6 (shapefile under data-raw/).
 * Pin: data-src/regimes/territory/upstream/chgis-v6/ARCHIVE.json
 */

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { isMain } from '../lib/cli';
import { ROOT_DIR } from '../lib/io';
import { runTerritoryClipChgisByTan } from './territory-clip-chgis-by-tan';
import { CHGIS_ARCHIVE_DIR, CHGIS_FILE, CHGIS_OUT_DIR } from '../tools/pin-dataset-sha';

export const KEY_YEARS = [1000, 1040, 1080, 1100, 1111, 1126] as const;
export const REGIME_ID = 'regime:northern-song';
export const PIECES_OUT = 'data-src/regimes/territory/pieces-chgis-northern-song.geojson';
export const SYSIDS_DIR = 'data-src/regimes/territory/chgis-song-sysids';

const SHP = join(CHGIS_OUT_DIR, 'unpacked', 'v6_time_pref_pgn_utf_wgs84.shp');
const MAPSHAPER = join('node_modules', 'mapshaper', 'bin', 'mapshaper');

interface Archive {
  sha256: string;
  bytes: number;
  url?: string;
  doi?: string;
}

interface PrefFeature {
  type: 'Feature';
  properties: Record<string, unknown>;
  geometry: unknown;
}

interface PrefCollection {
  type: 'FeatureCollection';
  features: PrefFeature[];
}

function run(cmd: string, args: string[]): void {
  const result = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (result.status !== 0) {
    throw new Error(
      `${cmd} ${args.join(' ')} failed: ${result.stderr || result.stdout || result.status}`,
    );
  }
}

async function readArchive(rootDir: string): Promise<Archive> {
  const raw = JSON.parse(
    await readFile(join(rootDir, CHGIS_ARCHIVE_DIR, 'ARCHIVE.json'), 'utf8'),
  ) as Archive;
  if (typeof raw.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(raw.sha256)) {
    throw new Error('ARCHIVE.json 缺少合法 sha256；请先 npm run data:pin-sha -- --fresh');
  }
  return raw;
}

async function exportYearPrefs(rootDir: string, year: number, outGeojson: string): Promise<void> {
  const shp = join(rootDir, SHP);
  run('ogr2ogr', [
    '-f',
    'GeoJSON',
    outGeojson,
    shp,
    '-where',
    `BEG_YR<=${year} AND END_YR>=${year}`,
    '-lco',
    'COORDINATE_PRECISION=7',
  ]);
}

function sysIdsOf(collection: PrefCollection): number[] {
  const ids = new Set<number>();
  for (const feature of collection.features) {
    const raw = feature.properties.SYS_ID;
    const id = typeof raw === 'number' ? raw : Number(raw);
    if (!Number.isInteger(id)) {
      throw new Error(`非整数 SYS_ID: ${String(raw)}`);
    }
    ids.add(id);
  }
  return [...ids].sort((a, b) => a - b);
}

async function dissolveYear(
  rootDir: string,
  year: number,
  prefsPath: string,
  dissolvedPath: string,
): Promise<{ geometry: unknown; sysIds: number[]; featureCount: number }> {
  const prefs = JSON.parse(await readFile(prefsPath, 'utf8')) as PrefCollection;
  if (!Array.isArray(prefs.features) || prefs.features.length === 0) {
    throw new Error(`${year}: CHGIS 筛选后无府面`);
  }
  const sysIds = sysIdsOf(prefs);

  run('node', [
    join(rootDir, MAPSHAPER),
    prefsPath,
    '-dissolve',
    '-simplify',
    '5%',
    'keep-shapes',
    '-o',
    'format=geojson',
    'precision=0.0001',
    'gj2008',
    'force',
    dissolvedPath,
  ]);

  const dissolved = JSON.parse(await readFile(dissolvedPath, 'utf8')) as Record<string, unknown>;
  let geometry: unknown;
  if (dissolved.type === 'FeatureCollection' && Array.isArray(dissolved.features)) {
    const features = dissolved.features as PrefFeature[];
    if (features.length === 1) geometry = features[0].geometry;
    else if (features.length > 1) {
      geometry = {
        type: 'GeometryCollection',
        geometries: features.map((f) => f.geometry),
      };
    }
  } else if (dissolved.type === 'GeometryCollection' && Array.isArray(dissolved.geometries)) {
    const geoms = dissolved.geometries as unknown[];
    geometry = geoms.length === 1 ? geoms[0] : dissolved;
  } else if (typeof dissolved.type === 'string') {
    geometry = dissolved;
  }
  if (!geometry || typeof geometry !== 'object') {
    throw new Error(`${year}: dissolve 未产出可用 geometry`);
  }

  return { geometry, sysIds, featureCount: prefs.features.length };
}

export async function runTerritoryChgisDissolve(rootDir: string = ROOT_DIR): Promise<void> {
  const archive = await readArchive(rootDir);
  const tmpDir = join(rootDir, 'data-raw/chgis-v6/dissolve-tmp');
  await rm(tmpDir, { recursive: true, force: true });
  await mkdir(tmpDir, { recursive: true });
  await mkdir(join(rootDir, SYSIDS_DIR), { recursive: true });

  const features: PrefFeature[] = [];

  for (const year of KEY_YEARS) {
    const prefsPath = join(tmpDir, `prefs-${year}.geojson`);
    const dissolvedPath = join(tmpDir, `dissolved-${year}.geojson`);
    console.log(`dissolve ${year}…`);
    await exportYearPrefs(rootDir, year, prefsPath);
    const { geometry, sysIds, featureCount } = await dissolveYear(
      rootDir,
      year,
      prefsPath,
      dissolvedPath,
    );

    const sysIdFile = `${SYSIDS_DIR}/${year}.txt`;
    await writeFile(join(rootDir, sysIdFile), `${sysIds.join('\n')}\n`, 'utf8');
    const listSha = createHash('sha256')
      .update(`${sysIds.join(',')}\n`)
      .digest('hex');

    features.push({
      type: 'Feature',
      properties: {
        id: `piece:northern-song-chgis-${year}`,
        type: 'territory-piece',
        regimeId: REGIME_ID,
        vf: year,
        vt: year,
        subYear: true,
        confidence: 'low',
        method: 'hand-drawn',
        source: 'hand-drawn',
        aiGenerated: true,
        sources: [
          {
            id: 'chgis-v6',
            license: 'LicenseRef-CHGIS-EULA',
            kind: 'dataset',
            version: 'v6',
            sha256: archive.sha256,
            tracedFrom: 'chgis-v6',
            locator: `chgis-v6:sysids-file=${sysIdFile};count=${sysIds.length};prefs=${featureCount};listSha256=${listSha};zip=${CHGIS_FILE}`,
          },
        ],
      },
      geometry,
    });
    console.log(`  ${year}: ${featureCount} prefs → ${sysIds.length} SYS_ID`);
  }

  features.forEach((feature, index) => {
    feature.properties.geomRef = { pkg: 'core', fid: index + 1 };
  });

  const collection = {
    type: 'FeatureCollection',
    name: 'pieces-chgis-northern-song',
    features,
  };
  await writeFile(join(rootDir, PIECES_OUT), `${JSON.stringify(collection, null, 2)}\n`, 'utf8');
  console.log(`wrote ${PIECES_OUT} (${features.length} pieces)`);
  await rm(tmpDir, { recursive: true, force: true });
  await runTerritoryClipChgisByTan(rootDir);
}

if (isMain(import.meta.url)) {
  runTerritoryChgisDissolve().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
