/**
 * M2 2.5 blocks.ts — ADM2 brick dissolve → county / r2 / r1 faces + units-dissolve
 * territory pieces → tippecanoe pmtiles + hand-piece-clip.
 *
 * Only dissolves sourced seat→brick links (TGAZ seat PIP into a uniquely filled
 * place-crosswalk ADM2 brick). Unmatched modern places (empty crosswalk rows) and
 * unsourced gaps stay empty — no interpolation / invented fills / OSM admin.
 *
 * @see docs/TASKS_FOR_OPENCODE.md §2.5
 * @see docs/DATA.md §3.4
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import Database from 'better-sqlite3';
import booleanPointInPolygon from '@turf/boolean-point-in-polygon';
import { featureCollection, point } from '@turf/helpers';
import simplify from '@turf/simplify';
import union from '@turf/union';
import type { Feature, FeatureCollection, MultiPolygon, Polygon, Position } from 'geojson';
import { MVP_RANGE } from '../../src/config';
import type { HandPieceClip, SourceRef, UnitVersion } from '../../schema/types';
import { isMain } from '../lib/cli';
import { ROOT_DIR } from '../lib/io';
import { upsertSourcesRecords } from '../lib/sources-json';
import { PLACE_CROSSWALK_PATH } from './places';

function findExecutable(name: string): string | undefined {
  const direct = [`/home/box/.local/bin/${name}`, `/usr/local/bin/${name}`, `/usr/bin/${name}`];
  for (const path of direct) {
    if (existsSync(path)) return path;
  }
  try {
    const which = execFileSync('which', [name], { encoding: 'utf8' }).trim();
    return which || undefined;
  } catch {
    return undefined;
  }
}

export const BLOCKS_OUT_DIR = 'public/data/admin';
export const BLOCKS_BUILD_DIR = 'data-build/admin/blocks';
export const UNITS_PMTILES = 'units.pmtiles';
export const TERRITORY_UNITS_PMTILES = 'territory-units.pmtiles';
export const TERRITORY_UNITS_JSON = 'territory-units.json';
export const HAND_PIECE_CLIP_JSON = 'hand-piece-clip.json';
export const UNITS_MAX_BYTES = 60 * 1024 * 1024;
export const TILE_MAX_BYTES = 500 * 1024;

const ADM2_CANDIDATES = [
  'data-src/fetch-frozen/geoboundaries/CHN-ADM2/geoBoundaries-CHN-ADM2.geojson',
  'data-raw/geoboundaries/CHN-ADM2/geoBoundaries-CHN-ADM2.geojson',
] as const;

export type AdminLevel = 'county' | 'r2' | 'r1' | 'regime';

export interface CrosswalkBrick {
  placeId: string;
  gbCode: string;
  name: string;
  shapeId: string;
  shapeName: string;
}

export interface BrickAssignment {
  shapeId: string;
  placeId: string;
  unitId: string;
  vf: number;
  vt: number;
  regimeId: string;
  parentR2Id: string | null;
  parentR1Id: string | null;
  relation: 'seat';
  sources: SourceRef[];
  /** Set when a brick is claimed by >1 seat in an overlapping span and left empty. */
  conflict?: boolean;
}

export interface DissolvedFeatureProps {
  fid: number;
  vid: string;
  level: AdminLevel;
  vf: number;
  vt: number;
  unitId?: string;
  regimeId?: string;
  placeId?: string;
  name?: string;
}

export interface BlocksStats {
  bricksTotal: number;
  bricksLinked: number;
  countyVersions: number;
  seatAssigned: number;
  seatMiss: number;
  seatConflictCleared: number;
  countyFaces: number;
  r2Faces: number;
  r1Faces: number;
  territoryPieces: number;
  yearBreakpoints: number;
  r2Breakpoints: number;
  r1Breakpoints: number;
}

export interface TerritoryUnitsRecord {
  id: string;
  type: 'territory-piece';
  source: 'units-dissolve';
  method: 'algorithmic';
  regimeId: string;
  vf: number;
  vt: number;
  confidence: 'low';
  aiGenerated: true;
  geomRef: { pkg: 'admin'; fid: number };
  sources: SourceRef[];
}

type PolyFeat = Feature<Polygon | MultiPolygon, Record<string, unknown>>;

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      out.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

/** Read filled ADM2 rows from the committed place-crosswalk.csv. */
export function loadFilledCrosswalk(rootDir: string = ROOT_DIR): CrosswalkBrick[] {
  const path = join(rootDir, PLACE_CROSSWALK_PATH);
  const text = readFileSync(path, 'utf8');
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length === 0) return [];
  const headers = parseCsvLine(lines[0]!);
  const idx = (name: string) => headers.indexOf(name);
  const out: CrosswalkBrick[] = [];
  for (const line of lines.slice(1)) {
    const cells = parseCsvLine(line);
    const shapeId = (cells[idx('adm2ShapeId')] ?? '').trim();
    const shapeName = (cells[idx('adm2ShapeName')] ?? '').trim();
    const level = cells[idx('level')] ?? '';
    if (!shapeId || level !== 'county') continue;
    out.push({
      placeId: cells[idx('placeId')] ?? '',
      gbCode: cells[idx('gbCode')] ?? '',
      name: cells[idx('name')] ?? '',
      shapeId,
      shapeName,
    });
  }
  return out;
}

