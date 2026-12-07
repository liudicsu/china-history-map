/**
 * M2 2.8 — decode sourced dissolve faces from the already-published units.pmtiles.
 * Uses declared `pmtiles` plus the MVT decoder already in the tree
 * (`@mapbox/vector-tile` + `pbf`, hoisted from maplibre-gl). Missing archive → [].
 */
import { PbfReader } from 'pbf';
import { VectorTile } from '@mapbox/vector-tile';
import { PMTiles, type Source } from 'pmtiles';
import { ADMIN_UNITS_PMTILES_PATH } from '@/map/admin-units';
import { dissolveFacesFromGeoJsonFeatures, type GeoJsonFeature } from '@/workers/lookup-spatial';
import type { DissolveFace } from '@/workers/lookup-types';

export { ADMIN_UNITS_PMTILES_PATH };

type HeaderBounds = {
  minZoom: number;
  maxZoom: number;
  minLon: number;
  minLat: number;
  maxLon: number;
  maxLat: number;
};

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

function asGeoJsonFeature(
  properties: Record<string, unknown>,
  geometry: GeoJsonFeature['geometry'],
): GeoJsonFeature {
  return { properties, geometry };
}

/**
 * Decode polygon features at maxZoom (tippecanoe may drop/simplify lower zooms;
 * unique unit versions in this archive are already present at zmax).
 * Tile-clipped fragments are kept as separate faces so PIP and faceExists stay honest.
 */
export async function facesFromPmtilesArchive(archive: PMTiles): Promise<DissolveFace[]> {
  const header = (await archive.getHeader()) as HeaderBounds;
  const z = header.maxZoom;
  if (!Number.isFinite(z)) return [];
  const x0 = lon2tile(header.minLon, z);
  const x1 = lon2tile(header.maxLon, z);
  const y0 = lat2tile(header.maxLat, z);
  const y1 = lat2tile(header.minLat, z);
  const collected: GeoJsonFeature[] = [];
  for (let x = x0; x <= x1; x += 1) {
    for (let y = y0; y <= y1; y += 1) {
      const tileData = await archive.getZxy(z, x, y);
      if (!tileData?.data) continue;
      const tile = new VectorTile(new PbfReader(new Uint8Array(tileData.data)));
      for (const layerName of Object.keys(tile.layers)) {
        const layer = tile.layers[layerName];
        if (!layer) continue;
        for (let i = 0; i < layer.length; i += 1) {
          const feature = layer.feature(i);
          if (feature.type !== 3) continue;
          const gj = feature.toGeoJSON(x, y, z);
          if (!gj.geometry) continue;
          const props: Record<string, unknown> = { ...feature.properties };
          if (typeof props.level !== 'string' || !props.level) props.level = layerName;
          collected.push(asGeoJsonFeature(props, gj.geometry as GeoJsonFeature['geometry']));
        }
      }
    }
  }
  return dissolveFacesFromGeoJsonFeatures(collected);
}

export function pmtilesSourceFromBytes(bytes: Uint8Array, key = 'units.pmtiles'): Source {
  return {
    getKey: () => key,
    getBytes: async (offset, length) => {
      const data = new ArrayBuffer(length);
      new Uint8Array(data).set(bytes.subarray(offset, offset + length));
      return { data };
    },
  };
}

/**
 * Product path: one GET of the already-served `data/admin/units.pmtiles`,
 * then the in-memory decoder. Do not walk tiles over HTTP (the archive is ~2 MB).
 * 404 / network / decode failure → [].
 */
export async function loadFacesFromUnitsPmtilesUrl(url: string): Promise<DissolveFace[]> {
  try {
    const res = await fetch(url);
    if (!res.ok) return [];
    const bytes = new Uint8Array(await res.arrayBuffer());
    return await loadFacesFromUnitsPmtilesBytes(bytes, url);
  } catch {
    return [];
  }
}

/** Tests / Node: decode a local archive already in memory. */
export async function loadFacesFromUnitsPmtilesBytes(
  bytes: Uint8Array,
  key = 'units.pmtiles',
): Promise<DissolveFace[]> {
  try {
    return await facesFromPmtilesArchive(new PMTiles(pmtilesSourceFromBytes(bytes, key)));
  } catch {
    return [];
  }
}

export function unitsPmtilesUrl(baseHref: string): string {
  return new URL(ADMIN_UNITS_PMTILES_PATH, baseHref).href;
}
