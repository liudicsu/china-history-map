/** 同步快捷键判定：首次按键与懒加载完成后的分发共用同一套规则。 */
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
  keyCode?: number;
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
  if (event.isComposing || event.keyCode === 229) return null;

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