export function loadAdm2GeometryIndex(rootDir: string = ROOT_DIR): Map<string, PolyFeat> {
  let path: string | null = null;
  for (const rel of ADM2_CANDIDATES) {
    const full = join(rootDir, rel);
    if (existsSync(full)) {
      path = full;
      break;
    }
  }
  if (!path) {
    throw new Error(
      `缺少本地 geoBoundaries CHN ADM2 geojson（试过 ${ADM2_CANDIDATES.join('、')}）。禁止用 OSM 行政边界。`,
    );
  }
  const gj = JSON.parse(readFileSync(path, 'utf8')) as FeatureCollection;
  if (!Array.isArray(gj.features) || gj.features.length !== 2391) {
    throw new Error(`ADM2 要素数 ${gj.features?.length ?? 0}，期望 2391`);
  }
  const map = new Map<string, PolyFeat>();
  for (const f of gj.features) {
    const shapeId = String(f.properties?.shapeID ?? '');
    if (!shapeId) throw new Error('ADM2 feature 缺少 shapeID');
    if (f.geometry?.type !== 'Polygon' && f.geometry?.type !== 'MultiPolygon') continue;
    map.set(shapeId, f as PolyFeat);
  }
  return map;
}

function bboxOf(geom: Polygon | MultiPolygon): [number, number, number, number] {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const walk = (coords: Position[][] | Position[][][]) => {
    for (const ring of coords as Position[][]) {
      if (typeof ring[0]?.[0] === 'number') {
        for (const c of ring as Position[]) {
          minX = Math.min(minX, c[0]!);
          minY = Math.min(minY, c[1]!);
          maxX = Math.max(maxX, c[0]!);
          maxY = Math.max(maxY, c[1]!);
        }
      } else {
        walk(ring as unknown as Position[][]);
      }
    }
  };
  if (geom.type === 'Polygon') walk(geom.coordinates);
  else for (const poly of geom.coordinates) walk(poly);
  return [minX, minY, maxX, maxY];
}

function pointInBbox(lng: number, lat: number, b: [number, number, number, number]): boolean {
  return lng >= b[0] && lng <= b[2] && lat >= b[1] && lat <= b[3];
}

export interface LinkedBrick {
  brick: CrosswalkBrick;
  feature: PolyFeat;
  bbox: [number, number, number, number];
}

export function buildLinkedBricks(
  filled: CrosswalkBrick[],
  geomByShapeId: Map<string, PolyFeat>,
): LinkedBrick[] {
  const out: LinkedBrick[] = [];
  for (const brick of filled) {
    const feature = geomByShapeId.get(brick.shapeId);
    if (!feature || !feature.geometry) continue;
    out.push({
      brick,
      feature,
      bbox: bboxOf(feature.geometry),
    });
  }
  return out;
}

/** True when unit covers year in half-open [validFrom, validTo). */
export function unitActiveAt(unit: UnitVersion | undefined, year: number): boolean {
  if (!unit || unit.validFrom == null || unit.validTo == null) return false;
  return unit.validFrom <= year && year < unit.validTo;
}

/**
 * Parent unit id active at year y (half-open), preferring r2 then r1.
 * Parent-link span must cover y AND the parent unit itself must be in force
 * (`validFrom <= y < validTo`) — do not treat a not-yet-started or already-ended
 * parent id as current.
 */
export function parentAtLevel(
  version: UnitVersion,
  byId: Map<string, UnitVersion>,
  year: number,
  level: 'r2' | 'r1',
): string | null {
  for (const p of version.parents ?? []) {
    if (year < p.from || year >= p.to) continue;
    const parent = byId.get(p.id);
    if (!parent || parent.level !== level) continue;
    if (!unitActiveAt(parent, year)) continue;
    return parent.id;
  }
  // Walk one step if direct parent is not the requested level
  for (const p of version.parents ?? []) {
    if (year < p.from || year >= p.to) continue;
    const parent = byId.get(p.id);
    if (!parent || !unitActiveAt(parent, year)) continue;
    if (level === 'r1' && parent.level === 'r2') {
      const up = parentAtLevel(parent, byId, year, 'r1');
      if (up) return up;
    }
  }
  return null;
}

/**
 * Seat PIP into uniquely linked ADM2 bricks. Only county versions with finite seats.
 * Conflicts (same shapeId, overlapping years, different units) are marked and cleared later.
 */
export function assignBricksBySeat(
  versions: UnitVersion[],
  linked: LinkedBrick[],
  range: readonly [number, number] = MVP_RANGE,
): { assignments: BrickAssignment[]; seatMiss: number; countyVersions: number } {
  const byId = new Map(versions.map((v) => [v.id, v]));
  const assignments: BrickAssignment[] = [];
  let seatMiss = 0;
  let countyVersions = 0;

  for (const v of versions) {
    if (v.level !== 'county') continue;
    if (v.validFrom == null || v.validTo == null) continue;
    const vf = Math.max(v.validFrom, range[0]);
    const vt = Math.min(v.validTo, range[1]);
    if (vf >= vt) continue;
    countyVersions += 1;
    const seat = v.seat;
    if (!seat || !Number.isFinite(seat.lng) || !Number.isFinite(seat.lat)) {
      seatMiss += 1;
      continue;
    }
    const pt = point([seat.lng, seat.lat]);
    const hits: LinkedBrick[] = [];
    for (const lb of linked) {
      if (!pointInBbox(seat.lng, seat.lat, lb.bbox)) continue;
      if (booleanPointInPolygon(pt, lb.feature)) hits.push(lb);
    }
    if (hits.length !== 1) {
      seatMiss += 1;
      continue;
    }
    const hit = hits[0]!;
    const mid = vf; // parent lookup year
    const source: SourceRef = {
      id: 'tgaz',
      license: 'CC-BY-NC-4.0',
      kind: 'dataset',
      locator: v.tgazId ? `seat:${v.tgazId}` : `seat:${v.id}`,
    };
    assignments.push({
      shapeId: hit.brick.shapeId,
      placeId: hit.brick.placeId,
      unitId: v.id,
      vf,
      vt,
      regimeId: v.regimeId,
      parentR2Id: parentAtLevel(v, byId, mid, 'r2'),
      parentR1Id: parentAtLevel(v, byId, mid, 'r1'),
      relation: 'seat',
      sources: [source],
    });
  }
  return { assignments, seatMiss, countyVersions };
}

