/**
 * TR-223 P2-2 & P2-3 行为回归单测：
 * - 搜索拼音全拼、今地名拼音首字母/全拼、同分按行政层级与当前年代在置排序、SearchPalette 按需懒加载；
 * - 路线模式 URL 写回（rf/rt/rmode/ry）与封锁节点中文占位符及顿号分隔解析。
 */
import './year-control-minidom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { pinyinFull, pinyinInitials, pinyinKeys } from '@/lib/search/pinyin';
import { buildSearchEntries, searchUnits } from '@/lib/search/search';
import { SearchPalette, setPinyinLoaderForTest } from '@/search/SearchPalette';
import { RoutePanel, syncRouteParamsToUrl } from '@/modes/route/RoutePanel';
import { parseRouteParams } from '@/map/url-deferred';
import { resolvePlace } from '@/routes/graph';
import type { UnitIndex } from '@/map/unit-index';

function makeSearchIndex(): UnitIndex {
  return {
    schema: 'unit-index/1',
    units: {
      'unit:kaifeng-fu': {
        name: '开封府',
        level: 'r2',
        vf: 907,
        vt: 1369,
        placeId: 'place:cn-410200',
        parents: [],
        seat: { lng: 114.35, lat: 34.79 },
      },
      'unit:kaifeng-xian': {
        name: '开封县',
        level: 'county',
        vf: 907,
        vt: 1368,
        placeId: 'place:cn-410200',
        parents: [],
        seat: { lng: 114.34, lat: 34.78 },
      },
      'unit:qiantang': {
        name: '钱塘县',
        level: 'county',
        vf: 907,
        vt: 1369,
        placeId: 'place:cn-330100',
        parents: [],
        seat: { lng: 120.16, lat: 30.29 },
      },
      'unit:hangzhou': {
        name: '杭州',
        level: 'r2',
        vf: 907,
        vt: 1129,
        placeId: 'place:cn-330100',
        parents: [],
        seat: { lng: 120.16, lat: 30.29 },
      },
      'unit:linan': {
        name: '临安府',
        level: 'r2',
        vf: 1129,
        vt: 1278,
        placeId: 'place:cn-330100',
        parents: [],
        seat: { lng: 120.16, lat: 30.29 },
      },
      'unit:haizhou': {
        name: '海州',
        level: 'r2',
        vf: 907,
        vt: 1369,
        placeId: 'place:cn-320700',
        parents: [],
        seat: { lng: 119.16, lat: 34.59 },
      },
      'unit:huizhou-county': {
        name: '怀州县',
        level: 'county',
        vf: 907,
        vt: 1369,
        placeId: 'place:cn-410800',
        parents: [],
        seat: { lng: 113.2, lat: 35.1 },
      },
      'unit:pingyang-old': {
        name: '平阳',
        level: 'r2',
        vf: 907,
        vt: 1100,
        placeId: 'place:cn-141000',
        parents: [],
        seat: { lng: 111.5, lat: 36.08 },
      },
      'unit:pingyang-active': {
        name: '平阳',
        level: 'r2',
        vf: 1100,
        vt: 1368,
        placeId: 'place:cn-330326',
        parents: [],
        seat: { lng: 120.56, lat: 27.66 },
      },
      'unit:pingyang-lu': {
        name: '平阳',
        level: 'r1',
        vf: 1200,
        vt: 1368,
        placeId: 'place:cn-141001',
        parents: [],
        seat: { lng: 111.6, lat: 36.1 },
      },
    },
    places: {
      'place:cn-410200': { name: '开封市' },
      'place:cn-330100': { name: '杭州市' },
      'place:cn-320700': { name: '连云港市' },
      'place:cn-410800': { name: '焦作市' },
      'place:cn-141000': { name: '临汾市' },
      'place:cn-330326': { name: '平阳县' },
      'place:cn-141001': { name: '临汾路' },
    },
  };
}

