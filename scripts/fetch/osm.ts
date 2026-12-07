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

import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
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

if (isMain(import.meta.url)) {
  const fromRawIdx = process.argv.indexOf('--from-raw');
  const fromRawPath = fromRawIdx >= 0 ? process.argv[fromRawIdx + 1] : undefined;
  writeGrandCanalFrozen({ fromRawPath, skipRaw: Boolean(fromRawPath) }).catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  });
}
