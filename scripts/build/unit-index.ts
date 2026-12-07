/**
 * M2 2.6 — build public/data/admin/unit-index.json from sourced unit-versions + places.
 * Optional: join county placeId from data-build dissolve geojson (not inventing names).
 * NOT part of default data:build — invoke with --only=unit-index.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isMain } from '../lib/cli';
import type { UnitIndex, UnitIndexEntry } from '../../src/map/unit-index';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = join(here, '../..');

export const UNIT_VERSIONS_PATH = 'data-build/admin/units/unit-versions.json';
export const PLACES_PATH = 'data-build/admin/places/places.json';
export const COUNTY_DISSOLVE_PATH = 'data-build/admin/blocks/units-county.geojson';
export const UNIT_INDEX_OUT = 'public/data/admin/unit-index.json';

type RawUnit = {
  id?: unknown;
  name?: unknown;
  level?: unknown;
  validFrom?: unknown;
  validTo?: unknown;
  parents?: unknown;
  seat?: unknown;
};

type RawPlace = { id?: unknown; name?: unknown };

function readJson(path: string): unknown {
  return JSON.parse(readFileSync(path, 'utf8')) as unknown;
}

function asParents(raw: unknown): UnitIndexEntry['parents'] {
  if (!Array.isArray(raw)) return [];
  const out: UnitIndexEntry['parents'] = [];
  for (const p of raw) {
    if (!p || typeof p !== 'object') continue;
    const row = p as { id?: unknown; from?: unknown; to?: unknown };
    if (typeof row.id !== 'string') continue;
    if (typeof row.from !== 'number' || typeof row.to !== 'number') continue;
    out.push({ id: row.id, from: row.from, to: row.to });
  }
  return out;
}

function asSeat(raw: unknown): UnitIndexEntry['seat'] {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as { lng?: unknown; lat?: unknown };
  if (typeof s.lng !== 'number' || typeof s.lat !== 'number') return null;
  if (!Number.isFinite(s.lng) || !Number.isFinite(s.lat)) return null;
  return { lng: s.lng, lat: s.lat };
}

/** unitId → placeId from county dissolve faces (sourced seat-PIP assignments). */
export function placeIdsFromCountyDissolve(geojsonPath: string): Record<string, string> {
  if (!existsSync(geojsonPath)) return {};
  const raw = readJson(geojsonPath) as { features?: unknown };
  if (!Array.isArray(raw.features)) return {};
  const out: Record<string, string> = {};
  for (const f of raw.features) {
    if (!f || typeof f !== 'object') continue;
    const props = (f as { properties?: Record<string, unknown> }).properties;
    if (!props) continue;
    const unitId = props.unitId;
    const placeId = props.placeId;
    if (typeof unitId === 'string' && typeof placeId === 'string' && placeId) {
      out[unitId] = placeId;
    }
  }
  return out;
}

export function buildUnitIndex(options: {
  versionsPath: string;
  placesPath: string;
  countyDissolvePath?: string;
}): UnitIndex {
  const versionsRaw = readJson(options.versionsPath);
  if (!Array.isArray(versionsRaw)) {
    throw new Error(`${options.versionsPath} 必须是 UnitVersion 数组`);
  }
  const placeIds = options.countyDissolvePath
    ? placeIdsFromCountyDissolve(options.countyDissolvePath)
    : {};

  const units: Record<string, UnitIndexEntry> = {};
  for (const row of versionsRaw as RawUnit[]) {
    if (typeof row.id !== 'string' || !row.id) continue;
    const name = typeof row.name === 'string' && row.name.trim() ? row.name.trim() : row.id;
    const entry: UnitIndexEntry = {
      name,
      level: typeof row.level === 'string' ? row.level : undefined,
      vf: typeof row.validFrom === 'number' ? row.validFrom : null,
      vt: typeof row.validTo === 'number' ? row.validTo : null,
      parents: asParents(row.parents),
      seat: asSeat(row.seat),
    };
    const placeId = placeIds[row.id];
    if (placeId) entry.placeId = placeId;
    units[row.id] = entry;
  }

  const placesFile = readJson(options.placesPath) as { places?: RawPlace[] } | RawPlace[];
  const placesList = Array.isArray(placesFile)
    ? placesFile
    : Array.isArray(placesFile.places)
      ? placesFile.places
      : [];
  const places: Record<string, { name: string }> = {};
  for (const p of placesList) {
    if (typeof p?.id !== 'string' || typeof p?.name !== 'string' || !p.name.trim()) continue;
    places[p.id] = { name: p.name.trim() };
  }

  return {
    schema: 'unit-index/1',
    notice:
      '古名来自 TGAZ UnitVersion；今名仅在有 placeId（县级 dissolve 对照）且 places 能解出时写入，不生造。',
    units,
    places,
  };
}

export function runUnitIndexBuild(rootDir: string = ROOT): string {
  const versionsPath = join(rootDir, UNIT_VERSIONS_PATH);
  const placesPath = join(rootDir, PLACES_PATH);
  const countyPath = join(rootDir, COUNTY_DISSOLVE_PATH);
  if (!existsSync(versionsPath)) {
    throw new Error(`缺少 ${versionsPath}。请先 pnpm data:build -- --only=units`);
  }
  if (!existsSync(placesPath)) {
    throw new Error(`缺少 ${placesPath}。请先 pnpm data:build -- --only=places`);
  }
  const index = buildUnitIndex({
    versionsPath,
    placesPath,
    countyDissolvePath: existsSync(countyPath) ? countyPath : undefined,
  });
  const outPath = join(rootDir, UNIT_INDEX_OUT);
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, `${JSON.stringify(index)}\n`);
  const withSeat = Object.values(index.units).filter((u) => u.seat).length;
  const withPlace = Object.values(index.units).filter((u) => u.placeId).length;
  console.log(
    `unit-index: units=${Object.keys(index.units).length} places=${Object.keys(index.places).length} seats=${withSeat} placeIds=${withPlace} → ${UNIT_INDEX_OUT}`,
  );
  return outPath;
}

if (isMain(import.meta.url)) {
  try {
    runUnitIndexBuild();
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
