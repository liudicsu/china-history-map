/**
 * Dissolve CHGIS V6 prefecture faces into Wudai territory pieces for key years.
 *
 * Reads membership YAML under data-src/regimes/territory/membership/, filters
 * CHGIS faces by SYS_ID ∩ [BEG_YR, END_YR], dissolves with mapshaper, writes
 * data-src/regimes/territory/pieces-chgis-wudai.geojson.
 *
 * Does NOT write Song northern-song pieces (owned by chm-terr-song).
 */

import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { parse as parseYaml } from 'yaml';
import { isMain } from '../lib/cli';
import { ROOT_DIR } from '../lib/io';

const MEMBERSHIP_DIR = 'data-src/regimes/territory/membership';
const OUT_REL = 'data-src/regimes/territory/pieces-chgis-wudai.geojson';
const ARCHIVE_REL = 'data-src/regimes/territory/upstream/chgis-v6/ARCHIVE.json';
const SHP_NAME = 'v6_time_pref_pgn_utf_wgs84.shp';

const DEFAULT_YEARS = [920];

interface PrefSpec {
  nameCh: string;
  sysId: number | string;
  role?: string;
}

interface RegimeSpec {
  regimeId: string;
  name?: string;
  prefs: PrefSpec[];
  confidence?: string;
  sources?: Array<Record<string, unknown>>;
}

interface MembershipFile {
  year: number;
  regimes: RegimeSpec[];
}

interface ArchiveRecord {
  sha256: string;
  bytes?: number;
}

function readArchive(root: string): ArchiveRecord {
  const raw = JSON.parse(readFileSync(join(root, ARCHIVE_REL), 'utf8')) as ArchiveRecord;
  if (typeof raw.sha256 !== 'string' || !/^[0-9a-f]{64}$/i.test(raw.sha256)) {
    throw new Error(`${ARCHIVE_REL}: sha256 missing or not a 64-hex digest (re-run data:pin-sha)`);
  }
  return raw;
}

function findShapefile(root: string): string {
  const candidates = [
    process.env.CHGIS_V6_SHP,
    join(root, 'data-raw/chgis-v6/unpacked', SHP_NAME),
    '/workspace/data-cache/chgis-v6/unpacked/' + SHP_NAME,
  ].filter((p): p is string => typeof p === 'string' && p.length > 0);

  for (const path of candidates) {
    if (existsSync(path)) return path;
  }
  throw new Error(
    `CHGIS shapefile not found. Run: npm run data:fetch -- --only=chgis-v6\n` +
      `Looked in: ${candidates.join(', ')}`,
  );
}

function loadMembership(root: string, year: number): MembershipFile {
  const path = join(root, MEMBERSHIP_DIR, `${year}-hebei.yaml`);
  if (!existsSync(path)) {
    throw new Error(`membership not found: ${path}`);
  }
  const doc = parseYaml(readFileSync(path, 'utf8')) as MembershipFile;
  if (doc.year !== year) {
    throw new Error(`${path}: year field ${doc.year} != requested ${year}`);
  }
  if (!Array.isArray(doc.regimes) || doc.regimes.length === 0) {
    throw new Error(`${path}: regimes empty`);
  }
  return doc;
}

function mapshaperBin(root: string): string {
  const local = join(root, 'node_modules/mapshaper/bin/mapshaper');
  if (existsSync(local)) return local;
  return 'mapshaper';
}


function normalizeDissolvedGeometry(outRaw: Record<string, unknown>, label: string): GeoJSON.Geometry {
  let geom: GeoJSON.Geometry | null = null;
  if (outRaw.type === 'FeatureCollection' && Array.isArray(outRaw.features)) {
    const features = outRaw.features as GeoJSON.Feature[];
    if (features.length === 1 && features[0].geometry) {
      geom = features[0].geometry;
    } else if (features.length > 1) {
      geom = {
        type: 'GeometryCollection',
        geometries: features.map((f) => f.geometry).filter(Boolean) as GeoJSON.Geometry[],
      };
    }
  } else if (outRaw.type === 'Feature' && outRaw.geometry) {
    geom = outRaw.geometry as GeoJSON.Geometry;
  } else if (typeof outRaw.type === 'string' && outRaw.type !== 'Feature' && outRaw.type !== 'FeatureCollection') {
    geom = outRaw as unknown as GeoJSON.Geometry;
  }

  if (!geom) {
    throw new Error(`${label}: dissolve produced empty geometry`);
  }

  if (geom.type === 'GeometryCollection') {
    const polys = geom.geometries.filter(
      (g): g is GeoJSON.Polygon | GeoJSON.MultiPolygon =>
        g.type === 'Polygon' || g.type === 'MultiPolygon',
    );
    if (polys.length === 0) {
      throw new Error(`${label}: dissolve GeometryCollection has no polygons`);
    }
    if (polys.length === 1) return polys[0];
    const coords: GeoJSON.Position[][][] = [];
    for (const p of polys) {
      if (p.type === 'Polygon') coords.push(p.coordinates);
      else coords.push(...p.coordinates);
    }
    return { type: 'MultiPolygon', coordinates: coords };
  }

  return geom;
}

