/**
 * TR-230：离线/懒加载失败时各浮层错误边界标题，以及 MapView 懒加载期间
 * 早期点击今政区树命令丢失的回归。零 public/data/ 依赖。
 */
import './year-control-minidom';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  miniDocument,
  queryByTestId,
  type MiniElement,
  type MiniNode,
} from './year-control-minidom';

const overlayMock = vi.hoisted(() => ({ fail: true, loads: 0 }));

vi.mock('@/app/OverlayPanels', () => {
  overlayMock.loads += 1;
  return {
    OverlayPanels: () => {
      // 模拟外层 OverlayPanels chunk 在离线/网络失败时无法加载。
      if (overlayMock.fail) {
        throw new TypeError('Failed to fetch dynamically imported module: OverlayPanels');
      }
      return createElement('div', { 'data-testid': 'overlay-panels-loaded' }, '浮层已加载');
    },
  };
});

const roots: Root[] = [];

async function flush() {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
}

function textOf(node: MiniNode): string {
  let out = (node as unknown as { textContent?: string }).textContent ?? '';
  for (const child of node.childNodes) out += textOf(child);
  return out;
}

async function mountOverlays(): Promise<{ host: MiniElement; rerender: () => Promise<void> }> {
  const { AppOverlays } = await import('@/app/AppOverlays');
  const host = miniDocument.createElement('div');
  miniDocument.body.appendChild(host);
  const root = createRoot(host as unknown as Element);
  roots.push(root);
  const render = () =>
    root.render(
      createElement(AppOverlays, {
        year: 1100,
        lookupStore: null,
        unitIndex: null,
        unitIndexLoading: false,
        unitIndexError: null,
        searchOpen: false,
        searchEpoch: 0,
        onRetryIndexes: () => undefined,
        onCloseSearch: () => undefined,
        onSelectSearchHit: () => undefined,
      }),
    );
  await act(async () => {
    render();
  });
  return {
    host,
    rerender: async () => {
      await act(async () => {
        render();
      });
    },
  };
}

async function waitFor(host: MiniElement, testId: string): Promise<MiniElement | null> {
  for (let i = 0; i < 30; i += 1) {
    const hit = queryByTestId(host, testId);
    if (hit) return hit;
    await flush();
  }
  return queryByTestId(host, testId);
}

beforeEach(async () => {
  vi.resetModules();
  overlayMock.fail = true;
  overlayMock.loads = 0;
  const { usePriceCard } = await import('@/store/price-card');
  const { useShortcuts } = await import('@/store/shortcuts');
  const { useTableViews } = await import('@/store/table-views');
  usePriceCard.setState({ open: false });
  useShortcuts.setState({ helpOpen: false });
  useTableViews.setState({ open: false });
});

afterEach(async () => {
  for (const root of roots.splice(0)) {
    await act(async () => {
      root.unmount();
    });
  }
  miniDocument.body.childNodes.splice(0);
});

describe('TR-230 外层浮层 chunk 失败时的错误边界标题', () => {
  const cases: Array<{
    name: string;
    open: () => Promise<void>;
    title: string;
  }> = [
    {
      name: '物价',
      open: async () => (await import('@/store/price-card')).usePriceCard.setState({ open: true }),
      title: '物价换算面板加载失败',
    },
    {
      name: '快捷键帮助',
      open: async () =>
        (await import('@/store/shortcuts')).useShortcuts.setState({ helpOpen: true }),
      title: '快捷键帮助加载失败',
    },
    {
      name: '表格视图',
      open: async () =>
        (await import('@/store/table-views')).useTableViews.setState({ open: true }),
      title: '表格视图加载失败',
    },
  ];

  for (const c of cases) {
    it(`${c.name}浮层的外层 chunk 加载失败时显示「${c.title}」，恢复后重试可加载`, async () => {
      await c.open();
      const { host } = await mountOverlays();
      const fallback = await waitFor(host, 'error-boundary-fallback');
      expect(fallback).not.toBeNull();
      expect(textOf(fallback!)).toContain(c.title);
      expect(textOf(fallback!)).not.toContain('浮层加载失败');
      expect(queryByTestId(host, 'overlay-panels-loaded')).toBeNull();

      overlayMock.fail = false;
      const retry = queryByTestId(host, 'error-boundary-retry');
      expect(retry).not.toBeNull();
      await act(async () => {
        retry!.click();
      });
      const loaded = await waitFor(host, 'overlay-panels-loaded');
      expect(loaded).not.toBeNull();
      expect(queryByTestId(host, 'error-boundary-fallback')).toBeNull();
    });
  }

  it('标题映射：按当前打开的浮层给出对应失败标题', async () => {
    const { overlayLoadFailureTitle } = await import('@/app/AppOverlays');
    const base = {
      searchOpen: false,
      priceCardOpen: false,
      helpOpen: false,
      tableViewsOpen: false,
    };
    expect(overlayLoadFailureTitle({ ...base, priceCardOpen: true })).toBe('物价换算面板加载失败');
    expect(overlayLoadFailureTitle({ ...base, searchOpen: true })).toBe('搜索面板加载失败');
    expect(overlayLoadFailureTitle({ ...base, helpOpen: true })).toBe('快捷键帮助加载失败');
    expect(overlayLoadFailureTitle({ ...base, tableViewsOpen: true })).toBe('表格视图加载失败');
    expect(overlayLoadFailureTitle(base)).toBe('浮层加载失败');
  });
});

