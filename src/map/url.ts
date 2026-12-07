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

type QueryUpdates = Record<string, string | null>;

/** Update/remove query keys while preserving other params' original spelling. */
export function withQueryParams(search: string, updates: QueryUpdates): string {
  const raw = search.startsWith('?') ? search.slice(1) : search;
  const parts = raw === '' ? [] : raw.split('&').filter((part) => part !== '');
  const seen = new Set<string>();
  const next: string[] = [];
  for (const part of parts) {
    const eq = part.indexOf('=');
    const key = eq === -1 ? part : part.slice(0, eq);
    if (!(key in updates)) {
      next.push(part);
      continue;
    }
    if (seen.has(key)) continue;
    seen.add(key);
    const value = updates[key];
    if (value !== null) next.push(`${key}=${value}`);
  }
  for (const [key, value] of Object.entries(updates)) {
    if (seen.has(key) || value === null) continue;
    next.push(`${key}=${value}`);
  }
  return next.length === 0 ? '' : `?${next.join('&')}`;
}

export function parseYearParam(search: string): number {
  const raw = new URLSearchParams(search).get('t');
  const value = raw?.trim() ?? '';
  if (!/^-?\d+$/.test(value)) return DEFAULT_YEAR;
  const parsed = Number(value);
  return Math.min(YEAR_RANGE[1], Math.max(YEAR_RANGE[0], parsed));
}

/** Write `t=` while keeping other query params and their original spelling (e.g. `c=105,35`). */
export function withYearParam(search: string, year: number): string {
  return withQueryParams(search, { t: String(year) });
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

export function parseViewParams(search: string): ViewParams {
  const params = new URLSearchParams(search);
  const rawZoom = parseFiniteNumber(params.get('z'));
  const zoom =
    rawZoom === null ? DEFAULT_VIEW.zoom : Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, rawZoom));
  return { center: parseCenter(params.get('c')), zoom };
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

export function parseLessonParam(search: string, knownIds: ReadonlySet<string>): string | null {
  const raw = new URLSearchParams(search).get('lesson');
  if (raw === null) return null;
  const value = raw.trim();
  if (value === '' || !knownIds.has(value)) return null;
  return value;
}

export function withLessonParam(search: string, id: string | null): string {
  const trimmed = id?.trim() ?? '';
  return withQueryParams(search, { lesson: trimmed === '' ? null : trimmed });
}

export function replaceLessonInLocation(
  id: string | null,
  loc: Pick<Location, 'pathname' | 'search' | 'hash'> = window.location,
  historyRef: Pick<History, 'replaceState'> = window.history,
): string {
  const next = `${loc.pathname}${withLessonParam(loc.search, id)}${loc.hash}`;
  historyRef.replaceState(null, '', next);
  return next;
}

/** M2 2.8 — open EntityPanel by unit id (`entity=unit:hvd_…`). */
export function parseEntityParam(search: string): string | null {
  const raw = new URLSearchParams(search).get('entity')?.trim() ?? '';
  if (!raw) return null;
  if (!/^unit:[A-Za-z0-9_.:-]+$/.test(raw)) return null;
  return raw;
}

export function withEntityParam(search: string, entityId: string | null): string {
  return withQueryParams(search, { entity: entityId });
}

export function replaceEntityInLocation(
  entityId: string | null,
  loc: Pick<Location, 'pathname' | 'search' | 'hash'> = window.location,
  historyRef: Pick<History, 'replaceState'> = window.history,
): string {
  const next = `${loc.pathname}${withEntityParam(loc.search, entityId)}${loc.hash}`;
  historyRef.replaceState(null, '', next);
  return next;
}
