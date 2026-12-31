/**
 * TR-175：防线构建。
 * frozen OSM walls + GWA → public/data/osm/* + data-src/walls YAML seeds + core/walls.json
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { isMain } from '../lib/cli';
import { ROOT_DIR } from '../lib/io';
import { reportIssues } from '../lib/issues';
import { upsertBundleSourcesRecord } from '../lib/sources-json';
import {
  OSM_PACKAGE_ZIP,
  OSM_SOURCES,
  OSM_WALLS_FROZEN,
  WALL_OSM_MAP_CSV,
  WALLS_CORE_BUNDLE,
  WALLS_OSM_GEOJSON,
  buildJinJiehaoOsmBundle,
  ensureNarrativeYaml,
  formatWallOsmMapCsv,
  loadFrozenOsmWalls,
  loadGwa,
  loadWallNarratives,
  sha256Hex,
  writeOsmSources,
} from '../lib/walls';
import { GEOFABRIK_CHINA_DATE, GEOFABRIK_CHINA_FILE } from '../fetch/osm';

async function writeOsmPackageZip(rootDir: string): Promise<void> {
  // Minimal zip: concatenate gzip members is not a zip. Use a tiny store via `zip` CLI if present.
  const { spawnSync } = await import('node:child_process');
  const out = join(rootDir, OSM_PACKAGE_ZIP);
  mkdirSync(dirname(out), { recursive: true });
  const files = [WALLS_OSM_GEOJSON, WALL_OSM_MAP_CSV, OSM_SOURCES].map((f) => join(rootDir, f));
  const zip = spawnSync('zip', ['-j', '-q', out, ...files], { encoding: 'utf8' });
  if (zip.status !== 0) {
    // Fallback: write a .zip-shaped note is unacceptable; require zip.
    throw new Error(
      `zip failed for osm-package.zip: ${zip.stderr || zip.stdout || 'missing zip?'}`,
    );
  }
}

export async function runWallsBuild(rootDir: string = ROOT_DIR): Promise<void> {
  const frozen = loadFrozenOsmWalls(rootDir);
  const gwa = loadGwa(rootDir);
  const { geojson, mapRows, narrativeSeeds } = buildJinJiehaoOsmBundle(frozen, gwa);

  if (geojson.features.length === 0) {
    throw new Error(
      'walls: no OSM ways matched Jin GWA 2 km buffer — check frozen extract and GWA CSV',
    );
  }

  ensureNarrativeYaml(rootDir, narrativeSeeds);

  const geoPath = join(rootDir, WALLS_OSM_GEOJSON);
  mkdirSync(dirname(geoPath), { recursive: true });
  writeFileSync(geoPath, `${JSON.stringify(geojson, null, 2)}\n`, 'utf8');

  const mapPath = join(rootDir, WALL_OSM_MAP_CSV);
  writeFileSync(mapPath, formatWallOsmMapCsv(mapRows), 'utf8');

  const extractSha = sha256Hex(readFileSync(join(rootDir, OSM_WALLS_FROZEN)));
  writeOsmSources(rootDir, {
    geofabrikFile: GEOFABRIK_CHINA_FILE,
    geofabrikDate: GEOFABRIK_CHINA_DATE,
    extractSha256: extractSha,
    featureCount: geojson.features.length,
    mapRowCount: mapRows.length,
  });

  await writeOsmPackageZip(rootDir);

  const wallCount = runWallsCoreBuild(rootDir);
  console.log(
    `walls: osm features=${geojson.features.length} mapRows=${mapRows.length} core=${wallCount}`,
  );
}

export function runWallsCoreBuild(rootDir: string = ROOT_DIR): number {
  const { walls, issues } = loadWallNarratives(rootDir);
  const errors = issues.filter((i) => i.level === 'error');
  if (errors.length > 0) {
    reportIssues('walls-build', issues);
    throw new Error('walls: narrative schema failed');
  }
  if (issues.length > 0) reportIssues('walls-build', issues);

  const coreOut = join(rootDir, WALLS_CORE_BUNDLE);
  mkdirSync(dirname(coreOut), { recursive: true });
  const bundle = {
    generatedBy: 'scripts/build/walls.ts',
    walls,
  };
  writeFileSync(coreOut, `${JSON.stringify(bundle, null, 2)}\n`, 'utf8');
  upsertBundleSourcesRecord(
    join(dirname(coreOut), 'SOURCES.json'),
    'core/walls.json',
    bundle,
    'scripts/build/walls.ts',
  );
  console.log(`walls-core: wrote ${walls.length} → ${WALLS_CORE_BUNDLE}`);
  return walls.length;
}

if (isMain(import.meta.url)) {
  runWallsBuild().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
