/**
 * Dissolve CHGIS V6 prefecture faces into Wudai territory pieces for key years.
 *
 * Reads membership YAML under data-src/regimes/territory/membership/, filters
 * CHGIS faces by SYS_ID ∩ [BEG_YR, END_YR], dissolves with mapshaper, writes
 * data-src/regimes/territory/pieces-chgis-wudai.geojson.
 *
 * Does NOT write Song northern-song pieces (owned by chm-terr-song).
 *
 * A membership regime with `demotedToClaim: <piece id>` (TR-32) is still
 * dissolved, but its feature is written to CLAIMS_REL (outside the piece
 * loader, no geomRef) instead of the piece file; the Tan-atlas piece named
 * there carries a `claims[]` entry pointing at it. Every feature (demoted or
 * not) takes its fid from the sorted id list, so the remaining pieces keep
 * their fids and the Tan piece reuses the demoted fid.
 */

import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { parse as parseYaml } from 'yaml';
import { isMain } from '../lib/cli';
import { runTerritoryClipCrossRegime } from './territory-clip-cross-regime';
import { ROOT_DIR } from '../lib/io';

const MEMBERSHIP_DIR = 'data-src/regimes/territory/membership';
const OUT_REL = 'data-src/regimes/territory/pieces-chgis-wudai.geojson';
export const CLAIMS_REL =
  'data-src/regimes/territory/upstream/chgis-v6/claims/pieces-chgis-wudai-claims.geojson';
const ARCHIVE_REL = 'data-src/regimes/territory/upstream/chgis-v6/ARCHIVE.json';
const SHP_NAME = 'v6_time_pref_pgn_utf_wgs84.shp';

/** Fallback when no --year and no membership files found. */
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
  /** TR-32: write this face as a geometry claim of the given Tan-atlas piece id. */
  demotedToClaim?: string;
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

function listMembershipFiles(root: string, year?: number): string[] {
  const dir = join(root, MEMBERSHIP_DIR);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((name) => name.endsWith('.yaml') || name.endsWith('.yml'))
    .filter((name) => (year === undefined ? true : name.startsWith(`${year}-`)))
    .map((name) => join(dir, name))
    .sort();
}

function loadMembershipFile(path: string, expectYear?: number): MembershipFile {
  const doc = parseYaml(readFileSync(path, 'utf8')) as MembershipFile;
  if (typeof doc.year !== 'number') {
    throw new Error(`${path}: year field required`);
  }
  if (expectYear !== undefined && doc.year !== expectYear) {
    throw new Error(`${path}: year field ${doc.year} != requested ${expectYear}`);
  }
  if (!Array.isArray(doc.regimes) || doc.regimes.length === 0) {
    throw new Error(`${path}: regimes empty`);
  }
  return doc;
}

/** Discover years that have at least one membership YAML. */
export function discoverMembershipYears(root: string = ROOT_DIR): number[] {
  const years = new Set<number>();
  for (const path of listMembershipFiles(root)) {
    const doc = loadMembershipFile(path);
    years.add(doc.year);
  }
  return [...years].sort((a, b) => a - b);
}

function mapshaperBin(root: string): string {
  const local = join(root, 'node_modules/mapshaper/bin/mapshaper');
  if (existsSync(local)) return local;
  return 'mapshaper';
}

