/**
 * M2 2.9 / TR-214 P2-4 — sourced placeId → geoBoundaries ADM2 shapeId.
 * Runtime fetches compact static JSON (`assets/place-adm2-map.json`, ~56 KB)
 * instead of inlining the 728 KB `data-src/place-crosswalk.csv` into JS bundles.
 * Empty adm2ShapeId rows stay unmatched (no invented fills).
 */

export const PLACE_ADM2_MAP_PATH = 'assets/place-adm2-map.json';

export type PlaceCrosswalkRow = {
  placeId: string;
  gbCode: string;
  name: string;
  adm2ShapeId: string;
  adm2ShapeName: string;
};

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i]!;
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
      continue;
    }
    if (ch === ',') {
      out.push(cur);
      cur = '';
      continue;
    }
    cur += ch;
  }
  out.push(cur);
  return out;
}

/** Parse crosswalk CSV text into placeId → nonempty ADM2 link only. */
export function parsePlaceCrosswalk(csvText: string): Map<string, PlaceCrosswalkRow> {
  const map = new Map<string, PlaceCrosswalkRow>();
  const lines = csvText.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length === 0) return map;
  const header = parseCsvLine(lines[0]!);
  const idx = (name: string) => header.indexOf(name);
  const iPlace = idx('placeId');
  const iGb = idx('gbCode');
  const iName = idx('name');
  const iShape = idx('adm2ShapeId');
  const iShapeName = idx('adm2ShapeName');
  if (iPlace < 0 || iShape < 0) return map;
  for (let r = 1; r < lines.length; r += 1) {
    const cols = parseCsvLine(lines[r]!);
    const placeId = cols[iPlace]?.trim() ?? '';
    const shapeId = cols[iShape]?.trim() ?? '';
    if (!placeId || !shapeId) continue;
    map.set(placeId, {
      placeId,
      gbCode: cols[iGb]?.trim() ?? '',
      name: cols[iName]?.trim() ?? '',
      adm2ShapeId: shapeId,
      adm2ShapeName: cols[iShapeName]?.trim() ?? '',
    });
  }
  return map;
}

let cachedAdm2Map: Map<string, string> | null = null;
let inFlightAdm2Map: Promise<Map<string, string>> | null = null;

/** Hydrate in-memory placeId → adm2ShapeId map (runtime fetch result or test fixture). */
export function hydratePlaceAdm2Map(
  source: Record<string, string> | ReadonlyMap<string, string> | null,
): void {
  inFlightAdm2Map = null;
  if (!source) {
    cachedAdm2Map = null;
    return;
  }
  if (source instanceof Map) {
    cachedAdm2Map = new Map(source);
    return;
  }
  const map = new Map<string, string>();
  for (const [k, v] of Object.entries(source)) {
    if (typeof v === 'string' && v.trim()) map.set(k, v.trim());
  }
  cachedAdm2Map = map;
}

/** Test helper: reset cached and in-flight ADM2 map state. */
export function resetPlaceAdm2CacheForTest(): void {
  hydratePlaceAdm2Map(null);
}

/**
 * Fetch compact placeId → adm2ShapeId JSON asynchronously (cached in SW).
 * Only successful HTTP 200 JSON objects are cached in memory; transient network/HTTP/parse
 * failures clear the in-flight promise so subsequent calls can retry automatically.
 */
export function loadPlaceAdm2Map(
  baseHref: string,
  fetchImpl: typeof fetch = fetch,
): Promise<Map<string, string>> {
  if (cachedAdm2Map) return Promise.resolve(cachedAdm2Map);
  if (inFlightAdm2Map) return inFlightAdm2Map;
  const promise = (async () => {
    try {
      const url = new URL(PLACE_ADM2_MAP_PATH, baseHref).href;
      const res = await fetchImpl(url);
      if (!res.ok) return new Map<string, string>();
      const raw: unknown = await res.json();
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
        return new Map<string, string>();
      }
      const entries = Object.entries(raw as Record<string, unknown>);
      if (entries.length === 0) {
        return new Map<string, string>();
      }
      const map = new Map<string, string>();
      for (const [k, v] of entries) {
        if (typeof v === 'string' && v.trim()) map.set(k, v.trim());
      }
      if (map.size > 0) {
        cachedAdm2Map = map;
      }
      return map;
    } catch {
      return new Map<string, string>();
    } finally {
      inFlightAdm2Map = null;
    }
  })();
  inFlightAdm2Map = promise;
  return promise;
}

export function placeCrosswalkByPlaceId(): Map<string, string> {
  return cachedAdm2Map ?? new Map();
}

export function shapeIdForPlace(
  placeId: string | null | undefined,
  adm2Map?: ReadonlyMap<string, string> | Record<string, string> | null,
): string | null {
  if (!placeId) return null;
  if (adm2Map instanceof Map) return adm2Map.get(placeId) ?? null;
  if (adm2Map && typeof adm2Map === 'object') {
    const v = (adm2Map as Record<string, unknown>)[placeId];
    return typeof v === 'string' && v ? v : null;
  }
  return cachedAdm2Map?.get(placeId) ?? null;
}
