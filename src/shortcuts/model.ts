import { YEAR_RANGE } from '@/map/url';

/**
 * M6 6.3 快捷键模型（DESIGN §3.9）。
 * 纯函数分发、输入态保护、关键帧/年份步进与 Esc 逐级关闭栈，便于单测与维护。
 */

export type ShortcutModeId = 'explore' | 'story' | 'compare' | 'route' | 'lesson';

export const SHORTCUT_MODE_KEYS: Readonly<Record<string, ShortcutModeId>> = {
  '1': 'explore',
  '2': 'story',
  '3': 'compare',
  '4': 'route',
  '5': 'lesson',
};

export type ShortcutAction =
  | { type: 'switch-mode'; mode: ShortcutModeId }
  | { type: 'toggle-play' }
  | { type: 'step-keyframe'; direction: -1 | 1 }
  | { type: 'step-year'; delta: -10 | -1 | 1 | 10 }
  | { type: 'open-search' }
  | { type: 'focus-year' }
  | { type: 'toggle-lock-place' }
  | { type: 'toggle-terrain' }
  | { type: 'toggle-profile' }
  | { type: 'toggle-help' }
  | { type: 'escape' };

export interface ShortcutKeyTargetLike {
  tagName?: string;
  isContentEditable?: boolean;
  getAttribute?: (name: string) => string | null;
  closest?: (selector: string) => unknown;
}

export interface ShortcutKeyEventLike {
  key: string;
  code?: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
  isComposing?: boolean;
  target?: EventTarget | ShortcutKeyTargetLike | null;
}

const EDITABLE_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);
const INTERACTIVE_SPACE_TAGS = new Set(['BUTTON', 'A', 'SUMMARY']);

/**
 * 输入态保护：焦点位于 <input>、<textarea>、<select> 或 contentEditable 内时返回 true。
 */
export function isEditableTarget(
  target: EventTarget | ShortcutKeyTargetLike | null | undefined,
): boolean {
  if (!target || typeof target !== 'object') return false;
  const el = target as ShortcutKeyTargetLike;
  const tag = typeof el.tagName === 'string' ? el.tagName.toUpperCase() : '';
  if (EDITABLE_TAGS.has(tag)) return true;
  if (el.isContentEditable === true) return true;
  if (typeof el.getAttribute === 'function') {
    const ce = el.getAttribute('contenteditable');
    if (ce === '' || ce === 'true' || ce === 'plaintext-only') return true;
  }
  if (typeof el.closest === 'function') {
    try {
      if (
        el.closest(
          '[contenteditable=""], [contenteditable="true"], [contenteditable="plaintext-only"]',
        )
      ) {
        return true;
      }
    } catch {
      // Ignore synthetic target errors
    }
  }
  return false;
}

function isSliderTarget(target: EventTarget | ShortcutKeyTargetLike | null | undefined): boolean {
  if (!target || typeof target !== 'object') return false;
  const el = target as ShortcutKeyTargetLike;
  if (typeof el.getAttribute === 'function' && el.getAttribute('role') === 'slider') return true;
  if (typeof el.closest === 'function') {
    try {
      if (el.closest('[role="slider"]')) return true;
    } catch {
      // Ignore synthetic target errors
    }
  }
  return false;
}

function isInteractiveSpaceTarget(
  target: EventTarget | ShortcutKeyTargetLike | null | undefined,
): boolean {
  if (!target || typeof target !== 'object') return false;
  const el = target as ShortcutKeyTargetLike;
  const tag = typeof el.tagName === 'string' ? el.tagName.toUpperCase() : '';
  if (INTERACTIVE_SPACE_TAGS.has(tag)) return true;
  if (typeof el.getAttribute === 'function') {
    const role = el.getAttribute('role');
    if (role === 'button' || role === 'link' || role === 'slider' || role === 'menuitem') {
      return true;
    }
  }
  return false;
}

/**
 * 将键盘事件映射为规范的快捷键动作。
 * - Ctrl/Cmd+K 与 Esc 在输入态下仍正常工作；
 * - 其余单键 / 方向键快捷键在输入态下全部屏蔽，防止误触发。
 */
export interface ResolveShortcutOptions {
  /** 帮助浮层打开期间仅响应 Esc 与 ?，屏蔽背后所有单键/组合快捷键（M6 6.5）。 */
  helpOpen?: boolean;
}

