/**
 * OSM extract helpers for the `osm` package (DATA §1 / §6).
 *
 * MVP (TR-165): pin the modern Grand Canal centreline from OSM relation
 * 1112801 via the read-only OSM API, and write a FeatureCollection under
 * `data-src/fetch-frozen/osm/` for reference. Ancient canal Works stay in
 * `data-src/works/` (core) and must not copy these coordinates or set
 * `tracedFrom: osm`.
 *
 * On HTTP 403/429 the script exits non-zero and does not invent geometry.
 * Re-fetching live OSM may drift from the committed frozen snapshot.
 */

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { isMain } from '../lib/cli';
import { ROOT_DIR } from '../lib/io';

export const OSM_API_BASE = 'https://api.openstreetmap.org/api/0.6';
export const GRAND_CANAL_RELATION_ID = 1112801;
export const OSM_FROZEN_DIR = 'data-src/fetch-frozen/osm';
export const OSM_RAW_DIR = 'data-raw/osm';
export const GRAND_CANAL_FROZEN_FILE = 'relation-1112801-grand-canal.geojson';

/** Pin recorded when TR-165 fetched HTTP 200 (Asia/Shanghai 2026-12-07). */
export const GRAND_CANAL_PIN = {
  relationId: GRAND_CANAL_RELATION_ID,
  url: `${OSM_API_BASE}/relation/${GRAND_CANAL_RELATION_ID}/full.json`,
  rawSha256: '9cc0004afaafca042e7bdc266ea205f77706a9517b12b84c735d1bbdbaf852c6',
  geojsonSha256: 'e6638329f7db7ae41b073e99ef1e2265f93ac2c42eaa9029fc22b8a8dd017276',
  wayCount: 170,
} as const;

type OsmNode = { type: 'node'; id: number; lon: number; lat: number };
type OsmWay = { type: 'way'; id: number; nodes: number[]; tags?: Record<string, string> };
type OsmRelation = {
  type: 'relation';
  id: number;
  members: { type: string; ref: number; role?: string }[];
  tags?: Record<string, string>;
};
type OsmElement = OsmNode | OsmWay | OsmRelation | { type: string; id: number };

type FcFeature = {
  type: 'Feature';
  properties: Record<string, unknown>;
  geometry: { type: 'LineString'; coordinates: [number, number][] };
};

export interface FetchOsmOptions {
  fetchImpl?: typeof fetch;
  skipRaw?: boolean;
  /** Rebuild frozen geojson from a saved relation/full.json (deterministic). */
  fromRawPath?: string;
}

function sha256Hex(buf: Buffer | string): string {
  return createHash('sha256').update(buf).digest('hex');
}

export function relationFullUrl(relationId: number): string {
  return `${OSM_API_BASE}/relation/${relationId}/full.json`;
}

/**
 * Convert an OSM relation/full.json payload into a LineString FeatureCollection.
 * Properties carry OSM ids only — no `type: work` entity fields.
 */
export function relationFullToFeatureCollection(payload: { elements: OsmElement[] }): {
  type: 'FeatureCollection';
  features: FcFeature[];
} {
  const nodes = new Map<number, OsmNode>();
  const ways = new Map<number, OsmWay>();
  let relation: OsmRelation | undefined;

  for (const el of payload.elements) {
    if (el.type === 'node') nodes.set(el.id, el as OsmNode);
    else if (el.type === 'way') ways.set(el.id, el as OsmWay);
    else if (el.type === 'relation' && el.id === GRAND_CANAL_RELATION_ID) {
      relation = el as OsmRelation;
    }
  }
  if (!relation) {
    throw new Error(`OSM payload missing relation ${GRAND_CANAL_RELATION_ID}`);
  }

  const features: FcFeature[] = [];
  for (const member of relation.members) {
    if (member.type !== 'way') continue;
    const way = ways.get(member.ref);
    if (!way) continue;
    const coordinates: [number, number][] = [];
    for (const nid of way.nodes) {
      const node = nodes.get(nid);
      if (!node) continue;
      coordinates.push([node.lon, node.lat]);
    }
    if (coordinates.length < 2) continue;
    const tags = way.tags ?? {};
    features.push({
      type: 'Feature',
      properties: {
        osmType: 'way',
        osmId: way.id,
        role: member.role ?? '',
        name: tags.name ?? null,
        waterway: tags.waterway ?? null,
        relation: GRAND_CANAL_RELATION_ID,
        license: 'ODbL-1.0',
        attribution: '© OpenStreetMap contributors',
      },
      geometry: { type: 'LineString', coordinates },
    });
  }

  return { type: 'FeatureCollection', features };
}

