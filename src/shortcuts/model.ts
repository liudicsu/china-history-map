import { YEAR_RANGE } from '@/map/url';

/**
 * M6 6.3 快捷键模型（DESIGN §3.9）。
 * 纯函数分发、输入态保护、关键帧/年份步进与 Esc 逐级关闭栈，便于单测与维护。
 */

export {
  isEditableTarget,
  resolveShortcut,
  SHORTCUT_MODE_KEYS,
  type ResolveShortcutOptions,
  type ShortcutAction,
  type ShortcutKeyEventLike,
  type ShortcutKeyTargetLike,
  type ShortcutModeId,
} from './resolve';

/** 年份步进并夹紧至有效闭区间。 */
export function stepYearClamped(
  currentYear: number,
  delta: number,
  range: readonly [number, number] = YEAR_RANGE,
): number {
  const [lo, hi] = range;
  const base = Number.isFinite(currentYear) ? Math.round(currentYear) : lo;
  return Math.min(hi, Math.max(lo, base + Math.round(delta)));
}

/**
 * 从真实 TerritoryIndex.pieces 提取升序去重的政区/疆域变动年（仅取落在有效闭区间内的年份）。
 */
export function extractTerritoryKeyframeYears(
  pieces: ReadonlyArray<{ vf: number; vt: number }>,
  range: readonly [number, number] = YEAR_RANGE,
): number[] {
  const [lo, hi] = range;
  const set = new Set<number>();
  for (const p of pieces) {
    if (Number.isFinite(p.vf) && p.vf >= lo && p.vf <= hi) set.add(Math.round(p.vf));
    if (Number.isFinite(p.vt) && p.vt >= lo && p.vt <= hi) set.add(Math.round(p.vt));
  }
  return [...set].sort((a, b) => a - b);
}

/**
 * 在升序关键帧年份列表中向后/向前跳到下一/上一变动年。
 * - 若已在最前/最后关键帧外或边界，停留在当前年份（不越界）；
 * - 若关键帧列表为空（数据尚未就绪），退回 ±1 年并夹紧。
 */
export function stepKeyframeYear(
  currentYear: number,
  direction: -1 | 1,
  keyframes: readonly number[],
  range: readonly [number, number] = YEAR_RANGE,
): number {
  if (keyframes.length === 0) {
    return stepYearClamped(currentYear, direction, range);
  }
  if (direction === 1) {
    for (const y of keyframes) {
      if (y > currentYear) return Math.min(range[1], Math.max(range[0], y));
    }
    return Math.min(range[1], Math.max(range[0], currentYear));
  }
  for (let i = keyframes.length - 1; i >= 0; i -= 1) {
    const y = keyframes[i]!;
    if (y < currentYear) return Math.min(range[1], Math.max(range[0], y));
  }
  return Math.min(range[1], Math.max(range[0], currentYear));
}

/** 专题模式下上一/下一章节（1-based，夹紧至 [1, totalChapters]）。 */
export function stepStoryChapter(
  currentChapter: number,
  direction: -1 | 1,
  totalChapters: number,
): number {
  const maxChapter = Math.max(1, Math.floor(totalChapters));
  const cur = Number.isFinite(currentChapter) ? Math.floor(currentChapter) : 1;
  return Math.min(maxChapter, Math.max(1, cur + direction));
}

/**
 * Esc 逐级关闭栈：每次只关闭最顶层一个元素。
 * 优先级：
 * 1. 顶层浮层：帮助浮层 → 搜索浮层 → 新手引导气泡
 * 2. 卡片与弹出菜单：物价卡 → 移动端 ≡ 菜单 → 长按菜单 → 地图政区选中卡
 * 3. 面板：金界壕面板 → 战役面板 → 实体详情面板 → 图表坞 → 户口面板 → 漕运面板 → 课程面板 → 今地名树
 * 4. 模式内浮层与工具：高程剖面工具 → 专题模式 → 对比模式 → 路线模式
 */
