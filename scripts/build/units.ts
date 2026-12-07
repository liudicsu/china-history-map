/**
 * M2 2.3 units.ts — TGAZ dump → UnitVersion[] / UnitChange[] (admin only).
 * Keeps only versions intersecting MVP_RANGE [907, 1369).
 * Lineage context outside the range may be retained in clusters (see clusters.ts),
 * but UnitVersion rows for product output are clipped to MVP_RANGE.
 *
 * Licence: TGAZ CC BY-NC → admin package only. Never write to core.
 */

import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import type { UnitChange, UnitVersion } from '../../schema/types';
import { isMain } from '../lib/cli';
import {
  TGAZ_LICENSE,
  clipToMvpRange,
  intersectsMvpRange,
  mapUnitLevel,
  tgazClosedToHalfOpen,
  unitIdFromTgaz,
} from './units-lib';

export interface TgazPlaceRecord {
  id: number;
  sysId: string;
  name: string;
  generic: string;
  levRank: string | null;
  begYr: number;
  endYr: number;
  lng: number | null;
  lat: number | null;
  presentText: string | null;
  censoredEnd: boolean;
  approxStart: boolean;
  approxEnd: boolean;
}

export interface TgazPartOfEdge {
  childSysId: string;
  parentSysId: string;
  beginYear: number;
  endYear: number;
}

export interface TgazPrecByEdge {
  /** The later unit (placename_id). */
  fromSysId: string;
  /** The predecessor (prec_id). */
  precSysId: string;
}

export interface UnitsBuildResult {
  versions: UnitVersion[];
  changes: UnitChange[];
  placesBySysId: Map<string, TgazPlaceRecord>;
  partOf: TgazPartOfEdge[];
  precBy: TgazPrecByEdge[];
  skippedOutsideMvp: number;
  sourcePath: string;
}

const TGAZ_DEFAULT = process.env.TGAZ_SQLITE_PATH ?? path.join('data-raw', 'tgaz', 'tgaz.sqlite');

export function loadTgazSqlite(dbPath: string = TGAZ_DEFAULT): Database.Database {
  if (!fs.existsSync(dbPath)) {
    throw new Error(
      `缺少本地 TGAZ sqlite：${dbPath}。请先 pnpm data:fetch -- --only=tgaz（或链接 data-raw/tgaz）。禁止从网上下载写入 git。`,
    );
  }
  return new Database(dbPath, { readonly: true, fileMustExist: true });
}

function parseCoord(raw: string | null): number | null {
  if (raw == null || raw === '') return null;
  const n = Number.parseFloat(raw);
  return Number.isFinite(n) ? n : null;
}

/** Load administrative placenames (any year) for lineage context; filter later. */
export function loadAllAdminPlaces(db: Database.Database): TgazPlaceRecord[] {
  const nameRows = db
    .prepare(
      `SELECT placename_id AS id, written_form AS name
       FROM spelling
       WHERE script_id = 2 AND default_per_type = 1`,
    )
    .all() as { id: number; name: string }[];
  const nameById = new Map<number, string>();
  for (const row of nameRows) {
    if (!nameById.has(row.id)) nameById.set(row.id, row.name);
  }

  const presentRows = db
    .prepare(
      `SELECT placename_id AS id, text_value AS text
       FROM present_loc
       ORDER BY id`,
    )
    .all() as { id: number; text: string }[];
  const presentById = new Map<number, string>();
  for (const row of presentRows) {
    if (!presentById.has(row.id)) presentById.set(row.id, row.text);
  }

  const rows = db
    .prepare(
      `SELECT p.id AS id,
              p.sys_id AS sys_id,
              p.beg_yr AS beg_yr,
              p.end_yr AS end_yr,
              p.lev_rank AS lev_rank,
              p.x_coord AS x_coord,
              p.y_coord AS y_coord,
              p.beg_rule_id AS beg_rule,
              p.end_rule_id AS end_rule,
              f.name_vn AS generic
       FROM placename p
       JOIN ftype f ON f.id = p.ftype_id
       WHERE f.adl_class = 'administrative areas'
         AND p.beg_yr IS NOT NULL AND p.end_yr IS NOT NULL
         AND p.beg_yr <= p.end_yr`,
    )
    .all() as {
    id: number;
    sys_id: string;
    beg_yr: number;
    end_yr: number;
    lev_rank: string | null;
    x_coord: string | null;
    y_coord: string | null;
    beg_rule: number | null;
    end_rule: number | null;
    generic: string;
  }[];

  const out: TgazPlaceRecord[] = [];
  for (const row of rows) {
    const name = nameById.get(row.id);
    if (!name) continue;
    out.push({
      id: row.id,
      sysId: row.sys_id,
      name,
      generic: row.generic,
      levRank: row.lev_rank,
      begYr: row.beg_yr,
      endYr: row.end_yr,
      lng: parseCoord(row.x_coord),
      lat: parseCoord(row.y_coord),
      presentText: presentById.get(row.id) ?? null,
      censoredEnd: row.end_yr === 1911,
      approxStart: row.beg_rule != null && row.beg_rule !== 0,
      approxEnd: row.end_rule != null && row.end_rule !== 0 && row.end_yr !== 1911,
    });
  }
  return out;
}

