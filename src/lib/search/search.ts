/**
 * M2 2.9 / TR-223 P2-2 — historical / modern name search over unit-index.
 * Supports full pinyin, modern-place pinyin initials/full, and level + active-year tie-breaking.
 * Groups by 今地 (placeId or distinct usable seat). No invented geometry.
 */
import { modernNameForPlace, type UnitIndex } from '@/map/unit-index';
import { isUsableSeat } from '@/workers/lookup-query';
import { parseSearchQuery, simplifyChinese } from './normalize';
import type { SearchGroup, SearchHit } from './types';

export type PinyinExtractor = (text: string) => string | { initials: string; full: string };

export type SearchableEntry = {
  unitId: string;
  name: string;
  nameSimplified: string;
  initials: string;
  pinyinFull: string;
  level: string;
  vf: number | null;
  vt: number | null;
  placeId: string | null;
  modernName: string | null;
  modernSimplified: string | null;
  modernInitials: string;
  modernPinyinFull: string;
  modernStemInitials: string;
  modernStemPinyinFull: string;
  seat: { lng: number; lat: number } | null;
};

function stripModernAdminSuffix(name: string): string {
  if (name.length <= 2) return name;
  const stripped = name.replace(/(?:自治州|地区|市|盟)$/, '');
  return stripped.length >= 2 ? stripped : name;
}

function extractPinyin(
  text: string | null,
  fn?: PinyinExtractor,
): { initials: string; full: string } {
  if (!text || !fn) return { initials: '', full: '' };
  const out = fn(text);
  if (typeof out === 'string') return { initials: out, full: '' };
  return { initials: out.initials || '', full: out.full || '' };
}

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
  pinyinFn?: PinyinExtractor,
): SearchableEntry[] {
  const out: SearchableEntry[] = [];
  // Cache modern-place pinyin across units sharing the same modernName to avoid redundant work.
  const modernPyCache = new Map<
    string,
    { initials: string; full: string; stemInitials: string; stemFull: string }
  >();
  for (const [unitId, entry] of Object.entries(index.units)) {
    const name = entry.name?.trim();
    if (!name) continue;
    const seat = isUsableSeat(entry.seat) ? entry.seat : null;
    const placeId = entry.placeId ?? null;
    const modernName = modernNameForPlace(index, placeId);
    const nameSimplified = simplifyChinese(name);
    const namePy = extractPinyin(nameSimplified, pinyinFn);
    const modernSimplified = modernName ? simplifyChinese(modernName) : null;
    let modernPy = { initials: '', full: '', stemInitials: '', stemFull: '' };
    if (modernSimplified && pinyinFn) {
      const cached = modernPyCache.get(modernSimplified);
      if (cached) {
        modernPy = cached;
      } else {
        const fullPy = extractPinyin(modernSimplified, pinyinFn);
        const stem = stripModernAdminSuffix(modernSimplified);
        const stemPy = stem !== modernSimplified ? extractPinyin(stem, pinyinFn) : fullPy;
        modernPy = {
          initials: fullPy.initials,
          full: fullPy.full,
          stemInitials: stemPy.initials,
          stemFull: stemPy.full,
        };
        modernPyCache.set(modernSimplified, modernPy);
      }
    }
    out.push({
      unitId,
      name,
      nameSimplified,
      initials: namePy.initials,
      pinyinFull: namePy.full,
      level: entry.level ?? 'unknown',
      vf: entry.vf ?? null,
      vt: entry.vt ?? null,
      placeId,
      modernName,
      modernSimplified,
      modernInitials: modernPy.initials,
      modernPinyinFull: modernPy.full,
      modernStemInitials: modernPy.stemInitials,
      modernStemPinyinFull: modernPy.stemFull,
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

function levelRank(level: string): number {
  switch (level) {
    case 'regime-direct':
      return 4;
    case 'r1':
      return 3;
    case 'r2':
      return 2;
    case 'county':
      return 1;
    default:
      return 0;
  }
}

function activeAtYearRank(entry: SearchableEntry, year: number | undefined): number {
  if (year == null || !Number.isFinite(year)) return 0;
  if (entry.vf != null && entry.vt != null && entry.vf <= year && year < entry.vt) return 1;
  return 0;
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
  if (!/^[a-z]+$/.test(q)) return 0;

  // Full pinyin exact / prefix (historical & modern)
  if (entry.pinyinFull && entry.pinyinFull === q) return 48;
  if (
    (entry.modernPinyinFull && entry.modernPinyinFull === q) ||
    (entry.modernStemPinyinFull && entry.modernStemPinyinFull === q)
  ) {
    return 46;
  }
  if (entry.pinyinFull && entry.pinyinFull.startsWith(q)) return 44;
  if (
    (entry.modernPinyinFull && entry.modernPinyinFull.startsWith(q)) ||
    (entry.modernStemPinyinFull && entry.modernStemPinyinFull.startsWith(q))
  ) {
    return 42;
  }

  // Pinyin initials exact / prefix / includes (historical & modern)
  if (entry.initials && entry.initials === q) return 40;
  if (
    (entry.modernInitials && entry.modernInitials === q) ||
    (entry.modernStemInitials && entry.modernStemInitials === q)
  ) {
    return 39;
  }
  if (entry.initials && entry.initials.startsWith(q)) return 36;
  if (
    (entry.modernInitials && entry.modernInitials.startsWith(q)) ||
    (entry.modernStemInitials && entry.modernStemInitials.startsWith(q))
  ) {
    return 35;
  }
  if (entry.initials && entry.initials.includes(q)) return 30;
  if (entry.modernInitials && entry.modernInitials.includes(q)) return 28;

  if (q.length >= 3 && entry.pinyinFull && entry.pinyinFull.includes(q)) return 26;
  if (q.length >= 3 && entry.modernPinyinFull && entry.modernPinyinFull.includes(q)) return 24;
  return 0;
}

export function searchUnits(
  entries: readonly SearchableEntry[],
  rawQuery: string,
  options?: { limit?: number; year?: number },
): SearchGroup[] {
  const parsed = parseSearchQuery(rawQuery);
  if (!parsed.text && !parsed.typePrefix) return [];
  const text = parsed.text;
  const limit = options?.limit ?? 80;
  const year = options?.year;
  const scored: { entry: SearchableEntry; score: number }[] = [];
  for (const entry of entries) {
    if (!levelMatchesPrefix(entry.level, parsed.typePrefix)) continue;
    const score = text ? scoreEntry(entry, text) : parsed.typePrefix ? 10 : 0;
    if (score <= 0) continue;
    scored.push({ entry, score });
  }
  scored.sort(
    (a, b) =>
      b.score - a.score ||
      levelRank(b.entry.level) - levelRank(a.entry.level) ||
      activeAtYearRank(b.entry, year) - activeAtYearRank(a.entry, year) ||
      a.entry.name.localeCompare(b.entry.name, 'zh'),
  );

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

export function searchUnitIndex(
  index: UnitIndex,
  rawQuery: string,
  options?: { limit?: number; year?: number },
): SearchGroup[] {
  return searchUnits(buildSearchEntries(index), rawQuery, options);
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
