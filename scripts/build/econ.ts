/**
 * TR-179 / M5 5.1 + TR-182 / M5 5.4 — build economic/environment Observation series,
 * Song UnitConv, and modern price/wage/FX anchors.
 */
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import Ajv from 'ajv';
import { isMain } from '../lib/cli';
import { ROOT_DIR } from '../lib/io';
import { buildEconBundle, type ModernAnchorsFile } from '../lib/econ/load';
import { upsertSourcesRecords } from '../lib/sources-json';
import type { Observation, UnitConv } from '../../schema/types';

// licenses-allow-dynamic-pkg: fixed core + econ-nc output paths only (TR-179)

const CORE_OBS = 'public/data/core/econ-observations.json';
const CORE_UNIT = 'public/data/core/unitconv-song.json';
const CORE_ANCHORS = 'public/data/core/modern-anchors.json';
const NC_OBS = 'public/data/econ-nc/econ-observations.json';
const CORE_SOURCES = 'public/data/core/SOURCES.json';
const NC_SOURCES = 'public/data/econ-nc/SOURCES.json';

function loadSchema(name: string): object {
  return JSON.parse(readFileSync(join(ROOT_DIR, 'schema', `${name}.schema.json`), 'utf8'));
}

function assertValidObservations(rows: Observation[], label: string): void {
  const ajv = new Ajv({ allErrors: true, strict: false });
  const validate = ajv.compile(loadSchema('Observation'));
  const missing: string[] = [];
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]!;
    if (!row.definition || !row.coverage) {
      missing.push(`${label}[${i}] missing definition/coverage`);
    }
    if (!row.source?.locator) missing.push(`${label}[${i}] missing source.locator`);
    if (!row.valueMetric?.method) missing.push(`${label}[${i}] missing valueMetric.method`);
    if (!validate(row)) {
      missing.push(`${label}[${i}] schema: ${ajv.errorsText(validate.errors)}`);
    }
  }
  if (missing.length) {
    throw new Error(`econ validate failed:\n${missing.slice(0, 20).join('\n')}`);
  }
}

function assertValidUnitConv(rows: UnitConv[]): void {
  const ajv = new Ajv({ allErrors: true, strict: false });
  const validate = ajv.compile(loadSchema('UnitConv'));
  for (const row of rows) {
    if (!validate(row)) throw new Error(`UnitConv: ${ajv.errorsText(validate.errors)}`);
  }
}

function assertValidModernAnchors(data: ModernAnchorsFile): void {
  if (!data.updatedAt) throw new Error('modern-anchors: missing updatedAt');
  const keys = [
    'riceRetailRmbPerKg',
    'riceBulkDensityKgPerL',
    'unskilledDailyWageRmb',
    'gdpPerCapitaRmb',
    'silverSpotRmbPerG',
    'rmbPerUsd',
  ] as const;
  for (const key of keys) {
    const entry = data.anchors[key];
    if (!entry) throw new Error(`modern-anchors: missing ${key}`);
    if (
      !Number.isFinite(entry.lo) ||
      !Number.isFinite(entry.hi) ||
      entry.lo <= 0 ||
      entry.lo > entry.hi
    ) {
      throw new Error(`modern-anchors: invalid bounds on ${key}`);
    }
    if (!entry.method || !entry.source?.id || !entry.source?.license || !entry.source?.locator) {
      throw new Error(`modern-anchors: missing provenance/method on ${key}`);
    }
  }
}

function writeJson(rel: string, data: unknown): void {
  const abs = join(ROOT_DIR, rel);
  mkdirSync(dirname(abs), { recursive: true });
  writeFileSync(abs, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
}

export function runEconBuild(rootDir: string = ROOT_DIR): void {
  const bundle = buildEconBundle(rootDir);
  assertValidObservations(bundle.coreObservations, 'core');
  assertValidObservations(bundle.econNcObservations, 'econ-nc');
  assertValidUnitConv(bundle.unitConv);
  assertValidModernAnchors(bundle.modernAnchors);

  writeJson(CORE_OBS, {
    generatedAt: bundle.generatedAt,
    observations: bundle.coreObservations,
    residuals: bundle.residuals,
  });
  writeJson(CORE_UNIT, {
    generatedAt: bundle.generatedAt,
    unitConv: bundle.unitConv,
  });
  writeJson(CORE_ANCHORS, {
    generatedAt: bundle.generatedAt,
    ...bundle.modernAnchors,
  });
  writeJson(NC_OBS, {
    generatedAt: bundle.generatedAt,
    observations: bundle.econNcObservations,
    note: 'GPIH/Peng derived points only; raw CSV not shipped',
  });

  const builtAt = new Date().toISOString();
  const script = 'scripts/build/econ.ts';

  const coreSources = [
    { id: 'maddison-2023', license: 'CC-BY-4.0', note: 'Maddison China 1000/1090/1150' },
    { id: 'ge-2013', license: 'PD', note: 'Ge 2013 temperature' },
    { id: 'bai-kung-2011', license: 'CC0-1.0', note: 'Bai–Kung decade panel' },
    {
      id: 'yuanfeng-jiuyu-zhi',
      license: 'LicenseRef-citation-only',
      note: '元丰九域志 1080 hukou (frozen vol)',
    },
    {
      id: 'songshi-wikisource',
      license: 'LicenseRef-citation-only',
      note: '宋史地理志 崇宁 hukou',
    },
    {
      id: 'research-c-caoyun',
      license: 'LicenseRef-citation-only',
      note: 'DATA §9.2 checked 汴河岁漕 points',
    },
    { id: 'qiuguangming', license: 'LicenseRef-citation-only', note: 'Song UnitConv' },
    { id: 'wu-chengluo', license: 'LicenseRef-citation-only', note: 'Song UnitConv' },
  ];

  const anchorSources = Object.values(bundle.modernAnchors.anchors).map((entry) => ({
    id: entry.source.id,
    license: entry.source.license,
    note: entry.source.locator,
  }));

  // Preserve existing array records; upsert by file key (SourcesRecord shape).
  upsertSourcesRecords(join(rootDir, CORE_SOURCES), [
    {
      file: 'core/econ-observations.json',
      sources: coreSources,
      builtAt,
      script,
    },
    {
      file: 'core/unitconv-song.json',
      sources: [
        { id: 'qiuguangming', license: 'LicenseRef-citation-only', note: 'Song UnitConv' },
        { id: 'wu-chengluo', license: 'LicenseRef-citation-only', note: 'Song UnitConv' },
      ],
      builtAt,
      script,
    },
    {
      file: 'core/modern-anchors.json',
      sources: anchorSources,
      builtAt,
      script,
    },
  ]);

  // econ-nc: use upsert too so top-level stays an array if anything reads it.
  upsertSourcesRecords(join(rootDir, NC_SOURCES), [
    {
      file: 'econ-nc/econ-observations.json',
      sources: [
        {
          id: 'gpih-peng-rice',
          license: 'LicenseRef-citation-only',
          note: 'Derived rice–silver points only; CITATION-ONLY / gpih* id',
        },
      ],
      builtAt,
      script,
    },
  ]);

  console.log(
    `econ: core=${bundle.coreObservations.length} econ-nc=${bundle.econNcObservations.length} unitConv=${bundle.unitConv.length} anchors=${Object.keys(bundle.modernAnchors.anchors).length}`,
  );
  for (const r of bundle.residuals.slice(0, 12)) console.log(`  residual: ${r}`);
}

if (isMain(import.meta.url)) {
  runEconBuild();
}
