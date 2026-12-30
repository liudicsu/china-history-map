/**
 * M5 5.4 — Modern anchors & Maddison 2023 exact snapshot loader.
 *
 * Single source of truth:
 * - data-src/econ/modern-anchors.yaml (also built to public/data/core/modern-anchors.json)
 * - data-src/econ/maddison-china-song.yaml (exact snapshot years 1000 / 1090 / 1150; NO interpolation)
 */
import { parse } from 'yaml';
import modernAnchorsRaw from '../../../data-src/econ/modern-anchors.yaml?raw';
import maddisonSongRaw from '../../../data-src/econ/maddison-china-song.yaml?raw';
import type { Observation, SourceRef } from '../../../schema/types';
import type { ModernAnchors } from './types';

export interface MaddisonSnapshot {
  readonly year: number;
  readonly gdppc2011Intl: number;
  readonly source: SourceRef;
}

export function parseModernAnchorsYaml(raw: string): ModernAnchors {
  const parsed = parse(raw) as ModernAnchors;
  if (!parsed || !parsed.anchors || !parsed.updatedAt) {
    throw new Error('Invalid modern-anchors.yaml structure');
  }
  return parsed;
}

export const DEFAULT_MODERN_ANCHORS: ModernAnchors = parseModernAnchorsYaml(modernAnchorsRaw);

export function parseMaddisonSnapshots(raw: string): ReadonlyMap<number, MaddisonSnapshot> {
  const parsed = parse(raw) as { observations?: Observation[] };
  const map = new Map<number, MaddisonSnapshot>();
  for (const obs of parsed.observations ?? []) {
    if (obs.value.unit !== '2011 intl. $/capita') continue;
    if (obs.time.precision !== 'year') continue;
    if (!Number.isFinite(obs.value.raw) || obs.value.raw <= 0) continue;
    map.set(obs.time.y, {
      year: obs.time.y,
      gdppc2011Intl: obs.value.raw,
      source: obs.source,
    });
  }
  return map;
}

/** Exact Maddison 2023 China Song-era snapshots (1000, 1090, 1150). Never interpolated. */
export const MADDISON_EXACT_SNAPSHOTS: ReadonlyMap<number, MaddisonSnapshot> =
  parseMaddisonSnapshots(maddisonSongRaw);

export async function fetchModernAnchors(
  baseUrl: string = import.meta.env.BASE_URL ?? '/',
): Promise<ModernAnchors> {
  try {
    const normalizedBase = baseUrl.endsWith('/') ? baseUrl : baseUrl + '/';
    const res = await fetch(normalizedBase + 'data/core/modern-anchors.json');
    if (!res.ok) return DEFAULT_MODERN_ANCHORS;
    const json = (await res.json()) as ModernAnchors;
    if (!json || !json.anchors) return DEFAULT_MODERN_ANCHORS;
    return json;
  } catch {
    return DEFAULT_MODERN_ANCHORS;
  }
}

export function formatModernAnchorsNote(anchors: ModernAnchors): string {
  const { riceRetailRmbPerKg, unskilledDailyWageRmb, gdpPerCapitaRmb, rmbPerUsd } = anchors.anchors;
  return (
    '今锚点：米 ' +
    riceRetailRmbPerKg.lo +
    '–' +
    riceRetailRmbPerKg.hi +
    ' 元/kg（' +
    riceRetailRmbPerKg.date +
    '） · 日工 ' +
    unskilledDailyWageRmb.lo +
    '–' +
    unskilledDailyWageRmb.hi +
    ' 元（' +
    unskilledDailyWageRmb.date +
    '） · 人均 GDP ' +
    gdpPerCapitaRmb.lo.toLocaleString('en-US') +
    ' 元（' +
    gdpPerCapitaRmb.date +
    '） · 名义汇率 ' +
    rmbPerUsd.lo +
    ' 元/USD（' +
    rmbPerUsd.date +
    '）'
  );
}
