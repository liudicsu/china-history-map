/**
 * Territorial-sea base points transcribed from PRC government baseline
 * declarations (DATA §1.3, B3). Pure helpers shared by
 * scripts/validate/baselines.ts and, from M1 on, scripts/validate/basemap.ts.
 */
import { join } from 'node:path';
import { ROOT_DIR, isRecord, parseDataFileResult } from './io';
import type { Issue } from './issues';

export interface BasePoint {
  seq: number;
  name: string;
  nameUn?: string;
  latDM: string;
  lonDM: string;
  lat: number;
  lon: number;
  raw: string;
  note?: string;
}

export interface BaselineGroup {
  id: string;
  name: string;
  pointCount: number;
  closed: boolean;
  points: BasePoint[];
}

export interface BaselineDeclaration {
  id: string;
  title: string;
  date: string;
  url: string;
  sha256: string;
  status?: 'pending';
  groups: BaselineGroup[];
}

export interface BaselineFeature {
  id: string;
  name: string;
  baselinePoint: boolean;
  verified: boolean;
  verifyNote?: string;
  lat?: number;
  lon?: number;
  source?: string;
}

export interface BaselinesFile {
  declarations: BaselineDeclaration[];
  features: BaselineFeature[];
}

/**
 * Point counts read off the original declaration texts (not off the YAML), so
 * the gate never compares the YAML with itself. Key: `<declaration>/<group>`.
 */
export const EXPECTED_POINT_COUNTS: Readonly<Record<string, number>> = {
  'prc-1996-baselines/mainland': 49,
  'prc-1996-baselines/xisha': 28,
  'prc-2012-diaoyu-baselines/diaoyu': 12,
  'prc-2012-diaoyu-baselines/chiwei': 5,
};

/** Declarations whose coordinates may be transcribed in this repo. */
export const ALLOWED_DECLARATIONS = new Set(['prc-1996-baselines', 'prc-2012-diaoyu-baselines']);

export const BASELINES_FILE = join('data-src', 'basemap', 'baselines.yaml');

/** Parse "北纬25°44.1′" / "东经123°27.5′" into decimal degrees. */
export function parseDM(text: string): number | null {
  const match = /^(?:北纬|东经)(\d{1,3})°(\d{2})\.(\d)′$/.exec(text);
  if (!match) return null;
  const minutes = Number(match[2]) + Number(match[3]) / 10;
  if (minutes >= 60) return null;
  return Number(match[1]) + minutes / 60;
}

const EARTH_RADIUS_M = 6_371_008.8;

