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
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import booleanPointInPolygon from '@turf/boolean-point-in-polygon';
import { featureCollection, point } from '@turf/helpers';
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

/** Parent unit id active at year y (half-open), preferring r2 then r1. */
export function parentAtLevel(
  version: UnitVersion,
  byId: Map<string, UnitVersion>,
  year: number,
  level: 'r2' | 'r1',
): string | null {
  for (const p of version.parents ?? []) {
    if (year < p.from || year >= p.to) continue;
    const parent = byId.get(p.id);
    if (parent?.level === level) return parent.id;
  }
  // Walk one step if direct parent is not the requested level
  for (const p of version.parents ?? []) {
    if (year < p.from || year >= p.to) continue;
    const parent = byId.get(p.id);
    if (!parent) continue;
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

export function dissolveSpan(
  assignments: BrickAssignment[],
  linkedByShape: Map<string, LinkedBrick>,
  year: number,
  vf: number,
  vt: number,
  fidStart: number,
): {
  features: Feature<Polygon | MultiPolygon, DissolvedFeatureProps>[];
  territory: TerritoryUnitsRecord[];
  nextFid: number;
} {
  // Thin wrapper kept for unit tests: dissolve the active membership at `year`
  // as a single [vf,vt) snapshot.
  return dissolveGroups(assignments, linkedByShape, [{ vf, vt, year }], fidStart);
}

interface SpanSpec {
  vf: number;
  vt: number;
  year: number;
}

function dissolveGroups(
  assignments: BrickAssignment[],
  linkedByShape: Map<string, LinkedBrick>,
  spans: SpanSpec[],
  fidStart: number,
): {
  features: Feature<Polygon | MultiPolygon, DissolvedFeatureProps>[];
  territory: TerritoryUnitsRecord[];
  nextFid: number;
} {
  const features: Feature<Polygon | MultiPolygon, DissolvedFeatureProps>[] = [];
  const territory: TerritoryUnitsRecord[] = [];
  let fid = fidStart;

  const pushGroup = (
    level: AdminLevel,
    key: string,
    rows: BrickAssignment[],
    vf: number,
    vt: number,
    extra: Partial<DissolvedFeatureProps>,
  ) => {
    const feats: PolyFeat[] = [];
    const shapeKeys: string[] = [];
    for (const row of rows) {
      const lb = linkedByShape.get(row.shapeId);
      if (lb) {
        feats.push(lb.feature);
        shapeKeys.push(row.shapeId);
      }
    }
    const geometry = unionGeometries(feats, shapeKeys.sort().join('+'));
    if (!geometry) return;
    const vid = `${level}:${key}:${vf}-${vt}`;
    features.push({
      type: 'Feature',
      geometry,
      properties: {
        fid,
        vid,
        level,
        vf,
        vt,
        ...extra,
      },
    });
    if (level === 'regime' && extra.regimeId && !extra.regimeId.endsWith('unassigned')) {
      territory.push({
        id: `territory:units-dissolve:${extra.regimeId}:${vf}-${vt}`,
        type: 'territory-piece',
        source: 'units-dissolve',
        method: 'algorithmic',
        regimeId: extra.regimeId,
        vf,
        vt,
        confidence: 'low',
        aiGenerated: true,
        geomRef: { pkg: 'admin', fid },
        sources: rows[0]?.sources ?? [],
      });
    }
    fid += 1;
  };

  for (const span of spans) {
    const active = activeAt(assignments, span.year);
    const byUnit = new Map<string, BrickAssignment[]>();
    for (const a of active) {
      const list = byUnit.get(a.unitId) ?? [];
      list.push(a);
      byUnit.set(a.unitId, list);
    }
    for (const [unitId, rows] of byUnit) {
      pushGroup('county', unitId, rows, span.vf, span.vt, {
        unitId,
        placeId: rows[0]?.placeId,
        regimeId: rows[0]?.regimeId,
      });
    }
    const byR2 = new Map<string, BrickAssignment[]>();
    for (const a of active) {
      if (!a.parentR2Id) continue;
      const list = byR2.get(a.parentR2Id) ?? [];
      list.push(a);
      byR2.set(a.parentR2Id, list);
    }
    for (const [r2Id, rows] of byR2) {
      pushGroup('r2', r2Id, rows, span.vf, span.vt, {
        unitId: r2Id,
        regimeId: rows[0]?.regimeId,
      });
    }
    const byR1 = new Map<string, BrickAssignment[]>();
    for (const a of active) {
      if (!a.parentR1Id) continue;
      const list = byR1.get(a.parentR1Id) ?? [];
      list.push(a);
      byR1.set(a.parentR1Id, list);
    }
    for (const [r1Id, rows] of byR1) {
      pushGroup('r1', r1Id, rows, span.vf, span.vt, {
        unitId: r1Id,
        regimeId: rows[0]?.regimeId,
      });
    }
    const byRegime = new Map<string, BrickAssignment[]>();
    for (const a of active) {
      if (!a.regimeId || a.regimeId.endsWith('unassigned')) continue;
      const list = byRegime.get(a.regimeId) ?? [];
      list.push(a);
      byRegime.set(a.regimeId, list);
    }
    for (const [regimeId, rows] of byRegime) {
      pushGroup('regime', regimeId, rows, span.vf, span.vt, { regimeId });
    }
  }

  return { features, territory, nextFid: fid };
}

/**
 * Per-entity continuous spans: each unit / r2 / r1 / regime keeps its own [vf,vt)
 * from assignments, so we dissolve once per entity interval (not once per global
 * year edge × every entity).
 */
export function entitySpans(
  assignments: BrickAssignment[],
): { level: AdminLevel; key: string; vf: number; vt: number; rows: BrickAssignment[] }[] {
  type Agg = { vf: number; vt: number; rows: BrickAssignment[] };
  const county = new Map<string, Agg>();
  const r2 = new Map<string, Agg>();
  const r1 = new Map<string, Agg>();
  const regime = new Map<string, Agg>();

  const bump = (map: Map<string, Agg>, key: string, row: BrickAssignment) => {
    const cur = map.get(key);
    if (!cur) {
      map.set(key, { vf: row.vf, vt: row.vt, rows: [row] });
      return;
    }
    cur.vf = Math.min(cur.vf, row.vf);
    cur.vt = Math.max(cur.vt, row.vt);
    cur.rows.push(row);
  };

  for (const a of assignments) {
    bump(county, a.unitId, a);
    if (a.parentR2Id) bump(r2, a.parentR2Id, a);
    if (a.parentR1Id) bump(r1, a.parentR1Id, a);
    if (a.regimeId && !a.regimeId.endsWith('unassigned')) bump(regime, a.regimeId, a);
  }

  const out: { level: AdminLevel; key: string; vf: number; vt: number; rows: BrickAssignment[] }[] =
    [];
  for (const [key, agg] of county) out.push({ level: 'county', key, ...agg });
  for (const [key, agg] of r2) out.push({ level: 'r2', key, ...agg });
  for (const [key, agg] of r1) out.push({ level: 'r1', key, ...agg });
  for (const [key, agg] of regime) out.push({ level: 'regime', key, ...agg });
  return out;
}

export function dissolveAllYears(
  assignments: BrickAssignment[],
  linked: LinkedBrick[],
  range: readonly [number, number] = MVP_RANGE,
): {
  features: Feature<Polygon | MultiPolygon, DissolvedFeatureProps>[];
  territory: TerritoryUnitsRecord[];
  breakpoints: number[];
} {
  const linkedByShape = new Map(linked.map((l) => [l.brick.shapeId, l]));
  const features: Feature<Polygon | MultiPolygon, DissolvedFeatureProps>[] = [];
  const territory: TerritoryUnitsRecord[] = [];
  let fid = 1;
  const spans = entitySpans(assignments);
  for (const span of spans) {
    const vf = Math.max(span.vf, range[0]);
    const vt = Math.min(span.vt, range[1]);
    if (vf >= vt) continue;
    // Rows may cover sub-intervals; use bricks from rows overlapping [vf,vt)
    const rows = span.rows.filter((r) => r.vf < vt && vf < r.vt);
    if (rows.length === 0) continue;
    const feats: PolyFeat[] = [];
    const shapeKeys: string[] = [];
    const seen = new Set<string>();
    for (const row of rows) {
      if (seen.has(row.shapeId)) continue;
      seen.add(row.shapeId);
      const lb = linkedByShape.get(row.shapeId);
      if (lb) {
        feats.push(lb.feature);
        shapeKeys.push(row.shapeId);
      }
    }
    const geometry = unionGeometries(feats, shapeKeys.sort().join('+'));
    if (!geometry) continue;
    const vid = `${span.level}:${span.key}:${vf}-${vt}`;
    features.push({
      type: 'Feature',
      geometry,
      properties: {
        fid,
        vid,
        level: span.level,
        vf,
        vt,
        unitId: span.level === 'regime' ? undefined : span.key,
        placeId: span.level === 'county' ? rows[0]?.placeId : undefined,
        regimeId: span.level === 'regime' ? span.key : rows[0]?.regimeId,
      },
    });
    if (span.level === 'regime') {
      territory.push({
        id: `territory:units-dissolve:${span.key}:${vf}-${vt}`,
        type: 'territory-piece',
        source: 'units-dissolve',
        method: 'algorithmic',
        regimeId: span.key,
        vf,
        vt,
        confidence: 'low',
        aiGenerated: true,
        geomRef: { pkg: 'admin', fid },
        sources: rows[0]?.sources ?? [],
      });
    }
    fid += 1;
  }
  return { features, territory, breakpoints: yearBreakpoints(assignments, range) };
}

function writeFc(path: string, features: Feature[]): void {
  const fc: FeatureCollection = { type: 'FeatureCollection', features };
  writeFileSync(path, `${JSON.stringify(fc)}\n`);
}

function runTippecanoe(args: {
  tippecanoe: string;
  outPath: string;
  name: string;
  description: string;
  layerFiles: { layer: string; path: string }[];
  maxZoom: number;
  /** When true, tippecanoe may exit non-zero after writing an empty archive. */
  allowEmpty?: boolean;
}): void {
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
    // Enforce ~500KB tiles (TASKS 2.5); tippecanoe drops/coalesces as needed.
    '--maximum-tile-bytes=512000',
    '--no-feature-limit',
    '--no-tiny-polygon-reduction',
  ];
  const layerArgs = args.layerFiles.flatMap((l) => ['-L', `${l.layer}:${l.path}`]);
  try {
    execFileSync(args.tippecanoe, [...baseArgs, ...layerArgs], { stdio: 'inherit' });
  } catch (error) {
    if (args.allowEmpty && existsSync(args.outPath)) {
      console.warn(`tippecanoe: ${args.name} 无有效几何，已保留空 pmtiles（${args.outPath}）`);
      return;
    }
    throw error;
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
  const { features, territory, breakpoints } = dissolveAllYears(assignments, linked);

  const buildDir = join(rootDir, BLOCKS_BUILD_DIR);
  mkdirSync(buildDir, { recursive: true });
  const countyPath = join(buildDir, 'units-county.geojson');
  const r2Path = join(buildDir, 'units-r2.geojson');
  const r1Path = join(buildDir, 'units-r1.geojson');
  const regimePath = join(buildDir, 'units-regime.geojson');
  writeFc(
    countyPath,
    features.filter((f) => f.properties?.level === 'county'),
  );
  writeFc(
    r2Path,
    features.filter((f) => f.properties?.level === 'r2'),
  );
  writeFc(
    r1Path,
    features.filter((f) => f.properties?.level === 'r1'),
  );
  writeFc(
    regimePath,
    features.filter((f) => f.properties?.level === 'regime'),
  );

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
      { layer: 'county', path: countyPath },
      { layer: 'r2', path: r2Path },
      { layer: 'r1', path: r1Path },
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
        maxZoom: 10,
      });
    }

    // Always emit territory-units.pmtiles (may be empty when all regimeId are unassigned).
    runTippecanoe({
      tippecanoe,
      outPath: territoryPmtiles,
      name: 'territory-units',
      description: '舆图千年 admin territory-units dissolve (M2 2.5)',
      layerFiles: [{ layer: 'piece', path: regimePath }],
      maxZoom: 8,
      allowEmpty: true,
    });
    const regimeFc = JSON.parse(readFileSync(regimePath, 'utf8')) as FeatureCollection;
    if (regimeFc.features.length === 0) {
      console.warn(
        'blocks: territory-units.pmtiles 为空归档（当前无已赋 regimeId 的 CountyYearSegment；未生造政权）',
      );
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
  };
  console.log(
    `blocks: linked=${stats.bricksLinked}/${stats.bricksTotal} seatAssigned=${stats.seatAssigned} miss=${stats.seatMiss} conflictCleared=${stats.seatConflictCleared} county=${stats.countyFaces} r2=${stats.r2Faces} r1=${stats.r1Faces} territory=${stats.territoryPieces} breakpoints=${stats.yearBreakpoints}`,
  );
  return stats;
}

export function main(): void {
  runBlocksBuild();
}

if (isMain(import.meta.url)) {
  main();
}
