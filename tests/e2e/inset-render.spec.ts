// Why screenshots: WebKit bug found in this PR — the WebGL drawing buffer
// (readPixels / toDataURL) already holds the right frame while the composited
// page shows the previous frame. So pixels MUST come from `page.screenshot()`
// (composited output), never from the canvas buffer.
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { area, booleanPointInPolygon, pointOnFeature } from '@turf/turf';
import type { Feature, FeatureCollection, LineString, MultiPolygon, Point, Polygon } from 'geojson';
import { findTile, PMTiles, zxyToTileId, type Source } from 'pmtiles';

const here = dirname(fileURLToPath(import.meta.url));
const PROVINCE_GEOJSON = resolve(here, '../../data-build/basemap/province.geojson');
const DASH_GEOJSON = resolve(here, '../../data-build/basemap/dash.geojson');
const ISLAND_POINT_GEOJSON = resolve(here, '../../data-build/basemap/island_point.geojson');
const BASEMAP_PMTILES = resolve(here, '../../public/data/core/basemap.pmtiles');

const TAIWAN_CODE = 'CN-TW';
const HAINAN_CODE = 'CN-HI';
const SICHUAN_CODE = 'CN-SC';
const TIBET_CODE = 'CN-XZ';

const REQUIRED_INSET_ISLAND_IDS = [
  'dongsha-qundao',
  'xisha-qundao',
  'huangyan-dao',
  'nansha-qundao',
] as const;
const REQUIRED_MAIN_ISLAND_IDS = ['diaoyu-dao', 'chiwei-yu'] as const;
// 黄尾屿（2012 钓鱼岛领海基线基点 8）与钓鱼岛代表点相距约 30 km，主图默认缩放（3.5 / 移动端 2.8）下
// 屏幕距离只有 2–3 px，小于圆点半径（约 3.6 px）加 1 px 描边，3×3 采样窗会落在钓鱼岛点的浅色描边上。
// 因此默认视图不在主图上采样黄尾屿；它在下面专门的测试里、在 HUANGWEI_VIEW_ZOOM 下无条件检查
// （两端都必须被检查且通过，且与钓鱼岛点的屏幕距离 ≥ HUANGWEI_MIN_SEPARATION_PX），不设任何跳过（TR-18 ⑥）。
const HUANGWEI_ID = 'huangwei-yu';
const DIAOYU_ID = 'diaoyu-dao';
const HUANGWEI_VIEW_ZOOM = 7;
const HUANGWEI_VIEW_CENTER: [number, number] = [123.6, 25.85];
const HUANGWEI_MIN_SEPARATION_PX = 12;
const MAIN_DEFAULT_VIEW_EXCLUDED_ISLAND_IDS: readonly string[] = [HUANGWEI_ID];
// 台湾陆地采样点须避开岛屿圆点（taiwan-dao 代表点在台湾岛中部），并离海岸留出余量。
const TAIWAN_LAND_GRID_DEG = 0.05;
// 圆点半径最大 5 px + 1 px 描边 + 3×3 采样窗半宽 1 px，再留 1 px。
const LAND_DOT_CLEAR_PX = 8;
const LAND_COAST_CLEAR_PX = 2.5;

type MapName = 'main' | 'inset';
type Expectation = 'land' | 'not-sea' | 'island-dot';

interface LandCandidate {
  lngLat: [number, number];
  marginDeg: number;
}

interface PageSamplePoint {
  label: string;
  map: MapName;
  lngLat: [number, number];
  expect: Expectation;
  islandId?: string;
  /** 若给出：按当前缩放从候选里挑离海岸和岛屿圆点都足够远的一点（lngLat 被忽略）。 */
  landCandidates?: readonly LandCandidate[];
  avoidDots?: readonly [number, number][];
}

interface Placement {
  label: string;
  expect: Expectation;
  x: number;
  y: number;
  skipped: boolean;
  reason: string | null;
}

interface SampleResult {
  label: string;
  ok: boolean;
  skipped: boolean;
  reason: string | null;
  rgb: [number, number, number] | null;
}

interface ChmMapLike {
  loaded(): boolean;
  areTilesLoaded(): boolean;
  isMoving(): boolean;
  project(lngLat: [number, number]): { x: number; y: number };
  getCanvas(): HTMLCanvasElement;
  getCanvasContainer(): HTMLElement;
  getStyle(): { layers: { id: string; source?: string }[] } | null;
  removeLayer(id: string): void;
  setLayoutProperty(id: string, property: string, value: string): void;
  getSource(id: string): unknown;
  removeSource(id: string): void;
}

interface MapsHook {
  main?: ChmMapLike;
  inset?: ChmMapLike;
}

interface DashSample {
  id: string;
  lngLat: [number, number];
}

interface IslandSample {
  id: string;
  lngLat: [number, number];
}