function normalizeDissolvedGeometry(
  outRaw: Record<string, unknown>,
  label: string,
): GeoJSON.Geometry {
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
  } else if (
    typeof outRaw.type === 'string' &&
    outRaw.type !== 'Feature' &&
    outRaw.type !== 'FeatureCollection'
  ) {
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

  const ogr = spawnSync('ogr2ogr', ['-f', 'GeoJSON', filtered, shp, '-where', where], {
    encoding: 'utf8',
  });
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
      geomRef: { pkg: 'core', fid: 0 }, // rewritten after sort
      sources: [
        {
          id: 'chgis-v6',
          license: 'LicenseRef-CHGIS-EULA',
          kind: 'dataset',
          version: 'v6',
          sha256,
          tracedFrom: 'chgis',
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

export function dissolveWudai(root: string = ROOT_DIR, years?: number[]): string {
  const archive = readArchive(root);
  const shp = findShapefile(root);
  const tmpDir = mkdtempSync(join(tmpdir(), 'wudai-dissolve-'));
  const features: GeoJSON.Feature[] = [];
  const demoted = new Map<string, string>();
  const targetYears = years && years.length > 0 ? years : discoverMembershipYears(root);
  const effectiveYears = targetYears.length > 0 ? targetYears : DEFAULT_YEARS;

  try {
    for (const year of effectiveYears) {
      const files = listMembershipFiles(root, year);
      if (files.length === 0) {
        throw new Error(`no membership YAML for year ${year} under ${MEMBERSHIP_DIR}`);
      }
      for (const filePath of files) {
        const membership = loadMembershipFile(filePath, year);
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
          if (typeof regime.demotedToClaim === 'string' && regime.demotedToClaim.length > 0) {
            demoted.set(String(feature.properties?.id), regime.demotedToClaim);
          }
          console.log(
            `dissolved ${regime.regimeId} @${year} ← ${regime.prefs.map((p) => p.nameCh).join('+')} (${filePath.split('/').pop()})`,
          );
        }
      }
    }
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }

  // Dedup by piece id (last wins)
  const byId = new Map<string, GeoJSON.Feature>();
  for (const f of features) {
    const id = (f.properties as { id?: string } | null)?.id;
    if (!id) throw new Error('feature missing properties.id');
    byId.set(id, f);
  }
  const merged = [...byId.values()].sort((a, b) => {
    const ia = String((a.properties as { id: string }).id);
    const ib = String((b.properties as { id: string }).id);
    return ia.localeCompare(ib);
  });
  // fid = 1-based position in the sorted id list (demoted faces included, so the
  // remaining pieces keep their fids and the Tan piece reuses the demoted one).
  const pieces: GeoJSON.Feature[] = [];
  const claims: GeoJSON.Feature[] = [];
  for (let i = 0; i < merged.length; i++) {
    const props = merged[i].properties as Record<string, unknown>;
    const claimOf = demoted.get(String(props.id));
    if (claimOf === undefined) {
      props.geomRef = { pkg: 'core', fid: i + 1 };
      pieces.push(merged[i]);
    } else {
      delete props.geomRef;
      props.claimOf = claimOf;
      props.demotedFromFid = i + 1;
      claims.push(merged[i]);
    }
  }

  const outPath = join(root, OUT_REL);
  const fc = { type: 'FeatureCollection', features: pieces };
  writeFileSync(outPath, JSON.stringify(fc, null, 2) + '\n', 'utf8');
  console.log(`wrote ${outPath} (${pieces.length} features)`);
  if (claims.length > 0) {
    const claimsPath = join(root, CLAIMS_REL);
    mkdirSync(dirname(claimsPath), { recursive: true });
    const claimFc = {
      type: 'FeatureCollection',
      name: 'pieces-chgis-wudai-claims',
      features: claims,
    };
    writeFileSync(claimsPath, JSON.stringify(claimFc, null, 2) + '\n', 'utf8');
    console.log(`wrote ${claimsPath} (${claims.length} demoted CHGIS faces)`);
  }
  return outPath;
}

if (isMain(import.meta.url)) {
  const parsed = parseYears(process.argv.slice(2));
  // parseYears returns DEFAULT_YEARS when empty — treat CLI with no --year as "all membership years"
  const hasYearFlag = process.argv
    .slice(2)
    .some((a) => a === '--year' || a === '--years' || a.startsWith('--year='));
  dissolveWudai(ROOT_DIR, hasYearFlag ? parsed : undefined);
  // TR-33：重新 dissolve 后补做跨政权谭图优先裁切（裁前几何入 claims）。
  runTerritoryClipCrossRegime().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
