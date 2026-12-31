import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ErrorBoundary } from '@/app/ErrorBoundary';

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

describe('TR-197 P1-1 React ErrorBoundary fallback & retry recovery', () => {
  it('renders children normally when no error occurs', () => {
    const html = renderToStaticMarkup(
      createElement(ErrorBoundary, {
        title: '测试模块失败',
        children: createElement('div', { 'data-testid': 'healthy-child' }, '正常内容'),
      }),
    );
    expect(html).toContain('data-testid="healthy-child"');
    expect(html).toContain('正常内容');
    expect(html).not.toContain('error-boundary-fallback');
  });

  it('captures thrown chunk/render errors, renders Chinese fallback UI, and recovers on retry click', () => {
    const onReset = vi.fn();
    const boundary = new ErrorBoundary({
      title: '地图引擎加载失败',
      variant: 'map',
      resetKey: 'k1',
      onReset,
      children: createElement('div', { 'data-testid': 'recovered-child' }, '已恢复地图'),
    });

    // Simulate React invoking getDerivedStateFromError when lazy chunk fails offline
    const nextState = ErrorBoundary.getDerivedStateFromError(
      new Error('Failed to fetch dynamically imported module'),
    );
    expect(nextState.hasError).toBe(true);
    expect(nextState.message).toContain('Failed to fetch dynamically imported module');

    boundary.state = nextState;
    const fallbackEl = boundary.render();
    const fallbackHtml = renderToStaticMarkup(fallbackEl as ReactElement);
    expect(fallbackHtml).toContain('role="alert"');
    expect(fallbackHtml).toContain('data-testid="error-boundary-fallback"');
    expect(fallbackHtml).toContain('地图引擎加载失败');
    expect(fallbackHtml).toContain('Failed to fetch dynamically imported module');
    expect(fallbackHtml).toContain('重试');
    expect(fallbackHtml).toContain('刷新页面');

    // Bind setState to mutate boundary.state synchronously so retry click can be verified cleanly
    boundary.setState = ((updater: unknown) => {
      const patch =
        typeof updater === 'function'
          ? (updater as (s: typeof boundary.state) => typeof boundary.state)(boundary.state)
          : (updater as Partial<typeof boundary.state>);
      boundary.state = { ...boundary.state, ...patch };
    }) as typeof boundary.setState;

    const retryProps = findButtonByTestId(fallbackEl, 'error-boundary-retry');
    expect(retryProps).not.toBeNull();
    expect(typeof retryProps?.onClick).toBe('function');

    retryProps!.onClick!();

    expect(onReset).toHaveBeenCalledTimes(1);
    expect(boundary.state.hasError).toBe(false);
    expect(boundary.state.message).toBeNull();

    const recoveredHtml = renderToStaticMarkup(boundary.render() as ReactElement);
    expect(recoveredHtml).toContain('data-testid="recovered-child"');
    expect(recoveredHtml).toContain('已恢复地图');
  });

  it('auto-resets error state when resetKey changes', () => {
    const boundary = new ErrorBoundary({
      title: '面板加载失败',
      resetKey: 'panel-a',
      children: createElement('span', null, 'OK'),
    });
    boundary.state = { hasError: true, message: 'Network error' };
    boundary.setState = ((patch: Partial<typeof boundary.state>) => {
      boundary.state = { ...boundary.state, ...patch };
    }) as typeof boundary.setState;

    // Same resetKey -> stays in error state
    boundary.componentDidUpdate({
      title: '面板加载失败',
      resetKey: 'panel-a',
      children: createElement('span', null, 'OK'),
    });
    expect(boundary.state.hasError).toBe(true);

    // Different resetKey -> resets cleanly
    Object.defineProperty(boundary, 'props', {
      value: { ...boundary.props, resetKey: 'panel-b' },
      configurable: true,
    });
    boundary.componentDidUpdate({
      title: '面板加载失败',
      resetKey: 'panel-a',
      children: createElement('span', null, 'OK'),
    });
    expect(boundary.state.hasError).toBe(false);
    expect(boundary.state.message).toBeNull();
  });
});
