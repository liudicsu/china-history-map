import './year-control-minidom';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createKeyboardShortcutLoader,
  useAppKeyboardShortcuts,
  type KeyboardShortcutDispatcherModule,
  type UseAppKeyboardShortcutsOptions,
} from '@/app/useAppKeyboardShortcuts';
import {
  isCompareSubModeAllowedOnMobile,
  isMobileViewport,
  MOBILE_BREAKPOINT_PX,
  normalizeCompareSubModeForViewport,
} from '@/mobile/viewport';
import { scheduleServiceWorkerRegistration } from '@/offline/schedule-sw';
import { OnboardingHost, type OnboardingDemoPayload } from '@/onboarding/OnboardingHost';
import {
  clearOnboardingStatus,
  readOnboardingStatus,
  writeOnboardingStatus,
} from '@/onboarding/storage';
import { clampYearInput, YEAR_INPUT_MAX, YEAR_INPUT_MIN } from '@/timeline/year-clamp';
import {
  findByTestId,
  MiniEvent,
  miniDocument,
  miniWindow,
  queryByTestId,
  type MiniElement,
} from './year-control-minidom';

const roots: Root[] = [];

function mount(element: ReturnType<typeof createElement>): { host: MiniElement; root: Root } {
  const host = miniDocument.createElement('div');
  miniDocument.body.appendChild(host);
  const root = createRoot(host as unknown as Element);
  roots.push(root);
  act(() => {
    root.render(element);
  });
  return { host, root };
}

function createShortcutOptions(): UseAppKeyboardShortcutsOptions {
  return {
    year: 1111,
    urlMode: null,
    stories: [],
    isMobile: false,
    searchOpen: false,
    showOnboarding: false,
    hasActiveLesson: false,
    onOpenSearch: vi.fn(),
    onCloseSearch: vi.fn(),
    onSkipOnboarding: vi.fn(),
    onCloseEntity: vi.fn(),
    onCloseLesson: vi.fn(),
    onSwitchMode: vi.fn(),
    onExitModeToExplore: vi.fn(),
  };
}

afterEach(() => {
  while (roots.length > 0) {
    const r = roots.pop()!;
    act(() => {
      r.unmount();
    });
  }
  miniDocument.body.childNodes.length = 0;
  vi.restoreAllMocks();
});

describe('TR-220 — lazy keyboard shortcut dispatcher with .catch() fallback & retry', () => {
  it('loads only on first non-modifier keydown, caches module, and recovers after rejection', async () => {
    const dispatch = vi.fn();
    const onError = vi.fn();
    let attempt = 0;
    const importer = vi.fn(async (): Promise<KeyboardShortcutDispatcherModule> => {
      attempt += 1;
      if (attempt === 1) {
        throw new Error('chunk network error');
      }
      return { dispatchKeyboardShortcut: dispatch };
    });

    const loader = createKeyboardShortcutLoader(importer, onError);
    const options = createShortcutOptions();

    function Harness() {
      useAppKeyboardShortcuts(options, loader);
      return createElement('div', { 'data-testid': 'kb-harness' });
    }

    mount(createElement(Harness));

    // Mount itself must not trigger lazy import
    expect(importer).not.toHaveBeenCalled();

    // Pure modifier key must not trigger lazy import
    miniWindow.dispatchEvent(new MiniEvent('keydown', { key: 'Shift' }));
    expect(importer).not.toHaveBeenCalled();

    // First real keydown fails -> .catch() swallows cleanly and clears pending state for retry
    const firstEv = new MiniEvent('keydown', { key: 'k' });
    (firstEv as unknown as { ctrlKey: boolean }).ctrlKey = true;
    const preventSpy = vi.spyOn(firstEv, 'preventDefault');
    miniWindow.dispatchEvent(firstEv);
    expect(preventSpy).toHaveBeenCalledTimes(1);
    await new Promise((r) => setTimeout(r, 0));
    expect(importer).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledTimes(1);
    expect(loader.getLoaded()).toBeNull();
    expect(dispatch).not.toHaveBeenCalled();

    // Second keydown retries import and succeeds
    miniWindow.dispatchEvent(new MiniEvent('keydown', { key: '?' }));
    await new Promise((r) => setTimeout(r, 0));
    expect(importer).toHaveBeenCalledTimes(2);
    expect(loader.getLoaded()).not.toBeNull();
    expect(dispatch).toHaveBeenCalledTimes(1);

    // Third keydown runs synchronously from cache without re-importing
    miniWindow.dispatchEvent(new MiniEvent('keydown', { key: 'Escape' }));
    expect(importer).toHaveBeenCalledTimes(2);
    expect(dispatch).toHaveBeenCalledTimes(2);
  });
});