describe('TR-230 搜索浮层外层失败标题', () => {
  it('搜索浮层的外层 chunk 加载失败时显示「搜索面板加载失败」', async () => {
    const { AppOverlays } = await import('@/app/AppOverlays');
    const host = miniDocument.createElement('div');
    miniDocument.body.appendChild(host);
    const root = createRoot(host as unknown as Element);
    roots.push(root);
    await act(async () => {
      root.render(
        createElement(AppOverlays, {
          year: 1100,
          lookupStore: null,
          unitIndex: null,
          unitIndexLoading: false,
          unitIndexError: null,
          searchOpen: true,
          searchEpoch: 1,
          onRetryIndexes: () => undefined,
          onCloseSearch: () => undefined,
          onSelectSearchHit: () => undefined,
        }),
      );
    });
    const fallback = await waitFor(host, 'error-boundary-fallback');
    expect(fallback).not.toBeNull();
    expect(textOf(fallback!)).toContain('搜索面板加载失败');
  });
});

describe('TR-230 MapView 懒加载期间的早期今政区树选择', () => {
  beforeEach(async () => {
    const mod = await import('@/store/map-commands');
    mod.resetHandledMapCommandSeqForTests();
    mod.useMapCommands.setState({ command: null });
  });

  it('MapView 尚未挂载时发出的 focusUnit 命令，在订阅建立后补执行一次', async () => {
    const { subscribeMapCommands, useMapCommands } = await import('@/store/map-commands');
    // 页面刚打开就点「越城区」：resolve-place 完成后发出 focusUnit，但 MapView chunk 仍在加载。
    useMapCommands.getState().go({
      focusUnit: { unitId: 'unit:hvd_40762', modernPlaceId: 'place:cn-330602' },
    });
    const handled: string[] = [];
    const unsubscribe = subscribeMapCommands((command) => {
      if (command.focusUnit) handled.push(command.focusUnit.unitId);
    });
    expect(handled).toEqual(['unit:hvd_40762']);

    // 之后的命令照常执行。
    useMapCommands.getState().go({ focusUnit: { unitId: 'unit:later' } });
    expect(handled).toEqual(['unit:hvd_40762', 'unit:later']);
    unsubscribe();
  });

  it('已执行过的命令在 MapView 重新挂载时不会重复执行', async () => {
    const { subscribeMapCommands, useMapCommands } = await import('@/store/map-commands');
    const handled: number[] = [];
    const first = subscribeMapCommands((command) => handled.push(command.seq));
    useMapCommands.getState().go({ focusUnit: { unitId: 'unit:a' } });
    expect(handled).toHaveLength(1);
    first();

    const second = subscribeMapCommands((command) => handled.push(command.seq));
    expect(handled).toHaveLength(1);
    second();
  });

  it('订阅空档期间发出的命令在重新订阅时补执行，且只执行一次', async () => {
    const { subscribeMapCommands, useMapCommands } = await import('@/store/map-commands');
    const handled: string[] = [];
    const first = subscribeMapCommands((command) => {
      if (command.focusUnit) handled.push(command.focusUnit.unitId);
    });
    first();
    useMapCommands.getState().go({ camera: { center: [120, 30], zoom: 5 } });
    useMapCommands.getState().go({ focusUnit: { unitId: 'unit:gap' } });
    const second = subscribeMapCommands((command) => {
      if (command.focusUnit) handled.push(command.focusUnit.unitId);
    });
    expect(handled).toEqual(['unit:gap']);
    second();
  });

  it('没有任何命令时订阅不会触发处理', async () => {
    const { subscribeMapCommands } = await import('@/store/map-commands');
    const handler = vi.fn();
    const unsubscribe = subscribeMapCommands(handler);
    expect(handler).not.toHaveBeenCalled();
    unsubscribe();
  });
});
