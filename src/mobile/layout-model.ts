import type { YearLabel } from '../../schema/types';
import type { CompareSubMode } from '@/modes/compare/types';

/** DESIGN §14 移动端断点（严格 < 768px）。 */
export const MOBILE_BREAKPOINT_PX = 768;

export function isMobileViewport(width: number): boolean {
  return Number.isFinite(width) && width > 0 && width < MOBILE_BREAKPOINT_PX;
}

/** 底部三档抽屉状态（DESIGN §14：收起 / 半屏 / 全屏）。 */
export type DrawerSnap = 'collapsed' | 'half' | 'full';

export const DRAWER_SNAPS: readonly DrawerSnap[] = ['collapsed', 'half', 'full'] as const;

export const DRAWER_SNAP_LABELS: Record<DrawerSnap, string> = {
  collapsed: '收起',
  half: '半屏',
  full: '全屏',
};

/** 轻点地图目标时保持抽屉折叠态以展示选中摘要卡。 */
export function snapOnMapTap(current?: DrawerSnap | null): DrawerSnap {
  void current;
  return 'collapsed';
}

/** 点击手柄在三档间循环：收起 → 半屏 → 全屏 → 收起。 */
export function nextSnapOnHandleClick(current: DrawerSnap): DrawerSnap {
  if (current === 'collapsed') return 'half';
  if (current === 'half') return 'full';
  return 'collapsed';
}

/**
 * 触摸/指针垂直滑动切档：
 * - 上滑（deltaY <= -threshold）：collapsed -> half -> full
 * - 下滑（deltaY >= threshold）：full -> half -> collapsed
 * - 未达阈值或非法数值保持原状。
 */
export function nextSnapOnSwipe(current: DrawerSnap, deltaY: number, thresholdPx = 40): DrawerSnap {
  if (!Number.isFinite(deltaY) || !Number.isFinite(thresholdPx) || thresholdPx <= 0) {
    return current;
  }
  if (deltaY <= -thresholdPx) {
    if (current === 'collapsed') return 'half';
    if (current === 'half') return 'full';
    return 'full';
  }
  if (deltaY >= thresholdPx) {
    if (current === 'full') return 'half';
    if (current === 'half') return 'collapsed';
    return 'collapsed';
  }
  return current;
}

/**
 * 单次拖拽手势：记录起点与起始档位。
 * 一次手势（pointerdown → pointerup/pointercancel）最多切换一档，
 * 判定只在松手时按「总位移」做一次，拖动过程中不切档。
 */
export interface DrawerGesture {
  startY: number;
  startSnap: DrawerSnap;
}

export function beginDrawerGesture(startY: number, startSnap: DrawerSnap): DrawerGesture | null {
  if (!Number.isFinite(startY)) return null;
  return { startY, startSnap };
}

/** 松手时按总位移判定：无论滑多远，最多只切一档。 */
export function finishDrawerGesture(
  gesture: DrawerGesture | null,
  endY: number,
  thresholdPx = 40,
): DrawerSnap | null {
  if (!gesture) return null;
  if (!Number.isFinite(endY)) return gesture.startSnap;
  return nextSnapOnSwipe(gesture.startSnap, endY - gesture.startY, thresholdPx);
}

/** 手势是否越过阈值（用于区分拖拽与点击手柄）。 */
export function drawerGestureMoved(
  gesture: DrawerGesture | null,
  currentY: number,
  thresholdPx = 40,
): boolean {
  if (!gesture || !Number.isFinite(currentY)) return false;
  return Math.abs(currentY - gesture.startY) >= thresholdPx;
}

export function drawerHeightPercent(snap: DrawerSnap): number {
  if (snap === 'full') return 88;
  if (snap === 'half') return 50;
  return 18;
}

/** 移动端模式下拉菜单选项。 */
export type MobileAppMode = 'explore' | 'story' | 'compare' | 'route' | 'lesson';

export const MOBILE_MODE_OPTIONS: ReadonlyArray<{ id: MobileAppMode; label: string }> = [
  { id: 'explore', label: '探索' },
  { id: 'story', label: '专题' },
  { id: 'compare', label: '对比' },
  { id: 'route', label: '路线' },
  { id: 'lesson', label: '课程' },
];

/** DESIGN §14：移动端对比模式仅提供卷帘与政区差异，不堆叠桌面并排视图。 */
export const MOBILE_COMPARE_SUBMODES: readonly CompareSubMode[] = ['swipe', 'diff'] as const;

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

/**
 * DESIGN §14：移动端 3D 地形默认关闭，允许用户手动开启。
 * - 桌面端（mobile=false）：跟随 URL ?terrain=1 或用户手动操作。
 * - 移动端（mobile=true）：默认关闭（false）；仅当用户显式手动开启时为 true。
 */
export function shouldDefaultEnable3dTerrain(options: {
  mobile: boolean;
  urlTerrainParam: boolean;
  userManuallyEnabled?: boolean;
}): boolean {
  if (options.userManuallyEnabled) return true;
  if (options.mobile) return false;
  return options.urlTerrainParam;
}

/** 长按判定常量与辅助函数。 */
export const LONG_PRESS_MS = 520;
export const LONG_PRESS_MOVE_TOLERANCE_PX = 10;

export function isLongPressMoved(
  startX: number,
  startY: number,
  currentX: number,
  currentY: number,
  tolerancePx = LONG_PRESS_MOVE_TOLERANCE_PX,
): boolean {
  if (
    !Number.isFinite(startX) ||
    !Number.isFinite(startY) ||
    !Number.isFinite(currentX) ||
    !Number.isFinite(currentY)
  ) {
    return true;
  }
  const dx = currentX - startX;
  const dy = currentY - startY;
  return Math.hypot(dx, dy) > tolerancePx;
}

