/**
 * TR-175 / TASKS 4.4：防线（WallSegment）。
 * - OSM 墙体几何 + wall_osm_map.csv → osm 包（ODbL）
 * - 叙事 WallSegment → core（以 wall:* 连接）
 * - dynastyGuess：greatwallarchive 点 2 km 缓冲，method gwa-buffer-2km，reviewed 默认 false
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import Ajv, { type AnySchema, type ValidateFunction } from 'ajv';
import { distance, point } from '@turf/turf';
import { parse as parseYaml } from 'yaml';
import { ROOT_DIR, walkFiles } from './io';
import type { Issue } from './issues';

export const WALLS_CORE_BUNDLE = 'public/data/core/walls.json';
export const WALLS_OSM_GEOJSON = 'public/data/osm/walls-jin-jiehao.geojson';
export const WALL_OSM_MAP_CSV = 'public/data/osm/wall_osm_map.csv';
export const OSM_PACKAGE_ZIP = 'public/data/osm/osm-package.zip';
export const OSM_SOURCES = 'public/data/osm/SOURCES.json';
export const GWA_FROZEN = 'data-src/fetch-frozen/greatwallarchive/great-wall-heritage-sites.csv';
export const OSM_WALLS_FROZEN = 'data-src/fetch-frozen/osm/walls-jin-jiehao.geojson';
export const WALLS_SCHEMA = 'schema/WallSegment.schema.json';

export const GWA_BUFFER_KM = 2;
export const JIN_BUILT_FROM = 1166; // 大定年间始大规模（示意；见 OPEN_ISSUES）
export const JIN_PERIOD = 'jin-jiehao';

export type WallGeomFeature = {
  type: 'Feature';
  properties: {
    fid: number;
    osmId: number;
    name?: string | null;
    wallId: string;
    dynastyGuessRegime?: string;
    dynastyGuessMethod?: 'gwa-buffer-2km';
    dynastyGuessReviewed?: boolean;
    license: 'ODbL-1.0';
    attribution: '© OpenStreetMap contributors';
  };
  geometry: {
    type: 'LineString' | 'MultiLineString';
    coordinates: number[][] | number[][][];
  };
};

export type WallSegmentEntity = {
  id: string;
  type: 'wall';
  name: string;
  nameTrad?: string;
  builder: string;
  builtFrom: number;
  builtTo?: number;
  period: string;
  context?: string[];
  remains?: string;
  structure?: string;
  confidence: string;
  method: string;
  aiGenerated: true;
  sources: { id: string; license: string; kind?: string; locator?: string }[];
  geomRef: { pkg: 'osm' | 'core'; fid: number };
  anchor: [number, number];
  dynastyGuess?: { regime: string; method: 'gwa-buffer-2km'; reviewed: boolean };
  lengthKm?: number;
};

type GwaPoint = { lat: number; lng: number; dynasty: string; code: string };

function sha256Hex(buf: Buffer | string): string {
  return createHash('sha256').update(buf).digest('hex');
}

export function parseGwaCsv(csvText: string): GwaPoint[] {
  const lines = csvText.trim().split(/\r?\n/);
  if (lines.length < 2) return [];
  const header = lines[0].split(',');
  const idx = (name: string) => header.indexOf(name);
  const iLat = idx('lat');
  const iLng = idx('lng');
  const iDyn = idx('dynasty_en');
  const iCode = idx('code');
  const out: GwaPoint[] = [];
  for (const line of lines.slice(1)) {
    // CSV may contain commas inside quoted fields; for this frozen file fields are simple.
    const cols = line.split(',');
    if (cols.length < header.length) continue;
    const lat = Number(cols[iLat]);
    const lng = Number(cols[iLng]);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    out.push({ lat, lng, dynasty: cols[iDyn] ?? '', code: cols[iCode] ?? '' });
  }
  return out;
}

export function jinGwaPoints(points: GwaPoint[]): GwaPoint[] {
  return points.filter((p) => p.dynasty === 'Jin');
}

/** Representative coordinate for a LineString / MultiLineString. */
export function lineAnchor(geometry: WallGeomFeature['geometry']): [number, number] | null {
  const coords = geometry.type === 'LineString' ? geometry.coordinates : geometry.coordinates[0];
  const first = coords?.[0];
  if (!Array.isArray(first) || first.length < 2) return null;
  const lng = Number(first[0]);
  const lat = Number(first[1]);
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) return null;
  return [lng, lat];
}

