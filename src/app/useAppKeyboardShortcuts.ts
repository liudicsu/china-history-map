import { useEffect, useRef } from 'react';
import type { AppMode } from '@/map/url';
import { useCompareSession } from '@/modes/compare/store';
import type { ShortcutModeId } from '@/shortcuts/model';
import { useChartDock } from '@/store/chart-dock';
import { useEntityPanel } from '@/store/entity-panel';
import { useMobileUi } from '@/store/mobile-ui';
import { usePriceCard } from '@/store/price-card';
import { useShortcuts } from '@/store/shortcuts';
import { useTableViews } from '@/store/table-views';
import type { Story } from '../../schema/story';

export interface UseAppKeyboardShortcutsOptions {
  year: number;
  urlMode: AppMode | null;
  stories: readonly Story[];
  isMobile: boolean;
  searchOpen: boolean;
  showOnboarding: boolean;
  hasActiveLesson: boolean;
  onOpenSearch: () => void;
  onCloseSearch: () => void;
  onSkipOnboarding: () => void;
  onCloseEntity: () => void;
  onCloseLesson: () => void;
  onSwitchMode: (mode: ShortcutModeId) => void;
  onExitModeToExplore: () => void;
}

export interface KeyboardShortcutDispatcherModule {
  dispatchKeyboardShortcut: (event: KeyboardEvent, options: UseAppKeyboardShortcutsOptions) => void;
}

export interface KeyboardShortcutLoader {
  getLoaded: () => KeyboardShortcutDispatcherModule | null;
  load: () => Promise<KeyboardShortcutDispatcherModule | null>;
}

const MODIFIER_KEYS = new Set(['Shift', 'Control', 'Alt', 'Meta']);
const CE_SELECTOR =
  '[contenteditable=""], [contenteditable="true"], [contenteditable="plaintext-only"]';

function hasClosableEscTarget(opt: UseAppKeyboardShortcutsOptions): boolean {
  const sc = useShortcuts.getState();
  const mob = useMobileUi.getState();
  const ent = useEntityPanel.getState();
  const ov = sc.mapOverlays;
  return Boolean(
    sc.helpOpen ||
    opt.searchOpen ||
    opt.showOnboarding ||
    usePriceCard.getState().open ||
    mob.menuOpen ||
    mob.longPress !== null ||
    ov.adminSelectionOpen ||
    ov.wallPanelOpen ||
    ov.campaignPanelOpen ||
    useTableViews.getState().open ||
    (ent.open && ent.entityId) ||
    useChartDock.getState().open ||
    ov.hukouPanelOpen ||
    ov.caoyunPanelOpen ||
    opt.hasActiveLesson ||
    (opt.isMobile && mob.placeTreeOpen) ||
    ov.profileActive ||
    opt.urlMode === 'story' ||
    useCompareSession.getState().active ||
    opt.urlMode === 'route',
  );
}

/**
 * 轻量同步默认行为预判（TR-237 P2-1）：不静态依赖 resolve.ts 与 shortcut-default.ts，
 * 仅在快捷键分发器尚未懒加载完成时为首次按键同步调用 event.preventDefault()。
 */
