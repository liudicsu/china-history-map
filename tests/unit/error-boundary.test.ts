import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createElement, lazy, Suspense, type ReactElement } from 'react';
import { renderToReadableStream, renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ErrorBoundary } from '@/app/ErrorBoundary';
import { createRetryableLazy } from '@/app/retryable-lazy';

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
    expect(nextState.message).not.toBeNull();
    expect(nextState.message).not.toContain('Failed to fetch');
    expect(nextState.message).toContain('离线');

    boundary.state = nextState;
    const fallbackEl = boundary.render();
    const fallbackHtml = renderToStaticMarkup(fallbackEl as ReactElement);
    expect(fallbackHtml).toContain('role="alert"');
    expect(fallbackHtml).toContain('data-testid="error-boundary-fallback"');
    expect(fallbackHtml).toContain('地图引擎加载失败');
    expect(fallbackHtml).not.toContain('Failed to fetch dynamically imported module');
    expect(fallbackHtml).toContain('离线');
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

async function renderLazy(component: ReactElement): Promise<string> {
  const errors: unknown[] = [];
  const stream = await renderToReadableStream(
    createElement(Suspense, { fallback: createElement('span', null, '加载中') }, component),
    {
      onError(error) {
        errors.push(error);
      },
    },
  );
  await stream.allReady;
  const html = await new Response(stream).text();
  if (errors.length > 0) throw errors[0];
  return html;
}

async function captureRenderError(component: ReactElement): Promise<unknown> {
  try {
    await renderLazy(component);
  } catch (error) {
    return error;
  }
  throw new Error('Expected lazy render to fail');
}

function boundaryWithError(error: unknown, props: { children: ReactElement; resetKey?: string }) {
  const boundary = new ErrorBoundary({ title: '物价换算面板加载失败', ...props });
  boundary.state = ErrorBoundary.getDerivedStateFromError(error);
  boundary.setState = ((patch: Partial<typeof boundary.state>) => {
    boundary.state = { ...boundary.state, ...patch };
  }) as typeof boundary.setState;
  return boundary;
}

describe('TR-197 review fix: retryable lazy chunk loading', () => {
  it('re-imports a rejected chunk after clicking retry and renders the recovered component', async () => {
    const Target = ({ label }: { label: string }) =>
      createElement('section', { 'data-testid': 'lazy-target' }, label);
    const loader = vi
      .fn<() => Promise<{ default: typeof Target }>>()
      .mockRejectedValueOnce(new Error('Failed to fetch dynamically imported module: first'))
      .mockRejectedValueOnce(new Error('Failed to fetch dynamically imported module: second'))
      .mockResolvedValue({ default: Target });
    const LazyTarget = createRetryableLazy(loader);
    const child = createElement(LazyTarget, { label: '物价面板已恢复' });

    const firstError = await captureRenderError(child);
    expect(loader).toHaveBeenCalledTimes(1);
    const boundary = boundaryWithError(firstError, { children: child });
    let fallback = boundary.render();
    expect(renderToStaticMarkup(fallback as ReactElement)).toContain('error-boundary-fallback');

    // Without resetting the React.lazy instance, the rejected result would be reused.
    await captureRenderError(child);
    expect(loader).toHaveBeenCalledTimes(1);

    // A retry that fails again must still allow another retry.
    findButtonByTestId(fallback, 'error-boundary-retry')!.onClick!();
    const secondError = await captureRenderError(child);
    expect(loader).toHaveBeenCalledTimes(2);
    boundary.state = ErrorBoundary.getDerivedStateFromError(secondError);
    fallback = boundary.render();
    expect(renderToStaticMarkup(fallback as ReactElement)).toContain('error-boundary-fallback');

    findButtonByTestId(fallback, 'error-boundary-retry')!.onClick!();
    expect(boundary.state.hasError).toBe(false);
    const html = await renderLazy(boundary.render() as ReactElement);
    expect(loader).toHaveBeenCalledTimes(3);
    expect(html).toContain('data-testid="lazy-target"');
    expect(html).toContain('物价面板已恢复');

    // Successful loads remain cached.
    expect(await renderLazy(child)).toContain('物价面板已恢复');
    expect(loader).toHaveBeenCalledTimes(3);
  });

  it('allows reloading after resetKey changes or the failed panel is closed', async () => {
    const loader = vi
      .fn<() => Promise<{ default: () => ReactElement }>>()
      .mockRejectedValueOnce(new Error('chunk failed'))
      .mockRejectedValueOnce(new Error('chunk failed again'))
      .mockResolvedValue({ default: () => createElement('div', null, '恢复成功') });
    const LazyTarget = createRetryableLazy(loader);
    const child = createElement(LazyTarget);

    const first = boundaryWithError(await captureRenderError(child), {
      children: child,
      resetKey: 'a',
    });
    Object.defineProperty(first, 'props', {
      value: { children: child, resetKey: 'b' },
      configurable: true,
    });
    first.componentDidUpdate({ children: child, resetKey: 'a' });
    const secondError = await captureRenderError(child);
    expect(loader).toHaveBeenCalledTimes(2);

    const second = boundaryWithError(secondError, { children: child });
    second.componentWillUnmount();
    expect(await renderLazy(child)).toContain('恢复成功');
    expect(loader).toHaveBeenCalledTimes(3);
  });

  it('does not retry unrelated lazy components', async () => {
    const otherLoader = vi
      .fn<() => Promise<{ default: () => ReactElement }>>()
      .mockRejectedValueOnce(new Error('other failed'))
      .mockResolvedValue({ default: () => createElement('div', null, 'other') });
    const Other = createRetryableLazy(otherLoader);
    await captureRenderError(createElement(Other));

    const Normal = lazy(() => Promise.resolve({ default: () => createElement('div', null, 'n') }));
    const boundary = boundaryWithError(new Error('render error'), {
      children: createElement(Normal),
    });
    findButtonByTestId(boundary.render(), 'error-boundary-retry')!.onClick!();
    await captureRenderError(createElement(Other));
    expect(otherLoader).toHaveBeenCalledTimes(1);
  });
});