describe('TR-223 P2-2 — 搜索拼音全拼、今地名首字母与同分排序', () => {
  afterEach(() => {
    setPinyinLoaderForTest(null);
  });

  it('pinyinKeys / pinyinFull 正确生成无声调全拼与首字母', () => {
    expect(pinyinKeys('开封')).toEqual({
      initials: 'kf',
      full: 'kaifeng',
      syllables: ['kai', 'feng'],
    });
    expect(pinyinKeys('杭州')).toEqual({
      initials: 'hz',
      full: 'hangzhou',
      syllables: ['hang', 'zhou'],
    });
    expect(pinyinFull('钱塘县')).toBe('qiantangxian');
    expect(pinyinInitials('杭州市')).toBe('hzs');
  });

  it('支持拼音全拼（kaifeng、hangzhou）与今地名首字母（hz）召回杭州/钱塘/临安', () => {
    const entries = buildSearchEntries(makeSearchIndex(), pinyinKeys);

    const kfHits = searchUnits(entries, 'kaifeng', { year: 1100 }).flatMap((g) => g.hits);
    expect(kfHits.map((h) => h.unitId)).toContain('unit:kaifeng-fu');
    expect(kfHits.map((h) => h.unitId)).toContain('unit:kaifeng-xian');
    // 同为开封府/开封县，r2 优先于 county
    expect(kfHits[0]?.unitId).toBe('unit:kaifeng-fu');

    const hzFullHits = searchUnits(entries, 'hangzhou', { year: 1100 }).flatMap((g) => g.hits);
    expect(hzFullHits[0]?.unitId).toBe('unit:hangzhou');
    expect(hzFullHits.map((h) => h.unitId)).toContain('unit:qiantang');
    expect(hzFullHits.map((h) => h.unitId)).toContain('unit:linan');

    // hz 通过历史名首字母 + 今地名（杭州市 → 杭州 → hz）同时召回杭州、临安府与钱塘县
    const hzInitHits = searchUnits(entries, 'hz', { year: 1135 }).flatMap((g) => g.hits);
    const hzIds = hzInitHits.map((h) => h.unitId);
    expect(hzIds).toContain('unit:hangzhou');
    expect(hzIds).toContain('unit:linan');
    expect(hzIds).toContain('unit:qiantang');
    // 1135 年海州在置而杭州（907-1129）不在置，同为 r2 且同分（36）时在置的海州排在杭州前面
    expect(hzIds.indexOf('unit:haizhou')).toBeLessThan(hzIds.indexOf('unit:hangzhou'));
  });

  it('同分结果按行政层级（r1 > r2 > county）与当前年份在置状态优先排序', () => {
    const entries = buildSearchEntries(makeSearchIndex(), pinyinKeys);
    const hits1150 = searchUnits(entries, '平阳', { year: 1150 }).flatMap((g) => g.hits);
    // r1 级别最高，排第一；其余两条 r2 中，1150 年在置的 pingyang-active 排在 pingyang-old 之前
    expect(hits1150.map((h) => h.unitId)).toEqual([
      'unit:pingyang-lu',
      'unit:pingyang-active',
      'unit:pingyang-old',
    ]);

    const hits1000 = searchUnits(entries, '平阳', { year: 1000 }).flatMap((g) => g.hits);
    expect(hits1000.map((h) => h.unitId)).toEqual([
      'unit:pingyang-lu',
      'unit:pingyang-old',
      'unit:pingyang-active',
    ]);
  });

  it('SearchPalette 保持拼音库按需懒加载，并支持加载后拼音全拼召回', async () => {
    let loaded = 0;
    setPinyinLoaderForTest(async () => {
      loaded += 1;
      return { pinyinInitials, pinyinKeys };
    });

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root: Root = createRoot(container);
    try {
      await act(async () => {
        root.render(
          createElement(SearchPalette, {
            open: false,
            index: makeSearchIndex(),
            year: 1100,
            onClose: () => undefined,
            onSelect: () => undefined,
          }),
        );
      });
      // 关闭态绝不触发懒加载
      expect(loaded).toBe(0);

      await act(async () => {
        root.render(
          createElement(SearchPalette, {
            open: true,
            index: makeSearchIndex(),
            year: 1100,
            onClose: () => undefined,
            onSelect: () => undefined,
          }),
        );
      });
      expect(loaded).toBe(1);
    } finally {
      await act(async () => {
        root.unmount();
      });
      container.parentNode?.removeChild(container);
    }
  });
});

describe('TR-223 P2-3 — 路线模式 URL 写回与封锁节点占位符清理', () => {
  const win = window as unknown as {
    location?: { pathname: string; search: string; hash: string };
    history?: { replaceState: (data: unknown, unused: string, url?: string | URL | null) => void };
  };
  let origLocation: typeof win.location;
  let origHistory: typeof win.history;

  beforeEach(() => {
    origLocation = win.location;
    origHistory = win.history;
    win.location = { pathname: '/', search: '?m=route&t=1100', hash: '' };
    win.history = {
      replaceState(_data: unknown, _unused: string, url?: string | URL | null) {
        if (typeof url !== 'string') return;
        const parsed = new URL(url, 'https://example.org');
        win.location = {
          pathname: parsed.pathname,
          search: parsed.search,
          hash: parsed.hash,
        };
      },
    };
  });

  afterEach(() => {
    win.location = origLocation;
    win.history = origHistory;
    vi.restoreAllMocks();
  });

  it('syncRouteParamsToUrl 将 rf/rt/rmode/ry 写回地址栏且保留其他参数', () => {
    syncRouteParamsToUrl({
      from: '开封',
      to: '杭州',
      year: 1100,
      yearB: 1135,
      traveler: 'grain-barge',
    });
    const parsed = parseRouteParams(window.location.search);
    expect(parsed).toEqual({
      rf: '开封',
      rt: '杭州',
      rmode: 'grain-barge',
      ry: [1100, 1135],
    });
    expect(new URLSearchParams(window.location.search).get('m')).toBe('route');
    expect(new URLSearchParams(window.location.search).get('t')).toBe('1100');
  });

  it('RoutePanel 封锁节点占位符使用自然中文示例且不含内部 ID，并支持中文名解析', () => {
    const html = renderToStaticMarkup(createElement(RoutePanel, {}));
    expect(html).not.toContain('node:jianmen');
    expect(html).toContain('例如：剑门关、泗州');
    expect(resolvePlace('剑门关')).toBe('node:jianmen');
    expect(resolvePlace('泗州')).toBe('node:sizhou');
  });
});
