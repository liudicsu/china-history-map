import { MVP_RANGE } from '@/config';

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

/** TR-84：落地页改为唯一有辽、宋、夏本年实测面的 1111 年。 */
export const DEFAULT_YEAR = 1111;
// inclusive, = MVP_RANGE[0]..MVP_RANGE[1]-1 (derived from MVP_RANGE in '@/config')
export const YEAR_RANGE: readonly [number, number] = [MVP_RANGE[0], MVP_RANGE[1] - 1];

export function parseYearParam(search: string): number {
  const raw = new URLSearchParams(search).get('t');
  const value = raw?.trim() ?? '';
  if (!/^-?\d+$/.test(value)) return DEFAULT_YEAR;
  const parsed = Number(value);
  return Math.min(YEAR_RANGE[1], Math.max(YEAR_RANGE[0], parsed));
}

/** Write `t=` while keeping other query params and their original spelling (e.g. `c=105,35`). */
export function withYearParam(search: string, year: number): string {
  const raw = search.startsWith('?') ? search.slice(1) : search;
  const parts = raw === '' ? [] : raw.split('&').filter((part) => part !== '');
  let replaced = false;
  const next: string[] = [];
  for (const part of parts) {
    const key = part.split('=')[0];
    if (key !== 't') {
      next.push(part);
      continue;
    }
    if (replaced) continue;
    next.push(`t=${year}`);
    replaced = true;
  }
  if (!replaced) next.push(`t=${year}`);
  return `?${next.join('&')}`;
}

export function replaceYearInLocation(
  year: number,
  loc: Pick<Location, 'pathname' | 'search' | 'hash'> = window.location,
  historyRef: Pick<History, 'replaceState'> = window.history,
): string {
  const next = `${loc.pathname}${withYearParam(loc.search, year)}${loc.hash}`;
  historyRef.replaceState(null, '', next);
  return next;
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
