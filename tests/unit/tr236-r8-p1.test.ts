import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import {
  attachDialogFocus,
  type DialogContainerLike,
  type DialogDocumentLike,
  type FocusableElementLike,
} from '@/a11y/useDialogFocus';
import { ErrorBoundary } from '@/app/ErrorBoundary';
import { isImeComposingKeyEvent } from '@/search/SearchPalette';

const REPO_ROOT = resolve(import.meta.dirname, '../..');

function findButtonByTestId(node: unknown, testId: string): { onClick?: () => void } | null {
  if (!node || typeof node !== 'object') return null;
  if (Array.isArray(node)) {
    for (const item of node) {
      const hit = findButtonByTestId(item, testId);
      if (hit) return hit;
    }
    return null;
  }
  const el = node as ReactElement<{
    'data-testid'?: string;
    onClick?: () => void;
    children?: unknown;
  }>;
  if (el.props?.['data-testid'] === testId) {
    return el.props;
  }
  return findButtonByTestId(el.props?.children, testId);
}

function makeFocusable(): FocusableElementLike & { focusCount: number } {
  const el = {
    isConnected: true,
    disabled: false,
    focusCount: 0,
    getClientRects: () => ({ length: 1 }),
    focus() {
      el.focusCount += 1;
    },
  };
  return el;
}

describe('TR-236 P1-1: Independent ErrorBoundary isolation for remaining 4 lazy map subcomponents', () => {
  it.each([
    {
      name: 'LazyHukouLayerController',
      title: '户口密度图层加载失败',
      resetKeyInitial: 1,
      resetKeyNext: 2,
      chunkUrl: '/assets/hukou-layer.js',
    },
    {
      name: 'LazyCaoyunLayerController',
      title: '汴河漕运图层加载失败',
      resetKeyInitial: 1,
      resetKeyNext: 2,
      chunkUrl: '/assets/caoyun-layer.js',
    },
    {
      name: 'LazyChartDock',
      title: '图表坞加载失败',
      resetKeyInitial: 'open',
      resetKeyNext: 'closed',
      chunkUrl: '/assets/ChartDock.js',
    },
    {
      name: 'ElevationProfile',
      title: '地形剖面面板加载失败',
      resetKeyInitial: '2:12000',
      resetKeyNext: '3:18500',
      chunkUrl: '/assets/ElevationProfile.js',
    },
  ])(
    'isolates $name chunk failures with Chinese overlay copy, dismiss reset, and resetKey recovery',
    ({ title, resetKeyInitial, resetKeyNext, chunkUrl }) => {
      const onDismiss = vi.fn();
      const boundary = new ErrorBoundary({
        title,
        variant: 'overlay',
        resetKey: resetKeyInitial,
        onDismiss,
        children: createElement('div', { 'data-testid': 'healthy-child' }, '正常渲染'),
      });

      boundary.setState = ((updater: unknown) => {
        const patch =
          typeof updater === 'function'
            ? (updater as (s: typeof boundary.state) => typeof boundary.state)(boundary.state)
            : (updater as Partial<typeof boundary.state>);
        boundary.state = { ...boundary.state, ...patch };
      }) as typeof boundary.setState;

      boundary.state = ErrorBoundary.getDerivedStateFromError(
        new Error(`Failed to fetch dynamically imported module: https://example.com${chunkUrl}`),
      );

      const fallbackEl = boundary.render();
      const html = renderToStaticMarkup(fallbackEl as ReactElement);
      expect(html).toContain('error-boundary-overlay');
      expect(html).toContain(title);
      expect(html).toContain('data-testid="error-boundary-dismiss"');
      expect(html).toContain('关闭');
      expect(html).toContain('离线');
      expect(html).not.toContain('Failed to fetch');
      expect(html).not.toContain(chunkUrl);

      const dismissBtn = findButtonByTestId(fallbackEl, 'error-boundary-dismiss');
      expect(dismissBtn).not.toBeNull();
      dismissBtn!.onClick!();
      expect(onDismiss).toHaveBeenCalledTimes(1);
      expect(boundary.state.hasError).toBe(false);
      expect(renderToStaticMarkup(boundary.render() as ReactElement)).toContain('正常渲染');

      // Re-trigger and verify resetKey change clears error state automatically
      boundary.state = ErrorBoundary.getDerivedStateFromError(new Error('ChunkLoadError: offline'));
      expect(boundary.state.hasError).toBe(true);
      boundary.componentDidUpdate({ ...boundary.props, resetKey: resetKeyNext });
      expect(boundary.state.hasError).toBe(false);
    },
  );

  it('wires independent overlay ErrorBoundary and lazy loading in MapView, ChartDockShell, and ProfileControl', () => {
    const mapView = readFileSync(resolve(REPO_ROOT, 'src/map/MapView.tsx'), 'utf8');
    expect(mapView).toMatch(
      /title="户口密度图层加载失败"\s+variant="overlay"\s+resetKey=\{hukouAttempt\}[\s\S]*?setHukouEnabled\(false\);\s*setHukouEverEnabled\(false\);[\s\S]*?<LazyHukouLayerController/,
    );
    expect(mapView).toMatch(
      /title="汴河漕运图层加载失败"\s+variant="overlay"\s+resetKey=\{caoyunAttempt\}[\s\S]*?setCaoyunEnabled\(false\);\s*setCaoyunDetailOpen\(false\);\s*setCaoyunEverEnabled\(false\);[\s\S]*?<LazyCaoyunLayerController/,
    );
    expect(mapView).toContain('const LazyHukouLayerController = createRetryableLazy(');
    expect(mapView).toContain('const LazyCaoyunLayerController = createRetryableLazy(');

    const chartDockShell = readFileSync(
      resolve(REPO_ROOT, 'src/charts/ChartDockShell.tsx'),
      'utf8',
    );
    expect(chartDockShell).toContain('const LazyChartDock = createRetryableLazy(');
    expect(chartDockShell).toMatch(
      /<ErrorBoundary\s+title="图表坞加载失败"\s+variant="overlay"\s+resetKey=\{open \? 'open' : 'closed'\}\s+onDismiss=\{toggleOpen\}\s*>[\s\S]*?<LazyChartDock/,
    );

    const profileControl = readFileSync(
      resolve(REPO_ROOT, 'src/map/profile/ProfileControl.tsx'),
      'utf8',
    );
    expect(profileControl).toContain('const ElevationProfile = createRetryableLazy(');
    expect(profileControl).toMatch(
      /<ErrorBoundary\s+title="地形剖面面板加载失败"\s+variant="overlay"[\s\S]*?onDismiss=\{onClear\}\s*>[\s\S]*?<ElevationProfile/,
    );
  });
});