function spansOverlap(a: { vf: number; vt: number }, b: { vf: number; vt: number }): boolean {
  return a.vf < b.vt && b.vf < a.vt;
}

/**
 * If the same shapeId is claimed by different unitIds on overlapping years,
 * clear ALL overlapping claimants for those years (no invented Voronoi fill when
 * seats already imply conflict — leave gap rather than guess).
 */
export function clearConflictingAssignments(assignments: BrickAssignment[]): {
  kept: BrickAssignment[];
  cleared: number;
} {
  const byShape = new Map<string, BrickAssignment[]>();
  for (const a of assignments) {
    const list = byShape.get(a.shapeId) ?? [];
    list.push(a);
    byShape.set(a.shapeId, list);
  }
  const drop = new Set<BrickAssignment>();
  for (const list of byShape.values()) {
    for (let i = 0; i < list.length; i += 1) {
      for (let j = i + 1; j < list.length; j += 1) {
        const a = list[i]!;
        const b = list[j]!;
        if (a.unitId === b.unitId) continue;
        if (!spansOverlap(a, b)) continue;
        drop.add(a);
        drop.add(b);
      }
    }
  }
  const kept = assignments.filter((a) => !drop.has(a));
  return { kept, cleared: drop.size };
}

export function yearBreakpoints(
  assignments: BrickAssignment[],
  range: readonly [number, number] = MVP_RANGE,
): number[] {
  const set = new Set<number>([range[0], range[1]]);
  for (const a of assignments) {
    if (a.vf > range[0] && a.vf < range[1]) set.add(a.vf);
    if (a.vt > range[0] && a.vt < range[1]) set.add(a.vt);
  }
  return [...set].sort((x, y) => x - y);
}

function addBreak(set: Set<number>, y: number, range: readonly [number, number]): void {
  if (y > range[0] && y < range[1]) set.add(y);
}

/**
 * Breakpoints for r2/r1 dissolve: county assignment edges PLUS parent-link
 * from/to and parent unit validFrom/validTo (clipped to MVP_RANGE). Without
 * parent-link edges, a child assignment that spans a reassignment year (e.g.
 * 907–1295 with reassignment at 1113) would only cut at the next unrelated
 * assignment edge.
 */
export function parentDissolveBreakpoints(
  assignments: BrickAssignment[],
  byId: Map<string, UnitVersion>,
  range: readonly [number, number] = MVP_RANGE,
): number[] {
  const set = new Set<number>([range[0], range[1]]);
  for (const a of assignments) {
    addBreak(set, a.vf, range);
    addBreak(set, a.vt, range);
    const child = byId.get(a.unitId);
    if (!child) continue;
    for (const p of child.parents ?? []) {
      addBreak(set, p.from, range);
      addBreak(set, p.to, range);
      const parent = byId.get(p.id);
      if (!parent) continue;
      if (parent.validFrom != null) addBreak(set, parent.validFrom, range);
      if (parent.validTo != null) addBreak(set, parent.validTo, range);
    }
  }
  // Also include validFrom/validTo for every unit that may appear as an r2/r1 parent
  // of an assigned county (covers parents only reached via walk-up).
  for (const a of assignments) {
    const child = byId.get(a.unitId);
    if (!child) continue;
    for (const p of child.parents ?? []) {
      const parent = byId.get(p.id);
      if (!parent) continue;
      if (parent.level === 'r2' || parent.level === 'r1') {
        if (parent.validFrom != null) addBreak(set, parent.validFrom, range);
        if (parent.validTo != null) addBreak(set, parent.validTo, range);
      }
      // grandparent r1 via r2
      for (const gp of parent.parents ?? []) {
        addBreak(set, gp.from, range);
        addBreak(set, gp.to, range);
        const gpu = byId.get(gp.id);
        if (gpu?.validFrom != null) addBreak(set, gpu.validFrom, range);
        if (gpu?.validTo != null) addBreak(set, gpu.validTo, range);
      }
    }
  }
  return [...set].sort((x, y) => x - y);
}

const unionCache = new Map<string, Polygon | MultiPolygon | null>();

function unionGeometries(feats: PolyFeat[], cacheKey?: string): Polygon | MultiPolygon | null {
  if (feats.length === 0) return null;
  if (feats.length === 1) return feats[0]!.geometry;
  const key =
    cacheKey ??
    feats
      .map((f) => String(f.properties?.shapeID ?? ''))
      .sort()
      .join('+');
  if (unionCache.has(key)) return unionCache.get(key) ?? null;
  let acc: Feature<Polygon | MultiPolygon> | null = feats[0]!;
  for (let i = 1; i < feats.length; i += 1) {
    if (!acc) {
      unionCache.set(key, null);
      return null;
    }
    const next = union(featureCollection([acc, feats[i]!]));
    if (!next || (next.geometry.type !== 'Polygon' && next.geometry.type !== 'MultiPolygon')) {
      unionCache.set(key, null);
      return null;
    }
    acc = next as Feature<Polygon | MultiPolygon>;
  }
  const geometry = acc?.geometry ?? null;
  unionCache.set(key, geometry);
  return geometry;
}

