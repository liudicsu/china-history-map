import { withQueryParams, YEAR_RANGE, type ViewParams, type RouteUrlParams } from './url';

const MIN_ZOOM = 0;
const MAX_ZOOM = 22;
const MIN_LON = -180;
const MAX_LON = 180;
const MIN_LAT = -85;
const MAX_LAT = 85;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function formatNumber(value: number, maxDecimals: number): string {
  const fixed = value.toFixed(maxDecimals);
  return fixed.replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
}

function formatCenter(lon: number, lat: number): string {
  return `${formatNumber(lon, 5)},${formatNumber(lat, 5)}`;
}

function formatZoom(zoom: number): string {
  return formatNumber(zoom, 2);
}

export function withViewParams(search: string, view: ViewParams): string {
  const lon = clamp(view.center[0], MIN_LON, MAX_LON);
  const lat = clamp(view.center[1], MIN_LAT, MAX_LAT);
  const zoom = clamp(view.zoom, MIN_ZOOM, MAX_ZOOM);
  return withQueryParams(search, {
    c: formatCenter(lon, lat),
    z: formatZoom(zoom),
  });
}

export function replaceViewInLocation(
  view: ViewParams,
  loc: Pick<Location, 'pathname' | 'search' | 'hash'> = window.location,
  historyRef: Pick<History, 'replaceState'> = window.history,
): string {
  const next = `${loc.pathname}${withViewParams(loc.search, view)}${loc.hash}`;
  historyRef.replaceState(null, '', next);
  return next;
}

/** `terrain=1` enables 3D terrain on load (DESIGN §10 / TASKS 4.1). */
export function parseTerrainParam(search: string): boolean {
  const raw = new URLSearchParams(search).get('terrain');
  return raw === '1' || raw === 'true';
}

export function replaceTerrainInLocation(enabled: boolean): void {
  const next = withQueryParams(window.location.search, {
    terrain: enabled ? '1' : null,
  });
  const url = `${window.location.pathname}${next}${window.location.hash}`;
  window.history.replaceState(window.history.state, '', url);
}

const ROUTE_TRAVELERS = new Set(['official', 'courier', 'merchant', 'grain-barge', 'army']);

export function parseRouteParams(search: string): RouteUrlParams {
  const params = new URLSearchParams(search);
  const rf = params.get('rf')?.trim() || null;
  const rt = params.get('rt')?.trim() || null;
  const rawMode = params.get('rmode')?.trim() || '';
  const rmode = ROUTE_TRAVELERS.has(rawMode) ? rawMode : null;
  const rawRy = params.get('ry')?.trim() || '';
  const ry = rawRy
    ? rawRy
        .split(',')
        .map((part) => Number(part.trim()))
        .filter((n) => Number.isInteger(n) && n >= YEAR_RANGE[0] && n <= YEAR_RANGE[1])
    : [];
  return { rf, rt, rmode, ry };
}
