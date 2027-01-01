/**
 * TR-232：首次访问引导在对比模式下暂停，回到探索模式恢复；引导第 3 步演示保持可见。
 * 零 public/data/ 依赖：所有请求由内存 fetch 桩提供。
 */
import './year-control-minidom';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MiniEvent, miniDocument, miniWindow, queryByTestId } from './year-control-minidom';
import type { MiniElement } from './year-control-minidom';

// 仅替换需要 WebGL 或布局测量的地图部分；App、模式切换、对比条与引导均为真实组件。
vi.mock('@/map/MapView', () => ({ MapView: () => null }));
vi.mock('@/modes/compare/CompareMapPane', () => ({ CompareMapPane: () => null }));
vi.mock('@/modes/compare/SideBySide', () => ({ SideBySide: () => null }));
vi.mock('@/modes/compare/DiffPanel', () => ({ DiffPanel: () => null }));
vi.mock('@/modes/compare/SwipeOverlay', () => ({ SwipeOverlay: () => null }));
vi.mock('@/modes/compare/compare-layout', () => ({ syncCompareSwipeOffset: () => () => {} }));

const STORAGE_KEY = 'chm.onboarding.v1.status';
const loc = {
  pathname: '/china-history-map/',
  search: '',
  hash: '',
  origin: 'http://localhost',
  href: 'http://localhost/china-history-map/',
};

let storage: Map<string, string>;
const roots: Root[] = [];

function setSearch(search: string) {
  loc.search = search;
  loc.href = loc.origin + loc.pathname + loc.search + loc.hash;
}

async function flush() {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 10));
  });
}

async function waitUntil(check: () => boolean, message: string) {
  for (let i = 0; i < 150; i += 1) {
    if (check()) return;
    await flush();
  }
  throw new Error(message + '；当前地址：' + loc.search);
}

async function click(host: MiniElement, id: string) {
  await waitUntil(() => queryByTestId(host, id) !== null, '未找到 ' + id);
  await act(async () => {
    queryByTestId(host, id)!.click();
  });
  await flush();
}

function setMobile(mobile: boolean) {
  (miniWindow as unknown as Record<string, unknown>).matchMedia = (query: string) => ({
    matches: mobile && query.includes('max-width'),
    media: query,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
  });
}

async function mountApp(search: string): Promise<MiniElement> {
  setSearch(search);
  const { default: App } = await import('@/app/App');
  const host = miniDocument.createElement('div');
  miniDocument.body.appendChild(host);
  const root = createRoot(host as unknown as Element);
  roots.push(root);
  await act(async () => {
    root.render(createElement(App));
  });
  await flush();
  await flush();
  return host;
}

async function unmountAll() {
  for (const root of roots.splice(0)) {
    await act(async () => {
      root.unmount();
    });
  }
  miniDocument.body.childNodes.splice(0);
}

async function compareState() {
  const { useCompareSession } = await import('@/modes/compare/store');
  return useCompareSession.getState();
}

async function expectStep(host: MiniElement, step: string) {
  await waitUntil(
    () => queryByTestId(host, 'onboarding-bubble')?.getAttribute('data-step') === step,
    '引导应显示步骤 ' + step,
  );
  expect(queryByTestId(host, 'onboarding-bubble')?.getAttribute('data-step')).toBe(step);
}

async function expectPausedCompare(host: MiniElement) {
  await waitUntil(
    () =>
      queryByTestId(host, 'compare-shell') !== null &&
      queryByTestId(host, 'onboarding-bubble') === null,
    '对比模式应暂停引导',
  );
  // 等待懒加载稳定后再确认引导不会重新出现。
  await flush();
  await flush();
  expect(queryByTestId(host, 'onboarding-bubble')).toBeNull();
  expect(queryByTestId(host, 'empty-examples-compare')).not.toBeNull();
  expect((await compareState()).active).toBe(true);
}

async function navigate(search: string) {
  await act(async () => {
    setSearch(search);
    miniWindow.dispatchEvent(new MiniEvent('popstate'));
  });
  await flush();
}

beforeEach(() => {
  vi.resetModules();
  storage = new Map<string, string>();
  const w = miniWindow as unknown as Record<string, unknown>;
  const historyImpl = {
    replaceState: (_s: unknown, _t: string, url: string) => {
      const u = new URL(url, 'http://localhost');
      loc.pathname = u.pathname;
      loc.hash = u.hash;
      setSearch(u.search);
    },
    pushState: (_s: unknown, _t: string, url: string) => {
      historyImpl.replaceState(_s, _t, url);
    },
  };
  w.location = loc;
  w.history = historyImpl;
  Object.defineProperty(miniWindow, 'localStorage', {
    value: {
      getItem: (k: string) => storage.get(k) ?? null,
      setItem: (k: string, v: string) => storage.set(k, v),
      removeItem: (k: string) => storage.delete(k),
    },
    configurable: true,
    writable: true,
  });
  (globalThis as Record<string, unknown>).location = loc;
  (globalThis as Record<string, unknown>).history = historyImpl;
  (globalThis as Record<string, unknown>).devicePixelRatio = 1;
  const fetchImpl = async () => new Response('{}', { status: 404 });
  (globalThis as Record<string, unknown>).fetch = fetchImpl;
  w.fetch = fetchImpl;
  setMobile(false);
});

