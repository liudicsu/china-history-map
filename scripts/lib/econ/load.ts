import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import type { Observation, UnitConv } from '../../../schema/types';
import { ROOT_DIR } from '../io';
import { parseChongning1102, parseYuanfeng1080 } from './hukou';
import { deriveGpihRiceSong, parseBaiKung, parseGe2013 } from './series';

export type EconBundle = {
  generatedAt: string;
  coreObservations: Observation[];
  econNcObservations: Observation[];
  unitConv: UnitConv[];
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

export function buildEconBundle(rootDir: string = ROOT_DIR): EconBundle {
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

  const ge = parseGe2013();
  core.push(...ge.observations);
  residuals.push(...ge.residuals);

  const bk = parseBaiKung();
  core.push(...bk.observations);
  residuals.push(...bk.residuals);

  const gpih = deriveGpihRiceSong();
  residuals.push(...gpih.residuals);

  const unitConv = loadUnitConv(join(rootDir, 'data-src/econ/unitconv-song.yaml'));

  residuals.push(
    `core observations: ${core.length}; econ-nc (GPIH derived): ${gpih.observations.length}; unitConv: ${unitConv.length}`,
  );

  return {
    generatedAt: new Date().toISOString(),
    coreObservations: core,
    econNcObservations: gpih.observations,
    unitConv,
    residuals,
  };
}
