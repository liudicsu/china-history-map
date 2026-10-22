import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import type { MonthRow, SourcesRecord } from '../../schema/types';
import { dateToJdn } from '../../src/lib/era/calendar';
import { isMain } from '../lib/cli';
import { ROOT_DIR } from '../lib/io';
import { DDBC_COMMIT, DDBC_SHA256, DDBC_URL } from '../fetch/ddbc-time';
import { type EraMonthRow, buildEraTables } from './eras-lib';
import {
  type AddEraOverride,
  type EraOverride,
  applyDropMonths,
  applyEraOverrides,
  loadEraOverrides,
} from './eras-overrides';

interface MonthDbRow {
  id: number;
  era_id: number;
  year: number;
  month: number;
  leap_month: number;
  first: number;
  last: number;
  ganzhi: string;
  start_from: number;
  status: string;
}

interface EraDbRow {
  id: number;
  emperor_id: number;
}

interface EmperorDbRow {
  id: number;
  dynasty_id: number;
}

interface NameDbRow {
  id: number;
  name: string;
}

function nameMap(rows: NameDbRow[]): Map<number, string> {
  return new Map(rows.map((row) => [row.id, row.name]));
}

function altNameMap(rows: NameDbRow[]): Map<number, string[]> {
  const result = new Map<number, string[]>();
  for (const row of rows) {
    const list = result.get(row.id) ?? [];
    list.push(row.name);
    result.set(row.id, list);
  }
  return result;
}

function dateTextToJdn(text: string): number | null {
  const match = /^(-?\d{1,6})-(\d{2})-(\d{2})$/.exec(text);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!Number.isInteger(year) || month < 1 || month > 12 || day < 1 || day > 31) return null;
  return dateToJdn(year, month, day);
}

function crossCheckAddedEras(
  overrides: EraOverride[],
  months: MonthDbRow[],
  eraDb: Map<number, EraDbRow>,
  emperorDb: Map<number, EmperorDbRow>,
  warnings: string[],
): void {
  const dynastyOfEra = new Map<number, number>();
  for (const [eraId, era] of eraDb) {
    const emperor = emperorDb.get(era.emperor_id);
    if (emperor) dynastyOfEra.set(eraId, emperor.dynasty_id);
  }

  for (const override of overrides) {
    if (override.op !== 'add-era' || override.crossCheckDynasty === undefined) continue;
    const added = override as AddEraOverride;
    for (const year of added.years) {
      const firstJdn = dateTextToJdn(year.firstDay);
      const lastJdn = dateTextToJdn(year.lastDay);
      if (firstJdn === null || lastJdn === null) continue;

      const sameDynasty = months.filter(
        (month) =>
          dynastyOfEra.get(month.era_id) === added.crossCheckDynasty &&
          Boolean(month.leap_month) === Boolean(year.firstLeap) &&
          month.month === year.firstMonth,
      );
      const closest = sameDynasty
        .map((month) => ({ month, distance: Math.abs(month.first - firstJdn) }))
        .sort((a, b) => a.distance - b.distance)[0]?.month;
      if (!closest || Math.abs(closest.first - firstJdn) > 60) continue;

      const lastCandidates = months.filter(
        (month) =>
          dynastyOfEra.get(month.era_id) === added.crossCheckDynasty &&
          Boolean(month.leap_month) === Boolean(year.lastLeap) &&
          month.month === year.lastMonth,
      );
      const closestLast = lastCandidates
        .map((month) => ({ month, distance: Math.abs(month.last - lastJdn) }))
        .sort((a, b) => a.distance - b.distance)[0]?.month;

      if (closest.first !== firstJdn || (closestLast && closestLast.last !== lastJdn)) {
        warnings.push(
          `${override.id}: 与 DDBC 王朝 ${added.crossCheckDynasty} 月表不符（人工 ${year.firstDay}/${year.lastDay}，DDBC ${closest.first}/${closestLast?.last ?? '?'}）`,
        );
      }
    }
  }
}

function readMonths(db: Database.Database): MonthDbRow[] {
  return db
    .prepare(
      `select id, era_id, year, month, leap_month, first, last, ganzhi, start_from, status
         from t_month
        order by first, last, id`,
    )
    .all() as MonthDbRow[];
}