interface SampleData {
  taiwanCandidates: LandCandidate[];
  hainan: [number, number];
  sichuan: [number, number];
  tibet: [number, number];
  dashes: DashSample[];
  islands: IslandSample[];
}

interface TileByteRange {
  offset: number;
  length: number;
}

function viewPath(isMobile: boolean): string {
  return isMobile ? './?z=2.8&c=105,35' : './?z=3.5&c=105,35';
}

function polygonParts(geometry: Polygon | MultiPolygon): Polygon[] {
  if (geometry.type === 'Polygon') return [geometry];
  return geometry.coordinates.map((coordinates) => ({ type: 'Polygon' as const, coordinates }));
}

function largestPartPoint(parts: readonly Polygon[]): [number, number] {
  if (parts.length === 0) throw new Error('No polygon parts to sample');
  let best = parts[0];
  let bestArea = -1;
  for (const part of parts) {
    const partArea = area(part);
    if (partArea > bestArea) {
      bestArea = partArea;
      best = part;
    }
  }
  const sample = pointOnFeature({ type: 'Feature', geometry: best, properties: {} });
  return sample.geometry.coordinates as [number, number];
}

function provincePoint(
  collection: FeatureCollection<Polygon | MultiPolygon>,
  code: string,
): [number, number] {
  const parts: Polygon[] = [];
  for (const feature of collection.features) {
    if (feature.properties?.code !== code) continue;
    parts.push(...polygonParts(feature.geometry));
  }
  if (parts.length === 0) throw new Error(`No province geometry for ${code}`);
  return largestPartPoint(parts);
}

/**
 * 台湾陆地候选点：在 CN-TW 最大部件内按 0.05° 网格取点，记录每点到该部件边界（海岸线）的度数距离。
 * 具体用哪一点在浏览器里按当前缩放决定（见 pickLandCandidate）：须离海岸 ≥ LAND_COAST_CLEAR_PX、
 * 离所有岛屿圆点 ≥ LAND_DOT_CLEAR_PX（taiwan-dao 代表点就在台湾岛中部，主图和附图比例不同）。
 */
function taiwanLandCandidates(
  collection: FeatureCollection<Polygon | MultiPolygon>,
): LandCandidate[] {
  const parts: Polygon[] = [];
  for (const feature of collection.features) {
    if (feature.properties?.code !== TAIWAN_CODE) continue;
    parts.push(...polygonParts(feature.geometry));
  }
  if (parts.length === 0) throw new Error(`No province geometry for ${TAIWAN_CODE}`);
  let largest = parts[0];
  for (const part of parts) if (area(part) > area(largest)) largest = part;
  const outer = largest.coordinates[0];
  const lons = outer.map((coordinate) => coordinate[0]);
  const lats = outer.map((coordinate) => coordinate[1]);
  const feature: Feature<Polygon> = { type: 'Feature', geometry: largest, properties: {} };
  const segmentDistance = (px: number, py: number, a: number[], b: number[]): number => {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len2 = dx * dx + dy * dy;
    const t =
      len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / len2));
    return Math.hypot(px - (a[0] + t * dx), py - (a[1] + t * dy));
  };
  const candidates: LandCandidate[] = [];
  for (let lng = Math.min(...lons); lng <= Math.max(...lons); lng += TAIWAN_LAND_GRID_DEG) {
    for (let lat = Math.min(...lats); lat <= Math.max(...lats); lat += TAIWAN_LAND_GRID_DEG) {
      if (!booleanPointInPolygon([lng, lat], feature)) continue;
      let marginDeg = Infinity;
      for (const ring of largest.coordinates) {
        for (let i = 1; i < ring.length; i += 1) {
          marginDeg = Math.min(marginDeg, segmentDistance(lng, lat, ring[i - 1], ring[i]));
        }
      }
      candidates.push({ lngLat: [lng, lat], marginDeg });
    }
  }
  if (candidates.length === 0) throw new Error('No Taiwan land candidates');
  return candidates;
}

function dashMidpoints(features: readonly Feature<LineString | null>[]): DashSample[] {
  const samples: DashSample[] = [];
  for (const feature of features) {
    const geometry = feature.geometry;
    if (!geometry || geometry.type !== 'LineString') continue;
    const coordinates = geometry.coordinates;
    if (coordinates.length === 0) continue;
    const mid = coordinates[Math.floor(coordinates.length / 2)];
    samples.push({
      id: String(feature.properties?.id ?? `dash-${samples.length + 1}`),
      lngLat: [mid[0], mid[1]],
    });
  }
  return samples;
}

