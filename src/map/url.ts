export type ViewParams = { center: [number, number]; zoom: number };

export const DEFAULT_VIEW: ViewParams = {
  center: [105, 35],
  zoom: 3.5,
};

const MIN_ZOOM = 0;
const MAX_ZOOM = 22;
const MIN_LON = -180;
const MAX_LON = 180;
const MIN_LAT = -85;
const MAX_LAT = 85;

function parseFiniteNumber(raw: string | null): number | null {
  if (raw === null) return null;
  const value = raw.trim();
  if (value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function parseCenter(raw: string | null): [number, number] {
  if (raw === null) return [DEFAULT_VIEW.center[0], DEFAULT_VIEW.center[1]];
  const parts = raw.split(',');
  if (parts.length !== 2) return [DEFAULT_VIEW.center[0], DEFAULT_VIEW.center[1]];
  const lon = parseFiniteNumber(parts[0]);
  const lat = parseFiniteNumber(parts[1]);
  if (lon === null || lat === null) return [DEFAULT_VIEW.center[0], DEFAULT_VIEW.center[1]];
  if (lon < MIN_LON || lon > MAX_LON || lat < MIN_LAT || lat > MAX_LAT) {
    return [DEFAULT_VIEW.center[0], DEFAULT_VIEW.center[1]];
  }
  return [lon, lat];
}

// Default chosen so that the TASKS M1 inset case is the landing view; PR11 will
// replace this with store-driven URL sync.
export function parseViewParams(search: string): ViewParams {
  const params = new URLSearchParams(search);
  const rawZoom = parseFiniteNumber(params.get('z'));
  const zoom =
    rawZoom === null ? DEFAULT_VIEW.zoom : Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, rawZoom));
  return { center: parseCenter(params.get('c')), zoom };
}