function readEraRows(db: Database.Database): EraDbRow[] {
  return db.prepare('select id, emperor_id from t_era').all() as EraDbRow[];
}

function readEmperorRows(db: Database.Database): EmperorDbRow[] {
  return db.prepare('select id, dynasty_id from t_emperor').all() as EmperorDbRow[];
}

function primaryNames(db: Database.Database, table: string, idColumn: string): NameDbRow[] {
  return db
    .prepare(
      `select ${idColumn} as id, name from ${table}
        where language_id = 1 and ranking = 0`,
    )
    .all() as NameDbRow[];
}

function alternateNames(db: Database.Database, table: string, idColumn: string): NameDbRow[] {
  return db
    .prepare(
      `select ${idColumn} as id, name from ${table}
        where language_id = 1 and ranking > 0
        order by ${idColumn}, ranking`,
    )
    .all() as NameDbRow[];
}

function droppedByOverride(override: EraOverride, month: MonthDbRow): boolean {
  if (override.op !== 'drop-months') return false;
  if (month.era_id !== override.target.ddbcEraId || month.year !== override.target.yearNo) {
    return false;
  }
  if (!override.target.months) return true;
  return override.target.months.some(
    (target) => target.month === month.month && Boolean(target.leap) === Boolean(month.leap_month),
  );
}

export interface ErasBuildOptions {
  rootDir?: string;
}