describe('TR-210/TR-211: mobile TryExamples lazy boundary guard & fallback', () => {
  it('wraps mobile lazy TryExamples in AppWorkspaceShell with title, variant, resetKey, and viewport fallbackClassName', () => {
    const src = readFileSync(resolve(process.cwd(), 'src/app/WorkspacePanels.tsx'), 'utf8');
    const match = src.match(/<ErrorBoundary([\s\S]*?)>\s*<Suspense[^>]*>\s*<TryExamples\b/);
    expect(match).not.toBeNull();
    const attrs = match![1];
    expect(attrs).toContain('title="示例入口加载失败"');
    expect(attrs).toContain('variant="inline"');
    expect(attrs).toContain('resetKey={urlEpoch}');
    expect(attrs).toContain('fallbackClassName="mobile-explore-try-error"');
  });

  it('degrades to an inline viewport-positioned alert card and recovers when mobile TryExamples fails to load', async () => {
    const ExampleBar = () =>
      createElement('div', { 'data-testid': 'try-examples-recovered' }, '试试看已恢复');
    const loader = vi
      .fn<() => Promise<{ default: typeof ExampleBar }>>()
      .mockRejectedValueOnce(new Error('Failed to fetch TryExamples chunk'))
      .mockResolvedValue({ default: ExampleBar });
    const LazyTryExamples = createRetryableLazy(loader);
    const child = createElement(LazyTryExamples);

    const err = await captureRenderError(child);
    const boundary = new ErrorBoundary({
      title: '示例入口加载失败',
      variant: 'inline',
      resetKey: 1,
      fallbackClassName: 'mobile-explore-try-error',
      children: child,
    });
    boundary.state = ErrorBoundary.getDerivedStateFromError(err);
    boundary.setState = ((patch: Partial<typeof boundary.state>) => {
      boundary.state = { ...boundary.state, ...patch };
    }) as typeof boundary.setState;

    const fallbackEl = boundary.render() as ReactElement;
    const html = renderToStaticMarkup(fallbackEl);
    expect(html).toContain('role="alert"');
    expect(html).toContain(
      'error-boundary-fallback error-boundary-inline mobile-explore-try-error',
    );
    expect(html).toContain('示例入口加载失败');
    expect(html).not.toContain('Failed to fetch TryExamples chunk');
    expect(html).toContain('离线');

    findButtonByTestId(fallbackEl, 'error-boundary-retry')!.onClick!();
    expect(boundary.state.hasError).toBe(false);
    const recoveredHtml = await renderLazy(boundary.render() as ReactElement);
    expect(recoveredHtml).toContain('data-testid="try-examples-recovered"');
    expect(loader).toHaveBeenCalledTimes(2);
  });
});
