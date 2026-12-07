/** DEM raster-dem source descriptors (DESIGN §10 / TASKS 4.1). All maxzoom ≤ 10. */

export const DEM_MAX_ZOOM = 10;
export const DEM_PRIMARY_TIMEOUT_MS = 3000;

export const DEM_SOURCE_IDS = {
  mapterhorn: 'dem-mapterhorn',
  aws: 'dem-aws',
  localCn: 'dem-local-cn',
  localMvp: 'dem-local-mvp',
} as const;

export type DemProvider = 'mapterhorn' | 'aws' | 'local';

export const MAPTERHORN_TILES = 'https://tiles.mapterhorn.com/{z}/{x}/{y}.webp';
/** Non-regional AWS Terrain Tiles (terrarium PNG). */
export const AWS_TERRAIN_TILES =
  'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';

export function demPmtilesUrl(appOrigin: string, baseUrl: string, file: string): string {
  const base = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  const absolute = new URL(`data/dem/${file}`, new URL(base, appOrigin)).href;
  return `pmtiles://${absolute}`;
}

export function mapterhornDemSource() {
  return {
    type: 'raster-dem' as const,
    tiles: [MAPTERHORN_TILES],
    encoding: 'terrarium' as const,
    tileSize: 512,
    maxzoom: DEM_MAX_ZOOM,
    attribution: '© Mapterhorn · Copernicus GLO-30',
  };
}

export function awsDemSource() {
  return {
    type: 'raster-dem' as const,
    tiles: [AWS_TERRAIN_TILES],
    encoding: 'terrarium' as const,
    tileSize: 256,
    maxzoom: DEM_MAX_ZOOM,
    attribution: '© Terrain Tiles · AWS',
  };
}

export function localCnDemSource(appOrigin: string, baseUrl: string) {
  return {
    type: 'raster-dem' as const,
    url: demPmtilesUrl(appOrigin, baseUrl, 'dem-cn-z7.pmtiles'),
    encoding: 'terrarium' as const,
    tileSize: 512,
    maxzoom: 7,
    attribution: '© Copernicus DEM（同源兜底）',
  };
}

export function localMvpDemSource(appOrigin: string, baseUrl: string) {
  return {
    type: 'raster-dem' as const,
    url: demPmtilesUrl(appOrigin, baseUrl, 'dem-mvp-z10.pmtiles'),
    encoding: 'terrarium' as const,
    tileSize: 512,
    maxzoom: DEM_MAX_ZOOM,
    attribution: '© Copernicus DEM（同源兜底 · MVP 走廊）',
  };
}
