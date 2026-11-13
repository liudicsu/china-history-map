import { YEAR_RANGE } from '@/map/url';
import type { TerritoryIndex } from '@/map/territory';

/**
 * TR-84：可选年份来自现有年份索引——本年有实测 piece（vf–vt 含端）或借图窗 / 关键年。
 * 不含「仅有都城、没有疆域面」的年份（如部分 1278–1279）。
 */
export function indexedYears(index: TerritoryIndex): number[] {
  const years = new Set<number>();
  const addRange = (from: number, to: number): void => {
    const lo = Math.max(from, YEAR_RANGE[0]);
    const hi = Math.min(to, YEAR_RANGE[1]);
    for (let year = lo; year <= hi; year += 1) years.add(year);
  };
  for (const piece of index.pieces) addRange(piece.vf, piece.vt);
  for (const entry of index.borrows ?? []) {
    for (const year of entry.years ?? []) {
      if (year >= YEAR_RANGE[0] && year <= YEAR_RANGE[1]) years.add(year);
    }
    for (const window of entry.windows ?? []) addRange(window.from, window.to);
  }
  return [...years].sort((a, b) => a - b);
}

/** 无索引时原样返回；否则取最近的已索引年，等距时取较早一年。 */
export function snapToIndexedYear(year: number, years: readonly number[]): number {
  if (years.length === 0) return year;
  let best = years[0]!;
  let bestDist = Math.abs(year - best);
  for (const candidate of years) {
    const dist = Math.abs(year - candidate);
    if (dist < bestDist || (dist === bestDist && candidate < best)) {
      best = candidate;
      bestDist = dist;
    }
  }
  return best;
}

export function clampYear(year: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, year));
}