function activeAt(assignments: BrickAssignment[], year: number): BrickAssignment[] {
  // half-open [vf, vt): active when vf <= year < vt
  return assignments.filter((a) => a.vf <= year && year < a.vt);
}

/** Fingerprint of parent→shape membership at a year (r2 or r1). */
export function parentMembershipKey(
  assignments: BrickAssignment[],
  byId: Map<string, UnitVersion>,
  year: number,
  level: 'r2' | 'r1',
): string {
  const groups = new Map<string, string[]>();
  for (const a of activeAt(assignments, year)) {
    const v = byId.get(a.unitId);
    if (!v) continue;
    const parent = parentAtLevel(v, byId, year, level);
    if (!parent) continue;
    const list = groups.get(parent) ?? [];
    list.push(a.shapeId);
    groups.set(parent, list);
  }
  return [...groups.entries()]
    .map(([parent, shapes]) => `${parent}:${[...new Set(shapes)].sort().join(',')}`)
    .sort()
    .join('|');
}

/**
 * Merge adjacent breakpoint years whose parent→shape membership is unchanged,
 * so we dissolve once per stable window (TASKS 2.5 / DATA §3.4).
 */
export function compressParentBreakpoints(
  assignments: BrickAssignment[],
  byId: Map<string, UnitVersion>,
  level: 'r2' | 'r1',
  range: readonly [number, number] = MVP_RANGE,
): number[] {
  const raw = parentDissolveBreakpoints(assignments, byId, range);
  if (raw.length <= 2) return raw;
  const out: number[] = [raw[0]!];
  let prevKey = parentMembershipKey(assignments, byId, raw[0]!, level);
  for (let i = 1; i < raw.length - 1; i += 1) {
    const y = raw[i]!;
    const key = parentMembershipKey(assignments, byId, y, level);
    if (key !== prevKey) {
      out.push(y);
      prevKey = key;
    }
  }
  out.push(raw[raw.length - 1]!);
  return out;
}

function pushUnionFeature(
  features: Feature<Polygon | MultiPolygon, DissolvedFeatureProps>[],
  linkedByShape: Map<string, LinkedBrick>,
  level: AdminLevel,
  key: string,
  shapeIds: string[],
  vf: number,
  vt: number,
  fid: number,
  extra: Partial<DissolvedFeatureProps>,
): number {
  const feats: PolyFeat[] = [];
  const shapeKeys: string[] = [];
  for (const shapeId of shapeIds) {
    const lb = linkedByShape.get(shapeId);
    if (lb) {
      feats.push(lb.feature);
      shapeKeys.push(shapeId);
    }
  }
  const geometry = unionGeometries(feats, shapeKeys.sort().join('+'));
  if (!geometry) return fid;
  features.push({
    type: 'Feature',
    geometry,
    properties: {
      fid,
      vid: `${level}:${key}:${vf}-${vt}`,
      level,
      vf,
      vt,
      ...extra,
    },
  });
  return fid + 1;
}

/**
 * County faces stay 1:1 with each county assignment span (one brick ↔ one unit).
 * r2 / r1 / regime faces dissolve only bricks active under that parent at each
 * compressed membership window — never min(vf)..max(vt) across departing children.
 */
