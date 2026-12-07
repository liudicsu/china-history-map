/**
 * 开封府 bbox for compare·diff accept (TASKS M3 3.5).
 * Uses sourced 附郭治所 + settlement:kaifeng coords (Wikidata Q208471 P625) —
 * envelope around those seats, not invented prefecture polygons.
 */

/** Sourced seats (unit-index / places.yaml): 浚仪·祥符·开封县治所与 settlement:kaifeng. */
export const KAIFENG_SEATS = [
  { lng: 114.34333, lat: 34.78548, source: 'unit:hvd_44315/44316/44323 seat' },
  { lng: 114.345, lat: 34.795, source: 'settlement:kaifeng places.yaml Q208471#P625' },
] as const;

/** Half-width degrees around 附郭坐封 — covers 开封府近畿县治所，非新绘府界. */
const PAD_DEG = 0.45;

export type BBox = [west: number, south: number, east: number, north: number];

/** 附郭坐封包盒（开封府 bbox 本票定义）. */
export function kaifengFuBbox(padDeg: number = PAD_DEG): BBox {
  const lngs = KAIFENG_SEATS.map((s) => s.lng);
  const lats = KAIFENG_SEATS.map((s) => s.lat);
  const west = Math.min(...lngs) - padDeg;
  const east = Math.max(...lngs) + padDeg;
  const south = Math.min(...lats) - padDeg;
  const north = Math.max(...lats) + padDeg;
  return [west, south, east, north];
}

export function pointInBbox(lng: number, lat: number, bbox: BBox): boolean {
  const [w, s, e, n] = bbox;
  return lng >= w && lng <= e && lat >= s && lat <= n;
}
