import { useCallback, useEffect, useRef, type RefObject } from 'react';

export const DIALOG_FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export const DEFAULT_DIALOG_FALLBACK_SELECTOR =
  'button[data-testid="mobile-menu-toggle"]:not([disabled])';

export interface FocusableElementLike {
  isConnected?: boolean;
  disabled?: boolean;
  getClientRects?: () => { length: number };
  focus(): void;
}

export interface DialogContainerLike extends FocusableElementLike {
  contains(node: unknown): boolean;
  querySelector<T extends FocusableElementLike = FocusableElementLike>(selector: string): T | null;
  querySelectorAll<T extends FocusableElementLike = FocusableElementLike>(
    selector: string,
  ): ArrayLike<T>;
}

export interface DialogDocumentLike {
  activeElement: unknown;
  body?: unknown;
  documentElement?: unknown;
  querySelector?: <T extends FocusableElementLike = FocusableElementLike>(
    selector: string,
  ) => T | null;
  addEventListener(type: string, listener: (event: unknown) => void, capture?: boolean): void;
  removeEventListener(type: string, listener: (event: unknown) => void, capture?: boolean): void;
}

export interface AttachDialogFocusParams {
  doc: DialogDocumentLike;
  getContainer: () => DialogContainerLike | null;
  getInitialFocus?: () => FocusableElementLike | null;
  getFallbackFocus?: () => FocusableElementLike | null;
  shouldRestoreFocus: () => boolean;
  isRestoreSuppressed: () => boolean;
  getOnEscape?: () => (() => void) | undefined;
  getOnClickOutside?: () => (() => void) | undefined;
  getOutsideIgnored?: () => ReadonlyArray<DialogContainerLike | null> | undefined;
  trapFocus?: boolean;
  schedule?: (fn: () => void) => ReturnType<typeof setTimeout>;
  cancelSchedule?: (id: ReturnType<typeof setTimeout>) => void;
}

function isFocusableLike(value: unknown): value is FocusableElementLike {
  return (
    Boolean(value) &&
    typeof value === 'object' &&
    typeof (value as FocusableElementLike).focus === 'function'
  );
}

export function isRestorableFocusTarget(
  target: FocusableElementLike | null | undefined,
  doc: DialogDocumentLike,
): target is FocusableElementLike {
  if (!target || target.isConnected === false) return false;
  if (target === doc.body || target === doc.documentElement) return false;
  if (target.disabled) return false;
  if (typeof target.getClientRects === 'function' && target.getClientRects().length === 0) {
    return false;
  }
  return true;
}

/**
 * 纯 DOM 焦点陷阱与归还控制器，便于在 Node 单测与 React Hook 中复用。
 */
export function attachDialogFocus({
  doc,
  getContainer,
  getInitialFocus,
  getFallbackFocus,
  shouldRestoreFocus,
  isRestoreSuppressed,
  getOnEscape,
  getOnClickOutside,
  getOutsideIgnored,
  trapFocus = true,
  schedule = (fn) => setTimeout(fn, 0),
  cancelSchedule = (id) => clearTimeout(id),
}: AttachDialogFocusParams): () => void {
  const previousFocus = isFocusableLike(doc.activeElement) ? doc.activeElement : null;

  const focusTimer = schedule(() => {
    const target = getInitialFocus?.();
    if (target && target.isConnected !== false) {
      target.focus();
      return;
    }
    const container = getContainer();
    if (!container) return;
    const first = container.querySelector<FocusableElementLike>(DIALOG_FOCUSABLE_SELECTOR);
    if (first) {
      first.focus();
    } else {
      container.focus();
    }
  });

  const onKeyDown = (rawEvent: unknown) => {
    const event = rawEvent as {
      key?: string;
      keyCode?: number;
      isComposing?: boolean;
      shiftKey?: boolean;
      preventDefault?: () => void;
      stopPropagation?: () => void;
    };
    if (event.isComposing || event.keyCode === 229) return;
    const onEscape = getOnEscape?.();
    if (event.key === 'Escape' && onEscape) {
      event.preventDefault?.();
      event.stopPropagation?.();
      onEscape();
      return;
    }
    if (!trapFocus || event.key !== 'Tab') return;
    const container = getContainer();
    if (!container) return;
    const focusables = Array.from(
      container.querySelectorAll<FocusableElementLike>(DIALOG_FOCUSABLE_SELECTOR),
    );
    if (focusables.length === 0) {
      event.preventDefault?.();
      container.focus();
      return;
    }
    const first = focusables[0]!;
    const last = focusables[focusables.length - 1]!;
    const active = doc.activeElement;
    if (event.shiftKey) {
      if (active === first || !container.contains(active)) {
        event.preventDefault?.();
        last.focus();
      }
    } else if (active === last || !container.contains(active)) {
      event.preventDefault?.();
      first.focus();
    }
  };

  let outsideClosed = false;
  const onOutsidePointer = (rawEvent: unknown) => {
    const onClickOutside = getOnClickOutside?.();
    if (outsideClosed || !onClickOutside) return;
    const container = getContainer();
    const target = (rawEvent as { target?: unknown }).target;
    if (!container || !target) return;
    if (container.contains(target)) return;
    const ignored = getOutsideIgnored?.();
    if (ignored && ignored.some((el) => el?.contains(target))) return;
    outsideClosed = true;
    onClickOutside();
  };

  doc.addEventListener('keydown', onKeyDown, true);
  const hasOutside = Boolean(getOnClickOutside?.());
  if (hasOutside) {
    doc.addEventListener('pointerdown', onOutsidePointer, true);
    doc.addEventListener('mousedown', onOutsidePointer, true);
  }

  return () => {
    cancelSchedule(focusTimer);
    doc.removeEventListener('keydown', onKeyDown, true);
    if (hasOutside) {
      doc.removeEventListener('pointerdown', onOutsidePointer, true);
      doc.removeEventListener('mousedown', onOutsidePointer, true);
    }
    if (shouldRestoreFocus() && !isRestoreSuppressed()) {
      schedule(() => {
        if (isRestorableFocusTarget(previousFocus, doc)) {
          previousFocus.focus();
          return;
        }
        const fallback = getFallbackFocus?.();
        if (isRestorableFocusTarget(fallback, doc)) {
          fallback.focus();
        }
      });
    }
  };
}