export function dissolveAllYears(
  assignments: BrickAssignment[],
  linked: LinkedBrick[],
  byId: Map<string, UnitVersion>,
  range: readonly [number, number] = MVP_RANGE,
): {
  features: Feature<Polygon | MultiPolygon, DissolvedFeatureProps>[];
  territory: TerritoryUnitsRecord[];
  breakpoints: number[];
  r2Breakpoints: number[];
  r1Breakpoints: number[];
} {
  const linkedByShape = new Map(linked.map((l) => [l.brick.shapeId, l]));
  const features: Feature<Polygon | MultiPolygon, DissolvedFeatureProps>[] = [];
  const territory: TerritoryUnitsRecord[] = [];
  let fid = 1;

  // --- county 1:1 ---
  const byCounty = new Map<string, BrickAssignment[]>();
  for (const a of assignments) {
    const list = byCounty.get(a.unitId) ?? [];
    list.push(a);
    byCounty.set(a.unitId, list);
  }
  for (const [unitId, rows] of byCounty) {
    const vf = Math.max(Math.min(...rows.map((r) => r.vf)), range[0]);
    const vt = Math.min(Math.max(...rows.map((r) => r.vt)), range[1]);
    if (vf >= vt) continue;
    const shapeIds = [...new Set(rows.map((r) => r.shapeId))];
    fid = pushUnionFeature(features, linkedByShape, 'county', unitId, shapeIds, vf, vt, fid, {
      unitId,
      placeId: rows[0]?.placeId,
      regimeId: rows[0]?.regimeId,
    });
  }

  // --- r2 / r1: per-parent windows where the active shapeId set is stable ---
  const shapesUnderParent = (parentId: string, level: 'r2' | 'r1', year: number): string[] => {
    const shapes: string[] = [];
    for (const a of activeAt(assignments, year)) {
      const v = byId.get(a.unitId);
      if (!v) continue;
      if (parentAtLevel(v, byId, year, level) !== parentId) continue;
      shapes.push(a.shapeId);
    }
    return [...new Set(shapes)].sort();
  };

  const dissolveParentLevel = (level: 'r2' | 'r1') => {
    const raw = parentDissolveBreakpoints(assignments, byId, range);
    const parentIds = new Set<string>();
    for (const y of raw.slice(0, -1)) {
      for (const a of activeAt(assignments, y!)) {
        const v = byId.get(a.unitId);
        if (!v) continue;
        const parent = parentAtLevel(v, byId, y!, level);
        if (parent) parentIds.add(parent);
      }
    }
    const allBps = new Set<number>([range[0], range[1]]);
    for (const parentId of parentIds) {
      const parentUnit = byId.get(parentId);
      // Compress breakpoints for THIS parent only
      const bps: number[] = [raw[0]!];
      let prev = shapesUnderParent(parentId, level, raw[0]!).join(',');
      for (let i = 1; i < raw.length - 1; i += 1) {
        const y = raw[i]!;
        const key = shapesUnderParent(parentId, level, y).join(',');
        if (key !== prev) {
          bps.push(y);
          prev = key;
        }
      }
      bps.push(raw[raw.length - 1]!);
      for (const y of bps) allBps.add(y);
      for (let i = 0; i < bps.length - 1; i += 1) {
        let vf = bps[i]!;
        let vt = bps[i + 1]!;
        // Clip to parent unit validity — never emit outside [validFrom, validTo).
        if (parentUnit?.validFrom != null) vf = Math.max(vf, parentUnit.validFrom);
        if (parentUnit?.validTo != null) vt = Math.min(vt, parentUnit.validTo);
        if (vf >= vt) continue;
        if (!unitActiveAt(parentUnit, vf)) continue;
        const shapes = shapesUnderParent(parentId, level, vf);
        if (shapes.length === 0) continue;
        const sample = activeAt(assignments, vf).find((a) => {
          const v = byId.get(a.unitId);
          return v ? parentAtLevel(v, byId, vf, level) === parentId : false;
        });
        fid = pushUnionFeature(features, linkedByShape, level, parentId, shapes, vf, vt, fid, {
          unitId: parentId,
          regimeId: sample?.regimeId,
        });
      }
    }
    return [...allBps].sort((a, b) => a - b);
  };

  const r2Breakpoints = dissolveParentLevel('r2');
  const r1Breakpoints = dissolveParentLevel('r1');

  // --- regime by compressed windows (skip unassigned) ---
  const regimeKey = (year: number): string => {
    const groups = new Map<string, string[]>();
    for (const a of activeAt(assignments, year)) {
      if (!a.regimeId || a.regimeId.endsWith('unassigned')) continue;
      const list = groups.get(a.regimeId) ?? [];
      list.push(a.shapeId);
      groups.set(a.regimeId, list);
    }
    return [...groups.entries()]
      .map(([id, shapes]) => `${id}:${[...new Set(shapes)].sort().join(',')}`)
      .sort()
      .join('|');
  };
  const rawBp = yearBreakpoints(assignments, range);
  const regimeBps: number[] = [rawBp[0]!];
  if (rawBp.length > 2) {
    let prev = regimeKey(rawBp[0]!);
    for (let i = 1; i < rawBp.length - 1; i += 1) {
      const y = rawBp[i]!;
      const key = regimeKey(y);
      if (key !== prev) {
        regimeBps.push(y);
        prev = key;
      }
    }
    regimeBps.push(rawBp[rawBp.length - 1]!);
  } else if (rawBp.length === 2) {
    regimeBps.push(rawBp[1]!);
  }
  for (let i = 0; i < regimeBps.length - 1; i += 1) {
    const vf = regimeBps[i]!;
    const vt = regimeBps[i + 1]!;
    if (vf >= vt) continue;
    const year = vf;
    const groups = new Map<string, { shapes: string[]; sources: BrickAssignment['sources'] }>();
    for (const a of activeAt(assignments, year)) {
      if (!a.regimeId || a.regimeId.endsWith('unassigned')) continue;
      const cur = groups.get(a.regimeId) ?? { shapes: [], sources: a.sources };
      cur.shapes.push(a.shapeId);
      groups.set(a.regimeId, cur);
    }
    for (const [regimeId, { shapes, sources }] of groups) {
      const unique = [...new Set(shapes)];
      const before = features.length;
      fid = pushUnionFeature(features, linkedByShape, 'regime', regimeId, unique, vf, vt, fid, {
        regimeId,
      });
      if (features.length > before) {
        const feat = features[features.length - 1]!;
        territory.push({
          id: `territory:units-dissolve:${regimeId}:${vf}-${vt}`,
          type: 'territory-piece',
          source: 'units-dissolve',
          method: 'algorithmic',
          regimeId,
          vf,
          vt,
          confidence: 'low',
          aiGenerated: true,
          geomRef: { pkg: 'admin', fid: feat.properties!.fid },
          sources,
        });
      }
    }
  }

  return {
    features,
    territory,
    breakpoints: parentDissolveBreakpoints(assignments, byId, range),
    r2Breakpoints,
    r1Breakpoints,
  };
}

function writeFc(path: string, features: Feature[]): void {
  const fc: FeatureCollection = { type: 'FeatureCollection', features };
  writeFileSync(path, `${JSON.stringify(fc)}\n`);
}

/**
 * Write a verify-able empty PMTiles archive (magic PMTiles), never an mbtiles residual.
 * Uses one empty gzip tile via mbtiles → `pmtiles convert`.
 */
