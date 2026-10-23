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
  applyMergeEras,
  applyMonthOverrides,
  buildAddEraMonthRows,
  eraNameOverrides,
  loadEraOverrides,
  remapMergeEraRows,
  validateEraNameOverrides,
  OVERRIDES_PATH,
} from './eras-overrides';
import { applyEraClaims, loadEraClaims } from './eras-claims';
import {
  applyRegimeSnapshotMeta,
  ddbcDynastyOf,
  loadExcludedDdbcDynastyIds,
  loadRegimeIdIndex,
  regimeIdForDynasty,
  validateBuiltRegimeIds,
  validateEraLifespans,
  validateExcludedDynastyIds,
} from './eras-regime-ids';
import { checkMonthContinuity } from './eras-continuity';
import { loadContinuityAllow, matchContinuityAllowlist } from './eras-continuity-allow';
import { loadNotImported, matchNotImported } from './eras-not-imported';
import { loadDatasetLicenses } from '../validate/refs';

interface MonthDbRow {
  id: number;
  era_id: number;
  year: number;
  month: number;
  leap_month: number;
  month_name: string;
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
    for (const year of added.years ?? []) {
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
      `select id, era_id, year, month, leap_month, month_name, first, last, ganzhi, start_from, status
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

export function usedSourceEntries(
  ids: Iterable<string>,
  datasetLicenses: Map<string, string>,
): { id: string; license: string }[] {
  const seen = new Set<string>();
  const result: { id: string; license: string }[] = [];
  for (const id of ids) {
    if (id === 'ddbc-time') continue;
    if (seen.has(id)) continue;
    seen.add(id);
    const license = datasetLicenses.get(id) ?? 'PD';
    result.push({ id, license });
  }
  result.sort((a, b) => a.id.localeCompare(b.id));
  return result;
}

export interface ErasBuildOptions {
  rootDir?: string;
}

export function toMonthRows(rows: EraMonthRow[]): MonthRow[] {
  return rows
    .filter((row) => row.status !== 'P')
    .map((row) => ({
      eraId: row.eraIdText ?? `era:ddbc-${row.eraId}`,
      yearNo: row.year,
      month: row.month,
      leap: row.leap,
      firstJdn: row.first,
      lastJdn: row.last,
      ...(row.startFrom !== 1 ? { startFrom: row.startFrom } : {}),
    }));
}

export function filterUnimportedEras(
  rows: EraMonthRow[],
  unimportedEras: ReadonlySet<number>,
): EraMonthRow[] {
  return rows.filter((row) => !unimportedEras.has(row.eraId));
}

export function runErasBuild(options: ErasBuildOptions = {}): void {
  const rootDir = options.rootDir ?? ROOT_DIR;
  const sqlitePath = join(rootDir, 'data-raw', 'ddbc', 'time.sqlite');
  if (!existsSync(sqlitePath)) {
    throw new Error(
      '缺少 data-raw/ddbc/time.sqlite，先运行 npm run data:fetch -- --only=ddbc-time',
    );
  }

  const regimeIdsResult = loadRegimeIdIndex(rootDir);
  if (regimeIdsResult.issues.length > 0) {
    for (const issue of regimeIdsResult.issues) {
      console.error(`${issue.level.toUpperCase()} ${issue.file}:${issue.path}: ${issue.message}`);
    }
    throw new Error('政权 id 快照无效');
  }
  const regimeIndex = regimeIdsResult.index;

  const overridesResult = loadEraOverrides(rootDir);
  if (overridesResult.issues.length > 0) {
    for (const issue of overridesResult.issues) {
      console.error(`${issue.level.toUpperCase()} ${issue.file}:${issue.path}: ${issue.message}`);
    }
    throw new Error('纪年覆写校验失败');
  }
  const overrides = overridesResult.overrides;

  const claimsResult = loadEraClaims(rootDir);
  if (claimsResult.issues.length > 0) {
    for (const issue of claimsResult.issues) {
      console.error(`${issue.level.toUpperCase()} ${issue.file}:${issue.path}: ${issue.message}`);
    }
    throw new Error('纪年 claims 校验失败');
  }

  const continuityAllow = loadContinuityAllow(rootDir);
  if (continuityAllow.issues.length > 0) {
    for (const issue of continuityAllow.issues) {
      console.error(`${issue.level.toUpperCase()} ${issue.file}:${issue.path}: ${issue.message}`);
    }
    throw new Error('纪年连续性 allowlist 校验失败');
  }

  const notImported = loadNotImported(rootDir);
  if (notImported.issues.length > 0) {
    for (const issue of notImported.issues) {
      console.error(`${issue.level.toUpperCase()} ${issue.file}:${issue.path}: ${issue.message}`);
    }
    throw new Error('纪年未导入清单校验失败');
  }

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

  const nameOverrides = eraNameOverrides(overrides);
  const nameIssues = validateEraNameOverrides(overrides, eraDb, eraNames, emperorNames);
  if (nameIssues.length > 0) {
    for (const issue of nameIssues) {
      console.error(`${issue.level.toUpperCase()} ${issue.file}:${issue.path}: ${issue.message}`);
    }
    throw new Error('纪年覆写应用失败');
  }
  const appliedNameEras = overrides.filter((override) => override.op === 'name-era').length;

  const allRows: EraMonthRow[] = [];
  // Eras that cannot be imported because DDBC lacks the record or its language_id=1 name. Reported,
  // never dropped silently (LICENSE.md states the import count). They still supply months.json.
  const skippedEras = new Map<number, string>();
  const unimportedEras = new Set<number>();
  for (const month of allMonths) {
    const era = eraDb.get(month.era_id);
    const emperor = era ? emperorDb.get(era.emperor_id) : undefined;
    const eraName = eraNames.get(month.era_id) ?? nameOverrides.eraNames.get(month.era_id);
    const emperorName = era
      ? (emperorNames.get(era.emperor_id) ?? nameOverrides.rulerNames.get(month.era_id))
      : undefined;
    const dynastyName = emperor ? dynastyNames.get(emperor.dynasty_id) : undefined;
    if (!era || !emperor || !eraName || !emperorName || !dynastyName) {
      unimportedEras.add(month.era_id);
      if (month.status !== 'P' && !skippedEras.has(month.era_id)) {
        const missing = !era
          ? 't_era 记录'
          : !emperor
            ? `t_emperor ${era.emperor_id}`
            : !eraName
              ? '年号名（language_id=1）'
              : !emperorName
                ? `帝王 ${era.emperor_id} 的名称（language_id=1）`
                : `朝代 ${emperor.dynasty_id} 的名称（language_id=1）`;
        skippedEras.set(month.era_id, missing);
      }
    }

    allRows.push({
      monthId: month.id,
      eraId: month.era_id,
      eraName: eraName ?? '',
      eraAltNames: eraAltNames.get(month.era_id) ?? [],
      emperorId: era?.emperor_id ?? 0,
      emperorName: emperorName ?? '',
      emperorAltNames: emperorAltNames.get(era?.emperor_id ?? 0) ?? [],
      dynastyId: emperor?.dynasty_id ?? 0,
      dynastyName: dynastyName ?? '',
      year: month.year,
      month: month.month,
      leap: Boolean(month.leap_month),
      monthNameTrad: month.month_name,
      first: month.first,
      last: month.last,
      ganzhi: month.ganzhi,
      startFrom: month.start_from,
      status: month.status,
    });
  }

  const dropped = applyDropMonths(allRows, overrides);
  if (dropped.issues.length > 0) {
    for (const issue of dropped.issues) {
      console.error(`${issue.level.toUpperCase()} ${issue.file}:${issue.path}: ${issue.message}`);
    }
    throw new Error('纪年覆写应用失败');
  }

  const monthOverrides = applyMonthOverrides(dropped.rows, overrides);
  if (monthOverrides.issues.length > 0) {
    for (const issue of monthOverrides.issues) {
      console.error(`${issue.level.toUpperCase()} ${issue.file}:${issue.path}: ${issue.message}`);
    }
    throw new Error('纪年覆写应用失败');
  }
  const mergedEras = applyMergeEras(
    filterUnimportedEras(monthOverrides.rows, unimportedEras),
    overrides,
  );
  if (mergedEras.issues.length > 0) {
    for (const issue of mergedEras.issues) {
      console.error(`${issue.level.toUpperCase()} ${issue.file}:${issue.path}: ${issue.message}`);
    }
    throw new Error('纪年覆写应用失败');
  }
  const localMonthsResult = buildAddEraMonthRows(overrides, OVERRIDES_PATH, (id) =>
    ddbcDynastyOf(id, regimeIndex),
  );
  if (localMonthsResult.issues.length > 0) {
    for (const issue of localMonthsResult.issues) {
      console.error(`${issue.level.toUpperCase()} ${issue.file}:${issue.path}: ${issue.message}`);
    }
    throw new Error('纪年覆写应用失败');
  }
  const localMonthsRows = localMonthsResult.rows;

  const ddbcRows = mergedEras.rows;
  // months.json keeps rows of unimported eras; only the table build is filtered. Merged source
  // eras are still remapped to their canonical id here.
  const finalAllRows = [...remapMergeEraRows(monthOverrides.rows, overrides), ...localMonthsRows];

  const tables = buildEraTables(ddbcRows, {
    regimeIdForDynasty: (n) => regimeIdForDynasty(n, regimeIndex),
    regimeMeta: (id) => {
      const known = regimeIndex.known.get(id);
      return {
        ...(known?.selfName ? { selfName: known.selfName } : {}),
        ...(known?.ddbcDynastyIds ? { ddbcDynastyIds: known.ddbcDynastyIds } : {}),
      };
    },
  });
  applyRegimeSnapshotMeta(tables, regimeIndex);
  if (tables.errors !== undefined && tables.errors.length > 0) {
    for (const message of tables.errors) console.error(`ERROR ${message}`);
    throw new Error('纪年政权主 DDBC 政权无月行');
  }
  const applied = applyEraOverrides(tables, overrides, OVERRIDES_PATH, finalAllRows);
  if (applied.issues.length > 0) {
    for (const issue of applied.issues) {
      console.error(`${issue.level.toUpperCase()} ${issue.file}:${issue.path}: ${issue.message}`);
    }
    throw new Error('纪年覆写应用失败');
  }

  const appliedClaims = applyEraClaims(tables, claimsResult.entries);
  if (appliedClaims.issues.length > 0) {
    for (const issue of appliedClaims.issues) {
      console.error(`${issue.level.toUpperCase()} ${issue.file}:${issue.path}: ${issue.message}`);
    }
    throw new Error('纪年 claims 应用失败');
  }

  const regimeIdErrors = validateBuiltRegimeIds(tables, regimeIndex);
  if (regimeIdErrors.length > 0) {
    for (const message of regimeIdErrors) console.error(message);
    throw new Error('纪年政权 id 与政权表不符');
  }

  const lifespanErrors = validateEraLifespans(tables.eras, regimeIndex);
  if (lifespanErrors.length > 0) {
    for (const message of lifespanErrors) console.error(message);
    throw new Error('纪年超出政权存续期');
  }

  const excludedResult = loadExcludedDdbcDynastyIds(rootDir);
  for (const issue of excludedResult.issues) {
    console.error(`${issue.level.toUpperCase()} ${issue.file}:${issue.path}: ${issue.message}`);
  }
  if (excludedResult.issues.some((issue) => issue.level === 'error')) {
    throw new Error('政权排除清单无效');
  }
  const excludedErrors = validateExcludedDynastyIds(tables, excludedResult.ids);
  if (excludedErrors.length > 0) {
    for (const message of excludedErrors) console.error(message);
    throw new Error('纪年仍引用已并入的 DDBC 政权');
  }

  for (const [from, to] of mergedEras.aliases) {
    if (tables.eras.some((era) => era.id === from)) {
      console.error(`merge-era 目标 era 仍存在：${from}（应并入 ${to}）`);
      throw new Error('纪年 merge-era 未生效');
    }
  }

  tables.warnings.push(...dropped.warnings);
  const notImportedMatch = matchNotImported(skippedEras, notImported.entries);
  tables.warnings.push(...notImportedMatch.warnings);
  if (notImportedMatch.issues.length > 0) {
    for (const issue of notImportedMatch.issues) {
      console.error(`${issue.level.toUpperCase()} ${issue.file}:${issue.path}: ${issue.message}`);
    }
    throw new Error('纪年未导入清单与构建结果不符');
  }
  crossCheckAddedEras(overrides, allMonths, eraDb, emperorDb, tables.warnings);
  // Lead review item 3: DDBC start_from vs first, and month continuity per regime. Findings are
  // errors unless allow-listed in data-src/eras/continuity.yaml; corrections belong to PR 3 overrides.
  const continuityRows = [
    ...ddbcRows.filter((row) => row.status !== 'P'),
    ...localMonthsRows.filter((row) => row.dynastyId > 0),
  ];
  const continuity = checkMonthContinuity(continuityRows);
  const continuityMatch = matchContinuityAllowlist(
    continuity,
    continuityAllow.allow,
    continuityAllow.unchecked,
  );
  if (continuityMatch.issues.length > 0) {
    for (const issue of continuityMatch.issues) {
      console.error(`ERROR ${issue.file}:${issue.path}: ${issue.message}`);
    }
    throw new Error('纪年月表连续性检查失败');
  }

  tables.eras.sort((a, b) => a.startJdn - b.startJdn || a.id.localeCompare(b.id));

  const builtAt = new Date().toISOString();
  const erasDir = join(rootDir, 'public', 'data', 'eras');
  mkdirSync(erasDir, { recursive: true });

  const months: MonthRow[] = toMonthRows(finalAllRows);

  const erasJson = {
    version: 1,
    builtAt,
    source: { id: 'ddbc-time', commit: DDBC_COMMIT, sha256: DDBC_SHA256 },
    regimes: tables.regimes,
    rulers: tables.rulers,
    eras: tables.eras,
    eraNames: tables.eraNames,
    eraYears: tables.eraYears,
    eraYearClaims: appliedClaims.eraYearClaims,
    eraAliases: Object.fromEntries(mergedEras.aliases),
  };

  writeFileSync(join(erasDir, 'eras.json'), JSON.stringify(erasJson));
  writeFileSync(join(erasDir, 'months.json'), JSON.stringify({ version: 1, months }));
  writeFileSync(join(erasDir, 'event-dates.json'), JSON.stringify({}));

  const usedSourceIds = new Set(applied.sourceIds);
  for (const id of appliedClaims.sourceIds) usedSourceIds.add(id);
  const directOps = new Set([
    'patch-month',
    'renumber-year',
    'add-months',
    'name-era',
    'merge-era',
  ]);
  for (const override of overrides) {
    if (override.op === 'drop-months') {
      if (dropped.applied === 0) continue;
    } else if (!directOps.has(override.op)) {
      continue;
    }
    for (const source of override.sources) usedSourceIds.add(source.id);
  }

  const ddbcSource = {
    id: 'ddbc-time',
    license: 'CC-BY-SA-3.0',
    url: DDBC_URL,
    version: DDBC_COMMIT,
    sha256: DDBC_SHA256,
  };
  const datasetLicenses = loadDatasetLicenses(
    join(rootDir, 'scripts', 'validate', 'datasets.json'),
  );
  const usedSources = usedSourceEntries(usedSourceIds, datasetLicenses);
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
    `eras: ${tables.eras.length}, eraYears: ${tables.eraYears.length}, months: ${months.length}, droppedProlepsis: ${tables.droppedProlepsis}, anchorGanzhiMismatch: ${tables.anchorGanzhiMismatch}, overrides: ${dropped.applied + monthOverrides.applied + mergedEras.applied + applied.applied + appliedNameEras}, claims: ${appliedClaims.eraYearClaims.length}, startFromMismatch: ${continuity.startFrom.length} (unchecked ${continuity.startFromUnchecked}), monthGaps: ${continuity.gaps.length}, monthOverlaps: ${continuity.overlaps.length}, allowed: ${continuityMatch.allowed}, knownNotImported: ${notImportedMatch.known}`,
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
