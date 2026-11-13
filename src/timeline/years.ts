import { YEAR_RANGE } from '@/map/url';

/**
 * TR-84：滑杆可选范围为整个 MVP 闭区间 907–1279。
 * 有缺口、没有疆域面的年份（如 1278、1279）也可以选，图例走「本年无疆域数据」。
 * 不再按实测面 / 借图窗 / 关键年收窄，也不再 snap 到邻近有面的年。
 */
export function selectableYears(lo: number = YEAR_RANGE[0], hi: number = YEAR_RANGE[1]): number[] {
  const years: number[] = [];
  for (let year = lo; year <= hi; year += 1) years.push(year);
  return years;
}

export function clampYear(year: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, year));
}
