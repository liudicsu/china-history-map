/**
 * Shared helpers for M2 2.3 units / clusters / assign pipeline.
 * TGAZ dump stores closed [begin, end]; product years are half-open [from, to)
 * with to = end + 1 (docs/DATA.md year convention; src/config MVP_RANGE).
 */

import { MVP_RANGE } from '../../src/config';
import type { Confidence, UnitLevel } from '../../schema/enums';
import type { ReviewQueueRow } from './units-types';

export type { ReviewQueueRow } from './units-types';

export const TGAZ_LICENSE = 'CC-BY-NC-4.0';
export const CBDB_LICENSE = 'CC-BY-NC-SA-4.0';

export type HalfOpen = { from: number; to: number };

/** Convert TGAZ closed inclusive end to half-open exclusive to. */
export function tgazClosedToHalfOpen(begin: number, endInclusive: number): HalfOpen {
  return { from: begin, to: endInclusive + 1 };
}

export function intersectsMvpRange(from: number, to: number): boolean {
  const [mvpFrom, mvpTo] = MVP_RANGE;
  return from < mvpTo && to > mvpFrom;
}

/** Clip half-open interval to MVP_RANGE; null if no overlap. */
export function clipToMvpRange(from: number, to: number): HalfOpen | null {
  const [mvpFrom, mvpTo] = MVP_RANGE;
  const clippedFrom = Math.max(from, mvpFrom);
  const clippedTo = Math.min(to, mvpTo);
  if (clippedFrom >= clippedTo) return null;
  return { from: clippedFrom, to: clippedTo };
}

export function unitIdFromTgaz(sysId: string): string {
  if (!/^hvd_\d+$/.test(sysId)) throw new Error(`非法 TGAZ sys_id：${sysId}`);
  return `unit:${sysId}`;
}

export function unitIdSynthetic(slug: string): string {
  if (!/^[a-z0-9-]+$/.test(slug)) throw new Error(`非法 synthetic unit slug：${slug}`);
  return `unit:x-${slug}`;
}

export function clusterIdFromSlug(slug: string): string {
  if (!/^[a-z0-9-]+$/.test(slug)) throw new Error(`非法 cluster slug：${slug}`);
  return `cluster:${slug}`;
}

/** Map common TGAZ 政权 names to regime:* ids used in this repo (MVP subset). */
export const TGAZ_REGIME_NAME_TO_ID: Record<string, string> = {
  吴越: 'regime:wuyue',
  南唐: 'regime:southern-tang',
  杨吴: 'regime:wu-yang',
  吴: 'regime:wu-yang',
  北宋: 'regime:northern-song',
  南宋: 'regime:southern-song',
  宋: 'regime:northern-song',
  辽: 'regime:khitan-liao',
  金: 'regime:jin',
  元: 'regime:mongol-yuan',
  蒙古: 'regime:mongol-yuan',
  后梁: 'regime:later-liang',
  后唐: 'regime:later-tang',
  后晋: 'regime:later-jin',
  后汉: 'regime:later-han',
  后周: 'regime:later-zhou',
  唐: 'regime:tang',
  明: 'regime:ming',
};

export function mapRegimeName(name: string | undefined | null): string | undefined {
  if (!name) return undefined;
  const trimmed = name.trim();
  if (TGAZ_REGIME_NAME_TO_ID[trimmed]) return TGAZ_REGIME_NAME_TO_ID[trimmed];
  const bare = trimmed.replace(/政权$/, '');
  return TGAZ_REGIME_NAME_TO_ID[bare];
}

/** Map TGAZ ftype Chinese generic + lev_rank → UnitLevel (DATA §3.2). */
export function mapUnitLevel(generic: string, levRank: string | null | undefined): UnitLevel {
  const g = generic.trim();
  if (['县', '县级', '倚郭', '附郭'].includes(g)) return 'county';
  if (['乡', '镇', '保', '都', '坊', '厢', '里'].includes(g)) return 'sub';
  if (['路', '道', '省', '行省', '宣慰司'].includes(g)) return 'r1';
  if (['京師', '京师', '首都', '京'].includes(g)) return 'regime-direct';
  if (['府', '州', '军', '监', '郡', '厅', '卫', '都护府'].includes(g)) return 'r2';
  // Fallback by TGAZ lev_rank (smaller = higher): 1–2 r1-ish, 3–5 r2, 6+ county
  const rank = levRank ? Number.parseInt(levRank, 10) : NaN;
  if (!Number.isNaN(rank)) {
    if (rank <= 2) return 'r1';
    if (rank <= 5) return 'r2';
    return 'county';
  }
  return 'r2';
}

/** Haversine distance in metres. */
export function haversineMeters(lng1: number, lat1: number, lng2: number, lat2: number): number {
  const R = 6_371_000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const φ1 = toRad(lat1);
  const φ2 = toRad(lat2);
  const Δφ = toRad(lat2 - lat1);
  const Δλ = toRad(lng2 - lng1);
  const a = Math.sin(Δφ / 2) ** 2 + Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

export function confidenceForRelation(
  relation: 'seat' | 'within' | 'inferred' | 'regime-only',
): Confidence {
  switch (relation) {
    case 'seat':
      return 'high';
    case 'within':
      return 'medium';
    case 'inferred':
      return 'low';
    case 'regime-only':
      return 'low';
  }
}

export function presentPlaceIdFromText(text: string): string {
  const slug = text
    .replace(/^今/, '')
    .replace(/\s+/g, '')
    .replace(/[市区县省]/g, (c) => c)
    .toLowerCase();
  // Keep CJK; only strip punctuation
  const cleaned = slug.replace(/[^\u4e00-\u9fff\w-]/g, '');
  return `place:present-${cleaned || 'unknown'}`;
}

export function emptyReview(): ReviewQueueRow[] {
  return [];
}