export function runErasBuild(options: ErasBuildOptions = {}): void {
  const rootDir = options.rootDir ?? ROOT_DIR;
  const sqlitePath = join(rootDir, 'data-raw', 'ddbc', 'time.sqlite');
  if (!existsSync(sqlitePath)) {
    throw new Error(
      '缺少 data-raw/ddbc/time.sqlite，先运行 npm run data:fetch -- --only=ddbc-time',
    );
  }

  const overridesResult = loadEraOverrides(rootDir);
  if (overridesResult.issues.length > 0) {
    for (const issue of overridesResult.issues) {
      console.error(`${issue.level.toUpperCase()} ${issue.file}:${issue.path}: ${issue.message}`);
    }
    throw new Error('纪年覆写校验失败');
  }
  const overrides = overridesResult.overrides;

  const db = new Database(sqlitePath, { readonly: true });
  let allMonths: MonthDbRow[];
  let eraDbRows: EraDbRow[];
  let emperorDbRows: EmperorDbRow[];
  let eraNames: Map<number, string>;
  let eraAltNames: Map<number, string[]>;
  let emperorNames: Map<number, string>;
  let emperorAltNames: Map<number, string[]>;
  let dynastyNames: Map<number, string>;

  try {
    allMonths = readMonths(db);
    eraDbRows = readEraRows(db);
    emperorDbRows = readEmperorRows(db);
    eraNames = nameMap(primaryNames(db, 't_era_names', 'era_id'));
    eraAltNames = altNameMap(alternateNames(db, 't_era_names', 'era_id'));
    emperorNames = nameMap(primaryNames(db, 't_emperor_names', 'emperor_id'));
    emperorAltNames = altNameMap(alternateNames(db, 't_emperor_names', 'emperor_id'));
    dynastyNames = nameMap(primaryNames(db, 't_dynasty_names', 'dynasty_id'));
  } finally {
    db.close();
  }

  const eraDb = new Map(eraDbRows.map((row) => [row.id, row]));
  const emperorDb = new Map(emperorDbRows.map((row) => [row.id, row]));

  const buildRows: EraMonthRow[] = [];
  for (const month of allMonths) {
    const era = eraDb.get(month.era_id);
    if (!era) continue;
    const emperor = emperorDb.get(era.emperor_id);
    if (!emperor) continue;
    const eraName = eraNames.get(month.era_id);
    const emperorName = emperorNames.get(era.emperor_id);
    const dynastyName = dynastyNames.get(emperor.dynasty_id);
    if (!eraName || !emperorName || !dynastyName) continue;

    buildRows.push({
      monthId: month.id,
      eraId: month.era_id,
      eraName,
      eraAltNames: eraAltNames.get(month.era_id) ?? [],
      emperorId: era.emperor_id,
      emperorName,
      emperorAltNames: emperorAltNames.get(era.emperor_id) ?? [],
      dynastyId: emperor.dynasty_id,
      dynastyName,
      year: month.year,
      month: month.month,
      leap: Boolean(month.leap_month),
      first: month.first,
      last: month.last,
      ganzhi: month.ganzhi,
      startFrom: month.start_from,
      status: month.status,
    });
  }

  const dropped = applyDropMonths(buildRows, overrides);
  if (dropped.issues.length > 0) {
    for (const issue of dropped.issues) {
      console.error(`${issue.level.toUpperCase()} ${issue.file}:${issue.path}: ${issue.message}`);
    }
    throw new Error('纪年覆写应用失败');
  }

  const tables = buildEraTables(dropped.rows);
  const applied = applyEraOverrides(tables, overrides);
  if (applied.issues.length > 0) {
    for (const issue of applied.issues) {
      console.error(`${issue.level.toUpperCase()} ${issue.file}:${issue.path}: ${issue.message}`);
    }
    throw new Error('纪年覆写应用失败');
  }

  tables.warnings.push(...dropped.warnings);
  crossCheckAddedEras(overrides, allMonths, eraDb, emperorDb, tables.warnings);

  tables.eras.sort((a, b) => a.startJdn - b.startJdn || a.id.localeCompare(b.id));

  const builtAt = new Date().toISOString();
  const erasDir = join(rootDir, 'public', 'data', 'eras');
  mkdirSync(erasDir, { recursive: true });

  const months: MonthRow[] = allMonths
    .filter(
      (month) =>
        month.status !== 'P' && !overrides.some((override) => droppedByOverride(override, month)),
    )
    .map((month) => ({
      eraId: `era:ddbc-${month.era_id}`,
      yearNo: month.year,
      month: month.month,
      leap: Boolean(month.leap_month),
      firstJdn: month.first,
      lastJdn: month.last,
    }));

  const erasJson = {
    version: 1,
    builtAt,
    source: { id: 'ddbc-time', commit: DDBC_COMMIT, sha256: DDBC_SHA256 },
    regimes: tables.regimes,
    rulers: tables.rulers,
    eras: tables.eras,
    eraNames: tables.eraNames,
    eraYears: tables.eraYears,
  };

  writeFileSync(join(erasDir, 'eras.json'), JSON.stringify(erasJson));
  writeFileSync(join(erasDir, 'months.json'), JSON.stringify({ version: 1, months }));
  writeFileSync(join(erasDir, 'event-dates.json'), JSON.stringify({}));

  const usedSourceIds = new Set(applied.sourceIds);
  if (dropped.applied > 0) {
    for (const override of overrides) {
      if (override.op === 'drop-months') {
        for (const source of override.sources) usedSourceIds.add(source.id);
      }
    }
  }

  const ddbcSource = {
    id: 'ddbc-time',
    license: 'CC-BY-SA-3.0',
    url: DDBC_URL,
    version: DDBC_COMMIT,
    sha256: DDBC_SHA256,
  };
  const usedSources = [...usedSourceIds].sort().map((id) => ({ id, license: 'PD' }));
  const sourcesJson: SourcesRecord[] = [
    'eras/eras.json',
    'eras/months.json',
    'eras/event-dates.json',
  ].map((file) => ({
    file,
    sources: [ddbcSource, ...usedSources],
    builtAt,
    script: 'scripts/build/eras.ts',
  }));
  writeFileSync(join(erasDir, 'SOURCES.json'), `${JSON.stringify(sourcesJson, null, 2)}\n`);

  for (const warning of tables.warnings) console.warn(`WARN ${warning}`);
  console.log(
    `eras: ${tables.eras.length}, eraYears: ${tables.eraYears.length}, months: ${months.length}, droppedProlepsis: ${tables.droppedProlepsis}, anchorGanzhiMismatch: ${tables.anchorGanzhiMismatch}, overrides: ${dropped.applied + applied.applied}`,
  );
  console.log(`wrote ${erasDir}`);
}

if (isMain(import.meta.url)) {
  try {
    runErasBuild();
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