function islandPoints(features: readonly Feature<Point>[]): IslandSample[] {
  return features.map((feature) => {
    const id = feature.properties?.id;
    if (typeof id !== 'string') throw new Error('island_point feature missing string id');
    const coordinates = feature.geometry?.coordinates;
    if (
      !coordinates ||
      coordinates.length < 2 ||
      !Number.isFinite(coordinates[0]) ||
      !Number.isFinite(coordinates[1])
    ) {
      throw new Error(`island_point feature ${id} has invalid coordinates`);
    }
    return { id, lngLat: [coordinates[0], coordinates[1]] };
  });
}

let sampleDataCache: SampleData | null = null;

function loadSampleData(): SampleData {
  if (sampleDataCache) return sampleDataCache;
  const province = JSON.parse(readFileSync(PROVINCE_GEOJSON, 'utf8')) as FeatureCollection<
    Polygon | MultiPolygon,
    { code?: string }
  >;
  const dash = JSON.parse(readFileSync(DASH_GEOJSON, 'utf8')) as FeatureCollection<
    LineString | null,
    { id?: string }
  >;
  const islands = JSON.parse(readFileSync(ISLAND_POINT_GEOJSON, 'utf8')) as FeatureCollection<
    Point,
    { id?: string }
  >;
  const islandSamples = islandPoints(islands.features);
  sampleDataCache = {
    taiwanCandidates: taiwanLandCandidates(province),
    hainan: provincePoint(province, HAINAN_CODE),
    sichuan: provincePoint(province, SICHUAN_CODE),
    tibet: provincePoint(province, TIBET_CODE),
    dashes: dashMidpoints(dash.features),
    islands: islandSamples,
  };
  return sampleDataCache;
}

// 南海附图只在视口覆盖全国范围足够多时挂载（shouldShowScsInset），放大到钓鱼岛一带时附图不存在，
// 这时只等主图空闲；默认视图仍要求两张图都空闲。
async function waitForMapsIdle(
  page: Page,
  names: readonly MapName[] = ['main', 'inset'],
): Promise<void> {
  await page.waitForFunction((wanted: readonly MapName[]) => {
    const maps = (window as unknown as { __chmMaps?: MapsHook }).__chmMaps;
    for (const name of wanted) {
      const map = maps?.[name];
      if (!map) return false;
      if (!map.loaded() || !map.areTilesLoaded() || map.isMoving()) return false;
    }
    return true;
  }, names);
  await page.evaluate(
    () =>
      new Promise<void>((done) => {
        requestAnimationFrame(() => requestAnimationFrame(() => done()));
      }),
  );
}

