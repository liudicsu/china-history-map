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

export interface YearClampInfo {
  requestedYear: number;
  clampedYear: number;
}

/**
 * TR-198 (P1-2)：当 URL 显式传入 ?t=<year> 且超出 YEAR_RANGE（907–1368）被夹紧时，
 * 返回原始请求年份与夹紧后目标年份；未传或已在范围内返回 null。
 */
export function parseYearClampInfo(search: string): YearClampInfo | null {
  const raw = new URLSearchParams(search).get('t');
  const value = raw?.trim() ?? '';
  if (!/^-?\d+$/.test(value)) return null;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return null;
  const clamped = Math.min(YEAR_RANGE[1], Math.max(YEAR_RANGE[0], parsed));
  if (clamped === parsed) return null;
  return { requestedYear: parsed, clampedYear: clamped };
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
  const params = new URLSearchParams(search);
  const raw = (params.get('entity') ?? params.get('sel'))?.trim() ?? '';
  if (!raw) return null;
  if (!/^unit:[A-Za-z0-9_.:-]+$/.test(raw)) return null;
  return raw;
}

export function withEntityParam(search: string, entityId: string | null): string {
  // 关闭实体面板时同步清除兼容参数 sel=，避免刷新或前进/后退再次弹出面板。
  if (entityId === null) return withQueryParams(search, { entity: null, sel: null });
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

/** App modes (DESIGN §3.2 / §3.9). */
export type AppMode = 'place' | 'period' | 'story' | 'route' | 'compare';

const APP_MODES = new Set<AppMode>(['place', 'period', 'story', 'route', 'compare']);

export function parseModeParam(search: string): AppMode | null {
  const raw = new URLSearchParams(search).get('m')?.trim() ?? '';
  if (!raw || !APP_MODES.has(raw as AppMode)) return null;
  return raw as AppMode;
}

export function withModeParam(search: string, mode: AppMode | null): string {
  return withQueryParams(search, { m: mode });
}

/** Story id without `story:` prefix (URL `story=`). */
export function parseStoryParam(search: string, knownIds?: ReadonlySet<string>): string | null {
  const raw = new URLSearchParams(search).get('story')?.trim() ?? '';
  if (!raw) return null;
  if (knownIds && !knownIds.has(raw)) return null;
  return raw;
}

/** 1-based chapter index from URL `ch=`. */
export function parseChapterParam(search: string): number | null {
  const raw = new URLSearchParams(search).get('ch')?.trim() ?? '';
  if (!/^\d+$/.test(raw)) return null;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1) return null;
  return value;
}

export function withStoryParams(
  search: string,
  storyId: string | null,
  chapter: number | null,
): string {
  return withQueryParams(search, {
    story: storyId && storyId.trim() !== '' ? storyId.trim() : null,
    ch: chapter === null ? null : String(chapter),
  });
}

export function replaceStoryInLocation(
  storyId: string | null,
  chapter: number | null,
  loc: Pick<Location, 'pathname' | 'search' | 'hash'> = window.location,
  historyRef: Pick<History, 'replaceState'> = window.history,
): string {
  const next = `${loc.pathname}${withStoryParams(loc.search, storyId, chapter)}${loc.hash}`;
  historyRef.replaceState(null, '', next);
  return next;
}

/** Compare-mode B year (`tB=`). Defaults to A+100 clamped when absent — callers may override. */
export function parseCompareBYearParam(
  search: string,
  yearA: number = parseYearParam(search),
): number {
  const raw = new URLSearchParams(search).get('tB');
  const value = raw?.trim() ?? '';
  if (!/^-?\d+$/.test(value)) {
    const fallback = yearA + 100;
    return Math.min(YEAR_RANGE[1], Math.max(YEAR_RANGE[0], fallback));
  }
  const parsed = Number(value);
  return Math.min(YEAR_RANGE[1], Math.max(YEAR_RANGE[0], parsed));
}

export type CompareSubMode = 'swipe' | 'side' | 'ghost' | 'diff';

const COMPARE_SUB_MODES = new Set<CompareSubMode>(['swipe', 'side', 'ghost', 'diff']);

export function parseCompareSubModeParam(search: string): CompareSubMode {
  const raw = new URLSearchParams(search).get('cmp')?.trim() ?? '';
  if (COMPARE_SUB_MODES.has(raw as CompareSubMode)) return raw as CompareSubMode;
  return 'swipe';
}

/** Swipe handle position in [0, 1]; default 0.5. */
export function parseComparePosParam(search: string): number {
  const raw = new URLSearchParams(search).get('pos')?.trim() ?? '';
  // 缺失或空串（?pos=）时 Number('') === 0，须显式回落到默认 0.5。
  if (raw === '') return 0.5;
  const n = Number(raw);
  if (!Number.isFinite(n)) return 0.5;
  return Math.min(1, Math.max(0, n));
}

export function withCompareParams(
  search: string,
  opts: {
    tB?: number | null;
    cmp?: CompareSubMode | null;
    pos?: number | null;
  },
): string {
  return withQueryParams(search, {
    tB: opts.tB === null || opts.tB === undefined ? null : String(opts.tB),
    cmp: opts.cmp ?? null,
    pos: opts.pos === null || opts.pos === undefined ? null : String(Number(opts.pos.toFixed(3))),
  });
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

/** Route mode deep-link params (DESIGN §3.9: rf, rt, rmode, ry). */
export interface RouteUrlParams {
  rf: string | null;
  rt: string | null;
  rmode: string | null;
  ry: number[];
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

export function withRouteParams(
  search: string,
  opts: {
    rf?: string | null;
    rt?: string | null;
    rmode?: string | null;
    ry?: number[] | null;
  },
): string {
  return withQueryParams(search, {
    rf: opts.rf ?? null,
    rt: opts.rt ?? null,
    rmode: opts.rmode ?? null,
    ry: opts.ry && opts.ry.length > 0 ? opts.ry.join(',') : null,
  });
}

export type UrlEntitySyncAction =
  { type: 'open'; entityId: string } | { type: 'close' } | { type: 'noop' };

/**
 * TR-207 (P1-2)：根据 URL entity 参数与 urlEpoch 变化计算 EntityPanel 动作。
 * 仅在 urlEpoch 变化（如 popstate 前进/后退）且新 URL 不含 entity= 时关闭已打开面板，
 * 避免误关用户点击地图打开且未改变 urlEpoch 的面板。
 */
export function resolveUrlEntitySyncAction(params: {
  urlEntityId: string | null;
  epochChanged: boolean;
  entityOpen: boolean;
}): UrlEntitySyncAction {
  if (params.urlEntityId) {
    return { type: 'open', entityId: params.urlEntityId };
  }
  if (params.epochChanged && params.entityOpen) {
    return { type: 'close' };
  }
  return { type: 'noop' };
}
