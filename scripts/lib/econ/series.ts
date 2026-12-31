/**
 * Ge 2013, Bai–Kung, GPIH-derived rice — read from research/probe paths (not committed raw GPIH).
 */
import { existsSync, readFileSync } from 'node:fs';
import type { Observation } from '../../../schema/types';

import { join } from 'node:path';

const DEFAULT_RESEARCH_DIR = '/workspace/research';

export function getResearchBaseDir(): string {
  return process.env.CHM_RESEARCH_DIR || DEFAULT_RESEARCH_DIR;
}

export function getDefaultGePath(): string {
  return join(getResearchBaseDir(), 'probe/ge2013.txt');
}

export function getDefaultBkPath(): string {
  return join(getResearchBaseDir(), 'probe/bk_main.tab');
}

export function getDefaultPengPath(): string {
  return join(getResearchBaseDir(), 'C_data/peng_rice_silver_decadal_961_1910_via_GPIH.csv');
}

export function parseGe2013(filePath: string = getDefaultGePath()): {
  observations: Observation[];
  residuals: string[];
} {
  const residuals: string[] = [];
  const observations: Observation[] = [];
  if (!existsSync(filePath)) {
    residuals.push(`ge2013 missing: ${filePath}`);
    return { observations, residuals };
  }
  const lines = readFileSync(filePath, 'utf8').split(/\r?\n/);
  let dataStarted = false;
  for (const line of lines) {
    if (line.startsWith('Year_AD')) {
      dataStarted = true;
      continue;
    }
    if (!dataStarted) continue;
    const parts = line.trim().split(/\s+/);
    if (parts.length < 7) continue;
    const y = Number(parts[0]);
    if (!Number.isFinite(y)) continue;
    const pls = Number(parts[1]);
    const plsUp = Number(parts[2]);
    const plsLo = Number(parts[3]);
    const pc = Number(parts[4]);
    const pcUp = Number(parts[5]);
    const pcLo = Number(parts[6]);
    if (![pls, plsUp, plsLo, pc, pcUp, pcLo].every(Number.isFinite)) continue;

    observations.push({
      dataset: 'ge-2013-temp',
      time: { y, precision: 'decade' },
      value: { raw: pls, unit: '°C anomaly vs 1851–1950', kind: 'estimate' },
      valueMetric: {
        lo: plsLo,
        hi: plsUp,
        unit: '°C anomaly vs 1851–1950',
        method: 'ge2013-temp-PLS-with-err',
      },
      definition: 'scholar-estimate',
      coverage: 'Ge et al. 2013 China composite temperature (PLS); decade mid-year; NOAA PD',
      source: {
        id: 'ge-2013',
        license: 'PD',
        kind: 'secondary-compilation',
        locator: `ge2013.txt Year_AD=${y} temp-PLS`,
      },
      confidence: 'medium',
      redistributable: true,
    });
    observations.push({
      dataset: 'ge-2013-temp',
      time: { y, precision: 'decade' },
      value: { raw: pc, unit: '°C anomaly vs 1851–1950', kind: 'estimate' },
      valueMetric: {
        lo: pcLo,
        hi: pcUp,
        unit: '°C anomaly vs 1851–1950',
        method: 'ge2013-temp-PC-with-err',
      },
      definition: 'scholar-estimate',
      coverage: 'Ge et al. 2013 China composite temperature (PC); decade mid-year; NOAA PD',
      source: {
        id: 'ge-2013',
        license: 'PD',
        kind: 'secondary-compilation',
        locator: `ge2013.txt Year_AD=${y} temp-PC`,
      },
      confidence: 'medium',
      redistributable: true,
    });
  }
  residuals.push(`ge2013 rows: ${observations.length / 2} decades × PLS+PC`);
  return { observations, residuals };
}