async function samplePixels(
  page: Page,
  points: readonly PageSamplePoint[],
): Promise<SampleResult[]> {
  const placements = await page.evaluate(
    (input: {
      pts: readonly PageSamplePoint[];
      dotClearPx: number;
      coastClearPx: number;
    }): Placement[] => {
      const pts = input.pts;
      return pts.map((original) => {
        let point = original;
        const maps = (window as unknown as { __chmMaps?: MapsHook }).__chmMaps;
        const map = maps?.[point.map];
        const skipped = (reason: string): Placement => ({
          label: point.label,
          expect: point.expect,
          x: 0,
          y: 0,
          skipped: true,
          reason,
        });
        if (!map) return skipped(`${point.map} map not ready`);
        if (original.landCandidates) {
          const rect0 = map.getCanvas().getBoundingClientRect();
          const dots = (original.avoidDots ?? []).map((lngLat) => map.project(lngLat));
          let best: { lngLat: [number, number]; score: number } | null = null;
          for (const candidate of original.landCandidates) {
            const p = map.project(candidate.lngLat);
            if (p.x < 2 || p.y < 2 || p.x >= rect0.width - 2 || p.y >= rect0.height - 2) continue;
            const [lng, lat] = candidate.lngLat;
            const ex = map.project([lng + candidate.marginDeg, lat]);
            const ey = map.project([lng, lat + candidate.marginDeg]);
            const coastPx = Math.min(Math.abs(ex.x - p.x), Math.abs(ey.y - p.y));
            const dotPx = Math.min(Infinity, ...dots.map((d) => Math.hypot(d.x - p.x, d.y - p.y)));
            if (coastPx < input.coastClearPx || dotPx < input.dotClearPx) continue;
            const score = Math.min(coastPx - input.coastClearPx, dotPx - input.dotClearPx);
            if (!best || score > best.score) best = { lngLat: candidate.lngLat, score };
          }
          if (!best) return skipped('no land candidate clear of coast and island dots');
          point = { ...original, lngLat: best.lngLat };
        }
        const px = map.project(point.lngLat);
        const rect = map.getCanvas().getBoundingClientRect();
        const x = rect.left + px.x;
        const y = rect.top + px.y;
        if (px.x < 0 || px.y < 0 || px.x >= rect.width || px.y >= rect.height) {
          return skipped('outside canvas rect');
        }
        const canvas = map.getCanvas();
        const container = map.getCanvasContainer();
        if (point.expect === 'land' || point.expect === 'island-dot') {
          const cx = Math.round(x);
          const cy = Math.round(y);
          for (let dy = -1; dy <= 1; dy += 1) {
            for (let dx = -1; dx <= 1; dx += 1) {
              const sampleX = cx + dx;
              const sampleY = cy + dy;
              if (
                sampleX < 0 ||
                sampleY < 0 ||
                sampleX >= window.innerWidth ||
                sampleY >= window.innerHeight
              ) {
                return skipped('sample window outside viewport');
              }
              const sampleEl = document.elementFromPoint(sampleX + 0.5, sampleY + 0.5);
              if (sampleEl !== canvas && !(sampleEl && container.contains(sampleEl))) {
                return skipped('covered by another element');
              }
            }
          }
        } else {
          const el = document.elementFromPoint(x, y);
          if (el !== canvas && !(el && container.contains(el))) {
            return skipped('covered by another element');
          }
        }
        return { label: point.label, expect: point.expect, x, y, skipped: false, reason: null };
      });
    },
    { pts: points, dotClearPx: LAND_DOT_CLEAR_PX, coastClearPx: LAND_COAST_CLEAR_PX },
  );

  const png = await page.screenshot({
    type: 'png',
    scale: 'css',
    animations: 'disabled',
    caret: 'hide',
  });

  return page.evaluate(
    async (input: { placements: Placement[]; base64: string }): Promise<SampleResult[]> => {
      const binary = atob(input.base64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
      const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
      const canvas = document.createElement('canvas');
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const ctx = canvas.getContext('2d', { colorSpace: 'srgb' });
      if (!ctx) throw new Error('Failed to create 2D context for screenshot decode');
      ctx.drawImage(bitmap, 0, 0);
      bitmap.close();
      const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);

      const pixel = (x: number, y: number): [number, number, number] | null => {
        if (x < 0 || y < 0 || x >= canvas.width || y >= canvas.height) return null;
        const i = (y * canvas.width + x) * 4;
        return [data[i], data[i + 1], data[i + 2]];
      };

      return input.placements.map((placement) => {
        if (placement.skipped) {
          return {
            label: placement.label,
            ok: false,
            skipped: true,
            reason: placement.reason,
            rgb: null,
          };
        }
        const cx = Math.round(placement.x);
        const cy = Math.round(placement.y);
        if (placement.expect === 'land') {
          let first: [number, number, number] | null = null;
          let ok = true;
          for (let dy = -1; dy <= 1; dy += 1) {
            for (let dx = -1; dx <= 1; dx += 1) {
              const rgb = pixel(cx + dx, cy + dy);
              if (!first && rgb) first = rgb;
              if (
                !rgb ||
                Math.abs(rgb[0] - 244) > 4 ||
                Math.abs(rgb[1] - 238) > 4 ||
                Math.abs(rgb[2] - 223) > 4
              ) {
                ok = false;
              }
            }
          }
          return {
            label: placement.label,
            ok,
            skipped: false,
            reason: ok
              ? null
              : `expected land rgb(244, 238, 223), got rgb(${(first ?? []).join(', ')})`,
            rgb: first,
          };
        }
        if (placement.expect === 'island-dot') {
          let first: [number, number, number] | null = null;
          let offending: [number, number, number] | null = null;
          let ok = true;
          for (let dy = -1; dy <= 1; dy += 1) {
            for (let dx = -1; dx <= 1; dx += 1) {
              const rgb = pixel(cx + dx, cy + dy);
              if (!first && rgb) first = rgb;
              if (
                !rgb ||
                Math.abs(rgb[0] - 58) + Math.abs(rgb[1] - 50) + Math.abs(rgb[2] - 38) > 60
              ) {
                ok = false;
                if (rgb && !offending) offending = rgb;
              }
            }
          }
          return {
            label: placement.label,
            ok,
            skipped: false,
            reason: ok
              ? null
              : `expected island ink rgb(58, 50, 38), got rgb(${(offending ?? first ?? []).join(', ')})`,
            rgb: offending ?? first,
          };
        }
        let ok = false;
        let best: [number, number, number] | null = null;
        let bestDiff = 0;
        for (let dy = -3; dy <= 3; dy += 1) {
          for (let dx = -3; dx <= 3; dx += 1) {
            const rgb = pixel(cx + dx, cy + dy);
            if (!rgb) continue;
            const diff = Math.abs(rgb[0] - 227) + Math.abs(rgb[1] - 222) + Math.abs(rgb[2] - 208);
            if (diff > bestDiff) {
              bestDiff = diff;
              best = rgb;
            }
            if (diff > 30) ok = true;
          }
        }
        return {
          label: placement.label,
          ok,
          skipped: false,
          reason: ok
            ? null
            : `no dash ink in 7x7 window (max diff ${bestDiff}, rgb(${(best ?? []).join(', ')}))`,
          rgb: best,
        };
      });
    },
    { placements, base64: png.toString('base64') },
  );
}