export function writeEmptyPmtiles(
  outPath: string,
  options: { name: string; layer: string; description?: string },
): void {
  const pmtilesCli = findExecutable('pmtiles');
  if (!pmtilesCli) throw new Error('缺少 pmtiles CLI；请先运行 bash scripts/setup-tools.sh');
  rmSync(outPath, { force: true });
  const tmpDir = mkdtempSync(join(tmpdir(), 'empty-pmtiles-'));
  const mbtilesPath = join(tmpDir, 'empty.mbtiles');
  try {
    const db = new Database(mbtilesPath);
    db.exec(
      'CREATE TABLE metadata (name text, value text); CREATE TABLE tiles (zoom_level integer, tile_column integer, tile_row integer, tile_data blob);',
    );
    const insert = db.prepare('INSERT INTO metadata (name, value) VALUES (?, ?)');
    const layerJson = JSON.stringify({
      vector_layers: [
        {
          id: options.layer,
          fields: {
            fid: 'Number',
            vid: 'String',
            level: 'String',
            vf: 'Number',
            vt: 'Number',
            unitId: 'String',
            regimeId: 'String',
          },
        },
      ],
    });
    for (const [k, v] of [
      ['name', options.name],
      ['description', options.description ?? options.name],
      ['format', 'pbf'],
      ['type', 'overlay'],
      ['version', '2'],
      ['json', layerJson],
      ['minzoom', '0'],
      ['maxzoom', '0'],
      ['bounds', '-180,-85,180,85'],
      ['center', '0,0,0'],
    ] as const) {
      insert.run(k, v);
    }
    db.prepare(
      'INSERT INTO tiles (zoom_level, tile_column, tile_row, tile_data) VALUES (0, 0, 0, ?)',
    ).run(gzipSync(Buffer.alloc(0)));
    db.close();
    execFileSync(pmtilesCli, ['convert', mbtilesPath, outPath, '--force'], { stdio: 'inherit' });
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
  // Guard: refuse SQLite residue masquerading as pmtiles
  const magic = readFileSync(outPath).subarray(0, 7).toString('utf8');
  if (magic !== 'PMTiles') {
    rmSync(outPath, { force: true });
    throw new Error(`writeEmptyPmtiles 未产出合法 PMTiles 头：${outPath}`);
  }
}

/** Tippecanoe-only simplification so low-z tiles stay ≤500KB with time-stacked faces. */
function writeSimplifiedFc(path: string, features: Feature[], tolerance = 0.02): void {
  const simplified = features.map((f) => {
    if (!f.geometry || (f.geometry.type !== 'Polygon' && f.geometry.type !== 'MultiPolygon')) {
      return f;
    }
    try {
      return simplify(f as Feature<Polygon | MultiPolygon>, {
        tolerance,
        highQuality: false,
        mutate: false,
      });
    } catch {
      return f;
    }
  });
  writeFc(path, simplified);
}

function runTippecanoe(args: {
  tippecanoe: string;
  outPath: string;
  name: string;
  description: string;
  layerFiles: { layer: string; path: string; minzoom?: number }[];
  maxZoom: number;
}): void {
  rmSync(args.outPath, { force: true });
  const baseArgs = [
    '-o',
    args.outPath,
    '-q',
    '--force',
    '-Z0',
    `-z${args.maxZoom}`,
    `--name=${args.name}`,
    `--description=${args.description}`,
    '--use-attribute-for-id=fid',
    '-rg',
    '--coalesce-densest-as-needed',
    '--drop-densest-as-needed',
    '--drop-smallest-as-needed',
    // Enforce ≤500KB tiles (TASKS 2.5). Leave feature-limit ON so tippecanoe can drop.
    '--maximum-tile-bytes=400000',
    '--no-tiny-polygon-reduction',
  ];
  // DESIGN § LOD: r1 ~z3, r2 ~z5, county ~z6.5 — keep low-z tiles small.
  const layerArgs = args.layerFiles.flatMap((l) => {
    if (l.minzoom == null) return ['-L', `${l.layer}:${l.path}`];
    const spec = JSON.stringify({
      file: l.path,
      layer: l.layer,
      minzoom: l.minzoom,
    });
    return ['-L', spec];
  });
  try {
    execFileSync(args.tippecanoe, [...baseArgs, ...layerArgs], { stdio: 'inherit' });
  } catch (error) {
    // tippecanoe often leaves a SQLite mbtiles file at outPath on empty input — never keep it.
    rmSync(args.outPath, { force: true });
    throw error;
  }
  if (!existsSync(args.outPath)) {
    throw new Error(`tippecanoe 未写出 ${args.outPath}`);
  }
  const magic = readFileSync(args.outPath).subarray(0, 7).toString('utf8');
  if (magic !== 'PMTiles') {
    rmSync(args.outPath, { force: true });
    throw new Error(
      `tippecanoe 产出非 PMTiles（magic=${JSON.stringify(magic)}），已删除：${args.outPath}`,
    );
  }
}

export function buildHandPieceClip(
  territory: TerritoryUnitsRecord[],
  handPieces: { id: string; regimeId: string; vf: number; vt: number }[],
): HandPieceClip {
  const clip: HandPieceClip = {};
  for (const hand of handPieces) {
    const takers = territory.filter(
      (t) => t.regimeId === hand.regimeId && t.vf < hand.vt && hand.vf < t.vt,
    );
    if (takers.length === 0) continue;
    clip[hand.id] = {
      action: 'hide',
      clipBy: takers.map((t) => t.id),
    };
  }
  return clip;
}

function loadHandPiecesIfPresent(
  rootDir: string,
): { id: string; regimeId: string; vf: number; vt: number }[] {
  const path = join(rootDir, 'public/data/core/territory-hand.json');
  if (!existsSync(path)) return [];
  try {
    const raw = JSON.parse(readFileSync(path, 'utf8')) as {
      pieces?: { id: string; regimeId: string; vf: number; vt: number }[];
    };
    return Array.isArray(raw.pieces) ? raw.pieces : [];
  } catch {
    return [];
  }
}

export function runBlocksBuild(
  options: {
    rootDir?: string;
    unitsDir?: string;
    skipTippecanoe?: boolean;
  } = {},
): BlocksStats {
  const rootDir = options.rootDir ?? ROOT_DIR;
  const unitsDir = options.unitsDir ?? join(rootDir, 'data-build/admin/units');
  const versionsPath = join(unitsDir, 'unit-versions.json');
  if (!existsSync(versionsPath)) {
    throw new Error(
      `缺少 ${versionsPath}。请先 pnpm data:build -- --only=units（不要把 data-raw 软链接进工作树）。`,
    );
  }
  const versions = JSON.parse(readFileSync(versionsPath, 'utf8')) as UnitVersion[];
  const filled = loadFilledCrosswalk(rootDir);
  const geomByShapeId = loadAdm2GeometryIndex(rootDir);
  const linked = buildLinkedBricks(filled, geomByShapeId);
  const { assignments: rawAssign, seatMiss, countyVersions } = assignBricksBySeat(versions, linked);
  const { kept: assignments, cleared } = clearConflictingAssignments(rawAssign);
  const byId = new Map(versions.map((v) => [v.id, v]));
  const { features, territory, breakpoints, r2Breakpoints, r1Breakpoints } = dissolveAllYears(
    assignments,
    linked,
    byId,
  );

  const buildDir = join(rootDir, BLOCKS_BUILD_DIR);
  mkdirSync(buildDir, { recursive: true });
  const countyPath = join(buildDir, 'units-county.geojson');
  const r2Path = join(buildDir, 'units-r2.geojson');
  const r1Path = join(buildDir, 'units-r1.geojson');
  const regimePath = join(buildDir, 'units-regime.geojson');
  const countyFeats = features.filter((f) => f.properties?.level === 'county');
  const r2Feats = features.filter((f) => f.properties?.level === 'r2');
  const r1Feats = features.filter((f) => f.properties?.level === 'r1');
  const regimeFeats = features.filter((f) => f.properties?.level === 'regime');
  writeFc(countyPath, countyFeats);
  writeFc(r2Path, r2Feats);
  writeFc(r1Path, r1Feats);
  writeFc(regimePath, regimeFeats);
  const countyTip = join(buildDir, 'units-county-tippecanoe.geojson');
  const r2Tip = join(buildDir, 'units-r2-tippecanoe.geojson');
  const r1Tip = join(buildDir, 'units-r1-tippecanoe.geojson');
  writeSimplifiedFc(countyTip, countyFeats);
  writeSimplifiedFc(r2Tip, r2Feats);
  writeSimplifiedFc(r1Tip, r1Feats);

  const outDir = join(rootDir, BLOCKS_OUT_DIR);
  mkdirSync(outDir, { recursive: true });

  const licensePath = join(outDir, 'LICENSE.md');
  if (!existsSync(licensePath)) {
    writeFileSync(
      licensePath,
      `SPDX-License-Identifier: CC-BY-NC-SA-4.0

# admin 数据包许可

本目录（\`public/data/admin/\`）发布的历史政区 dissolve 面与瓦片以
**知识共享 署名—非商业性使用—相同方式共享 4.0 国际（CC BY-NC-SA 4.0）** 发布：
https://creativecommons.org/licenses/by-nc-sa/4.0/

## 数据来源

- geoBoundaries CHN ADM2（标 PDDL-1.0；原始数据：国家测绘地理信息局）
- TGAZ（CC BY-NC 4.0）治所点与隶属链
- 今政区对照 \`data-src/place-crosswalk.csv\`（modood 代码 + 民政部 2024 名称）

未宣称上游许可或授权已清。未使用 OSM 行政边界。
`,
    );
  }

  const territoryJsonPath = join(outDir, TERRITORY_UNITS_JSON);
  writeFileSync(territoryJsonPath, `${JSON.stringify(territory, null, 2)}\n`);

  const handPieces = loadHandPiecesIfPresent(rootDir);
  const clip = buildHandPieceClip(territory, handPieces);
  writeFileSync(join(outDir, HAND_PIECE_CLIP_JSON), `${JSON.stringify(clip, null, 2)}\n`);

  const tippecanoe = options.skipTippecanoe === true ? null : findExecutable('tippecanoe');
  if (!options.skipTippecanoe && !tippecanoe) {
    throw new Error('缺少 tippecanoe；请先运行 bash scripts/setup-tools.sh');
  }

  const unitsPmtiles = join(outDir, UNITS_PMTILES);
  const territoryPmtiles = join(outDir, TERRITORY_UNITS_PMTILES);
  rmSync(unitsPmtiles, { force: true });
  rmSync(territoryPmtiles, { force: true });
  rmSync(join(outDir, `${UNITS_PMTILES.replace(/\.pmtiles$/, '')}.sources.json`), {
    force: true,
  });
  rmSync(join(outDir, 'territory-units.sources.json'), { force: true });

  if (tippecanoe) {
    const unitLayers = [
      { layer: 'county', path: countyTip, minzoom: 6 },
      { layer: 'r2', path: r2Tip, minzoom: 5 },
      { layer: 'r1', path: r1Tip, minzoom: 3 },
    ].filter((l) => {
      const fc = JSON.parse(readFileSync(l.path, 'utf8')) as FeatureCollection;
      return fc.features.length > 0;
    });
    if (unitLayers.length === 0) {
      // tippecanoe needs ≥1 feature; write a no-geometry-free empty archive via a
      // degenerate skip — create minimal valid empty FC layer with zero features
      // by invoking tippecanoe on an empty collection may fail; leave no pmtiles.
      console.warn('blocks: 无县级 dissolve 面，跳过 units.pmtiles');
    } else {
      runTippecanoe({
        tippecanoe,
        outPath: unitsPmtiles,
        name: 'units',
        description: '舆图千年 admin units dissolve (M2 2.5)',
        layerFiles: unitLayers,
        // DESIGN LOD: county ~z6.5; keep z0–9 to stay under 500KB/tile after r2/r1 windows.
        maxZoom: 9,
      });
    }

    const regimeFc = JSON.parse(readFileSync(regimePath, 'utf8')) as FeatureCollection;
    if (regimeFc.features.length === 0) {
      writeEmptyPmtiles(territoryPmtiles, {
        name: 'territory-units',
        layer: 'piece',
        description:
          '舆图千年 admin territory-units dissolve (M2 2.5); empty — no regimeId assigned',
      });
      console.warn(
        'blocks: territory-units.pmtiles 为合法空归档（当前无已赋 regimeId；未生造政权；未保留 tippecanoe mbtiles 残片）',
      );
    } else {
      runTippecanoe({
        tippecanoe,
        outPath: territoryPmtiles,
        name: 'territory-units',
        description: '舆图千年 admin territory-units dissolve (M2 2.5)',
        layerFiles: [{ layer: 'piece', path: regimePath }],
        maxZoom: 8,
      });
    }
  }

  const builtAt = new Date().toISOString();
  const script = 'scripts/build/blocks.ts';
  const sources: SourceRef[] = [
    {
      id: 'geoboundaries-chn-adm2',
      license: 'PDDL-1.0',
      kind: 'dataset',
      locator: 'CHN-ADM2-2017',
    },
    {
      id: 'tgaz',
      license: 'CC-BY-NC-4.0',
      kind: 'dataset',
      locator: 'seat+part_of',
    },
  ];

  if (existsSync(unitsPmtiles)) {
    writeFileSync(
      join(outDir, 'units.sources.json'),
      `${JSON.stringify(
        {
          file: 'admin/units.pmtiles',
          sources,
          builtAt,
          script,
          layers: ['county', 'r2', 'r1'],
          notice: '今界为 2017 年近似，名称为 2024 年；县界为算法近似',
        },
        null,
        2,
      )}\n`,
    );
  }
  if (existsSync(territoryPmtiles)) {
    writeFileSync(
      join(outDir, 'territory-units.sources.json'),
      `${JSON.stringify(
        {
          file: 'admin/territory-units.pmtiles',
          sources,
          builtAt,
          script,
          layers: ['piece'],
        },
        null,
        2,
      )}\n`,
    );
  }

  const asRecords = (rows: SourceRef[]): Record<string, unknown>[] =>
    rows as unknown as Record<string, unknown>[];
  const sourceRecords = [
    { file: 'admin/territory-units.json', sources: asRecords(sources), builtAt, script },
    { file: 'admin/hand-piece-clip.json', sources: asRecords(sources), builtAt, script },
  ];
  if (existsSync(unitsPmtiles)) {
    sourceRecords.push({
      file: 'admin/units.pmtiles',
      sources: asRecords(sources),
      builtAt,
      script,
    });
  }
  if (existsSync(territoryPmtiles)) {
    sourceRecords.push({
      file: 'admin/territory-units.pmtiles',
      sources: asRecords(sources),
      builtAt,
      script,
    });
  }
  upsertSourcesRecords(join(outDir, 'SOURCES.json'), sourceRecords);

  writeFileSync(
    join(buildDir, 'blocks-stats.json'),
    `${JSON.stringify(
      {
        notice: '今界为 2017 年近似，名称为 2024 年；县界为算法近似',
        bricksTotal: 2391,
        bricksLinked: linked.length,
        countyVersions,
        seatAssigned: assignments.length,
        seatMiss,
        seatConflictCleared: cleared,
        countyFaces: features.filter((f) => f.properties?.level === 'county').length,
        r2Faces: features.filter((f) => f.properties?.level === 'r2').length,
        r1Faces: features.filter((f) => f.properties?.level === 'r1').length,
        territoryPieces: territory.length,
        yearBreakpoints: breakpoints.length,
        r2Breakpoints: r2Breakpoints.length,
        r1Breakpoints: r1Breakpoints.length,
      },
      null,
      2,
    )}\n`,
  );

  const stats: BlocksStats = {
    bricksTotal: 2391,
    bricksLinked: linked.length,
    countyVersions,
    seatAssigned: assignments.length,
    seatMiss,
    seatConflictCleared: cleared,
    countyFaces: features.filter((f) => f.properties?.level === 'county').length,
    r2Faces: features.filter((f) => f.properties?.level === 'r2').length,
    r1Faces: features.filter((f) => f.properties?.level === 'r1').length,
    territoryPieces: territory.length,
    yearBreakpoints: breakpoints.length,
    r2Breakpoints: r2Breakpoints.length,
    r1Breakpoints: r1Breakpoints.length,
  };
  console.log(
    `blocks: linked=${stats.bricksLinked}/${stats.bricksTotal} seatAssigned=${stats.seatAssigned} miss=${stats.seatMiss} conflictCleared=${stats.seatConflictCleared} county=${stats.countyFaces} r2=${stats.r2Faces} r1=${stats.r1Faces} territory=${stats.territoryPieces} breakpoints=${stats.yearBreakpoints} r2bp=${stats.r2Breakpoints} r1bp=${stats.r1Breakpoints}`,
  );
  return stats;
}

export function main(): void {
  runBlocksBuild();
}

if (isMain(import.meta.url)) {
  main();
}
