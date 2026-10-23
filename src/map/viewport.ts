export type Bounds = { west: number; south: number; east: number; north: number };

// DESIGN §17 C2: the 南海诸岛 inset is shown when the viewport covers the China land
// bbox 73–135°E, 18–54°N by >= 60% (inset placed bottom-right).
export const CHINA_BBOX = { west: 73, south: 18, east: 135, north: 54 } as const;

export const INSET_COVERAGE_THRESHOLD = 0.6;

// DATA §1.2 南海诸岛附图 row: separate MapLibre instance, fixed extent about 105–125°E, 3–25°N.
export const SCS_INSET_BOUNDS: [[number, number], [number, number]] = [
  [105, 3],
  [125, 25],
];

const MAX_LAT = 85.051129;
const DEG_TO_RAD = Math.PI / 180;

function phi(latDeg: number): number {
  const lat = Math.min(Math.max(latDeg, -MAX_LAT), MAX_LAT);
  return Math.log(Math.tan(Math.PI / 4 + (lat * DEG_TO_RAD) / 2));
}

function lngToX(lngDeg: number, worldSize: number): number {
  return ((lngDeg + 180) / 360) * worldSize;
}

function xToLng(x: number, worldSize: number): number {
  return (x / worldSize) * 360 - 180;
}

function latFromY(y: number, worldSize: number): number {
  const t = Math.PI * (1 - (2 * y) / worldSize);
  return (2 * Math.atan(Math.exp(t)) - Math.PI / 2) / DEG_TO_RAD;
}

export function viewportBounds(
  center: [number, number],
  zoom: number,
  widthPx: number,
  heightPx: number,
  tileSize = 512,
): Bounds {
  const worldSize = tileSize * Math.pow(2, zoom);
  const centerX = lngToX(center[0], worldSize);
  const centerY = ((1 - phi(center[1]) / Math.PI) / 2) * worldSize;
  const west = xToLng(centerX - widthPx / 2, worldSize);
  const east = xToLng(centerX + widthPx / 2, worldSize);
  const north = Math.min(MAX_LAT, Math.max(-MAX_LAT, latFromY(centerY - heightPx / 2, worldSize)));
  const south = Math.min(MAX_LAT, Math.max(-MAX_LAT, latFromY(centerY + heightPx / 2, worldSize)));
  return { west, south, east, north };
}

export function bboxCoverage(view: Bounds, bbox: Bounds): number {
  const overlapLeft = Math.max(view.west, bbox.west);
  const overlapRight = Math.min(view.east, bbox.east);
  const overlapBottom = Math.max(view.south, bbox.south);
  const overlapTop = Math.min(view.north, bbox.north);
  const overlapWidth = overlapRight - overlapLeft;
  const overlapHeight = phi(overlapTop) - phi(overlapBottom);
  const bboxWidth = bbox.east - bbox.west;
  const bboxHeight = phi(bbox.north) - phi(bbox.south);
  if (overlapWidth <= 0 || overlapHeight <= 0 || bboxWidth <= 0 || bboxHeight <= 0) return 0;
  return (overlapWidth * overlapHeight) / (bboxWidth * bboxHeight);
}

export function shouldShowScsInset(view: Bounds): boolean {
  return bboxCoverage(view, CHINA_BBOX) >= INSET_COVERAGE_THRESHOLD;
}