export function distanceMeters(a: [number, number], b: [number, number]): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const [lon1, lat1] = a.map(toRad) as [number, number];
  const [lon2, lat2] = b.map(toRad) as [number, number];
  const h =
    Math.sin((lat2 - lat1) / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin((lon2 - lon1) / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

function pointInRing(point: [number, number], ring: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > point[1] !== yj > point[1] && point[0] < ((xj - xi) * (point[1] - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

/** Approximate distance from a point to a segment (equirectangular, fine at < 1 km). */
function distanceToSegmentMeters(p: [number, number], a: [number, number], b: [number, number]): number {
  const k = Math.cos((p[1] * Math.PI) / 180);
  const ax = (a[0] - p[0]) * k;
  const ay = a[1] - p[1];
  const bx = (b[0] - p[0]) * k;
  const by = b[1] - p[1];
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2));
  const cx = a[0] + (b[0] - a[0]) * t;
  const cy = a[1] + (b[1] - a[1]) * t;
  return distanceMeters(p, [cx, cy]);
}

/**
 * True when `point` ([lon, lat]) lies inside the polygon (outer ring first,
 * then holes) or within `toleranceM` metres of its boundary.
 */
export function polygonContains(
  polygon: [number, number][][],
  point: [number, number],
  toleranceM = 50,
): boolean {
  const [outer, ...holes] = polygon;
  if (!outer || outer.length < 3) return false;
  const inside = pointInRing(point, outer) && !holes.some((hole) => pointInRing(point, hole));
  if (inside) return true;
  for (const ring of polygon) {
    for (let i = 0; i < ring.length; i += 1) {
      const a = ring[i];
      const b = ring[(i + 1) % ring.length];
      if (distanceToSegmentMeters(point, a, b) <= toleranceM) return true;
    }
  }
  return false;
}

/** Base points of `group` not covered by `polygon` (50 m tolerance). */
export function missingBasePoints(
  polygon: [number, number][][],
  group: Pick<BaselineGroup, 'points'>,
  toleranceM = 50,
): BasePoint[] {
  return group.points.filter((p) => !polygonContains(polygon, [p.lon, p.lat], toleranceM));
}

export function loadBaselines(rootDir: string = ROOT_DIR): { data?: BaselinesFile; issues: Issue[] } {
  const result = parseDataFileResult(join(rootDir, BASELINES_FILE), rootDir);
  if (result.issue) return { issues: [result.issue] };
  if (!isRecord(result.data)) {
    return { issues: [{ level: 'error', file: BASELINES_FILE, path: '$', message: '基点表必须是对象' }] };
  }
  return { data: result.data as unknown as BaselinesFile, issues: [] };
}

const HEX64 = /^[0-9a-f]{64}$/;
const OFFICIAL_URL = /^https:\/\/www\.(?:mfa|fmprc)\.gov\.cn\//;

export function checkBaselines(data: BaselinesFile): Issue[] {
  const issues: Issue[] = [];
  const file = BASELINES_FILE.split('\\').join('/');
  const err = (path: string, message: string) => issues.push({ level: 'error', file, path, message });
  const seen = new Set<string>();

  if (!Array.isArray(data.declarations)) {
    err('$.declarations', '缺少 declarations');
    return issues;
  }
  data.declarations.forEach((decl, di) => {
    const at = `$.declarations[${di}]`;
    if (!decl.title || !decl.date || !decl.id) err(at, '声明须有 id、title、date');
    if (typeof decl.url !== 'string' || !OFFICIAL_URL.test(decl.url)) err(`${at}.url`, '声明 URL 须为外交部原文页面');
    if (typeof decl.sha256 !== 'string' || !HEX64.test(decl.sha256)) err(`${at}.sha256`, '须记录原文页面 sha256');
    const groups = Array.isArray(decl.groups) ? decl.groups : [];
    if (decl.status === 'pending') {
      if (groups.length > 0) err(`${at}.groups`, 'pending 声明不得录入坐标');
      return;
    }
    if (!ALLOWED_DECLARATIONS.has(decl.id)) {
      err(at, `声明 ${decl.id} 未获准转录坐标（只录 1996、2012 两份声明）`);
    }
    groups.forEach((group, gi) => {
      const gat = `${at}.groups[${gi}]`;
      const key = `${decl.id}/${group.id}`;
      seen.add(key);
      const expected = EXPECTED_POINT_COUNTS[key];
      const points = Array.isArray(group.points) ? group.points : [];
      if (expected === undefined) err(gat, `未知基线组 ${key}`);
      else if (points.length !== expected) err(gat, `${key} 基点数 ${points.length}，原文为 ${expected}`);
      if (group.pointCount !== points.length) err(`${gat}.pointCount`, 'pointCount 与 points 数不一致');
      points.forEach((p, pi) => {
        const pat = `${gat}.points[${pi}]`;
        if (p.seq !== pi + 1) err(`${pat}.seq`, `序号应为 ${pi + 1}`);
        const lat = parseDM(p.latDM);
        const lon = parseDM(p.lonDM);
        if (lat === null || !p.latDM.startsWith('北纬')) err(`${pat}.latDM`, `无法解析 ${p.latDM}`);
        if (lon === null || !p.lonDM.startsWith('东经')) err(`${pat}.lonDM`, `无法解析 ${p.lonDM}`);
        if (lat !== null && Math.abs(lat - p.lat) > 1e-6) err(`${pat}.lat`, `lat 与原文度分不符（应为 ${lat.toFixed(6)}）`);
        if (lon !== null && Math.abs(lon - p.lon) > 1e-6) err(`${pat}.lon`, `lon 与原文度分不符（应为 ${lon.toFixed(6)}）`);
        const digits = (s: string) => s.replace(/[．]/g, '.').replace(/[^\d.]/g, '');
        if (typeof p.raw !== 'string' || !digits(p.raw).includes(digits(p.latDM)) || !digits(p.raw).includes(digits(p.lonDM))) {
          err(`${pat}.raw`, 'raw 原文行须包含该点度分');
        }
      });
    });
  });
  for (const key of Object.keys(EXPECTED_POINT_COUNTS)) {
    if (!seen.has(key)) err('$.declarations', `缺少基线组 ${key}`);
  }

  (Array.isArray(data.features) ? data.features : []).forEach((f, fi) => {
    const at = `$.features[${fi}]`;
    const hasCoords = f.lat !== undefined || f.lon !== undefined;
    if (f.verified !== true) {
      if (hasCoords) err(at, `${f.name} 未核实，不得填坐标`);
      if (!f.verifyNote?.includes('未核实')) err(`${at}.verifyNote`, 'verified: false 须写明“未核实”');
    } else if (!hasCoords || typeof f.source !== 'string' || f.source.length === 0) {
      err(at, `${f.name} verified: true 须有坐标与官方出处`);
    }
  });
  return issues;
}
