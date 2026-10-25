import { createHash } from 'node:crypto';
import jsts from 'jsts';
import type { JstsGeometry } from 'jsts';
import { MVP_RANGE } from '../../src/config';
import { isMain } from '../lib/cli';
import { ROOT_DIR, isRecord } from '../lib/io';
import { reportIssues, type Issue, type IssueLevel } from '../lib/issues';
import {
  ALLOWED_TRACED_FROM,
  CONFIDENCE_LEVELS,
  MISSING_FILE,
  aliveIn,
  displayEnd,
  loadCapitals,
  loadMissingMarks,
  loadPlaces,
  loadRegimes,
  loadTerritoryPieces,
  loadTribalAreas,
  type CapitalPoint,
  type Located,
  type MissingMark,
  type PieceRecord,
  type Place,
  type TribalRecord,
} from '../lib/regimes';

export interface TerritoryInput {
  regimes: Located<Record<string, unknown>>[];
  pieces: Located<PieceRecord>[];
  missing: Located<MissingMark>[];
  capitals?: Located<CapitalPoint>[];
  places?: Located<Place>[];
  tribal?: Located<TribalRecord>[];
}

interface RegimeLife {
  start: number;
  end: number;
  located: Located<Record<string, unknown>>;
}

interface ValidPiece {
  id: string;
  regimeId: string;
  vf: number;
  vt: number;
  located: Located<PieceRecord>;
}

function isInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value);
}

function nonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isAllowedTracedFrom(value: unknown): boolean {
  return typeof value === 'string' && (ALLOWED_TRACED_FROM as readonly string[]).includes(value);
}

function isConfidence(value: unknown): boolean {
  return typeof value === 'string' && (CONFIDENCE_LEVELS as readonly string[]).includes(value);
}

function hasDistinctReason(place: Place, otherId: string): boolean {
  return (place.distinctFrom ?? []).some(
    (entry) => entry.id === otherId && nonEmptyString(entry.reason),
  );
}

function sourcesHaveLocator(sources: Record<string, unknown>[]): boolean {
  if (sources.length === 0) return false;
  if (!sources.every((source) => nonEmptyString(source.id) && nonEmptyString(source.license))) {
    return false;
  }
  return sources.some((source) => nonEmptyString(source.locator));
}

export function yearRuns(years: number[]): [number, number][] {
  const runs: [number, number][] = [];
  let previous: number | undefined;
  for (const year of [...years].sort((a, b) => a - b)) {
    if (year === previous) continue;
    const last = runs.at(-1);
    if (last && year === last[1] + 1) last[1] = year;
    else runs.push([year, year]);
    previous = year;
  }
  return runs;
}

export function territoryStrictForBuild(env: NodeJS.ProcessEnv): boolean {
  return env.BUILD_KIND === 'release' || env.BUILD_KIND === 'preview';
}

export function territoryCoverageLevel(
  pieceCount: number,
  missingCount: number,
  strict = false,
): IssueLevel {
  if (strict) return 'error';
  return pieceCount === 0 && missingCount === 0 ? 'warn' : 'error';
}