function failureStrings(results: readonly SampleResult[]): string[] {
  return results
    .filter((result) => !result.skipped && !result.ok)
    .map((result) => `${result.label}: ${result.reason ?? 'failed'}`);
}

async function expectRendered(
  page: Page,
  points: readonly PageSamplePoint[],
  requireChecked: readonly string[],
  minInsetDashChecked: number,
): Promise<void> {
  let last: SampleResult[] = [];
  await expect
    .poll(
      async () => {
        last = await samplePixels(page, points);
        return failureStrings(last);
      },
      { timeout: 15_000, intervals: [250, 500, 1000] },
    )
    .toEqual([]);
  const checked = last.filter((result) => !result.skipped);
  for (const label of requireChecked) {
    expect(
      checked.map((result) => result.label),
      `${label} must be checked`,
    ).toContain(label);
  }
  const insetDashChecked = checked.filter((result) =>
    result.label.startsWith('inset dash '),
  ).length;
  expect(insetDashChecked).toBeGreaterThanOrEqual(minInsetDashChecked);
}

function insetDashPoints(data: SampleData): PageSamplePoint[] {
  return data.dashes.map((dash) => ({
    label: `inset dash ${dash.id} not-sea`,
    map: 'inset',
    lngLat: dash.lngLat,
    expect: 'not-sea',
  }));
}

function islandDotPoints(
  islands: readonly IslandSample[],
  mainExcluded: readonly string[] = [],
): PageSamplePoint[] {
  return islands.flatMap((island): PageSamplePoint[] => [
    {
      label: `inset 岛屿 ${island.id} dot`,
      map: 'inset',
      lngLat: island.lngLat,
      expect: 'island-dot',
      islandId: island.id,
    },
    ...(mainExcluded.includes(island.id)
      ? []
      : [
          {
            label: `main 岛屿 ${island.id} dot`,
            map: 'main' as const,
            lngLat: island.lngLat,
            expect: 'island-dot' as const,
            islandId: island.id,
          },
        ]),
  ]);
}

function taiwanLand(data: SampleData, map: MapName): PageSamplePoint {
  return {
    label: `${map} 台湾 land`,
    map,
    lngLat: data.taiwanCandidates[0].lngLat,
    expect: 'land',
    landCandidates: data.taiwanCandidates,
    avoidDots: data.islands.map((island) => island.lngLat),
  };
}

function islandSample(data: SampleData, id: string): IslandSample {
  const island = data.islands.find((item) => item.id === id);
  if (!island) throw new Error(`island_point.geojson must contain ${id}`);
  return island;
}

function huangweiViewPath(): string {
  return `./?z=${HUANGWEI_VIEW_ZOOM}&c=${HUANGWEI_VIEW_CENTER.join(',')}`;
}

async function mainPixelDistance(
  page: Page,
  a: [number, number],
  b: [number, number],
): Promise<number> {
  return page.evaluate(
    (input: { a: [number, number]; b: [number, number] }) => {
      const main = (window as unknown as { __chmMaps?: MapsHook }).__chmMaps?.main;
      if (!main) throw new Error('main map missing');
      const pa = main.project(input.a);
      const pb = main.project(input.b);
      return Math.hypot(pa.x - pb.x, pa.y - pb.y);
    },
    { a, b },
  );
}

function huangweiDotPoints(data: SampleData): PageSamplePoint[] {
  return [HUANGWEI_ID, DIAOYU_ID].map((id) => ({
    label: `main 岛屿 ${id} dot @z${HUANGWEI_VIEW_ZOOM}`,
    map: 'main',
    lngLat: islandSample(data, id).lngLat,
    expect: 'island-dot',
    islandId: id,
  }));
}

function requireIslandIds(data: SampleData, ids: readonly string[]): void {
  for (const id of ids) {
    expect(
      data.islands.map((island) => island.id),
      `island_point.geojson must contain ${id}`,
    ).toContain(id);
  }
}

function requiredIslandDotLabels(isMobile: boolean): string[] {
  const labels = REQUIRED_INSET_ISLAND_IDS.map((id) => `inset 岛屿 ${id} dot`);
  if (!isMobile) {
    labels.push(...REQUIRED_MAIN_ISLAND_IDS.map((id) => `main 岛屿 ${id} dot`));
  }
  return labels;
}