export interface MobileYearBadgeEntry {
  regimeId: string;
  regime: string;
  label: string;
  ruler?: string;
  months?: string;
}

export interface MobileYearBadgeData {
  year: number;
  text: string;
  primaryEra: string | null;
  primaryRegime: string | null;
  extraRegimeCount: number;
  ganzhi: string | null;
  entries: MobileYearBadgeEntry[];
}

/**
 * 将真实年号/政权数据格式化为 DESIGN §14 地图年份角标，例如：
 * 「955·显德二年 [后周…+5]」。
 * 严禁编造年号：缺年号数据时只输出真实年份与可选政权摘要。
 */
export function formatMobileYearBadge(
  year: number,
  yearLabel: YearLabel | null | undefined,
  fallbackRegimes?: readonly string[],
): MobileYearBadgeData {
  const rawEntries = yearLabel?.entries ?? [];
  const entries: MobileYearBadgeEntry[] = rawEntries
    .filter((e) => e && typeof e.regime === 'string' && e.regime.trim().length > 0)
    .map((e) => ({
      regimeId: e.regimeId,
      regime: e.regime.trim(),
      label: typeof e.label === 'string' ? e.label.trim() : '',
      ruler: e.ruler?.trim() || undefined,
      months: e.months?.trim() || undefined,
    }));

  if (entries.length > 0) {
    const primary = entries[0]!;
    const distinctRegimes: string[] = [];
    for (const entry of entries) {
      if (!distinctRegimes.includes(entry.regime)) distinctRegimes.push(entry.regime);
    }
    const extraRegimeCount = Math.max(0, distinctRegimes.length - 1);
    const regimePart =
      extraRegimeCount > 0 ? `[${primary.regime}…+${extraRegimeCount}]` : `[${primary.regime}]`;
    const primaryEra = primary.label.length > 0 ? primary.label : null;
    const text = primaryEra ? `${year}·${primaryEra} ${regimePart}` : `${year} 年 ${regimePart}`;
    return {
      year,
      text,
      primaryEra,
      primaryRegime: primary.regime,
      extraRegimeCount,
      ganzhi: yearLabel?.ganzhi ?? null,
      entries,
    };
  }

  // Fallback: real regimes from territory index without inventing era names.
  const cleanFallback = [...new Set((fallbackRegimes ?? []).map((r) => r.trim()).filter(Boolean))];
  if (cleanFallback.length > 0) {
    const primaryRegime = cleanFallback[0]!;
    const extraRegimeCount = Math.max(0, cleanFallback.length - 1);
    const regimePart =
      extraRegimeCount > 0 ? `[${primaryRegime}…+${extraRegimeCount}]` : `[${primaryRegime}]`;
    return {
      year,
      text: `${year} 年 ${regimePart}`,
      primaryEra: null,
      primaryRegime,
      extraRegimeCount,
      ganzhi: yearLabel?.ganzhi ?? null,
      entries: cleanFallback.map((regime, i) => ({
        regimeId: `fallback:${i}`,
        regime,
        label: '',
      })),
    };
  }

  return {
    year,
    text: `${year} 年`,
    primaryEra: null,
    primaryRegime: null,
    extraRegimeCount: 0,
    ganzhi: yearLabel?.ganzhi ?? null,
    entries: [],
  };
}

export interface LongPressMenuPlacementInput {
  /** 长按点（相对定位容器，px）。 */
  anchorX: number;
  anchorY: number;
  menuWidth: number;
  menuHeight: number;
  containerWidth: number;
  containerHeight: number;
  /** 与容器边缘的安全间距。 */
  margin?: number;
  /** 菜单与长按点之间的间距。 */
  gap?: number;
}

export interface LongPressMenuPlacement {
  left: number;
  top: number;
  /** 菜单位于长按点上方或下方（上方放不下时翻转到下方）。 */
  placement: 'above' | 'below';
}

function clampNumber(value: number, min: number, max: number): number {
  if (max < min) return min;
  return Math.min(Math.max(value, min), max);
}

/**
 * 长按菜单定位：优先在长按点上方居中；上方空间不足时翻转到下方；
 * 水平与垂直都夹紧到容器安全范围内，保证菜单四边不被裁切。
 * 菜单比容器还大时退回左上安全边距（调用方应同时限制菜单最大宽度）。
 */
export function placeLongPressMenu(input: LongPressMenuPlacementInput): LongPressMenuPlacement {
  const margin = Number.isFinite(input.margin) ? Math.max(0, input.margin!) : 8;
  const gap = Number.isFinite(input.gap) ? Math.max(0, input.gap!) : 12;
  const containerWidth = Number.isFinite(input.containerWidth) ? input.containerWidth : 0;
  const containerHeight = Number.isFinite(input.containerHeight) ? input.containerHeight : 0;
  const menuWidth = Number.isFinite(input.menuWidth) ? Math.max(0, input.menuWidth) : 0;
  const menuHeight = Number.isFinite(input.menuHeight) ? Math.max(0, input.menuHeight) : 0;
  const anchorX = Number.isFinite(input.anchorX) ? input.anchorX : containerWidth / 2;
  const anchorY = Number.isFinite(input.anchorY) ? input.anchorY : containerHeight / 2;

  const left = clampNumber(anchorX - menuWidth / 2, margin, containerWidth - margin - menuWidth);

  const aboveTop = anchorY - gap - menuHeight;
  const belowTop = anchorY + gap;
  let placement: 'above' | 'below' = 'above';
  let top = aboveTop;
  if (aboveTop < margin) {
    placement = 'below';
    top = belowTop;
  }
  top = clampNumber(top, margin, containerHeight - margin - menuHeight);
  return { left, top, placement };
}