export function resolveShortcut(
  event: ShortcutKeyEventLike,
  options?: ResolveShortcutOptions,
): ShortcutAction | null {
  if (event.isComposing) return null;

  const key = event.key;
  const lower = key.toLowerCase();
  const ctrlOrMeta = Boolean(event.ctrlKey || event.metaKey);
  const alt = Boolean(event.altKey);
  const shift = Boolean(event.shiftKey);

  // When shortcut help dialog is open, only Escape and ? are active
  if (options?.helpOpen) {
    if (key === 'Escape') return { type: 'escape' };
    if (!ctrlOrMeta && !alt && (key === '?' || (shift && key === '/'))) {
      return { type: 'toggle-help' };
    }
    return null;
  }

  // Ctrl/Cmd+K: always opens search (even from editable inputs)
  if (ctrlOrMeta && !alt && lower === 'k') {
    return { type: 'open-search' };
  }

  // Escape: always handled for layered close / blur
  if (key === 'Escape') {
    return { type: 'escape' };
  }

  // All other shortcuts are blocked while typing in editable elements
  if (isEditableTarget(event.target)) {
    return null;
  }

  // Do not hijack browser Ctrl/Cmd combos
  if (ctrlOrMeta) {
    return null;
  }

  // Arrow keys: Alt ±1y, Shift ±10y, plain keyframe (preserve slider role like CompareSwipeHandle)
  if (key === 'ArrowLeft' || key === 'ArrowRight') {
    const dir: -1 | 1 = key === 'ArrowLeft' ? -1 : 1;
    if (alt && !shift) {
      return { type: 'step-year', delta: dir === -1 ? -1 : 1 };
    }
    if (shift && !alt) {
      return { type: 'step-year', delta: dir === -1 ? -10 : 10 };
    }
    if (!alt && !shift) {
      if (isSliderTarget(event.target)) return null;
      return { type: 'step-keyframe', direction: dir };
    }
    return null;
  }

  if (alt) return null;

  // ? (either direct '?' or Shift+'/')
  if (key === '?' || (shift && key === '/')) {
    return { type: 'toggle-help' };
  }

  // / (plain slash)
  if (key === '/' && !shift) {
    return { type: 'open-search' };
  }

  // 1-5 mode switching
  if (!shift && key in SHORTCUT_MODE_KEYS) {
    return { type: 'switch-mode', mode: SHORTCUT_MODE_KEYS[key]! };
  }

  // Space: play/pause timeline (don't hijack focused buttons/links/sliders)
  if ((key === ' ' || event.code === 'Space') && !shift) {
    if (isInteractiveSpaceTarget(event.target)) return null;
    return { type: 'toggle-play' };
  }

  // Single-letter shortcuts (support uppercase from Shift/CapsLock for consistency with existing L/G/P)
  if (lower === 't') return { type: 'focus-year' };
  if (lower === 'l') return { type: 'toggle-lock-place' };
  if (lower === 'g') return { type: 'toggle-terrain' };
  if (lower === 'p') return { type: 'toggle-profile' };

  return null;
}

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

export interface ShortcutHelpItem {
  keys: readonly string[];
  description: string;
}

export interface ShortcutHelpGroup {
  id: string;
  title: string;
  items: readonly ShortcutHelpItem[];
}

export const SHORTCUT_HELP_GROUPS: readonly ShortcutHelpGroup[] = [
  {
    id: 'modes',
    title: '模式切换',
    items: [
      { keys: ['1'], description: '切换到探索模式' },
      { keys: ['2'], description: '切换到专题模式' },
      { keys: ['3'], description: '切换到对比模式' },
      { keys: ['4'], description: '切换到路线模式' },
      { keys: ['5'], description: '切换到课程模式' },
    ],
  },
  {
    id: 'timeline',
    title: '时间轴与关键帧',
    items: [
      { keys: ['Space'], description: '播放 / 暂停时间轴' },
      { keys: ['←', '→'], description: '上一 / 下一关键帧（政区变动年或专题章节）' },
      { keys: ['Shift', '←/→'], description: '时间轴 ±10 年' },
      { keys: ['Alt', '←/→'], description: '时间轴 ±1 年' },
      { keys: ['T'], description: '跳转并聚焦年份输入框' },
    ],
  },
  {
    id: 'tools',
    title: '搜索与地图工具',
    items: [
      { keys: ['/', 'Ctrl/Cmd+K'], description: '打开并聚焦搜索框' },
      { keys: ['L'], description: '锁定 / 解锁当前地区视野' },
      { keys: ['G'], description: '切换 3D 地形' },
      { keys: ['P'], description: '开启 / 关闭高程剖面工具' },
    ],
  },
  {
    id: 'help',
    title: '帮助与关闭',
    items: [
      { keys: ['?'], description: '打开 / 关闭快捷键帮助浮层' },
      { keys: ['Esc'], description: '逐级关闭浮层 → 卡片 → 面板 → 模式工具' },
    ],
  },
];