export function buildGrandCanalFrozenDocument(payload: { elements: OsmElement[] }): {
  doc: Record<string, unknown>;
  geojson: string;
  wayCount: number;
} {
  const fc = relationFullToFeatureCollection(payload);
  const rel = payload.elements.find(
    (e) => e.type === 'relation' && e.id === GRAND_CANAL_RELATION_ID,
  ) as OsmRelation | undefined;
  const doc: Record<string, unknown> = {
    type: 'FeatureCollection',
    name: 'osm-relation-1112801-grand-canal',
    properties: {
      relation: GRAND_CANAL_RELATION_ID,
      name: rel?.tags?.name,
      wikidata: rel?.tags?.wikidata,
      license: 'ODbL-1.0',
      attribution: '© OpenStreetMap contributors',
      fetchedFrom: relationFullUrl(GRAND_CANAL_RELATION_ID),
      note: 'Modern Grand Canal centreline for reference only; not an ancient Work geometry.',
    },
    features: fc.features,
  };
  // Stable compact encoding so sha256 matches the committed pin when rebuilt from the same raw.
  const geojson = `${JSON.stringify(doc)}\n`;
  return { doc, geojson, wayCount: fc.features.length };
}

export async function fetchGrandCanalRelation(options: FetchOsmOptions = {}): Promise<{
  raw: Buffer;
  geojson: string;
  rawSha256: string;
  geojsonSha256: string;
  wayCount: number;
}> {
  let raw: Buffer;
  if (options.fromRawPath) {
    raw = readFileSync(options.fromRawPath);
  } else {
    const fetchImpl = options.fetchImpl ?? fetch;
    const url = relationFullUrl(GRAND_CANAL_RELATION_ID);
    const res = await fetchImpl(url, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'china-history-map/tr165 (osm.ts; research MVP)',
      },
    });
    if (res.status === 403 || res.status === 429) {
      throw new Error(
        `OSM API HTTP ${res.status} for ${url}; refuse to invent modern canal geometry (TR-165 residual).`,
      );
    }
    if (!res.ok) {
      throw new Error(`OSM API HTTP ${res.status} for ${url}`);
    }
    raw = Buffer.from(await res.text(), 'utf8');
  }

  const payload = JSON.parse(raw.toString('utf8')) as { elements: OsmElement[] };
  const { geojson, wayCount } = buildGrandCanalFrozenDocument(payload);
  return {
    raw,
    geojson,
    rawSha256: sha256Hex(raw),
    geojsonSha256: sha256Hex(geojson),
    wayCount,
  };
}

export async function writeGrandCanalFrozen(options: FetchOsmOptions = {}): Promise<void> {
  const { raw, geojson, rawSha256, geojsonSha256, wayCount } =
    await fetchGrandCanalRelation(options);
  const frozenDir = join(ROOT_DIR, OSM_FROZEN_DIR);
  mkdirSync(frozenDir, { recursive: true });
  writeFileSync(join(frozenDir, GRAND_CANAL_FROZEN_FILE), geojson, 'utf8');
  if (!options.skipRaw && !options.fromRawPath) {
    const rawDir = join(ROOT_DIR, OSM_RAW_DIR);
    mkdirSync(rawDir, { recursive: true });
    writeFileSync(join(rawDir, `relation-${GRAND_CANAL_RELATION_ID}-full.json`), raw);
  }
  console.log(
    JSON.stringify(
      {
        frozen: join(OSM_FROZEN_DIR, GRAND_CANAL_FROZEN_FILE),
        wayCount,
        rawSha256,
        geojsonSha256,
      },
      null,
      2,
    ),
  );
}

