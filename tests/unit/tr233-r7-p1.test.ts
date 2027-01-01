import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ErrorBoundary, formatFriendlyErrorMessage } from '@/app/ErrorBoundary';
import { pinyinKeys } from '@/lib/search/pinyin';
import { buildSearchEntries, searchUnits } from '@/lib/search/search';
import type { UnitIndex } from '@/map/unit-index';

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

describe('TR-233 P1-1: Overlay ErrorBoundary positioning, Chinese copy, dismiss, resetKey & MapView isolation', () => {
  it('sanitizes raw English JS errors into friendly Chinese copy while preserving clean Chinese messages', () => {
    const chunkMsg = formatFriendlyErrorMessage(
      new Error('Failed to fetch dynamically imported module: https://example.com/assets/x.js'),
    );
    expect(chunkMsg).toBeTruthy();
    expect(chunkMsg).not.toMatch(/[A-Za-z]{3,}/);
    expect(chunkMsg).toContain('离线');

    const typeErrMsg = formatFriendlyErrorMessage(
      new TypeError("Cannot read properties of undefined (reading 'foo')"),
    );
    expect(typeErrMsg).toBeTruthy();
    expect(typeErrMsg).not.toMatch(/[A-Za-z]{3,}/);
    expect(typeErrMsg).toContain('异常');

    const chineseMsg = formatFriendlyErrorMessage(new Error('该时间切片暂无可用数据'));
    expect(chineseMsg).toBe('该时间切片暂无可用数据');
  });

  it('renders overlay variant with dismiss button, hides raw English errors, and resets on dismiss or resetKey change', () => {
    const onDismiss = vi.fn();
    const boundary = new ErrorBoundary({
      title: '物价换算面板加载失败',
      variant: 'overlay',
      resetKey: '0-1-0-0-0',
      onDismiss,
      children: createElement('div', { 'data-testid': 'ok-child' }, '正常浮层'),
    });

    boundary.setState = ((updater: unknown) => {
      const patch =
        typeof updater === 'function'
          ? (updater as (s: typeof boundary.state) => typeof boundary.state)(boundary.state)
          : (updater as Partial<typeof boundary.state>);
      boundary.state = { ...boundary.state, ...patch };
    }) as typeof boundary.setState;

    boundary.state = ErrorBoundary.getDerivedStateFromError(
      new Error('Failed to fetch dynamically imported module: /assets/PriceCardPanel.js'),
    );

    const fallbackEl = boundary.render();
    const html = renderToStaticMarkup(fallbackEl as ReactElement);
    expect(html).toContain('error-boundary-overlay');
    expect(html).toContain('物价换算面板加载失败');
    expect(html).toContain('data-testid="error-boundary-dismiss"');
    expect(html).toContain('关闭');
    expect(html).not.toContain('Failed to fetch');
    expect(html).not.toContain('PriceCardPanel.js');

    const dismissBtn = findButtonByTestId(fallbackEl, 'error-boundary-dismiss');
    expect(dismissBtn).not.toBeNull();
    dismissBtn!.onClick!();

    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(boundary.state.hasError).toBe(false);
    expect(renderToStaticMarkup(boundary.render() as ReactElement)).toContain('正常浮层');

    // Trigger error again and verify resetKey change auto-resets without needing click
    boundary.state = ErrorBoundary.getDerivedStateFromError(new Error('ChunkLoadError: chunk 12'));
    expect(boundary.state.hasError).toBe(true);
    boundary.componentDidUpdate({ ...boundary.props, resetKey: '0-0-0-0-0' });
    expect(boundary.state.hasError).toBe(false);
  });

  it('wires overlay ErrorBoundary in global.css, AppOverlays, OverlayPanels, and isolates WallJinPanel & CampaignPanel in MapView', () => {
    const globalCss = readFileSync(resolve(REPO_ROOT, 'src/styles/global.css'), 'utf8');
    expect(globalCss).toMatch(/\.error-boundary-overlay\s*\{[^}]*position:\s*fixed;/s);
    expect(globalCss).toMatch(/\.error-boundary-overlay\s*\{[^}]*z-index:\s*\d+;/s);

    const appOverlays = readFileSync(resolve(REPO_ROOT, 'src/app/AppOverlays.tsx'), 'utf8');
    expect(appOverlays).toContain('variant="overlay"');
    expect(appOverlays).toContain('resetKey={overlayResetKey}');
    expect(appOverlays).toContain('onDismiss={handleDismissOverlays}');

    const overlayPanels = readFileSync(resolve(REPO_ROOT, 'src/app/OverlayPanels.tsx'), 'utf8');
    expect(overlayPanels.match(/variant="overlay"/g)?.length).toBe(4);
    expect(overlayPanels.match(/onDismiss=/g)?.length).toBe(4);

    const mapView = readFileSync(resolve(REPO_ROOT, 'src/map/MapView.tsx'), 'utf8');
    expect(mapView).toContain('title="金界壕面板加载失败"');
    expect(mapView).toContain('title="战役面板加载失败"');
    expect(mapView).toMatch(/title="金界壕面板加载失败"[\s\S]*?<WallJinPanel/);
    expect(mapView).toMatch(/title="战役面板加载失败"[\s\S]*?<CampaignPanel/);
  });
});

