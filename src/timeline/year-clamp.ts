import { MVP_RANGE } from '@/config';

export const YEAR_INPUT_MIN = MVP_RANGE[0];
export const YEAR_INPUT_MAX = MVP_RANGE[1] - 1;

/** 夹紧到 907–1368；非有限数回退到 fallback。 */
export function clampYearInput(year: number, fallback: number): number {
  if (!Number.isFinite(year)) return fallback;
  return Math.min(YEAR_INPUT_MAX, Math.max(YEAR_INPUT_MIN, Math.trunc(year)));
}