function canonicalJson(value: unknown): string {
  if (value === null) return 'null';
  const kind = typeof value;
  if (kind === 'string' || kind === 'number' || kind === 'boolean') {
    return JSON.stringify(value) ?? 'null';
  }
  if (Array.isArray(value)) {
    return `[${value.map(canonicalJson).join(',')}]`;
  }
  if (isRecord(value)) {
    const entries = Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`);
    return `{${entries.join(',')}}`;
  }
  return 'null';
}

export function geometryKey(piece: PieceRecord): string | undefined {
  const geomRef = piece.props.geomRef;
  if (
    isRecord(geomRef) &&
    typeof geomRef.pkg === 'string' &&
    geomRef.pkg.length > 0 &&
    isInt(geomRef.fid)
  ) {
    return `geomRef:${geomRef.pkg}:${geomRef.fid}`;
  }
  if (isRecord(piece.geometry)) {
    const sha256 = createHash('sha256').update(canonicalJson(piece.geometry)).digest('hex');
    return `geometry:${sha256}`;
  }
  return undefined;
}

/**
 * 同政权、[vf,vt] 相交的两块 piece 允许的最大相交面积。
 * 单位：平方度（经纬度坐标 EPSG:4326 下的平面面积，deg²），不是 km²。
 * 1e-9 deg² 在 30°N 约合 1e-5 km²（约 10 m²），与描图时 1e-6° 的裁切 eps、
 * 7 位小数坐标舍入同一量级；超过即视为真实重叠。
 */
export const PIECE_OVERLAP_TOLERANCE_DEG2 = 1e-9;

type Bbox = [number, number, number, number];

function polygonalBbox(geometry: unknown): Bbox | undefined {
  if (!isRecord(geometry)) return undefined;
  if (geometry.type !== 'Polygon' && geometry.type !== 'MultiPolygon') return undefined;
  const bbox: Bbox = [Infinity, Infinity, -Infinity, -Infinity];
  const visit = (value: unknown): void => {
    if (!Array.isArray(value)) return;
    if (value.length >= 2 && typeof value[0] === 'number' && typeof value[1] === 'number') {
      bbox[0] = Math.min(bbox[0], value[0]);
      bbox[1] = Math.min(bbox[1], value[1]);
      bbox[2] = Math.max(bbox[2], value[0]);
      bbox[3] = Math.max(bbox[3], value[1]);
      return;
    }
    for (const item of value) visit(item);
  };
  visit(geometry.coordinates);
  return Number.isFinite(bbox[0]) ? bbox : undefined;
}

function fidLabel(piece: ValidPiece): string {
  const geomRef = piece.located.value.props.geomRef;
  return isRecord(geomRef) && isInt(geomRef.fid) ? `fid ${geomRef.fid}` : 'fid 无';
}

/** 同政权同年 piece 两两不重叠（相交面积 > PIECE_OVERLAP_TOLERANCE_DEG2 即报错）。 */
function checkPieceOverlaps(pieces: ValidPiece[]): Issue[] {
  const issues: Issue[] = [];
  const reader = new jsts.io.GeoJSONReader();
  const candidates: { piece: ValidPiece; bbox: Bbox; geometry: unknown; jsts?: JstsGeometry }[] =
    [];
  for (const piece of pieces) {
    if (piece.vf > piece.vt) continue;
    const geometry = piece.located.value.geometry;
    const bbox = polygonalBbox(geometry);
    if (bbox) candidates.push({ piece, bbox, geometry });
  }
  const read = (entry: (typeof candidates)[number]): JstsGeometry => {
    entry.jsts ??= reader.read(entry.geometry);
    return entry.jsts;
  };
  for (let i = 0; i < candidates.length; i++) {
    const a = candidates[i]!;
    for (let j = i + 1; j < candidates.length; j++) {
      const b = candidates[j]!;
      if (a.piece.regimeId !== b.piece.regimeId) continue;
      const from = Math.max(a.piece.vf, b.piece.vf);
      const to = Math.min(a.piece.vt, b.piece.vt);
      if (from > to) continue;
      if (
        a.bbox[0] > b.bbox[2] ||
        b.bbox[0] > a.bbox[2] ||
        a.bbox[1] > b.bbox[3] ||
        b.bbox[1] > a.bbox[3]
      ) {
        continue;
      }
      let area: number;
      try {
        area = read(a).intersection(read(b)).getArea();
      } catch (error) {
        issues.push({
          level: 'error',
          file: b.piece.located.file,
          path: b.piece.located.path,
          message: `piece ${a.piece.id} 与 ${b.piece.id} 无法求交（几何无效？）：${error instanceof Error ? error.message : String(error)}`,
        });
        continue;
      }
      if (area <= PIECE_OVERLAP_TOLERANCE_DEG2) continue;
      const lat =
        ((Math.max(a.bbox[1], b.bbox[1]) + Math.min(a.bbox[3], b.bbox[3])) / 2) * (Math.PI / 180);
      const km2 = area * 111.32 * 111.32 * Math.cos(lat);
      const years = from === to ? `${from}` : `${from}–${to}`;
      issues.push({
        level: 'error',
        file: b.piece.located.file,
        path: b.piece.located.path,
        message: `同政权同年 piece 重叠：${a.piece.id}（${fidLabel(a.piece)}）与 ${b.piece.id}（${fidLabel(b.piece)}）在 ${years} 年相交 ${area.toExponential(3)} deg²（约 ${km2.toFixed(3)} km²），容差 ${PIECE_OVERLAP_TOLERANCE_DEG2} deg²`,
      });
    }
  }
  return issues;
}

export function checkTerritory(
  input: TerritoryInput,
  range: readonly [number, number] = MVP_RANGE,
  options: {
    strictCoverage?: boolean;
    requireNonEmptyLayer?: boolean;
    strictCapitals?: boolean;
    buildKind?: string;
  } = {},
): Issue[] {
  const [lo, hi] = range;
  const span = Math.max(hi - lo, 0);
  const issues: Issue[] = [];

  const regimeIds = new Set<string>();
  const regimeLocated = new Map<string, Located<Record<string, unknown>>>();
  const lives = new Map<string, RegimeLife>();
  for (const located of input.regimes) {
    const { id, start, end } = located.value;
    if (typeof id !== 'string') continue;
    regimeIds.add(id);
    if (!regimeLocated.has(id)) regimeLocated.set(id, located);
    if (!lives.has(id) && isInt(start) && isInt(end)) {
      lives.set(id, { start, end, located });
    }
  }

  const shown = new Map<string, Uint8Array>();
  const validPieces: ValidPiece[] = [];

  for (const located of input.pieces) {
    const props = located.value.props;
    const { id, regimeId, vf, vt } = props;

    if (
      typeof id === 'string' &&
      (props.source === 'hand-drawn' || props.method === 'hand-drawn')
    ) {
      const sources = Array.isArray(props.sources) ? props.sources : [];
      const first = isRecord(sources[0]) ? sources[0] : undefined;
      const tracedFrom = first?.tracedFrom;
      if (!isAllowedTracedFrom(tracedFrom) || !nonEmptyString(first?.locator)) {
        issues.push({
          level: 'error',
          file: located.file,
          path: located.path,
          message: `手绘 piece ${id} 缺少允许的 tracedFrom 或出处 locator`,
        });
      }
      if (tracedFrom === 'pd-historic-map' && props.confidence !== 'low') {
        issues.push({
          level: 'error',
          file: located.file,
          path: located.path,
          message: `手绘 piece ${id} 使用 pd-historic-map 时 confidence 必须为 low`,
        });
      }
    }

    if (!(typeof id === 'string' && typeof regimeId === 'string' && isInt(vf) && isInt(vt))) {
      issues.push({
        level: 'error',
        file: located.file,
        path: located.path,
        message: '疆域 piece 字段不完整：需要 id/regimeId/vf/vt',
      });
      continue;
    }
    const geomRef = props.geomRef;
    const hasGeomRef =
      isRecord(geomRef) &&
      typeof geomRef.pkg === 'string' &&
      geomRef.pkg.length > 0 &&
      isInt(geomRef.fid);
    const geometry = located.value.geometry;
    if (!hasGeomRef && (!isRecord(geometry) || typeof geometry.type !== 'string')) {
      issues.push({
        level: 'error',
        file: located.file,
        path: located.path,
        message: `piece ${id}：缺少几何（geometry 为空）；暂无几何请改用 territory/missing.yaml`,
      });
      continue;
    }
    const piece: ValidPiece = { id, regimeId, vf, vt, located };
    validPieces.push(piece);
    if (vf > vt) {
      issues.push({
        level: 'error',
        file: located.file,
        path: located.path,
        message: `piece ${id}：vf 不能大于 vt`,
      });
      continue;
    }
    if (!regimeIds.has(regimeId)) {
      issues.push({
        level: 'error',
        file: located.file,
        path: located.path,
        message: `piece ${id} 指向不存在的政权 ${regimeId}`,
      });
      continue;
    }
    const life = lives.get(regimeId);
    if (!life) continue;

    const shownFrom = Math.max(vf, lo);
    const shownTo = Math.min(displayEnd(vf, vt), hi);
    if (shownFrom < shownTo) {
      let flags = shown.get(regimeId);
      if (!flags) {
        flags = new Uint8Array(span);
        shown.set(regimeId, flags);
      }
      const invalid: number[] = [];
      for (let year = shownFrom; year < shownTo; year++) {
        flags[year - lo] = 1;
        if (!aliveIn(life.start, life.end, year)) invalid.push(year);
      }
      for (const [y1, y2] of yearRuns(invalid)) {
        issues.push({
          level: 'error',
          file: located.file,
          path: located.path,
          message: `piece ${id} 在 ${y1}–${y2} 年显示，但政权 ${regimeId} 的存续区间为 [${life.start}, ${life.end}]`,
        });
      }
    }
  }

  const marked = new Map<string, Uint8Array>();
  for (const located of input.missing) {
    const { regimeId, from, to } = located.value;
    if (!regimeIds.has(regimeId)) {
      issues.push({
        level: 'error',
        file: located.file,
        path: located.path,
        message: `missing 标记指向不存在的政权 ${regimeId}`,
      });
      continue;
    }
    const life = lives.get(regimeId);
    if (!life) continue;

    const coverFrom = Math.max(from, lo);
    const coverTo = Math.min(displayEnd(from, to), hi);
    if (coverFrom < coverTo) {
      let flags = marked.get(regimeId);
      if (!flags) {
        flags = new Uint8Array(span);
        marked.set(regimeId, flags);
      }
      const outside: number[] = [];
      for (let year = coverFrom; year < coverTo; year++) {
        flags[year - lo] = 1;
        if (!aliveIn(life.start, life.end, year)) outside.push(year);
      }
      for (const [y1, y2] of yearRuns(outside)) {
        issues.push({
          level: 'error',
          file: located.file,
          path: located.path,
          message: `missing 标记 ${regimeId} ${y1}–${y2} 超出政权存续区间`,
        });
      }
    }
  }

  if (input.places && input.places.length > 0) {
    const placeIds = new Set<string>();
    for (const located of input.places) {
      placeIds.add(located.value.id);
      for (const alias of located.value.aliases ?? []) placeIds.add(alias);
    }

    if (input.capitals) {
      for (const located of input.capitals) {
        const { id, settlementId } = located.value;
        if (placeIds.has(settlementId)) continue;
        issues.push({
          level: 'error',
          file: located.file,
          path: located.path,
          message: `都城 ${id} 的 settlementId ${settlementId} 未在 places.yaml 登记`,
        });
      }
    }

    for (let left = 0; left < input.places.length; left += 1) {
      const a = input.places[left];
      if (!a) continue;
      for (let right = left + 1; right < input.places.length; right += 1) {
        const b = input.places[right];
        if (!b) continue;
        const distance = Math.hypot(a.value.lng - b.value.lng, a.value.lat - b.value.lat);
        const sameName = a.value.names.some((leftName) =>
          b.value.names.some((rightName) => leftName.name === rightName.name),
        );
        if (!(distance < 0.01 || sameName)) continue;
        if (hasDistinctReason(a.value, b.value.id) || hasDistinctReason(b.value, a.value.id)) {
          continue;
        }
        const reasons: string[] = [];
        if (distance < 0.01) reasons.push('坐标距离过近');
        if (sameName) reasons.push('名称相同');
        issues.push({
          level: 'error',
          file: b.file,
          path: b.path,
          message: `地点 ${b.value.id} 与 ${a.value.id} ${reasons.join('、')}，需在 distinctFrom 说明差异`,
        });
      }
    }
  }

  if (input.capitals) {
    const capitalIds = new Set<string>();

    for (const located of input.capitals) {
      const capital = located.value;
      const { id, regimeId, settlementId, from, to, lng, lat } = capital;

      if (!/^capital:[a-z0-9-]+$/.test(id)) {
        issues.push({
          level: 'error',
          file: located.file,
          path: located.path,
          message: `都城 id 不符合格式：${id}`,
        });
      } else if (capitalIds.has(id)) {
        issues.push({
          level: 'error',
          file: located.file,
          path: located.path,
          message: `都城 id 重复：${id}`,
        });
      } else {
        capitalIds.add(id);
      }

      if (!/^settlement:[a-z0-9-]+$/.test(settlementId)) {
        issues.push({
          level: 'error',
          file: located.file,
          path: located.path,
          message: `都城 ${id} 的 settlementId 不符合格式：${settlementId}`,
        });
      }

      const knownRegime = regimeIds.has(regimeId);
      if (!knownRegime) {
        issues.push({
          level: 'error',
          file: located.file,
          path: located.path,
          message: `都城 ${id} 指向不存在的政权 ${regimeId}`,
        });
      }

      if (knownRegime) {
        const life = lives.get(regimeId);
        if (from > to) {
          issues.push({
            level: 'error',
            file: located.file,
            path: located.path,
            message: `都城 ${id} 的 from 不能大于 to`,
          });
        } else if (life) {
          const capitalEnd = displayEnd(from, to);
          const lifeEnd = displayEnd(life.start, life.end);
          if (from < life.start || capitalEnd > lifeEnd) {
            issues.push({
              level: 'error',
              file: located.file,
              path: located.path,
              message: `都城 ${id} 的 from–to 超出政权 ${regimeId} 存续区间`,
            });
          }
        }

        const regime = regimeLocated.get(regimeId)?.value;
        const regimeCapitals = Array.isArray(regime?.capitals) ? regime.capitals : [];
        const recorded = regimeCapitals.some(
          (entry) =>
            isRecord(entry) &&
            entry.settlementId === settlementId &&
            entry.from === from &&
            entry.to === to,
        );
        if (!recorded) {
          issues.push({
            level: 'error',
            file: located.file,
            path: located.path,
            message: `都城 ${id} 未登记在政权 ${regimeId}.capitals`,
          });
        }
      }

      if (!(lng >= -180 && lng <= 180) || !(lat >= -90 && lat <= 90)) {
        issues.push({
          level: 'error',
          file: located.file,
          path: located.path,
          message: `都城 ${id} 的经纬度超出范围`,
        });
      }

      if (!isConfidence(capital.confidence)) {
        issues.push({
          level: 'error',
          file: located.file,
          path: located.path,
          message: `都城 ${id} 的 confidence 无效：${capital.confidence}`,
        });
      }
      if (!sourcesHaveLocator(capital.sources)) {
        issues.push({
          level: 'error',
          file: located.file,
          path: located.path,
          message: `都城 ${id} 缺少可核对出处（sources 需含 locator）`,
        });
      }
    }

    for (const located of input.regimes) {
      const regime = located.value;
      if (typeof regime.id !== 'string') continue;
      if (!Array.isArray(regime.capitals)) continue;
      for (const entry of regime.capitals) {
        if (!isRecord(entry)) continue;
        const matched = input.capitals.some((record) => {
          const capital = record.value;
          return (
            capital.regimeId === regime.id &&
            capital.settlementId === entry.settlementId &&
            capital.from === entry.from &&
            capital.to === entry.to
          );
        });
        if (matched) continue;
        issues.push({
          level: options.strictCapitals ? 'error' : 'warn',
          file: located.file,
          path: located.path,
          message: `政权 ${regime.id}.capitals 中 ${String(entry.settlementId)}（${String(entry.from)}–${String(entry.to)}）无坐标记录（capitals.yaml）——暂不出都城点`,
        });
      }
    }
  }

  if (input.tribal) {
    const tribalIds = new Set<string>();
    const TRIBAL_KEYS = new Set(['id', 'name', 'from', 'to', 'confidence', 'note', 'sources']);

    for (const located of input.tribal) {
      const props = located.value.props;
      const id = props.id;
      const name = props.name;
      const from = props.from;
      const to = props.to;
      const sources = Array.isArray(props.sources) ? props.sources : undefined;

      if (typeof id !== 'string' || !/^tribal:[a-z0-9-]+$/.test(id)) {
        issues.push({
          level: 'error',
          file: located.file,
          path: located.path,
          message: `部族地区 id 不符合格式：${String(id)}`,
        });
      } else if (tribalIds.has(id)) {
        issues.push({
          level: 'error',
          file: located.file,
          path: located.path,
          message: `部族地区 id 重复：${id}`,
        });
      } else {
        tribalIds.add(id);
      }

      if (!nonEmptyString(name)) {
        issues.push({
          level: 'error',
          file: located.file,
          path: located.path,
          message: `部族地区 ${String(id)} 缺少 name`,
        });
      }

      if (!isInt(from) || !isInt(to) || from > to) {
        issues.push({
          level: 'error',
          file: located.file,
          path: located.path,
          message: `部族地区 ${String(id)} 的 from/to 必须是整数且 from <= to`,
        });
      }

      if (!isConfidence(props.confidence)) {
        issues.push({
          level: 'error',
          file: located.file,
          path: located.path,
          message: `部族地区 ${String(id)} 的 confidence 无效：${String(props.confidence)}`,
        });
      }

      const first = Array.isArray(sources) && isRecord(sources[0]) ? sources[0] : undefined;
      if (
        !Array.isArray(sources) ||
        sources.length === 0 ||
        !isAllowedTracedFrom(first?.tracedFrom) ||
        !nonEmptyString(first?.locator)
      ) {
        issues.push({
          level: 'error',
          file: located.file,
          path: located.path,
          message: `部族地区 ${String(id)} 缺少允许的 tracedFrom 或 sources[0].locator`,
        });
      }

      const geometry = located.value.geometry;
      if (
        !isRecord(geometry) ||
        (geometry.type !== 'Polygon' && geometry.type !== 'MultiPolygon')
      ) {
        issues.push({
          level: 'error',
          file: located.file,
          path: located.path,
          message: `部族地区 ${String(id)} 缺少有效几何（Polygon/MultiPolygon）`,
        });
      }

      for (const key of Object.keys(props)) {
        if (TRIBAL_KEYS.has(key)) continue;
        issues.push({
          level: 'error',
          file: located.file,
          path: located.path,
          message: `部族地区记录含未知字段 ${key}`,
        });
      }
    }
  }

  const strict = options.strictCoverage === true;
  const requireNonEmptyLayer = options.requireNonEmptyLayer ?? strict;
  const level = territoryCoverageLevel(input.pieces.length, input.missing.length, strict);
  let uncoveredRegimes = 0;
  for (const [id, life] of lives) {
    const aliveFrom = Math.max(life.start, lo);
    const aliveTo = Math.min(displayEnd(life.start, life.end), hi);
    if (aliveFrom >= aliveTo) continue;
    const shownFlags = shown.get(id);
    const markedFlags = marked.get(id);
    const uncovered: number[] = [];
    for (let year = aliveFrom; year < aliveTo; year++) {
      const index = year - lo;
      if (!shownFlags?.[index] && !markedFlags?.[index]) uncovered.push(year);
    }
    if (uncovered.length === 0) continue;
    uncoveredRegimes += 1;
    for (const [y1, y2] of yearRuns(uncovered)) {
      issues.push({
        level,
        file: life.located.file,
        path: life.located.path,
        message: `政权 ${id} 在 ${y1}–${y2} 年存续，但既没有疆域 piece，也没有在 territory/missing.yaml 标 missing`,
      });
    }
  }
  if (requireNonEmptyLayer && input.pieces.length === 0 && input.missing.length === 0) {
    // release/preview 构建在政权表非空时必须阻断空疆域层；政权表为空时仍可构建。
    const message = options.buildKind
      ? `BUILD_KIND=${options.buildKind} 构建要求疆域层非空：已有 ${input.regimes.length} 个政权，但没有任何疆域 piece 或 missing 标记（907–1279 覆盖检查在 release/preview 构建中为 ERROR）`
      : '疆域层为空：验收要求至少有 1 个疆域 piece 或 missing 标记，且 907–1279 覆盖检查以 ERROR 模式通过';
    issues.push({
      level: 'error',
      file: MISSING_FILE,
      path: '$',
      message,
    });
  }
  if (level === 'warn' && uncoveredRegimes > 0) {
    issues.push({
      level: 'warn',
      file: MISSING_FILE,
      path: '$',
      message: `疆域层为空（没有 piece，也没有 missing 标记）：${uncoveredRegimes} 个政权的存续年份暂无疆域记录（PR10 起为 ERROR）`,
    });
  }

  for (const [id, life] of lives) {
    const shownFlags = shown.get(id);
    const markedFlags = marked.get(id);
    if (!shownFlags || !markedFlags) continue;
    const both: number[] = [];
    for (let index = 0; index < span; index++) {
      if (shownFlags[index] && markedFlags[index]) both.push(lo + index);
    }
    for (const [y1, y2] of yearRuns(both)) {
      issues.push({
        level: 'warn',
        file: life.located.file,
        path: life.located.path,
        message: `政权 ${id} 在 ${y1}–${y2} 年既有 piece 又标了 missing`,
      });
    }
  }

  const byKey = new Map<string, ValidPiece[]>();
  for (const piece of validPieces) {
    const key = geometryKey(piece.located.value);
    if (key === undefined) continue;
    const group = byKey.get(key);
    if (group) group.push(piece);
    else byKey.set(key, [piece]);
  }
  for (const group of byKey.values()) {
    const exemplars = new Map<string, ValidPiece>();
    for (const piece of group) {
      for (const first of exemplars.values()) {
        if (first.regimeId === piece.regimeId) continue;
        issues.push({
          level: 'error',
          file: piece.located.file,
          path: piece.located.path,
          message: `piece ${first.id}（政权 ${first.regimeId}）与 piece ${piece.id}（政权 ${piece.regimeId}）共用同一几何（借用其他政权的面）`,
        });
      }
      if (!exemplars.has(piece.regimeId)) exemplars.set(piece.regimeId, piece);
    }
  }

  issues.push(...checkPieceOverlaps(validPieces));

  return issues;
}

export function validateTerritory(
  rootDir: string = ROOT_DIR,
  options: { strictCoverage?: boolean; env?: NodeJS.ProcessEnv } = {},
): Issue[] {
  const buildStrict = options.env ? territoryStrictForBuild(options.env) : false;
  const regimes = loadRegimes(rootDir);
  const pieces = loadTerritoryPieces(rootDir);
  const missing = loadMissingMarks(rootDir);
  const capitals = loadCapitals(rootDir);
  const places = loadPlaces(rootDir);
  const tribal = loadTribalAreas(rootDir);
  return [
    ...regimes.issues,
    ...pieces.issues,
    ...missing.issues,
    ...capitals.issues,
    ...places.issues,
    ...tribal.issues,
    ...checkTerritory(
      {
        regimes: regimes.items,
        pieces: pieces.items,
        missing: missing.items,
        capitals: capitals.items,
        places: places.items,
        tribal: tribal.items,
      },
      undefined,
      {
        strictCoverage: options.strictCoverage === true || buildStrict,
        requireNonEmptyLayer:
          options.strictCoverage === true || (buildStrict && regimes.items.length > 0),
        strictCapitals: buildStrict,
        buildKind: buildStrict && options.env ? options.env.BUILD_KIND : undefined,
      },
    ),
  ];
}

export function main(): void {
  reportIssues('territory', validateTerritory(ROOT_DIR, { env: process.env }));
}

if (isMain(import.meta.url)) main();
