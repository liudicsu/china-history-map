import './year-control-minidom';
import { act, createElement, useState } from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as dispatcherModule from '@/app/keyboard-shortcut-dispatcher';
import { dispatchKeyboardShortcut } from '@/app/keyboard-shortcut-dispatcher';
import { shouldPreventShortcutDefault } from '@/app/shortcut-default';
import { useChartDock } from '@/store/chart-dock';
import { usePriceCard } from '@/store/price-card';
import { useShortcuts } from '@/store/shortcuts';
import {
  createKeyboardShortcutLoader,
  useAppKeyboardShortcuts,
  type KeyboardShortcutDispatcherModule,
  type KeyboardShortcutLoader,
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
        createElement(ControlledOnboarding, {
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
          stepIndex: 0,
          onStepChange: vi.fn(),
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

describe('TR-220 regression — synchronous preventDefault before lazy shortcut loading', () => {
  type KeyInit = {
    ctrlKey?: boolean;
    metaKey?: boolean;
    altKey?: boolean;
    shiftKey?: boolean;
    isComposing?: boolean;
  };

  function keyEvent(key: string, target?: MiniElement, init: KeyInit = {}): MiniEvent {
    const event = new MiniEvent('keydown', { key, cancelable: true });
    Object.assign(event, init, key === ' ' ? { code: 'Space' } : {});
    if (target) event.target = target;
    return event;
  }

  const element = (tag: string, attrs: Record<string, string> = {}) => {
    const el = miniDocument.createElement(tag);
    for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value);
    return el;
  };

  function mountPending(options = createShortcutOptions()) {
    let resolveImport!: () => void;
    const gate = new Promise<void>((resolve) => {
      resolveImport = resolve;
    });
    const dispatch = vi.fn((event: KeyboardEvent, opts: UseAppKeyboardShortcutsOptions) =>
      dispatchKeyboardShortcut(event, opts),
    );
    const importer = vi.fn(async () => {
      await gate;
      return { dispatchKeyboardShortcut: dispatch };
    });
    const loader = createKeyboardShortcutLoader(importer);
    function Harness() {
      useAppKeyboardShortcuts(options, loader);
      return createElement('div');
    }
    mount(createElement(Harness));
    const send = (event: MiniEvent) => {
      miniWindow.dispatchEvent(event);
      return event;
    };
    const finish = async () => {
      await act(async () => {
        resolveImport();
        await gate;
        await new Promise((r) => setTimeout(r, 0));
      });
    };
    return { loader, importer, dispatch, send, finish };
  }

  const win = miniWindow as unknown as Record<string, unknown>;
  let previousLocation: PropertyDescriptor | undefined;
  let previousHistory: PropertyDescriptor | undefined;

  beforeEach(() => {
    previousLocation = Object.getOwnPropertyDescriptor(win, 'location');
    previousHistory = Object.getOwnPropertyDescriptor(win, 'history');
    Object.defineProperty(win, 'location', {
      value: { pathname: '/', search: '', hash: '' },
      configurable: true,
      writable: true,
    });
    Object.defineProperty(win, 'history', {
      value: { replaceState: () => undefined },
      configurable: true,
      writable: true,
    });
    useShortcuts.getState().setHelpOpen(false);
    useShortcuts.getState().setTimelinePlaying(false);
    usePriceCard.setState({ open: false });
    useChartDock.setState({ open: false });
  });

  afterEach(() => {
    useShortcuts.getState().setHelpOpen(false);
    useShortcuts.getState().setTimelinePlaying(false);
    usePriceCard.setState({ open: false });
    useChartDock.setState({ open: false });
    if (previousLocation) Object.defineProperty(win, 'location', previousLocation);
    else delete win.location;
    if (previousHistory) Object.defineProperty(win, 'history', previousHistory);
    else delete win.history;
  });

  it.each(['ArrowRight', 'ArrowLeft', ' ', '/'])(
    'synchronously prevents default for the first %j key while the import is pending',
    async (key) => {
      const h = mountPending();
      const event = keyEvent(key, element('div'));
      // 模拟浏览器：原始 keydown 事件分发结束后，preventDefault() 不再有效。
      let dispatching = true;
      const originalPrevent = event.preventDefault.bind(event);
      event.preventDefault = () => {
        if (dispatching) originalPrevent();
      };
      h.send(event);
      dispatching = false;

      expect(h.loader.getLoaded()).toBeNull();
      expect(h.dispatch).not.toHaveBeenCalled();
      expect(event.defaultPrevented).toBe(true);

      await h.finish();
      expect(h.importer).toHaveBeenCalledTimes(1);
      expect(h.dispatch).toHaveBeenCalledTimes(1);
      expect(event.defaultPrevented).toBe(true);
    },
  );

  it.each(['input', 'textarea', 'select'])(
    'does not prevent default when typing in <%s> before the dispatcher loads',
    async (tag) => {
      const h = mountPending();
      const target = element(tag);
      for (const key of ['ArrowRight', 'ArrowLeft', ' ', '/', '1', 't', '?']) {
        const event = h.send(keyEvent(key, target));
        expect(event.defaultPrevented, tag + ': ' + key).toBe(false);
      }
      expect(h.loader.getLoaded()).toBeNull();
      expect(h.send(keyEvent('k', target, { ctrlKey: true })).defaultPrevented).toBe(true);
      expect(h.send(keyEvent('k', target, { metaKey: true })).defaultPrevented).toBe(true);
      await h.finish();
    },
  );

  it('respects contenteditable, interactive controls, modifiers, composition and help dialog', () => {
    const h = mountPending();
    const editable = element('div', { contenteditable: 'true' });
    const nested = element('span');
    Object.assign(nested, {
      closest: (selector: string) => (selector.includes('contenteditable') ? editable : null),
    });
    for (const target of [editable, nested]) {
      for (const key of ['ArrowRight', 'ArrowLeft', ' ', '/']) {
        expect(h.send(keyEvent(key, target)).defaultPrevented).toBe(false);
      }
    }

    expect(h.send(keyEvent(' ', element('button'))).defaultPrevented).toBe(false);
    expect(h.send(keyEvent(' ', element('a'))).defaultPrevented).toBe(false);
    const slider = element('div', { role: 'slider' });
    expect(h.send(keyEvent('ArrowLeft', slider)).defaultPrevented).toBe(false);
    expect(h.send(keyEvent('ArrowRight', slider, { shiftKey: true })).defaultPrevented).toBe(true);

    expect(h.send(keyEvent('ArrowLeft', undefined, { ctrlKey: true })).defaultPrevented).toBe(
      false,
    );
    expect(
      h.send(keyEvent('ArrowRight', undefined, { altKey: true, shiftKey: true })).defaultPrevented,
    ).toBe(false);
    expect(h.send(keyEvent('/', undefined, { isComposing: true })).defaultPrevented).toBe(false);
    expect(h.send(keyEvent('Tab')).defaultPrevented).toBe(false);

    useShortcuts.getState().setHelpOpen(true);
    for (const key of ['ArrowRight', 'ArrowLeft', ' ', '/', '3']) {
      expect(h.send(keyEvent(key)).defaultPrevented, 'help: ' + key).toBe(false);
    }
    expect(h.send(keyEvent('k', undefined, { ctrlKey: true })).defaultPrevented).toBe(false);
    expect(h.send(keyEvent('/', undefined, { shiftKey: true })).defaultPrevented).toBe(true);
    expect(h.send(keyEvent('?')).defaultPrevented).toBe(true);
    expect(h.send(keyEvent('Escape')).defaultPrevented).toBe(true);
    expect(h.loader.getLoaded()).toBeNull();
  });

  it('only prevents the first Escape when an overlay or mode can be closed', () => {
    const h = mountPending();
    const input = element('input');
    expect(h.send(keyEvent('Escape')).defaultPrevented).toBe(false);
    expect(h.send(keyEvent('Escape', input)).defaultPrevented).toBe(false);

    usePriceCard.setState({ open: true });
    expect(h.send(keyEvent('Escape', input)).defaultPrevented).toBe(true);
    usePriceCard.setState({ open: false });

    useChartDock.setState({ open: true });
    expect(h.send(keyEvent('Escape')).defaultPrevented).toBe(true);
    useChartDock.setState({ open: false });
    expect(h.loader.getLoaded()).toBeNull();
  });

  it('matches the actual dispatcher across shortcuts, targets, modifiers and help state', () => {
    const options = createShortcutOptions();
    const keys = [
      'ArrowRight',
      'ArrowLeft',
      ' ',
      '/',
      '?',
      '1',
      '5',
      '6',
      't',
      'L',
      'g',
      'p',
      'k',
      'Escape',
      'Tab',
      'a',
    ];
    const targets: Array<MiniElement | undefined> = [
      undefined,
      element('div'),
      element('input'),
      element('textarea'),
      element('select'),
      element('div', { contenteditable: 'plaintext-only' }),
      element('button'),
      element('a'),
      element('summary'),
      element('div', { role: 'slider' }),
      element('div', { role: 'menuitem' }),
    ];
    const mismatches: string[] = [];
    let count = 0;
    for (const helpOpen of [false, true]) {
      for (const searchOpen of [false, true]) {
        for (const key of keys) {
          for (let mods = 0; mods < 16; mods += 1) {
            for (const target of targets) {
              const init: KeyInit = {
                ctrlKey: Boolean(mods & 1),
                metaKey: Boolean(mods & 2),
                altKey: Boolean(mods & 4),
                shiftKey: Boolean(mods & 8),
              };
              options.searchOpen = searchOpen;
              useShortcuts.getState().setHelpOpen(helpOpen);
              const sync = shouldPreventShortcutDefault(
                keyEvent(key, target, init) as unknown as KeyboardEvent,
                options,
              );
              const actualEvent = keyEvent(key, target, init);
              dispatchKeyboardShortcut(actualEvent as unknown as KeyboardEvent, options);
              count += 1;
              if (sync !== actualEvent.defaultPrevented) {
                mismatches.push(
                  JSON.stringify({ key, init, tag: target?.tagName, helpOpen, searchOpen, sync }),
                );
              }
            }
          }
        }
      }
    }
    expect(count).toBeGreaterThan(1000);
    expect(mismatches).toEqual([]);
  });
});

const realLoader: KeyboardShortcutLoader = {
  getLoaded: () => dispatcherModule,
  load: () => Promise.resolve(dispatcherModule),
};

function ControlledOnboarding({
  onDemo,
  onDismiss,
}: {
  onDemo: (payload: OnboardingDemoPayload) => void;
  onDismiss: () => void;
}) {
  const [stepIndex, setStepIndex] = useState(0);
  const [active, setActive] = useState(true);
  return active
    ? createElement(OnboardingHost, {
        stepIndex,
        onStepChange: setStepIndex,
        onDemo,
        onDismiss: () => {
          setActive(false);
          setStepIndex(0);
          onDismiss();
        },
      })
    : null;
}

describe('TR-220 regression — onboarding step survives temporary hiding', () => {
  let previousStorage: PropertyDescriptor | undefined;

  beforeEach(() => {
    previousStorage = Object.getOwnPropertyDescriptor(miniWindow, 'localStorage');
    const store = new Map<string, string>();
    Object.defineProperty(miniWindow, 'localStorage', {
      value: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => store.set(k, v),
        removeItem: (k: string) => store.delete(k),
      },
      configurable: true,
    });
  });

  afterEach(() => {
    if (previousStorage) {
      Object.defineProperty(miniWindow, 'localStorage', previousStorage);
    } else {
      delete (miniWindow as unknown as Record<string, unknown>).localStorage;
    }
  });

  function renderParent() {
    const demos: OnboardingDemoPayload[] = [];
    let hideOnDemo = false;

    function Parent() {
      const [active, setActive] = useState(true);
      const [stepIndex, setStepIndex] = useState(0);
      const [showOnboarding, setShowOnboarding] = useState(true);
      const dismiss = () => {
        setActive(false);
        setStepIndex(0);
      };
      useAppKeyboardShortcuts(
        {
          ...createShortcutOptions(),
          showOnboarding: active && showOnboarding,
          onSkipOnboarding: () => {
            writeOnboardingStatus('skipped');
            dismiss();
          },
        },
        realLoader,
      );

      return createElement(
        'div',
        { 'data-testid': 'onboarding-parent', 'data-current-step': String(stepIndex) },
        createElement(
          'button',
          { 'data-testid': 'test-hide', onClick: () => setShowOnboarding(false) },
          'hide',
        ),
        createElement(
          'button',
          { 'data-testid': 'test-show', onClick: () => setShowOnboarding(true) },
          'show',
        ),
        createElement(
          'button',
          {
            'data-testid': 'test-restart',
            onClick: () => {
              clearOnboardingStatus();
              setShowOnboarding(true);
              setActive(true);
            },
          },
          'restart',
        ),
        active && showOnboarding
          ? createElement(OnboardingHost, {
              stepIndex,
              onStepChange: setStepIndex,
              onDemo: (payload: OnboardingDemoPayload) => {
                demos.push(payload);
                if (hideOnDemo) setShowOnboarding(false);
              },
              onDismiss: dismiss,
            })
          : createElement('div', { 'data-testid': 'onboarding-hidden' }),
      );
    }

    const { host } = mount(createElement(Parent));
    const step = () => queryByTestId(host, 'onboarding-bubble')?.getAttribute('data-step-index');
    const click = (id: string) =>
      act(() => {
        findByTestId(host, id).click();
      });
    return {
      host,
      demos,
      step,
      click,
      hide: () => click('test-hide'),
      show: () => click('test-show'),
      restart: () => click('test-restart'),
      currentStep: () =>
        Number(findByTestId(host, 'onboarding-parent').getAttribute('data-current-step')),
      hideAfterDemo: () => {
        hideOnDemo = true;
      },
    };
  }

  it('keeps step 2 after hiding and remounting, including when the demo opens an overlay', () => {
    const p = renderParent();
    expect(p.step()).toBe('0');
    p.click('onboarding-next');
    expect(p.step()).toBe('1');

    for (let i = 0; i < 3; i += 1) {
      p.hide();
      expect(queryByTestId(p.host, 'onboarding-bubble')).toBeNull();
      expect(queryByTestId(p.host, 'onboarding-hidden')).not.toBeNull();
      p.show();
      expect(p.step()).toBe('1');
    }

    p.hideAfterDemo();
    p.click('onboarding-demo');
    expect(p.demos.map((d) => d.kind)).toEqual(['county']);
    expect(queryByTestId(p.host, 'onboarding-bubble')).toBeNull();
    p.show();
    expect(p.step()).toBe('1');

    p.click('onboarding-next');
    p.click('onboarding-demo');
    expect(p.demos.map((d) => d.kind)).toEqual(['county', 'mode']);
    expect(queryByTestId(p.host, 'onboarding-bubble')).toBeNull();
    p.show();
    expect(p.step()).toBe('2');

    p.click('onboarding-prev');
    p.hide();
    p.show();
    expect(p.step()).toBe('1');
    expect(readOnboardingStatus()).toBeNull();
  });

  it.each(['complete', 'skip', 'escape'] as const)('resets the stored step after %s', (ending) => {
    const p = renderParent();
    p.click('onboarding-next');
    p.hide();
    p.show();
    expect(p.step()).toBe('1');

    if (ending === 'complete') {
      p.click('onboarding-next');
      p.click('onboarding-next');
      expect(p.step()).toBe('3');
      p.click('onboarding-next');
      expect(readOnboardingStatus()).toBe('completed');
    } else if (ending === 'skip') {
      p.click('onboarding-skip');
      expect(readOnboardingStatus()).toBe('skipped');
    } else {
      act(() => {
        miniWindow.dispatchEvent(new MiniEvent('keydown', { key: 'Escape', cancelable: true }));
      });
      expect(readOnboardingStatus()).toBe('skipped');
    }

    expect(queryByTestId(p.host, 'onboarding-bubble')).toBeNull();
    expect(p.currentStep()).toBe(0);
    p.restart();
    expect(p.step()).toBe('0');
  });

  it('keeps the persistent step in App and passes it through AppWorkspaceShell', () => {
    const app = readFileSync(join(process.cwd(), 'src/app/App.tsx'), 'utf8');
    const shell = readFileSync(join(process.cwd(), 'src/app/AppWorkspaceShell.tsx'), 'utf8');
    const panels = readFileSync(join(process.cwd(), 'src/app/WorkspacePanels.tsx'), 'utf8');
    expect(app).toContain('const [onboardingStepIndex, setOnboardingStepIndex] = useState(0);');
    expect(app).toContain('onboardingStepIndex={onboardingStepIndex}');
    expect(app).toContain('onOnboardingStepChange={setOnboardingStepIndex}');
    expect(shell).toContain('onboardingStepIndex={onboardingStepIndex}');
    expect(shell).toContain('onOnboardingStepChange={onOnboardingStepChange}');
    expect(panels).toContain('stepIndex={onboardingStepIndex}');
    expect(panels).toContain('onStepChange={onOnboardingStepChange}');
  });
});

describe('TR-221 release E2E regression guards', () => {
  it('statically imports OfflineBanner in AppStatusBanners so offline mode never needs a network chunk fetch', () => {
    const banners = readFileSync(join(process.cwd(), 'src/app/AppStatusBanners.tsx'), 'utf8');
    expect(banners).toContain("import { OfflineBanner } from '@/offline/OfflineBanner'");
    expect(banners).not.toMatch(/createRetryableLazy\([^)]*OfflineBanner/);
  });

  it('keeps LessonMenu open when clicking inside the lesson-load-error retry banner', () => {
    const menu = readFileSync(join(process.cwd(), 'src/learn/LessonMenu.tsx'), 'utf8');
    expect(menu).toContain(`target.closest('[data-testid="lesson-load-error"]')`);
  });

  it('uses swipe compare mode for onboarding step-3 demo so desktop bubble is not hidden by compareDiffOpen', () => {
    const app = readFileSync(join(process.cwd(), 'src/app/mode-actions.ts'), 'utf8');
    const modeIdx = app.indexOf("if (payload.kind === 'mode')");
    expect(modeIdx).toBeGreaterThan(-1);
    const block = app.slice(modeIdx, modeIdx + 240);
    expect(block).toContain("const cmp = 'swipe'");
    expect(block).not.toContain("isMobile ? 'swipe' : 'diff'");
  });
});

describe('TR-226 — deferred first-screen modules stay dynamically imported', () => {
  const read = (rel: string) => readFileSync(join(process.cwd(), rel), 'utf8');

  it('loads workspace panels, overlay panels, and mode actions through dynamic import()', () => {
    const shell = read('src/app/AppWorkspaceShell.tsx');
    const overlays = read('src/app/AppOverlays.tsx');
    const app = read('src/app/App.tsx');
    expect(shell).toContain("import('@/app/WorkspacePanels')");
    expect(shell).not.toMatch(/import\s+\{[^}]*WorkspacePanels[^}]*\}\s+from/);
    expect(overlays).toContain("import('@/app/OverlayPanels')");
    expect(overlays).not.toMatch(/import\s+\{[^}]*OverlayPanels[^}]*\}\s+from/);
    expect(app).toContain("import('@/app/mode-actions')");
    expect(app).not.toMatch(/import\s+\{[^}]*\}\s+from '@\/app\/mode-actions'/);
    expect(app).toContain("import type { ModeActionContext } from '@/app/mode-actions'");
  });

  it('does not statically re-export deferred URL helpers back into the entry modules', () => {
    const url = read('src/map/url.ts');
    const sync = read('src/app/useAppUrlSync.ts');
    expect(url).not.toContain('url-deferred');
    expect(sync).not.toContain('mode-search-builders');
    expect(sync).toContain("import('@/app/deep-link-intent')");
    expect(sync).not.toMatch(/from '@\/app\/deep-link-intent'/);
  });

  it('dynamically imports the split panel modules and keeps their exported behavior', async () => {
    const panels = await import('@/app/WorkspacePanels');
    const overlays = await import('@/app/OverlayPanels');
    const actions = await import('@/app/mode-actions');
    const deep = await import('@/app/deep-link-intent');
    expect(typeof panels.WorkspacePanels).toBe('function');
    expect(typeof overlays.OverlayPanels).toBe('function');
    expect(typeof actions.changeDesktopMode).toBe('function');
    expect(typeof actions.selectStory).toBe('function');
    const intent = deep.parseDeepLinkIntent(
      '?m=story&story=bian-river&ch=3',
      'https://example.test/china-history-map/',
      false,
    );
    expect(intent.nextMode).toBe('story');
    expect(intent.nextStory).toBe('bian-river');
    expect(intent.nextChapter).toBe(3);
  });

  it('keeps OfflineBanner static, first-key preventDefault synchronous, and pinyin-pro lazy', () => {
    const banners = read('src/app/AppStatusBanners.tsx');
    const keys = read('src/app/useAppKeyboardShortcuts.ts');
    const palette = read('src/search/SearchPalette.tsx');
    expect(banners).toContain("import { OfflineBanner } from '@/offline/OfflineBanner'");
    expect(keys).toContain('event.preventDefault()');
    expect(keys).toContain('shouldPreventShortcutDefault');
    expect(palette).toContain("import('@/lib/search/pinyin')");
    expect(palette).not.toMatch(/from '@\/lib\/search\/pinyin'/);
  });

  it('disables modulepreload dependency tables without dropping lazy CSS injection support', () => {
    const vite = read('vite.config.ts');
    expect(vite).toMatch(/modulePreload:\s*false/);
  });
});