function shouldPreventShortcutDefaultFast(
  e: KeyboardEvent,
  opt: UseAppKeyboardShortcutsOptions,
): boolean {
  const k = e.key;
  const cm = Boolean(e.ctrlKey || e.metaKey);
  if (useShortcuts.getState().helpOpen) {
    return k === 'Escape' || (!cm && !e.altKey && (k === '?' || (e.shiftKey && k === '/')));
  }
  if (cm && !e.altKey && k.toLowerCase() === 'k') return true;
  if (k === 'Escape') return hasClosableEscTarget(opt);

  const el = e.target as {
    tagName?: string;
    isContentEditable?: boolean;
    getAttribute?: (n: string) => string | null;
    closest?: (s: string) => unknown;
  } | null;
  const tag = typeof el?.tagName === 'string' ? el.tagName.toUpperCase() : '';
  const ce = el?.getAttribute?.('contenteditable');
  let insideCe: boolean;
  try {
    insideCe = Boolean(el?.closest?.(CE_SELECTOR));
  } catch {
    insideCe = false;
  }
  if (
    cm ||
    /^(INPUT|TEXTAREA|SELECT)$/.test(tag) ||
    el?.isContentEditable ||
    ce === '' ||
    ce === 'true' ||
    ce === 'plaintext-only' ||
    insideCe
  ) {
    return false;
  }
  if (k === 'ArrowLeft' || k === 'ArrowRight') {
    if (e.altKey !== e.shiftKey) return true;
    if (e.altKey) return false;
    let onSlider = el?.getAttribute?.('role') === 'slider';
    if (!onSlider) {
      try {
        onSlider = Boolean(el?.closest?.('[role="slider"]'));
      } catch {
        onSlider = false;
      }
    }
    return !onSlider;
  }
  if (e.altKey) return false;
  if (k === ' ' || e.code === 'Space') {
    const role = el?.getAttribute?.('role');
    return (
      !e.shiftKey &&
      !/^(BUTTON|A|SUMMARY)$/.test(tag) &&
      role !== 'button' &&
      role !== 'link' &&
      role !== 'slider' &&
      role !== 'menuitem'
    );
  }
  if (k === '?' || (e.shiftKey && k === '/')) return true;
  if (k === '/' && !e.shiftKey) return true;
  if (!e.shiftKey && k.length === 1 && k >= '1' && k <= '5') return true;
  return /^[tlgp]$/i.test(k);
}

/**
 * 快捷键分发器懒加载器：首次按键（或空闲预热）时才动态加载快捷键模型与 Esc 栈分发逻辑；
 * 加载失败时通过 .catch() 安全兜底并清除挂起状态，不永久缓存失败 Promise，允许下次按键自动重试。
 */
export function createKeyboardShortcutLoader(
  importer: () => Promise<KeyboardShortcutDispatcherModule> = () =>
    import('@/app/keyboard-shortcut-dispatcher'),
  onError?: (error: unknown) => void,
): KeyboardShortcutLoader {
  let loaded: KeyboardShortcutDispatcherModule | null = null;
  let pending: Promise<KeyboardShortcutDispatcherModule | null> | null = null;

  return {
    getLoaded: () => loaded,
    load: () => {
      if (loaded) return Promise.resolve(loaded);
      if (pending) return pending;
      pending = Promise.resolve()
        .then(importer)
        .then((mod) => {
          loaded = mod;
          return mod;
        })
        .catch((error: unknown) => {
          onError?.(error);
          return null;
        })
        .finally(() => {
          pending = null;
        });
      return pending;
    },
  };
}

const defaultShortcutLoader = createKeyboardShortcutLoader();

export function useAppKeyboardShortcuts(
  options: UseAppKeyboardShortcutsOptions,
  loader: KeyboardShortcutLoader = defaultShortcutLoader,
): void {
  const optionsRef = useRef(options);

  useEffect(() => {
    optionsRef.current = options;
  });

  useEffect(() => {
    let idleId: number | null = null;
    let timerId: ReturnType<typeof setTimeout> | null = null;
    if (loader === defaultShortcutLoader && !loader.getLoaded()) {
      const w = window as Window & {
        requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
        cancelIdleCallback?: (id: number) => void;
      };
      if (typeof w.requestIdleCallback === 'function') {
        idleId = w.requestIdleCallback(() => void loader.load(), { timeout: 2000 });
      } else {
        timerId = setTimeout(() => void loader.load(), 1500);
      }
    }

    const onKey = (event: KeyboardEvent) => {
      if (event.isComposing || event.keyCode === 229 || MODIFIER_KEYS.has(event.key)) return;

      const loaded = loader.getLoaded();
      if (loaded) {
        loaded.dispatchKeyboardShortcut(event, optionsRef.current);
        return;
      }

      // 必须在原始 keydown 事件结束前同步阻止默认行为（滚动页面、浏览器快捷键等）。
      if (shouldPreventShortcutDefaultFast(event, optionsRef.current)) {
        event.preventDefault();
      }

      void loader
        .load()
        .then((mod) => {
          mod?.dispatchKeyboardShortcut(event, optionsRef.current);
        })
        .catch(() => undefined);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      if (idleId !== null) {
        (window as Window & { cancelIdleCallback?: (id: number) => void }).cancelIdleCallback?.(
          idleId,
        );
      }
      if (timerId !== null) clearTimeout(timerId);
    };
  }, [loader]);
}
