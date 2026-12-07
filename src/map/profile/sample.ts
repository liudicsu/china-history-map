/**
 * Elevation sampling for profiles (DESIGN §10): prefer map.queryTerrainElevation
 * when 4.1 terrain is live; otherwise Worker terrarium decode (allowlisted URLs).
 */
import type { Map as MapLibreMap } from 'maplibre-gl';
import { formatElevationLabel, roundElevationM } from '../terrain/elevation';
import { AWS_TERRAIN_TILES, DEM_MAX_ZOOM, MAPTERHORN_TILES } from '../terrain/sources';
import { TerrariumClient } from '../../workers/terrarium';
import { cumulativeDistancesM, densifyLine, type LngLat } from './geometry';

export type ProfileAnnotation = {
  /** Fraction along the line in [0, 1]. */
  at: number;
  text: string;
};

export type ProfileSample = {
  distanceM: number;
  /** Already rounded to 20 m (§17 C4). */
  elevationM: number;
  label: string;
  lng: number;
  lat: number;
};

export type ProfileSeries = {
  samples: ProfileSample[];
  annotations: ProfileAnnotation[];
  /** How elevations were obtained. */
  method: 'queryTerrainElevation' | 'terrarium-worker';
  providerHint: string;
};

const WORKER_TIMEOUT_MS = 8_000;
const QUERY_ATTEMPTS = 10;
const QUERY_RETRY_MS = 300;

const HTTP_TEMPLATES = [
  { url: MAPTERHORN_TILES, tileSize: 512, maxzoom: DEM_MAX_ZOOM },
  { url: AWS_TERRAIN_TILES, tileSize: 256, maxzoom: DEM_MAX_ZOOM },
] as const;

let sharedClient: TerrariumClient | null = null;

function getClient(): TerrariumClient {
  if (!sharedClient) sharedClient = TerrariumClient.fromViteWorker();
  return sharedClient;
}

function finalizeSamples(densified: LngLat[], rawElev: (number | null)[]): ProfileSample[] {
  const cum = cumulativeDistancesM(densified);
  const samples: ProfileSample[] = [];
  for (let i = 0; i < densified.length; i++) {
    const elev = rawElev[i];
    if (elev === null || !Number.isFinite(elev)) continue;
    const elevationM = roundElevationM(elev);
    samples.push({
      distanceM: cum[i]!,
      elevationM,
      label: formatElevationLabel(elev),
      lng: densified[i]!.lng,
      lat: densified[i]!.lat,
    });
  }
  return samples;
}

function sampleViaQueryOnce(map: MapLibreMap, densified: LngLat[]): (number | null)[] | null {
  if (!map.getTerrain()) return null;
  const out: (number | null)[] = [];
  let ok = 0;
  for (const p of densified) {
    try {
      const elev = map.queryTerrainElevation({ lng: p.lng, lat: p.lat });
      if (typeof elev === 'number' && Number.isFinite(elev)) {
        out.push(elev);
        ok += 1;
      } else {
        out.push(null);
      }
    } catch {
      out.push(null);
    }
  }
  return ok > 0 ? out : null;
}

async function sampleViaQuery(
  map: MapLibreMap,
  densified: LngLat[],
): Promise<(number | null)[] | null> {
  for (let attempt = 0; attempt < QUERY_ATTEMPTS; attempt++) {
    const hit = sampleViaQueryOnce(map, densified);
    if (hit) return hit;
    if (!map.getTerrain()) return null;
    await new Promise((resolve) => globalThis.setTimeout(resolve, QUERY_RETRY_MS));
  }
  return null;
}

export async function sampleElevationProfile(
  map: MapLibreMap,
  vertices: LngLat[],
  options?: {
    annotations?: ProfileAnnotation[];
    maxStepM?: number;
    /** Injected client for tests. */
    client?: TerrariumClient;
  },
): Promise<ProfileSeries | null> {
  if (vertices.length < 2) return null;
  const densified = densifyLine(vertices, options?.maxStepM ?? 250);

  const viaQuery = await sampleViaQuery(map, densified);
  if (viaQuery) {
    return {
      samples: finalizeSamples(densified, viaQuery),
      annotations: options?.annotations ?? [],
      method: 'queryTerrainElevation',
      providerHint: 'map-terrain',
    };
  }

  const client = options?.client ?? getClient();
  const response = await Promise.race([
    client.sample(densified, [...HTTP_TEMPLATES]),
    new Promise<never>((_, reject) => {
      globalThis.setTimeout(() => reject(new Error('高程采样超时（示意）')), WORKER_TIMEOUT_MS);
    }),
  ]);
  if (response.type === 'error') {
    throw new Error(response.message);
  }
  const hint =
    response.providerIndex === 0 ? 'mapterhorn' : response.providerIndex === 1 ? 'aws' : 'none';
  const samples = finalizeSamples(densified, response.elevations);
  if (samples.length < 2) {
    throw new Error('未能取得高程（示意）。可开启 3D 地形后重试。');
  }
  return {
    samples,
    annotations: options?.annotations ?? [],
    method: 'terrarium-worker',
    providerHint: hint,
  };
}

/** Test helper: build a rounded series from raw elevations (no map/worker). */
export function buildRoundedSeries(
  densified: LngLat[],
  rawElev: number[],
  annotations: ProfileAnnotation[] = [],
): ProfileSeries {
  return {
    samples: finalizeSamples(
      densified,
      rawElev.map((e) => e),
    ),
    annotations,
    method: 'queryTerrainElevation',
    providerHint: 'fixture',
  };
}