function lineSamplePoints(
  geometry: WallGeomFeature['geometry'],
  maxPoints = 24,
): [number, number][] {
  const rings: number[][][] =
    geometry.type === 'LineString'
      ? [geometry.coordinates as number[][]]
      : (geometry.coordinates as number[][][]);
  const pts: [number, number][] = [];
  for (const ring of rings) {
    if (!ring.length) continue;
    const step = Math.max(1, Math.floor(ring.length / Math.max(1, maxPoints / rings.length)));
    for (let i = 0; i < ring.length; i += step) {
      const c = ring[i];
      if (c && c.length >= 2) pts.push([Number(c[0]), Number(c[1])]);
    }
    const last = ring[ring.length - 1];
    if (last && last.length >= 2) pts.push([Number(last[0]), Number(last[1])]);
  }
  return pts;
}

/** True when any sample of the line is within `bufferKm` of a Jin GWA point. */
export function matchesJinGwaBuffer(
  geometry: WallGeomFeature['geometry'],
  jinPoints: GwaPoint[],
  bufferKm = GWA_BUFFER_KM,
): boolean {
  const samples = lineSamplePoints(geometry);
  for (const [lng, lat] of samples) {
    const a = point([lng, lat]);
    for (const g of jinPoints) {
      if (distance(a, point([g.lng, g.lat]), { units: 'kilometers' }) <= bufferKm) {
        return true;
      }
    }
  }
  return false;
}

/** Region slug from longitude for wall:* ids (coarse, stable). */
export function regionSlug(lng: number): string {
  if (lng < 115) return 'west';
  if (lng < 119) return 'central';
  return 'east';
}

const REGION_NAMES: Record<string, { name: string; nameTrad: string }> = {
  west: { name: '金界壕（西段）', nameTrad: '金界壕（西段）' },
  central: { name: '金界壕（中段）', nameTrad: '金界壕（中段）' },
  east: { name: '金界壕（东段）', nameTrad: '金界壕（东段）' },
};

export function wallIdForRegion(region: string): string {
  return `wall:jin-jiehao-${region}`;
}

export function loadFrozenOsmWalls(rootDir: string = ROOT_DIR): {
  type: 'FeatureCollection';
  features: GeoJSON.Feature[];
  meta?: Record<string, unknown>;
} {
  const path = join(rootDir, OSM_WALLS_FROZEN);
  if (!existsSync(path)) {
    throw new Error(`missing frozen OSM walls extract: ${OSM_WALLS_FROZEN}`);
  }
  return JSON.parse(readFileSync(path, 'utf8')) as {
    type: 'FeatureCollection';
    features: GeoJSON.Feature[];
    meta?: Record<string, unknown>;
  };
}

export function loadGwa(rootDir: string = ROOT_DIR): GwaPoint[] {
  const path = join(rootDir, GWA_FROZEN);
  if (!existsSync(path)) throw new Error(`missing GWA freeze: ${GWA_FROZEN}`);
  return parseGwaCsv(readFileSync(path, 'utf8'));
}

let wallValidator: ValidateFunction | null = null;

function getWallValidator(rootDir: string): ValidateFunction {
  if (wallValidator) return wallValidator;
  const ajv = new Ajv({ allErrors: true, strict: false });
  const schema = JSON.parse(readFileSync(join(rootDir, WALLS_SCHEMA), 'utf8')) as AnySchema;
  wallValidator = ajv.compile(schema);
  return wallValidator;
}

export function loadWallNarratives(rootDir: string = ROOT_DIR): {
  walls: WallSegmentEntity[];
  issues: Issue[];
} {
  const dir = join(rootDir, 'data-src/walls');
  const issues: Issue[] = [];
  const walls: WallSegmentEntity[] = [];
  if (!existsSync(dir)) return { walls, issues };
  const validate = getWallValidator(rootDir);
  for (const file of walkFiles(dir)) {
    if (!file.endsWith('.yaml') && !file.endsWith('.yml')) continue;
    const rel = file.slice(rootDir.length + 1);
    let parsed: unknown;
    try {
      parsed = parseYaml(readFileSync(file, 'utf8'));
    } catch (error: unknown) {
      issues.push({
        level: 'error',
        file: rel,
        path: '$',
        message: `YAML parse error: ${error instanceof Error ? error.message : error}`,
      });
      continue;
    }
    if (!validate(parsed)) {
      issues.push({
        level: 'error',
        file: rel,
        path: '$',
        message: `WallSegment schema: ${JSON.stringify(validate.errors)}`,
      });
      continue;
    }
    const wall = parsed as WallSegmentEntity;
    if ('against' in (wall as object)) {
      issues.push({
        level: 'error',
        file: rel,
        path: '$.against',
        message: 'WallSegment must use context, never against',
      });
      continue;
    }
    walls.push(wall);
  }
  walls.sort((a, b) => a.id.localeCompare(b.id));
  return { walls, issues };
}