export type EscCloseTarget =
  | 'help-overlay'
  | 'search-palette'
  | 'onboarding-bubble'
  | 'price-card'
  | 'mobile-menu'
  | 'long-press-menu'
  | 'admin-selection-card'
  | 'wall-panel'
  | 'campaign-panel'
  | 'table-views'
  | 'entity-panel'
  | 'chart-dock'
  | 'hukou-panel'
  | 'caoyun-panel'
  | 'lesson-panel'
  | 'place-tree'
  | 'profile-tool'
  | 'story-mode'
  | 'compare-mode'
  | 'route-mode';

export interface EscStackSnapshot {
  helpOpen: boolean;
  searchOpen: boolean;
  onboardingVisible: boolean;
  priceCardOpen: boolean;
  mobileMenuOpen: boolean;
  longPressOpen: boolean;
  adminSelectionOpen: boolean;
  wallPanelOpen: boolean;
  campaignPanelOpen: boolean;
  tableViewsOpen?: boolean;
  entityPanelOpen: boolean;
  chartDockOpen: boolean;
  hukouPanelOpen: boolean;
  caoyunPanelOpen: boolean;
  lessonPanelOpen: boolean;
  placeTreeOpen: boolean;
  profileActive: boolean;
  storyModeOpen: boolean;
  compareModeOpen: boolean;
  routeModeOpen: boolean;
}

export const EMPTY_ESC_STACK: Readonly<EscStackSnapshot> = {
  helpOpen: false,
  searchOpen: false,
  onboardingVisible: false,
  priceCardOpen: false,
  mobileMenuOpen: false,
  longPressOpen: false,
  adminSelectionOpen: false,
  wallPanelOpen: false,
  campaignPanelOpen: false,
  tableViewsOpen: false,
  entityPanelOpen: false,
  chartDockOpen: false,
  hukouPanelOpen: false,
  caoyunPanelOpen: false,
  lessonPanelOpen: false,
  placeTreeOpen: false,
  profileActive: false,
  storyModeOpen: false,
  compareModeOpen: false,
  routeModeOpen: false,
};

const ESC_PRIORITY: ReadonlyArray<readonly [keyof EscStackSnapshot, EscCloseTarget]> = [
  // Layer 1: Top overlays
  ['helpOpen', 'help-overlay'],
  ['searchOpen', 'search-palette'],
  ['onboardingVisible', 'onboarding-bubble'],
  // Layer 2: Cards & popovers
  ['priceCardOpen', 'price-card'],
  ['mobileMenuOpen', 'mobile-menu'],
  ['longPressOpen', 'long-press-menu'],
  ['adminSelectionOpen', 'admin-selection-card'],
  // Layer 3: Panels
  ['wallPanelOpen', 'wall-panel'],
  ['campaignPanelOpen', 'campaign-panel'],
  ['tableViewsOpen', 'table-views'],
  ['entityPanelOpen', 'entity-panel'],
  ['chartDockOpen', 'chart-dock'],
  ['hukouPanelOpen', 'hukou-panel'],
  ['caoyunPanelOpen', 'caoyun-panel'],
  ['lessonPanelOpen', 'lesson-panel'],
  ['placeTreeOpen', 'place-tree'],
  // Layer 4: Mode overlays & tools
  ['profileActive', 'profile-tool'],
  ['storyModeOpen', 'story-mode'],
  ['compareModeOpen', 'compare-mode'],
  ['routeModeOpen', 'route-mode'],
];

export function resolveNextEscClose(state: EscStackSnapshot): EscCloseTarget | null {
  for (const [flag, target] of ESC_PRIORITY) {
    if (state[flag]) return target;
  }
  return null;
}
export { SHORTCUT_HELP_GROUPS, type ShortcutHelpGroup, type ShortcutHelpItem } from './help-groups';