async function findTileByteRange(lngLat: [number, number], z: number): Promise<TileByteRange> {
  const [lng, lat] = lngLat;
  const x = Math.floor(((lng + 180) / 360) * 2 ** z);
  const latRad = (lat * Math.PI) / 180;
  const y = Math.floor(
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * 2 ** z,
  );
  const archive = readFileSync(BASEMAP_PMTILES);
  const source: Source = {
    getKey: () => BASEMAP_PMTILES,
    getBytes: async (offset, length) => {
      const data = new ArrayBuffer(length);
      new Uint8Array(data).set(archive.subarray(offset, offset + length));
      return { data };
    },
  };
  const pmtiles = new PMTiles(source);
  const header = await pmtiles.getHeader();
  const tileId = zxyToTileId(z, x, y);
  const rootDir = await pmtiles.cache.getDirectory(
    source,
    header.rootDirectoryOffset,
    header.rootDirectoryLength,
    header,
  );
  let entry = findTile(rootDir, tileId);
  if (entry && entry.runLength === 0) {
    const leafDir = await pmtiles.cache.getDirectory(
      source,
      header.leafDirectoryOffset + entry.offset,
      entry.length,
      header,
    );
    entry = findTile(leafDir, tileId);
  }
  if (!entry || entry.runLength === 0 || entry.length === 0) {
    throw new Error(`No basemap tile for ${lngLat.join(',')} at z${z}/${x}/${y}`);
  }
  return { offset: header.tileDataOffset + entry.offset, length: entry.length };
}

function rangeOverlaps(rangeHeader: string | undefined, tile: TileByteRange): boolean {
  if (!rangeHeader) return false;
  const match = /bytes=(\d+)-(\d+)/.exec(rangeHeader);
  if (!match) return false;
  const start = Number(match[1]);
  const end = Number(match[2]);
  const tileEnd = tile.offset + tile.length - 1;
  return start <= tileEnd && end >= tile.offset;
}

// TR-105：这里逐像素验收底图；现行历史疆域着色会覆盖底图原色。
// 仅隔离历史覆盖层，不放宽颜色容差、不删采样点/负测；真实历史图层另由 territory.spec.ts 验收。
async function isolateBasemapPixels(page: Page): Promise<void> {
  await page.evaluate(() => {
    const maps = (window as unknown as { __chmMaps?: MapsHook }).__chmMaps;
    for (const name of ['main', 'inset'] as const) {
      const map = maps?.[name];
      if (!map) continue;
      for (const layer of map.getStyle()?.layers ?? []) {
        if (layer.id.startsWith('territory-')) {
          map.setLayoutProperty(layer.id, 'visibility', 'none');
        }
      }
    }
  });
  await waitForMapsIdle(page);
}

test('@m1 main map and inset render land and dash pixels', async ({ page, isMobile }) => {
  const data = loadSampleData();
  requireIslandIds(data, [...REQUIRED_INSET_ISLAND_IDS, ...REQUIRED_MAIN_ISLAND_IDS, HUANGWEI_ID]);
  await page.goto(viewPath(isMobile));
  await expect(page.getByTestId('map-view')).toBeVisible();
  await expect(page.getByTestId('scs-inset')).toBeVisible();
  await waitForMapsIdle(page);
  await isolateBasemapPixels(page);

  const points: PageSamplePoint[] = [
    taiwanLand(data, 'main'),
    { label: 'main 海南 land', map: 'main', lngLat: data.hainan, expect: 'land' },
    { label: 'main 四川 land', map: 'main', lngLat: data.sichuan, expect: 'land' },
    taiwanLand(data, 'inset'),
    { label: 'inset 海南 land', map: 'inset', lngLat: data.hainan, expect: 'land' },
    ...insetDashPoints(data),
    ...islandDotPoints(data.islands, MAIN_DEFAULT_VIEW_EXCLUDED_ISLAND_IDS),
  ];

  const requireChecked = ['main 四川 land', 'inset 海南 land', 'inset 台湾 land'];
  if (!isMobile) requireChecked.push('main 台湾 land');
  requireChecked.push(...requiredIslandDotLabels(isMobile));
  await expectRendered(page, points, requireChecked, 5);
  expect(await page.getByTestId('map-view').getAttribute('data-map-error')).toBeNull();
});

test('@m1 黄尾屿 dot is checked apart from 钓鱼岛 at a separating zoom (no skip)', async ({
  page,
}) => {
  const data = loadSampleData();
  requireIslandIds(data, [HUANGWEI_ID, DIAOYU_ID]);
  await page.goto(huangweiViewPath());
  await expect(page.getByTestId('map-view')).toBeVisible();
  await expect(page.getByTestId('scs-inset')).toHaveCount(0);
  await waitForMapsIdle(page, ['main']);

  const separation = await mainPixelDistance(
    page,
    islandSample(data, HUANGWEI_ID).lngLat,
    islandSample(data, DIAOYU_ID).lngLat,
  );
  console.log(
    `黄尾屿–钓鱼岛 main z${HUANGWEI_VIEW_ZOOM} 屏幕距离 ${separation.toFixed(1)} px（${test.info().project.name}）`,
  );
  expect(separation).toBeGreaterThanOrEqual(HUANGWEI_MIN_SEPARATION_PX);

  const points = huangweiDotPoints(data);
  await expectRendered(
    page,
    points,
    points.map((point) => point.label),
    0,
  );
  expect(await page.getByTestId('map-view').getAttribute('data-map-error')).toBeNull();
});

