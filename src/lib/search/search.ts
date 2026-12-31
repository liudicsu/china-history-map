/**
 * M2 2.9 — historical / modern name search over unit-index.
 * Groups by 今地 (placeId or distinct usable seat). No invented geometry.
 */
import { modernNameForPlace, type UnitIndex } from '@/map/unit-index';
import { isUsableSeat } from '@/workers/lookup-query';
import { parseSearchQuery, simplifyChinese } from './normalize';
import type { SearchGroup, SearchHit } from './types';

export type SearchableEntry = {
  unitId: string;
  name: string;
  nameSimplified: string;
  initials: string;
  level: string;
  vf: number | null;
  vt: number | null;
  placeId: string | null;
  modernName: string | null;
  modernSimplified: string | null;
  seat: { lng: number; lat: number } | null;
};

/**
 * Group key for 今地不同. Returns null for TGAZ lng=0 / unusable-seat ghosts
 * that also lack a sourced placeId — they must not inflate group counts.
 */
function placeKeyFor(
  placeId: string | null,
  modernName: string | null,
  seat: { lng: number; lat: number } | null,
): { placeKey: string; placeLabel: string } | null {
  if (placeId && modernName) {
    return { placeKey: placeId, placeLabel: modernName };
  }
  if (placeId && !modernName) {
    // Rare: placeId present but places map miss — still a real key, not a ghost.
    return { placeKey: placeId, placeLabel: '今地未对照' };
  }
  if (isUsableSeat(seat)) {
    const key = `seat:${seat.lng.toFixed(1)},${seat.lat.toFixed(1)}`;
    return { placeKey: key, placeLabel: modernName ?? '今地未对照' };
  }
  return null;
}

export function buildSearchEntries(
  index: UnitIndex,
  initialsFn?: (text: string) => string,
): SearchableEntry[] {
  const out: SearchableEntry[] = [];
  for (const [unitId, entry] of Object.entries(index.units)) {
    const name = entry.name?.trim();
    if (!name) continue;
    const seat = isUsableSeat(entry.seat) ? entry.seat : null;
    const placeId = entry.placeId ?? null;
    const modernName = modernNameForPlace(index, placeId);
    const nameSimplified = simplifyChinese(name);
    out.push({
      unitId,
      name,
      nameSimplified,
      initials: initialsFn ? initialsFn(nameSimplified) : '',
      level: entry.level ?? 'unknown',
      vf: entry.vf ?? null,
      vt: entry.vt ?? null,
      placeId,
      modernName,
      modernSimplified: modernName ? simplifyChinese(modernName) : null,
      seat,
    });
  }
  return out;
}

function levelMatchesPrefix(level: string, prefix: string | null): boolean {
  if (!prefix) return true;
  const p = prefix.toLowerCase();
  if (p === '县' || p === 'county') return level === 'county';
  if (p === '州' || p === '府' || p === 'r2') return level === 'r2';
  if (p === '路' || p === '省' || p === 'r1') return level === 'r1';
  return true;
}

function scoreEntry(entry: SearchableEntry, text: string): number {
  if (!text) return 0;
  const n = entry.nameSimplified;
  const m = entry.modernSimplified;
  if (n === text) return 100;
  if (m === text) return 90;
  if (n.startsWith(text)) return 80;
  if (m?.startsWith(text)) return 70;
  if (n.includes(text)) return 60;
  if (m?.includes(text)) return 50;
  const q = text.toLowerCase();
  if (entry.initials && entry.initials.startsWith(q)) return 40;
  if (entry.initials && entry.initials.includes(q)) return 30;
  return 0;
}

export function searchUnits(
  entries: readonly SearchableEntry[],
  rawQuery: string,
  options?: { limit?: number },
): SearchGroup[] {
  const parsed = parseSearchQuery(rawQuery);
  if (!parsed.text && !parsed.typePrefix) return [];
  const text = parsed.text;
  const limit = options?.limit ?? 80;
  const scored: { entry: SearchableEntry; score: number }[] = [];
  for (const entry of entries) {
    if (!levelMatchesPrefix(entry.level, parsed.typePrefix)) continue;
    const score = text ? scoreEntry(entry, text) : parsed.typePrefix ? 10 : 0;
    if (score <= 0) continue;
    scored.push({ entry, score });
  }
  scored.sort((a, b) => b.score - a.score || a.entry.name.localeCompare(b.entry.name, 'zh'));

  const groups = new Map<string, SearchGroup>();
  let added = 0;
  for (const { entry } of scored) {
    if (added >= limit) break;
    const place = placeKeyFor(entry.placeId, entry.modernName, entry.seat);
    if (!place) continue;
    const { placeKey, placeLabel } = place;
    const hit: SearchHit = {
      unitId: entry.unitId,
      name: entry.name,
      level: entry.level,
      vf: entry.vf,
      vt: entry.vt,
      placeId: entry.placeId,
      modernName: entry.modernName,
      seat: entry.seat,
      placeKey,
      placeLabel,
    };
    let g = groups.get(placeKey);
    if (!g) {
      g = { placeKey, placeLabel, hits: [] };
      groups.set(placeKey, g);
    }
    g.hits.push(hit);
    added += 1;
  }
  return [...groups.values()];
}

export function searchUnitIndex(index: UnitIndex, rawQuery: string): SearchGroup[] {
  return searchUnits(buildSearchEntries(index), rawQuery);
}

export function unitsForModernPlace(index: UnitIndex, placeId: string): string[] {
  const out: string[] = [];
  for (const [unitId, entry] of Object.entries(index.units)) {
    if (entry.placeId === placeId) out.push(unitId);
  }
  return out;
}

/**
 * Pick a historical unit for a modern place.
 * 1) placeId-linked units (prefer active at year)
 * 2) else null — caller may lookupPoint at a sourced seat fallback
 */
export function pickUnitForModernPlace(
  index: UnitIndex,
  placeId: string,
  year: number,
): { unitId: string; seat: { lng: number; lat: number } | null } | null {
  const linked = unitsForModernPlace(index, placeId);
  const active = linked.filter((id) => {
    const e = index.units[id];
    return e && e.vf != null && e.vt != null && e.vf <= year && year < e.vt;
  });
  const pool = active.length > 0 ? active : linked;
  if (pool.length === 0) return null;
  const unitId = pool[0]!;
  const seat = isUsableSeat(index.units[unitId]?.seat) ? index.units[unitId]!.seat! : null;
  return { unitId, seat };
}
