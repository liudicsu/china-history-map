import { useEffect, useRef } from 'react';
import type { AppMode } from '@/map/url';
import { shouldPreventShortcutDefault } from './shortcut-default';
import type { ShortcutModeId } from '@/shortcuts/model';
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

const MODIFIER_ONLY_KEYS = new Set(['Shift', 'Control', 'Alt', 'Meta']);

/**
 * 快捷键分发器懒加载器：首次按键时才动态加载快捷键模型与 Esc 栈分发逻辑；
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
    const onKey = (event: KeyboardEvent) => {
      if (event.isComposing || MODIFIER_ONLY_KEYS.has(event.key)) return;

      const loaded = loader.getLoaded();
      if (loaded) {
        loaded.dispatchKeyboardShortcut(event, optionsRef.current);
        return;
      }

      // 必须在原始 keydown 事件结束前同步阻止默认行为（滚动页面、浏览器快捷键等）。
      if (shouldPreventShortcutDefault(event, optionsRef.current)) {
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
    return () => window.removeEventListener('keydown', onKey);
  }, [loader]);
}