test('@m1 黄尾屿 check fails when its dot is missing', async ({ page }) => {
  const data = loadSampleData();
  // 数据里缺黄尾屿：requireIslandIds 必须失败。
  const withoutHuangwei: SampleData = {
    ...data,
    islands: data.islands.filter((island) => island.id !== HUANGWEI_ID),
  };
  expect(() => requireIslandIds(withoutHuangwei, [HUANGWEI_ID])).toThrow();

  // 渲染里缺黄尾屿：过滤掉该圆点后，黄尾屿采样必须被检查且失败，钓鱼岛照常通过。
  await page.goto(huangweiViewPath());
  await expect(page.getByTestId('map-view')).toBeVisible();
  await expect(page.getByTestId('scs-inset')).toHaveCount(0);
  await waitForMapsIdle(page, ['main']);
  await page.evaluate((id: string) => {
    const main = (window as unknown as { __chmMaps?: MapsHook }).__chmMaps?.main as
      (ChmMapLike & { setFilter(layer: string, filter: unknown): void }) | undefined;
    if (!main) throw new Error('main map missing');
    main.setFilter('island-point', ['!=', ['get', 'id'], id]);
  }, HUANGWEI_ID);
  await waitForMapsIdle(page, ['main']);

  const points = huangweiDotPoints(data);
  const [huangweiLabel, diaoyuLabel] = points.map((point) => point.label);
  let last: SampleResult[] = [];
  await expect
    .poll(
      async () => {
        last = await samplePixels(page, points);
        return last.map((result) => `${result.label}:${result.skipped}:${result.ok}`);
      },
      { timeout: 15_000, intervals: [250, 500, 1000] },
    )
    .toEqual([`${huangweiLabel}:false:false`, `${diaoyuLabel}:false:true`]);
});

test('@m1 render check fails when one basemap tile is empty', async ({ page, isMobile }) => {
  const data = loadSampleData();
  // Tile zoom = floor of the view zoom (2.8 mobile / 3.5 desktop): z2 mobile, z3 desktop.
  const tileZ = isMobile ? 2 : 3;
  const tile = await findTileByteRange(data.sichuan, tileZ);
  let emptied = 0;
  await page.route('**/data/core/basemap.pmtiles', async (route) => {
    if (!rangeOverlaps(route.request().headers()['range'], tile)) {
      await route.continue();
      return;
    }
    // Do NOT abort the request: MapLibre treats a failed z3 desktop / z2 mobile
    // tile as "errored" and falls back to its already loaded parent, so the
    // province still renders land at lower zoom and the negative test cannot fail.
    // Fulfilling the range with an empty gzip vector tile keeps the tile "loaded"
    // but empty. On desktop (z3) the tile 3/6/3 covers 90-135°E/0-41°N; on mobile
    // (z2) the tile 2/3/1 covers 90-180°E/0-66.5°N. That entire square renders as
    // sea (the WebKit symptom under test).
    const response = await route.fetch();
    const body = gzipSync(Buffer.alloc(0));
    emptied += 1;
    await route.fulfill({
      status: 206,
      headers: {
        ...response.headers(),
        'content-length': String(body.length),
      },
      body,
    });
  });

  await page.goto(viewPath(isMobile));
  await expect(page.getByTestId('map-view')).toBeVisible();
  await waitForMapsIdle(page);
  await isolateBasemapPixels(page);

  const points: PageSamplePoint[] = [
    { label: 'main 四川 land', map: 'main', lngLat: data.sichuan, expect: 'land' },
    { label: 'main 西藏 land', map: 'main', lngLat: data.tibet, expect: 'land' },
  ];

  let last: SampleResult[] = [];
  await expect
    .poll(
      async () => {
        last = await samplePixels(page, points);
        const sichuan = last.find((result) => result.label === 'main 四川 land');
        return sichuan ? !sichuan.skipped : false;
      },
      { timeout: 10_000, intervals: [250, 500, 1000] },
    )
    .toBe(true);

  const sichuan = last.find((result) => result.label === 'main 四川 land');
  expect(sichuan?.skipped, 'main 四川 land must be checked').toBe(false);
  expect(sichuan?.ok, `main 四川 land must fail when the z${tileZ} tile is empty`).toBe(false);
  const tibet = last.find((result) => result.label === 'main 西藏 land');
  expect(tibet?.skipped, 'main 西藏 land must be checked').toBe(false);
  expect(tibet?.ok, 'main 西藏 land must still render').toBe(true);
  expect(emptied).toBeGreaterThanOrEqual(1);
});

