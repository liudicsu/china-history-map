/**
 * Territorial-sea base points transcribed from PRC government baseline
 * declarations (DATA §1.3, B3). Pure helpers shared by
 * scripts/validate/baselines.ts and, from M1 on, scripts/validate/basemap.ts.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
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
  retrieved?: string;
  snapshot?: string;
  status?: 'pending';
  crossCheck?: {
    url: string;
    sha256: string;
    text?: string;
    /** Committed copy of the deposited PDF; its sha256 must equal `sha256`. */
    pdf?: string;
    method?: string;
    result?: string;
    deposit?: string;
  };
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
  'prc-2024-huangyan-baselines/huangyan': 15,
};

/** Declarations whose coordinates may be transcribed in this repo. */
export const ALLOWED_DECLARATIONS = new Set([
  'prc-1996-baselines',
  'prc-2012-diaoyu-baselines',
  'prc-2024-huangyan-baselines',
]);

/**
 * Section boundaries used to compare the transcribed YAML with the archived
 * page snapshot and the UN deposited text. Key: `<declaration>/<group>`. An
 * empty end marker means "to the end of the document".
 */
export const SECTION_MARKERS: Record<
  string,
  { snapshot: [start: string, end: string]; un: [start: string, end: string] }
> = {
  'prc-1996-baselines/mainland': {
    snapshot: ['一、大陆领海', '二、西沙群岛'],
    un: ['adjacent to the mainland are composed', 'adjacent to the Xisha Islands'],
  },
  'prc-1996-baselines/xisha': {
    snapshot: ['二、西沙群岛', '将再行宣布'],
    un: ['adjacent to the Xisha Islands', 'will announce'],
  },
  'prc-2012-diaoyu-baselines/diaoyu': {
    snapshot: ['一、钓鱼岛', '二、赤尾屿'],
    un: ['一、钓鱼岛', '二、赤尾屿'],
  },
  'prc-2012-diaoyu-baselines/chiwei': {
    snapshot: ['二、赤尾屿', '相关附件'],
    un: ['二、赤尾屿', ''],
  },
  'prc-2024-huangyan-baselines/huangyan': {
    snapshot: ['黄岩岛的领海基线为', '相关附件'],
    un: ['黄岩岛的领海基线为', ''],
  },
};

export const BASELINES_FILE = join('data-src', 'basemap', 'baselines.yaml');

/** Parse "北纬25°44.1′" / "东经123°27.5′" into decimal degrees. */
export function parseDM(text: string): number | null {
  const match = /^(?:北纬|东经)(\d{1,3})°(\d{2})\.(\d)′$/.exec(text);
  if (!match) return null;
  const minutes = Number(match[2]) + Number(match[3]) / 10;
  if (minutes >= 60) return null;
  return Number(match[1]) + minutes / 60;
}

const NAMED_ENTITIES: Record<string, string> = {
  nbsp: ' ',
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
};

/** Plain text of an archived declaration page, one logical line joined by spaces. */
export function htmlToText(html: string): string {
  let text = html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi, '');

  // Strip tags before decoding entities so an encoded "&lt;" never turns into a fake tag.
  text = text.replace(/<[^>]*>/g, '\n');
  text = text.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]+);/gi, (entity, body: string) => {
    if (body.startsWith('#')) {
      const hex = body[1]?.toLowerCase() === 'x';
      const code = Number.parseInt(hex ? body.slice(2) : body.slice(1), hex ? 16 : 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : entity;
    }
    return NAMED_ENTITIES[body.toLowerCase()] ?? entity;
  });

  return text
    .replace(/\u3000/g, '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .join(' ');
}

const CN_DM =
  /北纬\s*(\d+)\s*[°。]\s*(\d+)\s*[．.]\s*(\d)\s*[′’´']\s*东经\s*(\d+)\s*[°。]\s*(\d+)\s*[．.]\s*(\d)\s*[′’´']/g;
const EN_DM = /(\d+)°\s*(\d+)\.(\d)'\s*N\s+(\d+)°\s*(\d+)\.(\d)'\s*E/g;