// ---------------------------------------------------------------------------
// TR-175 / TASKS 4.4 — Great Wall ways from Geofabrik china extract + osmium.
// Do not use Overpass. Large .osm.pbf stays in data-raw/osm (gitignored).
// ---------------------------------------------------------------------------

export const GEOFABRIK_CHINA_DIR = 'https://download.geofabrik.de/asia/china';
/** Dated file observed 2026-12-08 (china-latest → china-261206). */
export const GEOFABRIK_CHINA_FILE = 'china-261206.osm.pbf';
export const GEOFABRIK_CHINA_DATE = '2026-12-06';
export const OSM_WALLS_FROZEN_FILE = 'walls-greatwall.geojson';
export const OSM_WALLS_FILTER_PBF = 'walls-greatwall.osm.pbf';

const WALL_FILTER_EXPRESSIONS = [
  'w/barrier=city_wall',
  'w/historic=citywalls',
  'w/name=*长城*',
  'w/name=*長城*',
  'w/name=*界壕*',
];

function requireOsmium(): string {
  const which = spawnSync('which', ['osmium'], { encoding: 'utf8' });
  if (which.status !== 0) {
    throw new Error('osmium not found; install osmium-tool (Geofabrik extract requires it)');
  }
  return which.stdout.trim();
}

export function geofabrikChinaUrl(file = GEOFABRIK_CHINA_FILE): string {
  return `${GEOFABRIK_CHINA_DIR}/${file}`;
}