test('@m1 render check fails when the inset basemap source is removed', async ({
  page,
  isMobile,
}) => {
  const data = loadSampleData();
  await page.goto(viewPath(isMobile));
  await expect(page.getByTestId('map-view')).toBeVisible();
  await expect(page.getByTestId('scs-inset')).toBeVisible();
  await waitForMapsIdle(page);
  await isolateBasemapPixels(page);

  await page.evaluate(() => {
    const inset = (window as unknown as { __chmMaps?: MapsHook }).__chmMaps?.inset;
    if (!inset) throw new Error('inset map missing');
    const style = inset.getStyle();
    if (!style) throw new Error('inset style missing');
    for (const layer of [...style.layers]) {
      if (layer.source === 'basemap') inset.removeLayer(layer.id);
    }
    if (inset.getSource('basemap')) inset.removeSource('basemap');
  });
  await page
    .waitForFunction(() => {
      const inset = (window as unknown as { __chmMaps?: MapsHook }).__chmMaps?.inset;
      return Boolean(inset && inset.loaded() && !inset.isMoving());
    })
    .catch(() => undefined);
  await page.evaluate(
    () =>
      new Promise<void>((done) => {
        requestAnimationFrame(() => requestAnimationFrame(() => done()));
      }),
  );

  const points: PageSamplePoint[] = [
    { label: 'main 四川 land', map: 'main', lngLat: data.sichuan, expect: 'land' },
    { label: 'inset 海南 land', map: 'inset', lngLat: data.hainan, expect: 'land' },
    ...insetDashPoints(data),
  ];

  let last: SampleResult[] = [];
  await expect
    .poll(
      async () => {
        last = await samplePixels(page, points);
        return failureStrings(last);
      },
      { timeout: 15_000, intervals: [250, 500, 1000] },
    )
    .not.toEqual([]);
  const mainSichuan = last.find((result) => result.label === 'main 四川 land');
  expect(mainSichuan?.skipped, 'main 四川 land must be checked').toBe(false);
  expect(mainSichuan?.ok, 'main 四川 land must still render').toBe(true);
  const insetHainan = last.find((result) => result.label === 'inset 海南 land');
  expect(insetHainan?.ok, 'inset 海南 land must fail after source removal').toBe(false);
});

test('@m1 island dot check fails when the island-point layer is removed', async ({
  page,
  isMobile,
}) => {
  const data = loadSampleData();
  requireIslandIds(data, [...REQUIRED_INSET_ISLAND_IDS, ...REQUIRED_MAIN_ISLAND_IDS]);
  await page.goto(viewPath(isMobile));
  await expect(page.getByTestId('map-view')).toBeVisible();
  await expect(page.getByTestId('scs-inset')).toBeVisible();
  await waitForMapsIdle(page);
  await isolateBasemapPixels(page);

  await page.evaluate(() => {
    const maps = (window as unknown as { __chmMaps?: MapsHook }).__chmMaps;
    for (const name of ['main', 'inset'] as const) {
      const map = maps?.[name];
      if (!map) throw new Error(`${name} map missing`);
      map.removeLayer('island-point');
    }
  });
  await page
    .waitForFunction(() => {
      const maps = (window as unknown as { __chmMaps?: MapsHook }).__chmMaps;
      const main = maps?.main;
      const inset = maps?.inset;
      return Boolean(
        main && inset && main.loaded() && inset.loaded() && !main.isMoving() && !inset.isMoving(),
      );
    })
    .catch(() => undefined);
  await page.evaluate(
    () =>
      new Promise<void>((done) => {
        requestAnimationFrame(() => requestAnimationFrame(() => done()));
      }),
  );

  const points: PageSamplePoint[] = [
    ...islandDotPoints(data.islands),
    { label: 'main 四川 land', map: 'main', lngLat: data.sichuan, expect: 'land' },
  ];

  let last: SampleResult[] = [];
  await expect
    .poll(
      async () => {
        last = await samplePixels(page, points);
        return failureStrings(last);
      },
      { timeout: 15_000, intervals: [250, 500, 1000] },
    )
    .not.toEqual([]);

  for (const label of requiredIslandDotLabels(isMobile)) {
    const result = last.find((sample) => sample.label === label);
    expect(result, `${label} must be checked`).toBeDefined();
    expect(result?.skipped, `${label} must be checked`).toBe(false);
    expect(result?.ok, `${label} must fail after island-point removal`).toBe(false);
  }
  const mainSichuan = last.find((result) => result.label === 'main 四川 land');
  expect(mainSichuan?.skipped, 'main 四川 land must be checked').toBe(false);
  expect(mainSichuan?.ok, 'main 四川 land must still render').toBe(true);
});