afterEach(async () => {
  await unmountAll();
  const { useCompareSession } = await import('@/modes/compare/store');
  useCompareSession.setState({ active: false, guidedDemo: false });
  delete (miniWindow as unknown as Record<string, unknown>).matchMedia;
  delete (miniWindow as unknown as Record<string, unknown>).localStorage;
});

describe('TR-232 首次访问引导与对比模式', () => {
  it.each([
    [false, 'swipe'],
    [true, 'swipe'],
    [false, 'ghost'],
    [true, 'diff'],
  ] as const)('直接打开对比深链时暂停引导，关闭后恢复（移动端=%s，%s）', async (mobile, cmp) => {
    setMobile(mobile);
    const host = await mountApp('?m=compare&t=1100&tB=1200&cmp=' + cmp + '&pos=0.5');
    await expectPausedCompare(host);
    expect((await compareState()).guidedDemo).toBe(false);
    expect(storage.has(STORAGE_KEY)).toBe(false);

    await click(host, 'compare-close');
    await expectStep(host, 'timeline');
    expect(queryByTestId(host, 'compare-shell')).toBeNull();
    expect(new URLSearchParams(loc.search).get('m')).toBeNull();
    expect(storage.has(STORAGE_KEY)).toBe(false);
  });

  it('探索模式首次访问显示引导；主动切入对比暂停，返回时恢复原步骤', async () => {
    const host = await mountApp('?t=1111');
    await expectStep(host, 'timeline');
    await click(host, 'onboarding-next');
    await expectStep(host, 'county');

    await click(host, 'desktop-mode-compare');
    await expectPausedCompare(host);
    expect((await compareState()).guidedDemo).toBe(false);

    await click(host, 'desktop-mode-explore');
    await expectStep(host, 'county');

    // 恰好停在第 3 步时，用户主动切入对比仍不是引导演示。
    await click(host, 'onboarding-next');
    await expectStep(host, 'mode');
    await click(host, 'desktop-mode-compare');
    await expectPausedCompare(host);
    await click(host, 'compare-close');
    await expectStep(host, 'mode');
    expect(storage.has(STORAGE_KEY)).toBe(false);
  });

  it('浏览器前进/后退在对比与探索之间暂停和恢复引导', async () => {
    const host = await mountApp('?t=1111');
    await expectStep(host, 'timeline');
    await navigate('?m=compare&t=1100&tB=1200&cmp=swipe&pos=0.5');
    await expectPausedCompare(host);
    await navigate('?t=1111');
    await expectStep(host, 'timeline');
  });

  it.each([false, true])(
    '引导第 3 步演示切入卷帘对比并保持气泡可见（移动端=%s）',
    async (mobile) => {
      setMobile(mobile);
      const host = await mountApp('?t=1111');
      await expectStep(host, 'timeline');
      await click(host, 'onboarding-next');
      await click(host, 'onboarding-next');
      await expectStep(host, 'mode');

      await click(host, 'onboarding-demo');
      await waitUntil(() => queryByTestId(host, 'compare-shell') !== null, '演示应打开对比');
      const state = await compareState();
      expect(state.active).toBe(true);
      expect(state.cmp).toBe('swipe');
      expect(state.yearA).toBe(955);
      expect(state.yearB).toBe(1111);
      expect(state.guidedDemo).toBe(true);
      await expectStep(host, 'mode');

      // 演示后继续第 4 步，气泡仍可见。
      await click(host, 'onboarding-next');
      await expectStep(host, 'story');

      await click(host, 'compare-close');
      await expectStep(host, 'story');
      expect((await compareState()).guidedDemo).toBe(false);

      // 演示结束后用户再进入对比，引导仍应暂停。
      await navigate('?m=compare&t=1100&tB=1200&cmp=swipe&pos=0.5');
      await expectPausedCompare(host);
      await click(host, 'compare-close');
      await expectStep(host, 'story');
    },
  );

  it('引导演示期间点击对比示例，转为用户对比并暂停引导', async () => {
    const host = await mountApp('?t=1111');
    await expectStep(host, 'timeline');
    await click(host, 'onboarding-next');
    await click(host, 'onboarding-next');
    await click(host, 'onboarding-demo');
    await waitUntil(() => queryByTestId(host, 'compare-shell') !== null, '演示应打开对比');
    await expectStep(host, 'mode');

    await click(host, 'try-example-compare-s3-huanghe');
    await expectPausedCompare(host);
    await click(host, 'compare-close');
    await expectStep(host, 'mode');
  });

  it.each(['skipped', 'completed'])(
    '已记录 %s 时，从对比返回探索也不再显示引导',
    async (status) => {
      storage.set(STORAGE_KEY, status);
      const host = await mountApp('?m=compare&t=1100&tB=1200&cmp=swipe&pos=0.5');
      await expectPausedCompare(host);
      await click(host, 'compare-close');
      await waitUntil(() => queryByTestId(host, 'compare-shell') === null, '应关闭对比');
      await flush();
      await flush();
      expect(queryByTestId(host, 'onboarding-bubble')).toBeNull();
      expect(storage.get(STORAGE_KEY)).toBe(status);
    },
  );
});
