import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import type { Observation, SourceRef, UnitConv } from '../../../schema/types';
import { ROOT_DIR } from '../io';
import { parseChongning1102, parseYuanfeng1080 } from './hukou';
import { deriveGpihRiceSong, parseBaiKung, parseGe2013 } from './series';

export type ModernAnchorEntry = {
  lo: number;
  hi: number;
  unit: string;
  date: string;
  method: string;
  referenceNote?: string;
  source: SourceRef;
};

export type ModernAnchorsFile = {
  updatedAt: string;
  anchors: {
    riceRetailRmbPerKg: ModernAnchorEntry;
    riceBulkDensityKgPerL: ModernAnchorEntry;
    unskilledDailyWageRmb: ModernAnchorEntry;
    gdpPerCapitaRmb: ModernAnchorEntry;
    silverSpotRmbPerG: ModernAnchorEntry;
    rmbPerUsd: ModernAnchorEntry;
  };
};

export interface EconBuildOptions {
  gePath?: string;
  bkPath?: string;
  pengPath?: string;
}

export type EconBundle = {
  generatedAt: string;
  coreObservations: Observation[];
  econNcObservations: Observation[];
  unitConv: UnitConv[];
  modernAnchors: ModernAnchorsFile;
  residuals: string[];
};

function loadYamlObservations(path: string): Observation[] {
  const raw = parse(readFileSync(path, 'utf8')) as { observations?: Observation[] };
  return raw.observations ?? [];
}

function loadUnitConv(path: string): UnitConv[] {
  const raw = parse(readFileSync(path, 'utf8')) as { unitConv?: UnitConv[] };
  return raw.unitConv ?? [];
}

function loadModernAnchors(path: string): ModernAnchorsFile {
  const raw = parse(readFileSync(path, 'utf8')) as ModernAnchorsFile;
  if (!raw || !raw.anchors) {
    throw new Error(`Invalid modern-anchors YAML: ${path}`);
  }
  return raw;
}

export function buildEconBundle(
  rootDir: string = ROOT_DIR,
  options?: EconBuildOptions,
): EconBundle {
  const residuals: string[] = [];
  const core: Observation[] = [];

  core.push(...loadYamlObservations(join(rootDir, 'data-src/econ/maddison-china-song.yaml')));
  core.push(...loadYamlObservations(join(rootDir, 'data-src/econ/song-caoyun-bian.yaml')));

  const yf = parseYuanfeng1080(rootDir);
  core.push(...yf.observations);
  residuals.push(...yf.residuals);

  const cn = parseChongning1102(rootDir);
  core.push(...cn.observations);
  residuals.push(...cn.residuals);

  const ge = parseGe2013(options?.gePath);
  core.push(...ge.observations);
  residuals.push(...ge.residuals);

  const bk = parseBaiKung(options?.bkPath);
  core.push(...bk.observations);
  residuals.push(...bk.residuals);

  const gpih = deriveGpihRiceSong(options?.pengPath);
  residuals.push(...gpih.residuals);

  const unitConv = loadUnitConv(join(rootDir, 'data-src/econ/unitconv-song.yaml'));
  const modernAnchors = loadModernAnchors(join(rootDir, 'data-src/econ/modern-anchors.yaml'));

  residuals.push(
    `core observations: ${core.length}; econ-nc (GPIH derived): ${gpih.observations.length}; unitConv: ${unitConv.length}; modernAnchors: ${Object.keys(modernAnchors.anchors).length}`,
  );

  return {
    generatedAt: new Date().toISOString(),
    coreObservations: core,
    econNcObservations: gpih.observations,
    unitConv,
    modernAnchors,
    residuals,
  };
}