export async function downloadGeofabrikChinaPbf(options: {
  outPath: string;
  file?: string;
  fetchImpl?: typeof fetch;
}): Promise<{ bytes: number; url: string }> {
  const file = options.file ?? GEOFABRIK_CHINA_FILE;
  const url = geofabrikChinaUrl(file);
  const fetchImpl = options.fetchImpl ?? fetch;
  const res = await fetchImpl(url, {
    headers: {
      'User-Agent': 'china-history-map/tr175 (Geofabrik china extract; ODbL)',
    },
    redirect: 'follow',
  });
  if (res.status === 403 || res.status === 429) {
    throw new Error(`Geofabrik HTTP ${res.status} for ${url}; refuse bypass`);
  }
  if (!res.ok) {
    throw new Error(`Geofabrik HTTP ${res.status} for ${url}`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  mkdirSync(dirname(options.outPath), { recursive: true });
  writeFileSync(options.outPath, buf);
  return { bytes: buf.length, url };
}

/**
 * osmium tags-filter → osmium export GeoJSON FeatureCollection.
 * Each feature gets properties.osmId from the way id.
 */
export function extractGreatWallWaysFromPbf(options: {
  pbfPath: string;
  outGeojsonPath: string;
  outFilterPbfPath?: string;
}): { featureCount: number; filterPbf: string; geojsonPath: string } {
  requireOsmium();
  if (!existsSync(options.pbfPath)) {
    throw new Error(`missing Geofabrik pbf: ${options.pbfPath}`);
  }
  const filterPbf =
    options.outFilterPbfPath ?? join(dirname(options.pbfPath), OSM_WALLS_FILTER_PBF);
  mkdirSync(dirname(filterPbf), { recursive: true });
  mkdirSync(dirname(options.outGeojsonPath), { recursive: true });

  const filter = spawnSync(
    'osmium',
    [
      'tags-filter',
      options.pbfPath,
      ...WALL_FILTER_EXPRESSIONS,
      '-o',
      filterPbf,
      '-O',
      '--progress',
    ],
    { encoding: 'utf8' },
  );
  if (filter.status !== 0) {
    throw new Error(`osmium tags-filter failed: ${filter.stderr || filter.stdout}`);
  }

  const exported = join(dirname(filterPbf), 'walls-greatwall.raw.geojson');
  const exp = spawnSync(
    'osmium',
    [
      'export',
      filterPbf,
      '-f',
      'geojson',
      '-o',
      exported,
      '-O',
      '--geometry-types=linestring',
      '-u',
      'type_id',
      '-a',
      'type,id',
    ],
    { encoding: 'utf8' },
  );
  if (exp.status !== 0) {
    throw new Error(`osmium export failed: ${exp.stderr || exp.stdout}`);
  }

  const raw = JSON.parse(readFileSync(exported, 'utf8')) as {
    type: string;
    features?: GeoJSON.Feature[];
  };
  const features: GeoJSON.Feature[] = [];
  for (const f of raw.features ?? []) {
    if (!f.geometry) continue;
    if (f.geometry.type !== 'LineString' && f.geometry.type !== 'MultiLineString') continue;
    const props = { ...(f.properties ?? {}) } as Record<string, unknown>;
    const rawId = props['@id'] ?? props.id ?? props.osm_id ?? props.type_id;
    let osmId = Number(rawId);
    if (!Number.isFinite(osmId) && typeof rawId === 'string') {
      const m = /(?:way|w)[/]?(\d+)/i.exec(rawId) || /(\d+)/.exec(rawId);
      osmId = m ? Number(m[1]) : NaN;
    }
    if (!Number.isFinite(osmId)) continue;
    features.push({
      type: 'Feature',
      properties: {
        osmId,
        name: props.name ?? null,
        barrier: props.barrier ?? null,
        historic: props.historic ?? null,
      },
      geometry: f.geometry,
    });
  }

  const doc = {
    type: 'FeatureCollection',
    meta: {
      source: 'geofabrik',
      file: GEOFABRIK_CHINA_FILE,
      date: GEOFABRIK_CHINA_DATE,
      license: 'ODbL-1.0',
      attribution: '© OpenStreetMap contributors',
      filter: WALL_FILTER_EXPRESSIONS,
      extractor: 'scripts/fetch/osm.ts + osmium tags-filter/export',
      featureCount: features.length,
    },
    features,
  };
  const text = `${JSON.stringify(doc)}\n`;
  writeFileSync(options.outGeojsonPath, text, 'utf8');
  return { featureCount: features.length, filterPbf, geojsonPath: options.outGeojsonPath };
}

export async function fetchAndFreezeGreatWallWays(
  options: {
    pbfPath?: string;
    download?: boolean;
    rootDir?: string;
  } = {},
): Promise<{ featureCount: number; frozenPath: string }> {
  const root = options.rootDir ?? ROOT_DIR;
  const rawDir = join(root, OSM_RAW_DIR);
  mkdirSync(rawDir, { recursive: true });
  const pbfPath = options.pbfPath ?? join(rawDir, GEOFABRIK_CHINA_FILE);
  if (!existsSync(pbfPath)) {
    if (!options.download) {
      throw new Error(`missing ${pbfPath}; pass --download to fetch Geofabrik or set --pbf`);
    }
    console.log(`downloading ${geofabrikChinaUrl()} …`);
    await downloadGeofabrikChinaPbf({ outPath: pbfPath });
  }
  const frozenPath = join(root, OSM_FROZEN_DIR, OSM_WALLS_FROZEN_FILE);
  const result = extractGreatWallWaysFromPbf({
    pbfPath,
    outGeojsonPath: frozenPath,
    outFilterPbfPath: join(rawDir, OSM_WALLS_FILTER_PBF),
  });
  console.log(
    JSON.stringify(
      {
        frozen: join(OSM_FROZEN_DIR, OSM_WALLS_FROZEN_FILE),
        featureCount: result.featureCount,
        pbf: pbfPath,
      },
      null,
      2,
    ),
  );
  return { featureCount: result.featureCount, frozenPath };
}

if (isMain(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.includes('--walls') || args.includes('--great-wall')) {
    const pbfIdx = args.indexOf('--pbf');
    const pbfPath = pbfIdx >= 0 ? args[pbfIdx + 1] : undefined;
    const download = args.includes('--download');
    fetchAndFreezeGreatWallWays({ pbfPath, download }).catch((error: unknown) => {
      console.error(error);
      process.exitCode = 1;
    });
  } else {
    const fromRawIdx = args.indexOf('--from-raw');
    const fromRawPath = fromRawIdx >= 0 ? args[fromRawIdx + 1] : undefined;
    writeGrandCanalFrozen({ fromRawPath, skipRaw: Boolean(fromRawPath) }).catch(
      (error: unknown) => {
        console.error(error);
        process.exitCode = 1;
      },
    );
  }
}