describe('TR-220 — deferred Service Worker registration with .catch() fallback', () => {
  it('skips non-prod environments without importing register-sw', async () => {
    const importer = vi.fn();
    const res = await scheduleServiceWorkerRegistration({ isProd: false, importer });
    expect(res).toBeNull();
    expect(importer).not.toHaveBeenCalled();
  });

  it('defers dynamic import until window load and catches import rejections cleanly', async () => {
    const prevNav = globalThis.navigator;
    Object.defineProperty(globalThis, 'navigator', {
      value: { serviceWorker: {} },
      configurable: true,
    });
    const prevDocReady = Object.getOwnPropertyDescriptor(miniDocument, 'readyState');
    Object.defineProperty(miniDocument, 'readyState', {
      value: 'interactive',
      configurable: true,
    });

    try {
      const registerMock = vi.fn(
        async () => ({ scope: '/china-history-map/' }) as ServiceWorkerRegistration,
      );
      const importer = vi.fn(async () => ({ registerServiceWorker: registerMock }));

      const promise = scheduleServiceWorkerRegistration({ isProd: true, importer });
      // Must not import before load event
      expect(importer).not.toHaveBeenCalled();

      miniWindow.dispatchEvent(new MiniEvent('load'));
      const reg = await promise;
      expect(importer).toHaveBeenCalledTimes(1);
      expect(registerMock).toHaveBeenCalledTimes(1);
      expect(reg).toEqual({ scope: '/china-history-map/' });

      // Failure path: .catch() returns null and invokes onError
      const onError = vi.fn();
      const failImporter = vi.fn(async () => {
        throw new Error('sw chunk offline');
      });
      Object.defineProperty(miniDocument, 'readyState', {
        value: 'complete',
        configurable: true,
      });
      const failedReg = await scheduleServiceWorkerRegistration({
        isProd: true,
        importer: failImporter,
        onError,
      });
      expect(failedReg).toBeNull();
      expect(onError).toHaveBeenCalledTimes(1);
    } finally {
      Object.defineProperty(globalThis, 'navigator', { value: prevNav, configurable: true });
      if (prevDocReady) {
        Object.defineProperty(miniDocument, 'readyState', prevDocReady);
      } else {
        delete (miniDocument as unknown as Record<string, unknown>).readyState;
      }
    }
  });
});

describe('TR-220 — lazy OnboardingHost & lightweight split helpers', () => {
  it('renders onboarding steps, emits demo payload, and persists skip on dismiss', () => {
    const store = new Map<string, string>();
    const prevStorage = Object.getOwnPropertyDescriptor(miniWindow, 'localStorage');
    Object.defineProperty(miniWindow, 'localStorage', {
      value: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => store.set(k, v),
        removeItem: (k: string) => store.delete(k),
      },
      configurable: true,
    });

    try {
      clearOnboardingStatus();
      const demos: OnboardingDemoPayload[] = [];
      const onDismiss = vi.fn();
      const { host } = mount(
        createElement(OnboardingHost, {
          onDemo: (p) => demos.push(p),
          onDismiss,
        }),
      );

      expect(queryByTestId(host, 'onboarding-bubble')).not.toBeNull();
      act(() => {
        findByTestId(host, 'onboarding-demo').click();
      });
      expect(demos).toEqual([{ kind: 'timeline', year: 955 }]);

      act(() => {
        findByTestId(host, 'onboarding-skip').click();
      });
      expect(onDismiss).toHaveBeenCalledTimes(1);
      expect(readOnboardingStatus()).toBe('skipped');
      expect(queryByTestId(host, 'onboarding-bubble')).toBeNull();

      // Already completed -> renders nothing on fresh mount
      writeOnboardingStatus('completed');
      const { host: host2 } = mount(
        createElement(OnboardingHost, {
          onDemo: vi.fn(),
          onDismiss: vi.fn(),
        }),
      );
      expect(queryByTestId(host2, 'onboarding-bubble')).toBeNull();
    } finally {
      if (prevStorage) {
        Object.defineProperty(miniWindow, 'localStorage', prevStorage);
      } else {
        delete (miniWindow as unknown as Record<string, unknown>).localStorage;
      }
    }
  });

  it('preserves clampYearInput and viewport helper boundaries after splitting out of entry', () => {
    expect(YEAR_INPUT_MIN).toBe(907);
    expect(YEAR_INPUT_MAX).toBe(1368);
    expect(clampYearInput(500, 1111)).toBe(907);
    expect(clampYearInput(1500, 1111)).toBe(1368);
    expect(clampYearInput(Number.NaN, 1111)).toBe(1111);
    expect(MOBILE_BREAKPOINT_PX).toBe(768);
    expect(isMobileViewport(767)).toBe(true);
    expect(isMobileViewport(768)).toBe(false);
    expect(isCompareSubModeAllowedOnMobile('swipe')).toBe(true);
    expect(isCompareSubModeAllowedOnMobile('side')).toBe(false);
    expect(normalizeCompareSubModeForViewport('side', true)).toBe('swipe');
    expect(normalizeCompareSubModeForViewport('side', false)).toBe('side');
  });
});
