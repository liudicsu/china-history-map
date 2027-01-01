import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  attachDialogFocus,
  DEFAULT_DIALOG_FALLBACK_SELECTOR,
  isRestorableFocusTarget,
  type DialogContainerLike,
  type DialogDocumentLike,
  type FocusableElementLike,
} from '@/a11y/useDialogFocus';
import { syncCompareSwipeOffset } from '@/modes/compare/compare-layout';
import { ONBOARDING_STEPS } from '@/onboarding/model';
import { OnboardingBubble } from '@/onboarding/OnboardingBubble';

const REPO_ROOT = resolve(import.meta.dirname, '../..');

function makeFocusable(
  opts: {
    connected?: boolean;
    disabled?: boolean;
    visible?: boolean;
    onFocus?: () => void;
  } = {},
): FocusableElementLike & { focusCount: number } {
  const el = {
    isConnected: opts.connected ?? true,
    disabled: opts.disabled ?? false,
    focusCount: 0,
    getClientRects: () => ({ length: opts.visible === false ? 0 : 1 }),
    focus() {
      el.focusCount += 1;
      opts.onFocus?.();
    },
  };
  return el;
}

function makeDoc(activeElement: unknown, body?: unknown): DialogDocumentLike {
  return {
    activeElement,
    body: body ?? { tagName: 'BODY', isConnected: true, focus() {} },
    documentElement: { tagName: 'HTML', isConnected: true, focus() {} },
    addEventListener() {},
    removeEventListener() {},
  };
}

function makeContainer(): DialogContainerLike {
  return {
    isConnected: true,
    focus() {},
    contains: () => false,
    querySelector: () => null,
    querySelectorAll: () => [],
  };
}

describe('TR-235 P1: mobile ≡ menu overlay close focus fallback', () => {
  it('exports the mobile ≡ menu toggle as the default fallback selector', () => {
    expect(DEFAULT_DIALOG_FALLBACK_SELECTOR).toBe(
      'button[data-testid="mobile-menu-toggle"]:not([disabled])',
    );
  });

  it('falls back to the ≡ trigger when previousFocus was detached after closing the mobile menu', () => {
    const detachedMenuItem = makeFocusable({ connected: false });
    const mobileMenuBtn = makeFocusable({ connected: true, visible: true });
    const doc = makeDoc(detachedMenuItem);
    const pending: Array<() => void> = [];

    const detach = attachDialogFocus({
      doc,
      getContainer: makeContainer,
      getFallbackFocus: () => mobileMenuBtn,
      shouldRestoreFocus: () => true,
      isRestoreSuppressed: () => false,
      schedule: (fn) => {
        pending.push(fn);
        return pending.length as unknown as ReturnType<typeof setTimeout>;
      },
      cancelSchedule: () => {},
    });

    detach();
    for (const fn of pending) fn();

    expect(detachedMenuItem.focusCount).toBe(0);
    expect(mobileMenuBtn.focusCount).toBe(1);
  });

  it('falls back to the ≡ trigger when activeElement had already reset to document.body', () => {
    const body = makeFocusable({ connected: true, visible: true });
    const mobileMenuBtn = makeFocusable({ connected: true, visible: true });
    const doc = makeDoc(body, body);
    const pending: Array<() => void> = [];

    const detach = attachDialogFocus({
      doc,
      getContainer: makeContainer,
      getFallbackFocus: () => mobileMenuBtn,
      shouldRestoreFocus: () => true,
      isRestoreSuppressed: () => false,
      schedule: (fn) => {
        pending.push(fn);
        return pending.length as unknown as ReturnType<typeof setTimeout>;
      },
      cancelSchedule: () => {},
    });

    detach();
    for (const fn of pending) fn();

    expect(body.focusCount).toBe(0);
    expect(mobileMenuBtn.focusCount).toBe(1);
  });

  it('restores focus to the original desktop trigger when still connected and visible', () => {
    const desktopTrigger = makeFocusable({ connected: true, visible: true });
    const mobileMenuBtn = makeFocusable({ connected: true, visible: false });
    const doc = makeDoc(desktopTrigger);
    const pending: Array<() => void> = [];

    const detach = attachDialogFocus({
      doc,
      getContainer: makeContainer,
      getFallbackFocus: () => mobileMenuBtn,
      shouldRestoreFocus: () => true,
      isRestoreSuppressed: () => false,
      schedule: (fn) => {
        pending.push(fn);
        return pending.length as unknown as ReturnType<typeof setTimeout>;
      },
      cancelSchedule: () => {},
    });

    detach();
    for (const fn of pending) fn();

    expect(desktopTrigger.focusCount).toBe(1);
    expect(mobileMenuBtn.focusCount).toBe(0);
  });

  it('does not focus a hidden or disabled fallback target, and respects suppressRestoreFocus', () => {
    const detached = makeFocusable({ connected: false });
    const hiddenFallback = makeFocusable({ connected: true, visible: false });
    const visibleFallback = makeFocusable({ connected: true, visible: true });
    const doc = makeDoc(detached);

    expect(isRestorableFocusTarget(hiddenFallback, doc)).toBe(false);
    expect(isRestorableFocusTarget(makeFocusable({ disabled: true }), doc)).toBe(false);
    expect(isRestorableFocusTarget(visibleFallback, doc)).toBe(true);

    const pending: Array<() => void> = [];
    const detachHidden = attachDialogFocus({
      doc,
      getContainer: makeContainer,
      getFallbackFocus: () => hiddenFallback,
      shouldRestoreFocus: () => true,
      isRestoreSuppressed: () => false,
      schedule: (fn) => {
        pending.push(fn);
        return pending.length as unknown as ReturnType<typeof setTimeout>;
      },
      cancelSchedule: () => {},
    });
    detachHidden();
    for (const fn of pending) fn();
    expect(hiddenFallback.focusCount).toBe(0);

    const pendingSuppressed: Array<() => void> = [];
    const detachSuppressed = attachDialogFocus({
      doc,
      getContainer: makeContainer,
      getFallbackFocus: () => visibleFallback,
      shouldRestoreFocus: () => true,
      isRestoreSuppressed: () => true,
      schedule: (fn) => {
        pendingSuppressed.push(fn);
        return pendingSuppressed.length as unknown as ReturnType<typeof setTimeout>;
      },
      cancelSchedule: () => {},
    });
    detachSuppressed();
    for (const fn of pendingSuppressed) fn();
    expect(visibleFallback.focusCount).toBe(0);
  });
});