export function loadPartOfEdges(db: Database.Database): TgazPartOfEdge[] {
  const rows = db
    .prepare(
      `SELECT c.sys_id AS child_sys, p.sys_id AS parent_sys,
              po.begin_year AS begin_year, po.end_year AS end_year
       FROM part_of po
       JOIN placename c ON c.id = po.child_id
       JOIN placename p ON p.id = po.parent_id
       WHERE po.begin_year IS NOT NULL AND po.end_year IS NOT NULL
         AND po.begin_year <= po.end_year`,
    )
    .all() as {
    child_sys: string;
    parent_sys: string;
    begin_year: number;
    end_year: number;
  }[];
  return rows.map((r) => ({
    childSysId: r.child_sys,
    parentSysId: r.parent_sys,
    beginYear: r.begin_year,
    endYear: r.end_year,
  }));
}

export function loadPrecByEdges(db: Database.Database): TgazPrecByEdge[] {
  const rows = db
    .prepare(
      `SELECT a.sys_id AS from_sys, b.sys_id AS prec_sys
       FROM prec_by pb
       JOIN placename a ON a.id = pb.placename_id
       JOIN placename b ON b.id = pb.prec_id`,
    )
    .all() as { from_sys: string; prec_sys: string }[];
  return rows.map((r) => ({ fromSysId: r.from_sys, precSysId: r.prec_sys }));
}

/**
 * Build UnitVersion rows clipped to MVP_RANGE. clusterId / parents / regimeId
 * are filled by clusters.ts / assign.ts; placeholders are set here so the
 * object is schema-shaped before those passes.
 */
export function buildUnitVersions(
  places: TgazPlaceRecord[],
  options: { clusterIdBySysId?: Map<string, string> } = {},
): {
  versions: UnitVersion[];
  skippedOutsideMvp: number;
  placesBySysId: Map<string, TgazPlaceRecord>;
} {
  const versions: UnitVersion[] = [];
  let skippedOutsideMvp = 0;
  const placesBySysId = new Map<string, TgazPlaceRecord>();

  for (const place of places) {
    placesBySysId.set(place.sysId, place);
    const { from, to } = tgazClosedToHalfOpen(place.begYr, place.endYr);
    if (!intersectsMvpRange(from, to)) {
      skippedOutsideMvp += 1;
      continue;
    }
    const clipped = clipToMvpRange(from, to);
    if (!clipped) {
      skippedOutsideMvp += 1;
      continue;
    }

    const clusterId =
      options.clusterIdBySysId?.get(place.sysId) ??
      `cluster:pending-${place.sysId.replace(/^hvd_/, '')}`;

    const version: UnitVersion = {
      id: unitIdFromTgaz(place.sysId),
      type: 'unit',
      name: place.name,
      validFrom: clipped.from,
      validTo: clipped.to,
      approxStart: place.approxStart || undefined,
      approxEnd: place.approxEnd || undefined,
      censoredEnd: place.censoredEnd || undefined,
      present: place.presentText ?? undefined,
      confidence: 'high',
      method: 'recorded',
      sources: [
        {
          id: 'tgaz',
          locator: place.sysId,
          license: TGAZ_LICENSE,
          kind: 'dataset',
        },
      ],
      aiGenerated: true,
      tgazId: place.sysId,
      clusterId,
      level: mapUnitLevel(place.generic, place.levRank),
      generic: place.generic,
      regimeId: 'regime:unassigned',
      parents: [],
      seat:
        place.lng != null && place.lat != null
          ? {
              lng: place.lng,
              lat: place.lat,
              confidence: 'high',
              presentLocation: place.presentText ?? undefined,
            }
          : undefined,
      geomRef: {
        pkg: 'admin',
        fid: 0,
        method: 'none',
        confidence: 'none',
      },
    };
    versions.push(version);
  }

  return { versions, skippedOutsideMvp, placesBySysId };
}

