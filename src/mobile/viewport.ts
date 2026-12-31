import type { CompareSubMode } from '@/modes/compare/types';

/** DESIGN §14 移动端断点（严格 < 768px）。 */
export const MOBILE_BREAKPOINT_PX = 768;

export function isMobileViewport(width: number): boolean {
  return Number.isFinite(width) && width > 0 && width < MOBILE_BREAKPOINT_PX;
}

export function isCompareSubModeAllowedOnMobile(cmp: CompareSubMode): boolean {
  return cmp === 'swipe' || cmp === 'diff';
}

export function normalizeCompareSubModeForViewport(
  cmp: CompareSubMode,
  mobile: boolean,
): CompareSubMode {
  if (!mobile) return cmp;
  return isCompareSubModeAllowedOnMobile(cmp) ? cmp : 'swipe';
}