describe('TR-233 P1-2: TableViewsPanel responsive layout, z-index & onboarding pause', () => {
  it('excludes tableViewsOpen from showOnboarding in App.tsx', () => {
    const appSrc = readFileSync(resolve(REPO_ROOT, 'src/app/App.tsx'), 'utf8');
    expect(appSrc).toContain('const tableViewsOpen = useTableViews((s) => s.open);');
    expect(appSrc).toMatch(/const showOnboarding = Boolean\([\s\S]*?!tableViewsOpen[\s\S]*?\);/);
  });

  it('uses responsive desktop & mobile positioning without 360x640 collapse or 768px right overflow', () => {
    const css = readFileSync(resolve(REPO_ROOT, 'src/a11y/table-views.css'), 'utf8');
    // Old broken hardcoded positions must be gone
    expect(css).not.toContain('left: 580px');
    expect(css).not.toContain('top: 364px');
    expect(css).not.toContain('calc(100vh - 364px - 212px)');

    // Desktop responsive right-anchored layout & elevated z-index above entity/course panels (40)
    expect(css).toContain('right: 16px;');
    expect(css).toMatch(/width:\s*min\(/);
    const desktopZ = /\.table-views-panel\s*\{[^}]*z-index:\s*(\d+);/s.exec(css);
    expect(desktopZ).not.toBeNull();
    expect(Number(desktopZ![1])).toBeGreaterThan(40);
    expect(Number(desktopZ![1])).toBeLessThan(60);

    // Mobile full-height panel & >= 44px touch targets
    expect(css).toMatch(/@media \(max-width: 767px\)[\s\S]*?top:\s*56px;[\s\S]*?bottom:\s*16px;/);
    expect(css).toMatch(
      /@media \(max-width: 767px\)[\s\S]*?\.table-views-close\s*\{[^}]*min-height:\s*44px;/s,
    );
    expect(css).toMatch(
      /@media \(max-width: 767px\)[\s\S]*?\.table-views-tab\s*\{[^}]*min-height:\s*44px;/s,
    );
  });
});

describe('TR-233 P1-3: Pinyin search for 都 (du) place names & 4 historical polyphone places', () => {
  const fixtureIndex: UnitIndex = {
    schema: 'unit-index/1',
    notice: 'test fixture',
    places: {},
    units: {
      'unit:dadu': {
        name: '大都路',
        level: 'r2',
        vf: 1272,
        vt: 1368,
        parents: [],
        seat: { lng: 116.4, lat: 39.9 },
      },
      'unit:jiangdu_fu': {
        name: '江都府',
        level: 'r2',
        vf: 937,
        vt: 975,
        parents: [],
        seat: { lng: 116.4, lat: 39.9 },
      },
      'unit:hongdu': {
        name: '洪都府',
        level: 'r2',
        vf: 1362,
        vt: 1363,
        parents: [],
        seat: { lng: 116.4, lat: 39.9 },
      },
      'unit:yidu': {
        name: '益都路',
        level: 'r2',
        vf: 1265,
        vt: 1368,
        parents: [],
        seat: { lng: 116.4, lat: 39.9 },
      },
      'unit:ningdu': {
        name: '宁都州',
        level: 'r2',
        vf: 1297,
        vt: 1368,
        parents: [],
        seat: { lng: 116.4, lat: 39.9 },
      },
      'unit:duchang': {
        name: '都昌县',
        level: 'r3',
        vf: 907,
        vt: 1368,
        parents: [],
        seat: { lng: 116.4, lat: 39.9 },
      },
      'unit:fengdu': {
        name: '丰都县',
        level: 'r3',
        vf: 907,
        vt: 1368,
        parents: [],
        seat: { lng: 116.4, lat: 39.9 },
      },
      'unit:shangduyundu': {
        name: '上都云都等处长官司',
        level: 'r3',
        vf: 1290,
        vt: 1368,
        parents: [],
        seat: { lng: 116.4, lat: 39.9 },
      },
      'unit:luhe': {
        name: '六合县',
        level: 'r3',
        vf: 907,
        vt: 1368,
        parents: [],
        seat: { lng: 116.4, lat: 39.9 },
      },
      'unit:xunzhou': {
        name: '浚州',
        level: 'r2',
        vf: 1115,
        vt: 1368,
        parents: [],
        seat: { lng: 116.4, lat: 39.9 },
      },
      'unit:shifang': {
        name: '什邡县',
        level: 'r3',
        vf: 907,
        vt: 1368,
        parents: [],
        seat: { lng: 116.4, lat: 39.9 },
      },
      'unit:yueqing': {
        name: '乐清县',
        level: 'r3',
        vf: 907,
        vt: 1368,
        parents: [],
        seat: { lng: 116.4, lat: 39.9 },
      },
      'unit:hangzhou': {
        name: '杭州',
        level: 'r2',
        vf: 907,
        vt: 1129,
        parents: [],
        seat: { lng: 116.4, lat: 39.9 },
      },
      'unit:changzhou': {
        name: '常州',
        level: 'r2',
        vf: 907,
        vt: 1368,
        parents: [],
        seat: { lng: 116.4, lat: 39.9 },
      },
      'unit:zhangzhou': {
        name: '漳州',
        level: 'r2',
        vf: 907,
        vt: 1368,
        parents: [],
        seat: { lng: 116.4, lat: 39.9 },
      },
    },
  };

  it('adds du alternate readings for all 都 place names including multi-都 names', () => {
    for (const [name, expectedFull] of [
      ['大都路', 'dadulu'],
      ['江都府', 'jiangdufu'],
      ['洪都府', 'hongdufu'],
      ['益都路', 'yidulu'],
      ['宁都州', 'ningduzhou'],
      ['都昌县', 'duchangxian'],
      ['丰都县', 'fengduxian'],
      ['上都云都等处长官司', 'shangduyundudengchuzhangguansi'],
    ] as const) {
      const keys = pinyinKeys(name);
      const allFulls = [keys.full, ...(keys.alternates ?? []).map((a) => a.full)];
      expect(allFulls, name).toContain(expectedFull);
    }
  });

  it('matches all 都 place names and the 4 polyphone places via searchUnits without breaking syllable boundaries', () => {
    const entries = buildSearchEntries(fixtureIndex, pinyinKeys);
    const hitNames = (query: string) =>
      searchUnits(entries, query, { year: 1300, limit: 20 }).flatMap((g) =>
        g.hits.map((h) => h.name),
      );

    expect(hitNames('dadu')).toContain('大都路');
    expect(hitNames('dadulu')).toContain('大都路');
    expect(hitNames('jiangdu')).toContain('江都府');
    expect(hitNames('hongdu')).toContain('洪都府');
    expect(hitNames('yidu')).toContain('益都路');
    expect(hitNames('ningdu')).toContain('宁都州');
    expect(hitNames('duchang')).toContain('都昌县');
    expect(hitNames('fengdu')).toContain('丰都县');
    expect(hitNames('shangduyundu')).toContain('上都云都等处长官司');

    expect(hitNames('luhe')).toContain('六合县');
    expect(hitNames('xunzhou')).toContain('浚州');
    expect(hitNames('shifang')).toContain('什邡县');
    expect(hitNames('yueqing')).toContain('乐清县');

    // Negative syllable-boundary guard
    expect(hitNames('hangzhou')).toEqual(['杭州']);
    expect(hitNames('hangzhou')).not.toContain('常州');
    expect(hitNames('hangzhou')).not.toContain('漳州');
  });
});