/** Seed UnitChange rows from prec_by rename edges that touch MVP_RANGE. */
export function buildRenameChanges(
  precBy: TgazPrecByEdge[],
  placesBySysId: Map<string, TgazPlaceRecord>,
): UnitChange[] {
  const changes: UnitChange[] = [];
  for (const edge of precBy) {
    const later = placesBySysId.get(edge.fromSysId);
    const earlier = placesBySysId.get(edge.precSysId);
    if (!later || !earlier) continue;
    // Rename year ≈ later.begYr (closed) → half-open event year later.begYr
    const year = later.begYr;
    const { from, to } = tgazClosedToHalfOpen(later.begYr, later.endYr);
    const earlierInterval = tgazClosedToHalfOpen(earlier.begYr, earlier.endYr);
    if (
      !intersectsMvpRange(from, to) &&
      !intersectsMvpRange(earlierInterval.from, earlierInterval.to)
    ) {
      continue;
    }
    const note = `${earlier.name}→${later.name}`.slice(0, 60);
    changes.push({
      id: `uchg:rename-${earlier.sysId}-${later.sysId}`,
      date: { y: year, precision: 'year' },
      kind: 'rename',
      from: [unitIdFromTgaz(earlier.sysId)],
      to: [unitIdFromTgaz(later.sysId)],
      note,
      sources: [
        {
          id: 'tgaz',
          locator: `prec_by:${later.sysId}←${earlier.sysId}`,
          license: TGAZ_LICENSE,
          kind: 'dataset',
        },
      ],
    });
  }
  return changes;
}

export function writeUnitsJson(
  outDir: string,
  versions: UnitVersion[],
  changes: UnitChange[],
): { versionsPath: string; changesPath: string } {
  fs.mkdirSync(outDir, { recursive: true });
  const versionsPath = path.join(outDir, 'unit-versions.json');
  const changesPath = path.join(outDir, 'unit-changes.json');
  fs.writeFileSync(versionsPath, `${JSON.stringify(versions, null, 2)}\n`, 'utf8');
  fs.writeFileSync(changesPath, `${JSON.stringify(changes, null, 2)}\n`, 'utf8');
  return { versionsPath, changesPath };
}

export function buildUnitsFromDb(db: Database.Database): UnitsBuildResult {
  const places = loadAllAdminPlaces(db);
  const partOf = loadPartOfEdges(db);
  const precBy = loadPrecByEdges(db);
  const built = buildUnitVersions(places);
  const changes = buildRenameChanges(precBy, built.placesBySysId);
  return {
    versions: built.versions,
    changes,
    placesBySysId: built.placesBySysId,
    partOf,
    precBy,
    skippedOutsideMvp: built.skippedOutsideMvp,
    sourcePath: 'tgaz.sqlite',
  };
}

/** CLI: pnpm exec tsx scripts/build/units.ts */
export function main(argv: string[] = process.argv.slice(2)): void {
  const outDir =
    argv.find((a) => a.startsWith('--out='))?.slice('--out='.length) ??
    path.join('data-build', 'admin', 'units');
  const dbPath = argv.find((a) => a.startsWith('--db='))?.slice('--db='.length) ?? TGAZ_DEFAULT;
  const db = loadTgazSqlite(dbPath);
  try {
    const result = buildUnitsFromDb(db);
    writeUnitsJson(outDir, result.versions, result.changes);
    console.log(
      `units: wrote ${result.versions.length} UnitVersion, ${result.changes.length} UnitChange → ${outDir} (skipped outside MVP: ${result.skippedOutsideMvp})`,
    );
  } finally {
    db.close();
  }
}

if (isMain(import.meta.url)) {
  main();
}
