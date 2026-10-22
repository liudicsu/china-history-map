import { createHash } from 'node:crypto';
import { MVP_RANGE } from '../../src/config';
import { isMain } from '../lib/cli';
import { ROOT_DIR, isRecord } from '../lib/io';
import { reportIssues, type Issue, type IssueLevel } from '../lib/issues';
import {
  MISSING_FILE,
  aliveIn,
  displayEnd,
  loadMissingMarks,
  loadRegimes,
  loadTerritoryPieces,
  type Located,
  type MissingMark,
  type PieceRecord,
} from '../lib/regimes';

export interface TerritoryInput {
  regimes: Located<Record<string, unknown>>[];
  pieces: Located<PieceRecord>[];
  missing: Located<MissingMark>[];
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

export function checkTerritory(
  input: TerritoryInput,
  range: readonly [number, number] = MVP_RANGE,
  options: {
    strictCoverage?: boolean;
    requireNonEmptyLayer?: boolean;
    buildKind?: string;
  } = {},
): Issue[] {
  const [lo, hi] = range;
  const span = Math.max(hi - lo, 0);
  const issues: Issue[] = [];

  const regimeIds = new Set<string>();
  const lives = new Map<string, RegimeLife>();
  for (const located of input.regimes) {
    const { id, start, end } = located.value;
    if (typeof id !== 'string') continue;
    regimeIds.add(id);
    if (!lives.has(id) && isInt(start) && isInt(end)) {
      lives.set(id, { start, end, located });
    }
  }

  const shown = new Map<string, Uint8Array>();
  const validPieces: ValidPiece[] = [];

  for (const located of input.pieces) {
    const props = located.value.props;
    const { id, regimeId, vf, vt } = props;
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
        const end = displayEnd(life.start, life.end);
        issues.push({
          level: 'error',
          file: located.file,
          path: located.path,
          message: `piece ${id} 在 ${y1}–${y2} 年显示，但政权 ${regimeId} 的存续区间为 [${life.start}, ${end})（借用相邻年份）`,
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
  return [
    ...regimes.issues,
    ...pieces.issues,
    ...missing.issues,
    ...checkTerritory(
      {
        regimes: regimes.items,
        pieces: pieces.items,
        missing: missing.items,
      },
      undefined,
      {
        strictCoverage: options.strictCoverage === true || buildStrict,
        requireNonEmptyLayer:
          options.strictCoverage === true || (buildStrict && regimes.items.length > 0),
        buildKind: buildStrict && options.env ? options.env.BUILD_KIND : undefined,
      },
    ),
  ];
}

export function main(): void {
  reportIssues('territory', validateTerritory(ROOT_DIR, { env: process.env }));
}

if (isMain(import.meta.url)) main();