export function buildJinJiehaoOsmBundle(
  frozen: { features: GeoJSON.Feature[]; meta?: Record<string, unknown> },
  gwaPoints: GwaPoint[],
): {
  geojson: {
    type: 'FeatureCollection';
    features: WallGeomFeature[];
    properties: Record<string, unknown>;
  };
  mapRows: {
    osmWayId: number;
    wallId: string;
    fid: number;
    dynastyGuessRegime: string;
    dynastyGuessMethod: 'gwa-buffer-2km';
    dynastyGuessReviewed: boolean;
    builtFrom: number;
  }[];
  narrativeSeeds: WallSegmentEntity[];
} {
  const jinPoints = jinGwaPoints(gwaPoints);
  const matched: WallGeomFeature[] = [];
  const mapRows: {
    osmWayId: number;
    wallId: string;
    fid: number;
    dynastyGuessRegime: string;
    dynastyGuessMethod: 'gwa-buffer-2km';
    dynastyGuessReviewed: boolean;
    builtFrom: number;
  }[] = [];

  let fid = 1;
  for (const feat of frozen.features) {
    if (
      !feat.geometry ||
      (feat.geometry.type !== 'LineString' && feat.geometry.type !== 'MultiLineString')
    ) {
      continue;
    }
    const props = (feat.properties ?? {}) as Record<string, unknown>;
    const osmId = Number(props.osmId ?? props.osm_id ?? props.id);
    if (!Number.isFinite(osmId)) continue;
    const geometry = feat.geometry as WallGeomFeature['geometry'];
    if (!matchesJinGwaBuffer(geometry, jinPoints)) continue;
    const anchor = lineAnchor(geometry);
    if (!anchor) continue;
    const region = regionSlug(anchor[0]);
    const wallId = wallIdForRegion(region);
    const out: WallGeomFeature = {
      type: 'Feature',
      properties: {
        fid,
        osmId,
        name: typeof props.name === 'string' ? props.name : null,
        wallId,
        dynastyGuessRegime: 'jin',
        dynastyGuessMethod: 'gwa-buffer-2km',
        dynastyGuessReviewed: false,
        license: 'ODbL-1.0',
        attribution: '© OpenStreetMap contributors',
      },
      geometry,
    };
    matched.push(out);
    mapRows.push({
      osmWayId: osmId,
      wallId,
      fid,
      dynastyGuessRegime: 'jin',
      dynastyGuessMethod: 'gwa-buffer-2km',
      dynastyGuessReviewed: false,
      builtFrom: JIN_BUILT_FROM,
    });
    fid += 1;
  }

  // One narrative seed per region that has geometry (fid = first feature in region).
  const byRegion = new Map<string, WallGeomFeature[]>();
  for (const f of matched) {
    const id = f.properties.wallId;
    const list = byRegion.get(id) ?? [];
    list.push(f);
    byRegion.set(id, list);
  }

  const narrativeSeeds: WallSegmentEntity[] = [];
  for (const [wallId, feats] of [...byRegion.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    const region = wallId.replace('wall:jin-jiehao-', '');
    const names = REGION_NAMES[region] ?? { name: wallId, nameTrad: wallId };
    const first = feats[0]!;
    const anchor = lineAnchor(first.geometry)!;
    narrativeSeeds.push({
      id: wallId,
      type: 'wall',
      name: names.name,
      nameTrad: names.nameTrad,
      builder: '金',
      builtFrom: JIN_BUILT_FROM,
      period: JIN_PERIOD,
      context: ['蒙古诸部'],
      remains: 'unknown',
      structure: 'trench',
      confidence: 'medium',
      method: 'estimated',
      aiGenerated: true,
      sources: [
        {
          id: 'osm',
          license: 'ODbL-1.0',
          kind: 'dataset',
          locator: 'Geofabrik china extract；osmium tags-filter 长城/城墙 way；几何仅在 osm 包',
        },
        {
          id: 'greatwallarchive',
          license: 'CC-BY-4.0',
          kind: 'dataset',
          locator:
            'great-wall-heritage-sites.csv 金代点；2 km 缓冲赋 dynastyGuess（reviewed:false）',
        },
        {
          id: 'research-b-walls',
          license: 'LicenseRef-citation-only',
          kind: 'secondary-compilation',
          locator: 'docs/research/B_geo_military_routes.md §3.2 / §4 金界壕（大定—承安）',
        },
      ],
      geomRef: { pkg: 'osm', fid: first.properties.fid },
      anchor,
      dynastyGuess: { regime: 'jin', method: 'gwa-buffer-2km', reviewed: false },
    });
  }

  return {
    geojson: {
      type: 'FeatureCollection',
      features: matched,
      properties: {
        license: 'ODbL-1.0',
        attribution: '© OpenStreetMap contributors',
        period: JIN_PERIOD,
        dynastyGuessMethod: 'gwa-buffer-2km',
        dynastyGuessReviewed: false,
        note: 'Jin jiehao subset: OSM ways within 2 km of greatwallarchive Jin points.',
        extractMeta: frozen.meta ?? null,
      },
    },
    mapRows,
    narrativeSeeds,
  };
}

export function formatWallOsmMapCsv(
  rows: {
    osmWayId: number;
    wallId: string;
    fid: number;
    dynastyGuessRegime: string;
    dynastyGuessMethod: string;
    dynastyGuessReviewed: boolean;
    builtFrom: number;
  }[],
): string {
  const header =
    'osm_way_id,wall_id,fid,dynasty_guess_regime,dynasty_guess_method,dynasty_guess_reviewed,built_from';
  const body = rows
    .map(
      (r) =>
        `${r.osmWayId},${r.wallId},${r.fid},${r.dynastyGuessRegime},${r.dynastyGuessMethod},${r.dynastyGuessReviewed},${r.builtFrom}`,
    )
    .join('\n');
  return `${header}\n${body}${body ? '\n' : ''}`;
}

export function writeOsmSources(
  rootDir: string,
  meta: {
    geofabrikFile: string;
    geofabrikDate: string;
    extractSha256: string;
    featureCount: number;
    mapRowCount: number;
  },
): void {
  const out = join(rootDir, OSM_SOURCES);
  mkdirSync(dirname(out), { recursive: true });
  const doc = {
    package: 'osm',
    license: 'ODbL-1.0',
    attribution: '© OpenStreetMap contributors',
    sources: [
      {
        id: 'osm',
        license: 'ODbL-1.0',
        locator: `Geofabrik ${meta.geofabrikFile} (${meta.geofabrikDate}); scripts/fetch/osm.ts + osmium`,
        sha256: meta.extractSha256,
      },
      {
        id: 'greatwallarchive',
        license: 'CC-BY-4.0',
        locator: GWA_FROZEN,
        note: 'dynastyGuess only; geometry remains OSM/ODbL',
      },
    ],
    walls: {
      file: WALLS_OSM_GEOJSON,
      map: WALL_OSM_MAP_CSV,
      featureCount: meta.featureCount,
      mapRowCount: meta.mapRowCount,
    },
  };
  writeFileSync(out, `${JSON.stringify(doc, null, 2)}\n`, 'utf8');
}

export function ensureNarrativeYaml(rootDir: string, seeds: WallSegmentEntity[]): void {
  const dir = join(rootDir, 'data-src/walls');
  mkdirSync(dir, { recursive: true });
  for (const seed of seeds) {
    const slug = seed.id.replace(/^wall:/, '');
    const path = join(dir, `${slug}.yaml`);
    if (existsSync(path)) continue; // do not clobber hand edits
    const yaml = `id: ${seed.id}
type: wall
name: ${seed.name}
nameTrad: ${seed.nameTrad}
builder: ${seed.builder}
builtFrom: ${seed.builtFrom}
period: ${seed.period}
context:
  - ${seed.context?.[0] ?? '蒙古诸部'}
remains: ${seed.remains ?? 'unknown'}
structure: ${seed.structure ?? 'trench'}
confidence: ${seed.confidence}
method: ${seed.method}
aiGenerated: true
geomRef:
  pkg: osm
  fid: ${seed.geomRef.fid}
dynastyGuess:
  regime: jin
  method: gwa-buffer-2km
  reviewed: false
sources:
  - id: osm
    license: ODbL-1.0
    kind: dataset
    locator: Geofabrik china extract；osmium tags-filter；几何仅在 osm 包
  - id: greatwallarchive
    license: CC-BY-4.0
    kind: dataset
    locator: great-wall-heritage-sites.csv 金代点；2 km 缓冲赋 dynastyGuess（reviewed:false）
  - id: research-b-walls
    license: LicenseRef-citation-only
    kind: secondary-compilation
    locator: docs/research/B_geo_military_routes.md §3.2 / §4 金界壕（大定—承安）
`;
    writeFileSync(path, yaml, 'utf8');
  }
}

export { sha256Hex };