describe('TR-235 P2: onboarding step-3 guided swipe compare safe bubble docking', () => {
  const originalDocument = globalThis.document;
  const originalWindow = globalThis.window;

  afterEach(() => {
    Object.defineProperty(globalThis, 'document', {
      value: originalDocument,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'window', {
      value: originalWindow,
      configurable: true,
      writable: true,
    });
    vi.restoreAllMocks();
  });

  it('marks OnboardingBubble with guided-compare class and data attribute only when guidedCompare is true', () => {
    const step3 = ONBOARDING_STEPS[2]!;
    const noop = () => {};

    const normalHtml = renderToStaticMarkup(
      createElement(OnboardingBubble, {
        step: step3,
        onDemo: noop,
        onPrev: noop,
        onNext: noop,
        onSkip: noop,
      }),
    );
    expect(normalHtml).not.toContain('onboarding-bubble--guided-compare');
    expect(normalHtml).not.toContain('data-guided-compare="true"');

    const guidedHtml = renderToStaticMarkup(
      createElement(OnboardingBubble, {
        step: step3,
        guidedCompare: true,
        onDemo: noop,
        onPrev: noop,
        onNext: noop,
        onSkip: noop,
      }),
    );
    expect(guidedHtml).toContain('onboarding-bubble--guided-compare');
    expect(guidedHtml).toContain('data-guided-compare="true"');
  });

  it('docks .onboarding-bubble--guided-compare safely on desktop and mobile in onboarding.css and wires --compare-swipe-bottom in compare.css', () => {
    const onboardingCss = readFileSync(resolve(REPO_ROOT, 'src/onboarding/onboarding.css'), 'utf8');
    const compareCss = readFileSync(resolve(REPO_ROOT, 'src/modes/compare/compare.css'), 'utf8');

    expect(onboardingCss).toMatch(
      /\.onboarding-bubble\.onboarding-bubble--guided-compare\s*\{[^}]*left:\s*auto;[^}]*right:\s*16px;[^}]*top:\s*auto;[^}]*bottom:\s*44px;/s,
    );
    expect(onboardingCss).toMatch(
      /@media\s*\(max-width:\s*767px\)[\s\S]*\.onboarding-bubble\.onboarding-bubble--guided-compare\s*\{[^}]*left:\s*12px;[^}]*right:\s*12px;[^}]*top:\s*auto;[^}]*bottom:\s*max\(12px,\s*env\(safe-area-inset-bottom,\s*0px\)\);/s,
    );
    expect(compareCss).toMatch(
      /\.compare-shell-dual\s+\.compare-swipe\s+\.compare-swipe-handle\s*\{[^}]*bottom:\s*var\(--compare-swipe-bottom,\s*0px\);/s,
    );
  });

  it('syncCompareSwipeOffset reserves --compare-swipe-bottom above the guided mobile bubble and cleans it up', () => {
    const props = new Map<string, string>();
    const bar = { getBoundingClientRect: () => ({ top: 48, bottom: 148, height: 100 }) };
    const examples = { getBoundingClientRect: () => ({ top: 156, bottom: 224, height: 68 }) };
    const swipe = { getBoundingClientRect: () => ({ top: 115, bottom: 740, height: 625 }) };
    const bubble = { getBoundingClientRect: () => ({ top: 576, bottom: 728, height: 152 }) };

    const shellEl = {
      querySelector: (sel: string) => {
        if (sel === ':scope > .compare-bar') return bar;
        if (sel === ':scope > .compare-try-bar') return examples;
        if (sel === ':scope > .compare-swipe') return swipe;
        return null;
      },
      style: {
        setProperty: (k: string, v: string) => props.set(k, v),
        removeProperty: (k: string) => props.delete(k),
      },
    } as unknown as HTMLElement;

    Object.defineProperty(globalThis, 'document', {
      value: {
        querySelector: (sel: string) =>
          sel === '[data-testid="onboarding-bubble"][data-guided-compare="true"]' ? bubble : null,
      },
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'window', {
      value: {
        addEventListener() {},
        removeEventListener() {},
      },
      configurable: true,
      writable: true,
    });

    const cleanup = syncCompareSwipeOffset(shellEl, { guidedBubble: true });
    // top offset: ceil(224 + 8 - 115) = 117px
    expect(props.get('--compare-swipe-offset')).toBe('117px');
    // bottom offset: ceil(740 - (576 - 8)) = 172px
    expect(props.get('--compare-swipe-bottom')).toBe('172px');

    cleanup();
    expect(props.has('--compare-swipe-offset')).toBe(false);
    expect(props.has('--compare-swipe-bottom')).toBe(false);

    // Without guidedBubble, --compare-swipe-bottom stays unset
    const cleanupNormal = syncCompareSwipeOffset(shellEl, { guidedBubble: false });
    expect(props.get('--compare-swipe-offset')).toBe('117px');
    expect(props.has('--compare-swipe-bottom')).toBe(false);
    cleanupNormal();
  });
});