/**
 * All base points in a declaration text, normalized to the YAML's
 * `北纬DD°MM.M′ 东经DDD°MM.M′` notation and kept in source order.
 */
export function extractDMPairs(text: string): string[] {
  const found: { index: number; pair: string }[] = [];

  const collect = (pattern: RegExp) => {
    pattern.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(text)) !== null) {
      const [latD, latM, latT, lonD, lonM, lonT] = match.slice(1);
      found.push({
        index: match.index,
        pair: `北纬${latD}°${latM}.${latT}′ 东经${lonD}°${lonM}.${lonT}′`,
      });
    }
  };

  collect(CN_DM);
  collect(EN_DM);
  found.sort((a, b) => a.index - b.index);
  return found.map((item) => item.pair);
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
    if (
      yi > point[1] !== yj > point[1] &&
      point[0] < ((xj - xi) * (point[1] - yi)) / (yj - yi) + xi
    ) {
      inside = !inside;
    }
  }
  return inside;
}

/** Approximate distance from a point to a segment (equirectangular, fine at < 1 km). */
function distanceToSegmentMeters(
  p: [number, number],
  a: [number, number],
  b: [number, number],
): number {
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

export function loadBaselines(rootDir: string = ROOT_DIR): {
  data?: BaselinesFile;
  issues: Issue[];
} {
  const result = parseDataFileResult(join(rootDir, BASELINES_FILE), rootDir);
  if (result.issue) return { issues: [result.issue] };
  if (!isRecord(result.data)) {
    return {
      issues: [{ level: 'error', file: BASELINES_FILE, path: '$', message: '基点表必须是对象' }],
    };
  }
  return { data: result.data as unknown as BaselinesFile, issues: [] };
}

const HEX64 = /^[0-9a-f]{64}$/;
const OFFICIAL_URL = /^https:\/\/www\.(?:mfa|fmprc)\.gov\.cn\//;

export function checkBaselines(data: BaselinesFile): Issue[] {
  const issues: Issue[] = [];
  const file = BASELINES_FILE.split('\\').join('/');
  const err = (path: string, message: string) =>
    issues.push({ level: 'error', file, path, message });
  const seen = new Set<string>();

  if (!Array.isArray(data.declarations)) {
    err('$.declarations', '缺少 declarations');
    return issues;
  }
  data.declarations.forEach((decl, di) => {
    const at = `$.declarations[${di}]`;
    if (!decl.title || !decl.date || !decl.id) err(at, '声明须有 id、title、date');
    if (typeof decl.url !== 'string' || !OFFICIAL_URL.test(decl.url))
      err(`${at}.url`, '声明 URL 须为外交部原文页面');
    if (typeof decl.sha256 !== 'string' || !HEX64.test(decl.sha256))
      err(`${at}.sha256`, '须记录原文页面 sha256');
    const groups = Array.isArray(decl.groups) ? decl.groups : [];
    if (decl.status === 'pending') {
      if (groups.length > 0) err(`${at}.groups`, 'pending 声明不得录入坐标');
      return;
    }
    if (!ALLOWED_DECLARATIONS.has(decl.id)) {
      err(at, `声明 ${decl.id} 未获准转录坐标（只录 1996、2012、2024 三份声明）`);
    }
    groups.forEach((group, gi) => {
      const gat = `${at}.groups[${gi}]`;
      const key = `${decl.id}/${group.id}`;
      seen.add(key);
      const expected = EXPECTED_POINT_COUNTS[key];
      const points = Array.isArray(group.points) ? group.points : [];
      if (expected === undefined) err(gat, `未知基线组 ${key}`);
      else if (points.length !== expected)
        err(gat, `${key} 基点数 ${points.length}，原文为 ${expected}`);
      if (group.pointCount !== points.length)
        err(`${gat}.pointCount`, 'pointCount 与 points 数不一致');
      points.forEach((p, pi) => {
        const pat = `${gat}.points[${pi}]`;
        if (p.seq !== pi + 1) err(`${pat}.seq`, `序号应为 ${pi + 1}`);
        const lat = parseDM(p.latDM);
        const lon = parseDM(p.lonDM);
        if (lat === null || !p.latDM.startsWith('北纬')) err(`${pat}.latDM`, `无法解析 ${p.latDM}`);
        if (lon === null || !p.lonDM.startsWith('东经')) err(`${pat}.lonDM`, `无法解析 ${p.lonDM}`);
        if (lat !== null && Math.abs(lat - p.lat) > 1e-6)
          err(`${pat}.lat`, `lat 与原文度分不符（应为 ${lat.toFixed(6)}）`);
        if (lon !== null && Math.abs(lon - p.lon) > 1e-6)
          err(`${pat}.lon`, `lon 与原文度分不符（应为 ${lon.toFixed(6)}）`);
        const digits = (s: string) => s.replace(/[．]/g, '.').replace(/[^\d.]/g, '');
        if (
          typeof p.raw !== 'string' ||
          !digits(p.raw).includes(digits(p.latDM)) ||
          !digits(p.raw).includes(digits(p.lonDM))
        ) {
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
      if (!f.verifyNote?.includes('未核实'))
        err(`${at}.verifyNote`, 'verified: false 须写明“未核实”');
    } else if (!hasCoords || typeof f.source !== 'string' || f.source.length === 0) {
      err(at, `${f.name} verified: true 须有坐标与官方出处`);
    }
  });
  return issues;
}

export type BaselineReadFile = (path: string) => string | Buffer;

function expectedPairs(group: BaselineGroup): string[] {
  const pairs = group.points.map((point) => `${point.latDM} ${point.lonDM}`);
  if (group.closed && pairs.length > 0) pairs.push(pairs[0]);
  return pairs;
}

function sectionOf(
  text: string,
  markers: [start: string, end: string],
): { section?: string; problem?: string } {
  const [start, end] = markers;
  const startIndex = text.indexOf(start);
  if (startIndex < 0) return { problem: `未找到起始标记“${start}”` };
  if (end === '') return { section: text.slice(startIndex) };
  const endIndex = text.indexOf(end, startIndex + start.length);
  if (endIndex < 0) return { problem: `未找到结束标记“${end}”` };
  return { section: text.slice(startIndex, endIndex) };
}

function comparePairs(
  label: '快照' | '交存文本',
  path: string,
  expected: string[],
  actual: string[],
  err: (path: string, message: string) => void,
): void {
  if (actual.length !== expected.length) {
    err(path, `${label}基点序列数量 ${actual.length}，基点表为 ${expected.length}`);
  }
  const limit = Math.min(actual.length, expected.length);
  for (let i = 0; i < limit; i += 1) {
    if (actual[i] !== expected[i]) {
      err(path, `${label}基点序列第 ${i + 1} 点不一致：基点表 ${expected[i]}，原文 ${actual[i]}`);
      break;
    }
  }
}

function readText(readFile: BaselineReadFile, path: string): string {
  const bytes = readFile(path);
  return typeof bytes === 'string' ? bytes : bytes.toString('utf8');
}

/**
 * Offline comparison of the YAML with the archived HTML snapshots and the UN
 * deposited texts (B3). Coordinates are never trusted from the YAML alone.
 */
export function checkDeclarationTexts(
  data: BaselinesFile,
  rootDir: string = ROOT_DIR,
  readFile: BaselineReadFile = (path) => readFileSync(join(rootDir, path)),
): Issue[] {
  const issues: Issue[] = [];
  const file = BASELINES_FILE.split('\\').join('/');
  const err = (path: string, message: string) =>
    issues.push({ level: 'error', file, path, message });

  if (!Array.isArray(data.declarations)) {
    err('$.declarations', '缺少 declarations');
    return issues;
  }

  data.declarations.forEach((decl, di) => {
    if (decl.status === 'pending') return;
    const at = `$.declarations[${di}]`;
    const groups = Array.isArray(decl.groups) ? decl.groups : [];

    let snapshotText: string | undefined;
    if (!decl.snapshot) {
      err(`${at}.snapshot`, '非 pending 声明须记录快照路径（快照 sha256 的唯一依据）');
    } else {
      try {
        const bytes = readFile(decl.snapshot);
        const sha = createHash('sha256').update(bytes).digest('hex');
        if (sha !== decl.sha256) {
          err(`${at}.snapshot`, `快照 sha256 ${sha} 与记录值 ${decl.sha256} 不一致`);
        }
        snapshotText = htmlToText(typeof bytes === 'string' ? bytes : bytes.toString('utf8'));
      } catch {
        err(`${at}.snapshot`, `快照文件不存在或无法读取：${decl.snapshot}`);
      }
    }

    if (snapshotText !== undefined) {
      groups.forEach((group, gi) => {
        const key = `${decl.id}/${group.id}`;
        const markers = SECTION_MARKERS[key];
        if (!markers) {
          err(`${at}.groups[${gi}]`, `缺少基线组 ${key} 的快照分节标记`);
          return;
        }
        const { section, problem } = sectionOf(snapshotText, markers.snapshot);
        if (section === undefined) {
          err(`${at}.groups[${gi}]`, `快照${problem}`);
          return;
        }
        comparePairs(
          '快照',
          `${at}.groups[${gi}]`,
          expectedPairs(group),
          extractDMPairs(section),
          err,
        );
      });
    }

    const crossCheck = decl.crossCheck;
    if (!crossCheck) {
      err(`${at}.crossCheck`, '非 pending 声明须记录交存文本 URL、sha256 与 text');
      return;
    }
    if (typeof crossCheck.url !== 'string' || crossCheck.url.length === 0) {
      err(`${at}.crossCheck.url`, '须记录交存文本 URL');
    }
    if (typeof crossCheck.sha256 !== 'string' || !HEX64.test(crossCheck.sha256)) {
      err(`${at}.crossCheck.sha256`, '须记录交存文本 sha256（64 位十六进制）');
    }
    if (!crossCheck.pdf) {
      err(
        `${at}.crossCheck.pdf`,
        '非 pending 声明须提交交存 PDF 原件（fixture），其 sha256 须等于 crossCheck.sha256',
      );
    } else {
      try {
        const sha = createHash('sha256').update(readFile(crossCheck.pdf)).digest('hex');
        if (sha !== crossCheck.sha256) {
          err(
            `${at}.crossCheck.pdf`,
            `交存 PDF sha256 ${sha} 与记录值 ${crossCheck.sha256} 不一致`,
          );
        }
      } catch {
        err(`${at}.crossCheck.pdf`, `交存 PDF 不存在或无法读取：${crossCheck.pdf}`);
      }
    }
    if (!crossCheck.text) {
      err(`${at}.crossCheck.text`, '非 pending 声明须提供交存文本（1996、2012、2024 均有）');
      return;
    }

    let depositText: string;
    try {
      depositText = readText(readFile, crossCheck.text);
    } catch {
      err(`${at}.crossCheck.text`, `交存文本不存在或无法读取：${crossCheck.text}`);
      return;
    }
    const plain = depositText
      .split(/\r?\n/)
      .filter((line) => !line.trimStart().startsWith('#'))
      .join(' ');

    groups.forEach((group, gi) => {
      const key = `${decl.id}/${group.id}`;
      const markers = SECTION_MARKERS[key];
      if (!markers) {
        err(`${at}.groups[${gi}]`, `缺少基线组 ${key} 的交存文本分节标记`);
        return;
      }
      const { section, problem } = sectionOf(plain, markers.un);
      if (section === undefined) {
        err(`${at}.groups[${gi}]`, `交存文本${problem}`);
        return;
      }
      comparePairs(
        '交存文本',
        `${at}.groups[${gi}]`,
        expectedPairs(group),
        extractDMPairs(section),
        err,
      );
    });
  });

  return issues;
}