describe('TR-236 P1-2: Chinese IME composition keydown guards in useDialogFocus and SearchPalette', () => {
  it('ignores Escape and Tab during IME composition (isComposing or keyCode === 229) in attachDialogFocus', () => {
    let keydownListener: ((e: unknown) => void) | null = null;
    const first = makeFocusable();
    const last = makeFocusable();
    const doc: DialogDocumentLike = {
      activeElement: last,
      addEventListener(type, listener) {
        if (type === 'keydown') keydownListener = listener;
      },
      removeEventListener(type, listener) {
        if (type === 'keydown' && keydownListener === listener) keydownListener = null;
      },
    };
    const container: DialogContainerLike = {
      isConnected: true,
      focus() {},
      contains: (node) => node === first || node === last,
      querySelector: <T extends FocusableElementLike>() => first as unknown as T,
      querySelectorAll: <T extends FocusableElementLike>() =>
        [first, last] as unknown as ArrayLike<T>,
    };

    const onEscape = vi.fn();
    const detach = attachDialogFocus({
      doc,
      getContainer: () => container,
      shouldRestoreFocus: () => false,
      isRestoreSuppressed: () => true,
      getOnEscape: () => onEscape,
      trapFocus: true,
      schedule: () => 0 as unknown as ReturnType<typeof setTimeout>,
      cancelSchedule: () => {},
    });

    expect(keydownListener).not.toBeNull();

    const prevent1 = vi.fn();
    const stop1 = vi.fn();
    keydownListener!({
      key: 'Escape',
      isComposing: true,
      keyCode: 27,
      preventDefault: prevent1,
      stopPropagation: stop1,
    });
    expect(onEscape).not.toHaveBeenCalled();
    expect(prevent1).not.toHaveBeenCalled();
    expect(stop1).not.toHaveBeenCalled();

    const prevent2 = vi.fn();
    keydownListener!({
      key: 'Escape',
      isComposing: false,
      keyCode: 229,
      preventDefault: prevent2,
      stopPropagation: vi.fn(),
    });
    expect(onEscape).not.toHaveBeenCalled();
    expect(prevent2).not.toHaveBeenCalled();

    const preventTab1 = vi.fn();
    keydownListener!({
      key: 'Tab',
      isComposing: true,
      keyCode: 9,
      preventDefault: preventTab1,
    });
    expect(preventTab1).not.toHaveBeenCalled();
    expect(first.focusCount).toBe(0);

    const preventTab2 = vi.fn();
    keydownListener!({
      key: 'Tab',
      isComposing: false,
      keyCode: 229,
      preventDefault: preventTab2,
    });
    expect(preventTab2).not.toHaveBeenCalled();
    expect(first.focusCount).toBe(0);

    // Non-composing Tab wraps focus normally
    const preventTabNormal = vi.fn();
    keydownListener!({
      key: 'Tab',
      isComposing: false,
      keyCode: 9,
      preventDefault: preventTabNormal,
    });
    expect(preventTabNormal).toHaveBeenCalledTimes(1);
    expect(first.focusCount).toBe(1);

    // Non-composing Escape triggers onEscape normally
    const preventEscNormal = vi.fn();
    const stopEscNormal = vi.fn();
    keydownListener!({
      key: 'Escape',
      isComposing: false,
      keyCode: 27,
      preventDefault: preventEscNormal,
      stopPropagation: stopEscNormal,
    });
    expect(onEscape).toHaveBeenCalledTimes(1);
    expect(preventEscNormal).toHaveBeenCalledTimes(1);
    expect(stopEscNormal).toHaveBeenCalledTimes(1);

    detach();
  });

  it('guards SearchPalette keyboard navigation during IME composition while allowing normal keys', () => {
    expect(isImeComposingKeyEvent({ nativeEvent: { isComposing: true }, keyCode: 13 })).toBe(true);
    expect(isImeComposingKeyEvent({ nativeEvent: { isComposing: false }, keyCode: 229 })).toBe(
      true,
    );
    expect(isImeComposingKeyEvent({ isComposing: true, keyCode: 40 })).toBe(true);
    expect(isImeComposingKeyEvent({ nativeEvent: { isComposing: false }, keyCode: 13 })).toBe(
      false,
    );
    expect(isImeComposingKeyEvent({ nativeEvent: { isComposing: false }, keyCode: 40 })).toBe(
      false,
    );

    const searchPalette = readFileSync(resolve(REPO_ROOT, 'src/search/SearchPalette.tsx'), 'utf8');
    expect(searchPalette).toMatch(
      /onKeyDown=\{\(event\) => \{\s*if \(isImeComposingKeyEvent\(event\)\) return;/,
    );
  });
});