export interface UseDialogFocusOptions {
  open: boolean;
  containerRef: RefObject<HTMLElement | null>;
  initialFocusRef?: RefObject<HTMLElement | null>;
  /** 原触发元素已卸载或不可聚焦时的回退焦点目标（默认回落到可见的移动端 ≡ 菜单按钮）。 */
  fallbackFocusRef?: RefObject<FocusableElementLike | null>;
  /** 关闭时是否将焦点归还触发元素；默认 true。 */
  restoreFocusOnClose?: boolean;
  /** 按下 Escape 时关闭回调（可选）。 */
  onEscape?: () => void;
  /** 点击容器外部时关闭回调（可选）。 */
  onClickOutside?: () => void;
  /** 外部点击判定中忽略的元素（例如触发按钮）。 */
  outsideIgnoreRefs?: ReadonlyArray<RefObject<HTMLElement | null>>;
  /** 是否启用 Tab / Shift+Tab 焦点循环陷阱；默认 true。 */
  trapFocus?: boolean;
}

export interface UseDialogFocusHandle {
  /** 跳过本次关闭时的焦点归还（例如选中搜索结果后焦点将进入目标面板）。 */
  suppressRestoreFocus: () => void;
}

export function useDialogFocus({
  open,
  containerRef,
  initialFocusRef,
  fallbackFocusRef,
  restoreFocusOnClose = true,
  onEscape,
  onClickOutside,
  outsideIgnoreRefs,
  trapFocus = true,
}: UseDialogFocusOptions): UseDialogFocusHandle {
  const skipRestoreRef = useRef(false);
  const restoreRef = useRef(restoreFocusOnClose);
  const fallbackRef = useRef(fallbackFocusRef);
  const onEscapeRef = useRef(onEscape);
  const onClickOutsideRef = useRef(onClickOutside);
  const outsideIgnoreRef = useRef(outsideIgnoreRefs);

  useEffect(() => {
    restoreRef.current = restoreFocusOnClose;
    fallbackRef.current = fallbackFocusRef;
    onEscapeRef.current = onEscape;
    onClickOutsideRef.current = onClickOutside;
    outsideIgnoreRef.current = outsideIgnoreRefs;
  });

  const suppressRestoreFocus = useCallback(() => {
    skipRestoreRef.current = true;
  }, []);

  useEffect(() => {
    if (!open) return;
    skipRestoreRef.current = false;
    const docLike = document as unknown as DialogDocumentLike;
    return attachDialogFocus({
      doc: docLike,
      getContainer: () => containerRef.current as DialogContainerLike | null,
      getInitialFocus: () => initialFocusRef?.current ?? null,
      getFallbackFocus: () => {
        const explicit = fallbackRef.current?.current ?? null;
        if (isRestorableFocusTarget(explicit, docLike)) return explicit;
        if (typeof document === 'undefined' || typeof document.querySelector !== 'function') {
          return null;
        }
        return document.querySelector<HTMLElement>(DEFAULT_DIALOG_FALLBACK_SELECTOR);
      },
      shouldRestoreFocus: () => restoreRef.current,
      isRestoreSuppressed: () => skipRestoreRef.current,
      getOnEscape: () => onEscapeRef.current,
      getOnClickOutside: () => onClickOutsideRef.current,
      getOutsideIgnored: () =>
        outsideIgnoreRef.current?.map((r) => r.current as DialogContainerLike | null),
      trapFocus,
    });
  }, [open, containerRef, initialFocusRef, trapFocus]);

  return { suppressRestoreFocus };
}