function dissolveRegime(opts: {
  root: string;
  shp: string;
  year: number;
  regime: RegimeSpec;
  sha256: string;
  tmpDir: string;
}): GeoJSON.Feature {
  const { root, shp, year, regime, sha256, tmpDir } = opts;
  const sysIds = regime.prefs.map((p) => String(p.sysId));
  if (sysIds.length === 0) {
    throw new Error(`${regime.regimeId}: no prefs`);
  }

  const idList = sysIds.join(',');
  const where = `SYS_ID IN (${sysIds.map((id) => `'${id}'`).join(',')}) AND BEG_YR <= ${year} AND END_YR >= ${year}`;
  const filtered = join(tmpDir, `${regime.regimeId.replace(/:/g, '_')}-raw.json`);
  const dissolved = join(tmpDir, `${regime.regimeId.replace(/:/g, '_')}-diss.json`);

  const ogr = spawnSync(
    'ogr2ogr',
    ['-f', 'GeoJSON', filtered, shp, '-where', where],
    { encoding: 'utf8' },
  );
  if (ogr.status !== 0) {
    throw new Error(`ogr2ogr failed for ${regime.regimeId}: ${ogr.stderr || ogr.stdout}`);
  }

  const filteredFc = JSON.parse(readFileSync(filtered, 'utf8')) as GeoJSON.FeatureCollection;
  if (!Array.isArray(filteredFc.features) || filteredFc.features.length === 0) {
    throw new Error(
      `${regime.regimeId} @${year}: no CHGIS faces for SYS_ID in [${idList}] (BEG_YR<=y<=END_YR)`,
    );
  }
  if (filteredFc.features.length !== sysIds.length) {
    const got = filteredFc.features.map((f) => f.properties?.SYS_ID);
    console.warn(
      `warn: ${regime.regimeId} @${year}: expected ${sysIds.length} faces, got ${filteredFc.features.length}: ${got.join(',')}`,
    );
  }

  const ms = spawnSync(
    mapshaperBin(root),
    [
      '-i',
      filtered,
      '-dissolve',
      '-simplify',
      '5%',
      'keep-shapes',
      '-o',
      'precision=0.0001',
      'format=geojson',
      dissolved,
    ],
    { encoding: 'utf8' },
  );
  if (ms.status !== 0) {
    throw new Error(`mapshaper dissolve failed for ${regime.regimeId}: ${ms.stderr || ms.stdout}`);
  }

  const outRaw = JSON.parse(readFileSync(dissolved, 'utf8')) as Record<string, unknown>;
  const geometry = normalizeDissolvedGeometry(outRaw, regime.regimeId);

  const shortId = regime.regimeId.replace(/^regime:/, '');
  const histSources = Array.isArray(regime.sources) ? regime.sources : [];
  const confidence = typeof regime.confidence === 'string' ? regime.confidence : 'medium';

  return {
    type: 'Feature',
    properties: {
      id: `piece:chgis-${shortId}-${year}`,
      type: 'territory-piece',
      regimeId: regime.regimeId,
      vf: year,
      vt: year,
      subYear: true,
      confidence,
      method: 'hand-drawn',
      source: 'hand-drawn',
      aiGenerated: true,
      sources: [
        {
          id: 'chgis-v6',
          license: 'LicenseRef-CHGIS-EULA',
          kind: 'dataset',
          version: 'v6',
          sha256,
          tracedFrom: 'chgis-v6',
          locator: `chgis-v6:sys_id=${idList}`,
        },
        ...histSources,
      ],
    },
    geometry,
  };
}

function parseYears(argv: string[]): number[] {
  const years: number[] = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--year' || a === '--years') {
      const v = argv[++i];
      if (!v) throw new Error(`${a} needs a value`);
      for (const part of v.split(',')) {
        const n = Number(part);
        if (!Number.isInteger(n)) throw new Error(`bad year: ${part}`);
        years.push(n);
      }
    } else if (a.startsWith('--year=')) {
      const n = Number(a.slice('--year='.length));
      if (!Number.isInteger(n)) throw new Error(`bad year: ${a}`);
      years.push(n);
    }
  }
  return years.length > 0 ? years : DEFAULT_YEARS;
}

export function dissolveWudai(root: string = ROOT_DIR, years: number[] = DEFAULT_YEARS): string {
  const archive = readArchive(root);
  const shp = findShapefile(root);
  const tmpDir = mkdtempSync(join(tmpdir(), 'wudai-dissolve-'));
  const features: GeoJSON.Feature[] = [];

  try {
    for (const year of years) {
      const membership = loadMembership(root, year);
      for (const regime of membership.regimes) {
        const feature = dissolveRegime({
          root,
          shp,
          year,
          regime,
          sha256: archive.sha256,
          tmpDir,
        });
        features.push(feature);
        console.log(
          `dissolved ${regime.regimeId} @${year} ← ${regime.prefs.map((p) => p.nameCh).join('+')}`,
        );
      }
    }
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }

  const outPath = join(root, OUT_REL);
  const fc = { type: 'FeatureCollection', features };
  writeFileSync(outPath, JSON.stringify(fc, null, 2) + '\n', 'utf8');
  console.log(`wrote ${outPath} (${features.length} features)`);
  return outPath;
}

if (isMain(import.meta.url)) {
  const years = parseYears(process.argv.slice(2));
  dissolveWudai(ROOT_DIR, years);
}