export function parseBaiKung(filePath: string = getDefaultBkPath()): {
  observations: Observation[];
  residuals: string[];
} {
  const residuals: string[] = [];
  const observations: Observation[] = [];
  if (!existsSync(filePath)) {
    residuals.push(`bk_main.tab missing: ${filePath}`);
    return { observations, residuals };
  }
  const lines = readFileSync(filePath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    if (!line || line.startsWith('#') || line.startsWith('c1')) continue;
    const p = line.split('\t');
    if (p.length < 12) continue;
    const y1 = Number(p[1]);
    const y2 = Number(p[2]);
    const x1 = Number(p[3]);
    const x2 = Number(p[4]);
    const w7 = Number(p[11]);
    if (![y1, y2, x1, x2, w7].every(Number.isFinite)) continue;
    const decade = Math.round(w7 * 10);
    const common = {
      time: { y: decade, precision: 'decade' as const },
      source: {
        id: 'bai-kung-2011',
        license: 'CC0-1.0',
        kind: 'secondary-compilation' as const,
        locator: `bk_main.tab w7=${w7} decade=${decade} (y1 nomad attacks, y2 Chinese attacks, x1 drought share, x2 Yellow River breach share; NOT baikung.dat)`,
      },
      confidence: 'medium' as const,
      redistributable: true,
      definition: 'scholar-estimate' as const,
    };
    observations.push({
      dataset: 'bai-kung-decade',
      ...common,
      value: { raw: y1, unit: 'attacks/decade', kind: 'estimate' },
      valueMetric: { lo: y1, hi: y1, unit: 'attacks/decade', method: 'baikung-y1-nomad-attacks' },
      coverage: `Bai–Kung y1 nomad-initiated attacks; decade starting ${decade}`,
    });
    observations.push({
      dataset: 'bai-kung-decade',
      ...common,
      value: { raw: y2, unit: 'attacks/decade', kind: 'estimate' },
      valueMetric: {
        lo: y2,
        hi: y2,
        unit: 'attacks/decade',
        method: 'baikung-y2-chinese-attacks',
      },
      coverage: `Bai–Kung y2 Chinese-initiated attacks; decade starting ${decade}`,
    });
    observations.push({
      dataset: 'bai-kung-decade',
      ...common,
      value: { raw: x1, unit: 'drought-year share', kind: 'estimate' },
      valueMetric: {
        lo: x1,
        hi: x1,
        unit: 'drought-year share',
        method: 'baikung-x1-drought-share',
      },
      coverage: `Bai–Kung x1 drought-year share in decade; decade starting ${decade}`,
    });
    observations.push({
      dataset: 'bai-kung-decade',
      ...common,
      value: { raw: x2, unit: 'YR-breach-year share', kind: 'estimate' },
      valueMetric: {
        lo: x2,
        hi: x2,
        unit: 'YR-breach-year share',
        method: 'baikung-x2-yellow-river-breach-share',
      },
      coverage: `Bai–Kung x2 Yellow River breach-year share; decade starting ${decade}`,
    });
  }
  residuals.push(`bai-kung decades: ${observations.length / 4}`);
  return { observations, residuals };
}

/** Derived GPIH/Peng rice silver points for Song window; never copies raw table into repo. */
export function deriveGpihRiceSong(
  filePath: string = getDefaultPengPath(),
  maxYear = 1279,
): { observations: Observation[]; residuals: string[] } {
  const residuals: string[] = [];
  const observations: Observation[] = [];
  if (!existsSync(filePath)) {
    residuals.push(`peng rice csv missing at build host path: ${filePath}`);
    return { observations, residuals };
  }
  const lines = readFileSync(filePath, 'utf8').split(/\r?\n/).slice(1);
  for (const line of lines) {
    if (!line.trim()) continue;
    const [decade, , perLiter] = line.split(',');
    if (!decade || !perLiter || perLiter.includes('*')) continue;
    const start = Number(decade.split('-')[0]);
    if (!Number.isFinite(start) || start > maxYear) continue;
    const raw = Number(perLiter);
    if (!Number.isFinite(raw)) continue;
    observations.push({
      dataset: 'gpih-peng-rice-song',
      time: { y: start, precision: 'decade' },
      value: { raw, unit: 'g silver / liter rice', kind: 'estimate' },
      valueMetric: {
        lo: raw,
        hi: raw,
        unit: 'g silver / liter rice',
        method: 'gpih-peng-decadal-derived',
      },
      definition: 'scholar-estimate',
      coverage: `Derived from GPIH/彭信威 decadal rice–silver (${decade}); Song cap ≤${maxYear}; raw table not published`,
      source: {
        id: 'gpih-peng-rice',
        license: 'LicenseRef-citation-only',
        kind: 'secondary-compilation',
        locator: `derived g_silver_per_liter decade=${decade} (raw CSV not in repo)`,
      },
      confidence: 'low',
      redistributable: false,
    });
  }
  residuals.push(`gpih derived decades ≤${maxYear}: ${observations.length}`);
  return { observations, residuals };
}

export function researchPathsExist(rootDir: string): string[] {
  const notes: string[] = [];
  for (const p of [getDefaultGePath(), getDefaultBkPath(), getDefaultPengPath()]) {
    notes.push(`${p}: ${existsSync(p) ? 'ok' : 'MISSING'}`);
  }
  notes.push(`repo=${rootDir}`);
  return notes;
}
