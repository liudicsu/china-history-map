/**
 * TR-227：第 6 轮查漏补缺 P1-1 / P1-2 / P1-3 行为回归。
 * 零 public/data/ 依赖：课程、索引等请求全部由内存 fetch 桩提供。
 */
import './year-control-minidom';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse as parseYaml } from 'yaml';
import { act, createElement, useEffect } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderServiceWorkerSource } from '@/offline/sw-template';
import { pinyinKeys } from '@/lib/search/pinyin';
import { buildSearchEntries, searchUnits } from '@/lib/search/search';
import type { UnitIndex } from '@/map/unit-index';
import { miniDocument, miniWindow, queryByTestId } from './year-control-minidom';
import type { MiniElement, MiniNode } from './year-control-minidom';

type Gate = { promise: Promise<void>; resolve: () => void; fail: boolean };

function gate(fail = false): Gate {
  let resolve!: () => void;
  const promise = new Promise<void>((res) => {
    resolve = res;
  });
  const g = {
    promise,
    resolve: () => {
      (g as unknown as { done: boolean }).done = true;
      resolve();
    },
    fail,
    done: false,
  };
  return g;
}

const gates = vi.hoisted(() => ({
  mode: null as null | { promise: Promise<void>; fail: boolean },
  deep: null as null | { promise: Promise<void>; fail: boolean },
}));

type Loc = { pathname: string; search: string; hash: string; origin: string; href: string };
const loc: Loc = {
  pathname: '/china-history-map/',
  search: '',
  hash: '',
  origin: 'http://localhost',
  href: 'http://localhost/china-history-map/',
};

function syncHref() {
  loc.href = loc.origin + loc.pathname + loc.search + loc.hash;
}

function installHistory() {
  const w = miniWindow as unknown as Record<string, unknown>;
  w.location = loc;
  w.history = {
    replaceState: (_s: unknown, _t: string, url: string) => {
      const u = new URL(url, 'http://localhost');
      loc.pathname = u.pathname;
      loc.search = u.search;
      loc.hash = u.hash;
      syncHref();
    },
    pushState: (_s: unknown, _t: string, url: string) => {
      const u = new URL(url, 'http://localhost');
      loc.pathname = u.pathname;
      loc.search = u.search;
      loc.hash = u.hash;
      syncHref();
    },
  };
  (globalThis as Record<string, unknown>).location = loc;
  (globalThis as Record<string, unknown>).history = w.history;
  (globalThis as Record<string, unknown>).devicePixelRatio = 1;
}

const LESSONS = {
  lessons: [
    parseYaml(readFileSync(join(process.cwd(), 'data-src/lessons/chanyuan-1004.yaml'), 'utf8')),
  ],
};

function installFetch() {
  const impl = async (input: unknown) => {
    const url = String(input instanceof URL ? input.href : input);
    if (url.includes('lessons.json')) {
      return new Response(JSON.stringify(LESSONS), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }
    return new Response('{}', { status: 404 });
  };
  (globalThis as Record<string, unknown>).fetch = impl;
  (miniWindow as unknown as Record<string, unknown>).fetch = impl;
}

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

async function mountApp(): Promise<MiniElement> {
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

async function click(el: MiniElement | null) {
  if (!el) throw new Error('missing element');
  await act(async () => {
    el.click();
  });
}

async function release(g: Gate) {
  await act(async () => {
    g.resolve();
    await g.promise;
  });
  await flush();
  await flush();
}

async function waitForTestId(host: MiniElement, testId: string): Promise<MiniElement | null> {
  for (let i = 0; i < 40; i += 1) {
    const hit = queryByTestId(host, testId);
    if (hit) return hit;
    await flush();
  }
  return queryByTestId(host, testId);
}

async function openLessonFromMenu(host: MiniElement) {
  await click(await waitForTestId(host, 'lesson-menu-button'));
  const lessonButton = await waitForTestId(host, 'lesson-open-chanyuan-1004');
  expect(lessonButton).not.toBeNull();
  await click(lessonButton);
}

function modeOf(): string | null {
  return new URLSearchParams(loc.search).get('m');
}

async function installLoaders() {
  const app = await import('@/app/App');
  const sync = await import('@/app/useAppUrlSync');
  app.modeActionsLoader.load = async () => {
    const actual = await vi.importActual<typeof import('@/app/mode-actions')>('@/app/mode-actions');
    const g = gates.mode;
    if (g) {
      await g.promise;
      if (g.fail) throw new TypeError('Failed to fetch dynamically imported module');
    }
    return actual;
  };
  sync.deepLinkIntentLoader.load = async () => {
    const actual =
      await vi.importActual<typeof import('@/app/deep-link-intent')>('@/app/deep-link-intent');
    const g = gates.deep;
    if (g) {
      await g.promise;
      if (g.fail) throw new TypeError('Failed to fetch dynamically imported module');
    }
    return actual;
  };
}

beforeEach(async () => {
  vi.resetModules();
  await installLoaders();
  installHistory();
  installFetch();
  loc.search = '';
  syncHref();
  gates.mode = null;
  gates.deep = null;
});

afterEach(async () => {
  for (const root of roots.splice(0)) {
    await act(async () => {
      root.unmount();
    });
  }
  miniDocument.body.childNodes.splice(0);
  const { useCompareSession } = await import('@/modes/compare/store');
  useCompareSession.setState({ active: false });
  const { useLazyLoadNotice } = await import('@/app/lazy-load-notice');
  useLazyLoadNotice.getState().dismiss();
});

describe('TR-227 P1-1 首次懒加载期间打开课程', () => {
  it('对比 → 课程：迟到的对比回调不会关闭用户刚打开的课程', async () => {
    const g = gate();
    gates.mode = g;
    const host = await mountApp();
    const { useCompareSession } = await import('@/modes/compare/store');
    await click(queryByTestId(host, 'desktop-mode-compare'));
    // 模块尚未返回，对比尚未打开。
    expect(useCompareSession.getState().active).toBe(false);
    expect(modeOf()).not.toBe('compare');
    await openLessonFromMenu(host);
    expect(new URLSearchParams(loc.search).get('lesson')).toBe('chanyuan-1004');
    await release(g);
    expect(new URLSearchParams(loc.search).get('lesson')).toBe('chanyuan-1004');
    expect(modeOf()).not.toBe('compare');
    expect(useCompareSession.getState().active).toBe(false);
  });
});

describe('TR-227 P1-2 懒加载失败提示', () => {
  it('模式功能暂时打不开时显示可关闭的中文提示', async () => {
    const g = gate(true);
    gates.mode = g;
    const host = await mountApp();
    await click(await waitForTestId(host, 'desktop-mode-compare'));
    await release(g);
    await waitForTestId(host, 'lazy-load-notice');
    const notice = queryByTestId(host, 'lazy-load-notice');
    expect(notice).not.toBeNull();
    const text = textOf(notice!);
    expect(text).toContain('当前离线或网络波动，未能打开该功能，请稍后重试。');
    expect(text).not.toMatch(/chunk|module|模块|import|代码/i);
    const { useCompareSession } = await import('@/modes/compare/store');
    expect(useCompareSession.getState().active).toBe(false);
    await click(queryByTestId(host, 'lazy-load-notice-dismiss'));
    expect(queryByTestId(host, 'lazy-load-notice')).toBeNull();
  });

  it('已被后续开课操作取代的过期请求失败时不弹出提示', async () => {
    const g = gate(true);
    gates.mode = g;
    const host = await mountApp();
    await click(queryByTestId(host, 'desktop-mode-compare'));
    await openLessonFromMenu(host);
    expect(new URLSearchParams(loc.search).get('lesson')).toBe('chanyuan-1004');
    await release(g);
    expect(queryByTestId(host, 'lazy-load-notice')).toBeNull();
    expect(new URLSearchParams(loc.search).get('lesson')).toBe('chanyuan-1004');
  });

  it('深链示例暂时打不开时显示提示', async () => {
    const g = gate(true);
    gates.deep = g;
    const api: { apply?: (e: { href: string }) => void } = {};
    const { useAppUrlSync } = await import('@/app/useAppUrlSync');
    const { LazyLoadNotice } = await import('@/app/LazyLoadNotice');
    function Harness() {
      const sync = useAppUrlSync({ lessons: [], stories: [], isMobile: false });
      useEffect(() => {
        api.apply = sync.applyDeepLink as (e: { href: string }) => void;
      });
      return createElement(LazyLoadNotice);
    }
    const host = miniDocument.createElement('div');
    miniDocument.body.appendChild(host);
    const root = createRoot(host as unknown as Element);
    roots.push(root);
    await act(async () => {
      root.render(createElement(Harness));
    });
    expect(api.apply).toBeTypeOf('function');
    await act(async () => {
      api.apply!({ href: '?m=route&t=1100' });
    });
    await release(g);
    // 动态导入完成时间不稳定，等待提示出现后再执行原有断言
    for (let i = 0; i < 100 && !queryByTestId(host, 'lazy-load-notice'); i += 1) {
      await flush();
      await new Promise((r) => setTimeout(r, 10));
    }
    const notice = queryByTestId(host, 'lazy-load-notice');
    expect(notice).not.toBeNull();
    expect(textOf(notice!)).toContain('当前离线或网络波动，未能打开该功能，请稍后重试。');
  });
});

describe('TR-227 P1-1 首次懒加载期间的模式切换竞态', () => {
  it('对比 → 探索：迟到的对比回调不会让对比浮层卡在探索地址上', async () => {
    const g = gate();
    gates.mode = g;
    const host = await mountApp();
    const { useCompareSession } = await import('@/modes/compare/store');
    expect(queryByTestId(host, 'desktop-mode-compare')).not.toBeNull();
    await click(await waitForTestId(host, 'desktop-mode-compare'));
    await flush();
    expect(useCompareSession.getState().active).toBe(false);
    expect(modeOf()).not.toBe('compare');
    await click(await waitForTestId(host, 'desktop-mode-explore'));
    // 模块尚未返回，两次点击都还没有生效。
    expect(useCompareSession.getState().active).toBe(false);
    await release(g);
    expect(useCompareSession.getState().active).toBe(false);
    expect(modeOf()).not.toBe('compare');
  });

  it('后一次点击在模块返回后读取实时对比状态：探索会关闭先前已打开的对比', async () => {
    const host = await mountApp();
    const { useCompareSession } = await import('@/modes/compare/store');
    await click(await waitForTestId(host, 'desktop-mode-compare'));
    for (let i = 0; i < 20 && !useCompareSession.getState().active; i += 1) await flush();
    expect(useCompareSession.getState().active).toBe(true);
    await click(await waitForTestId(host, 'desktop-mode-explore'));
    for (let i = 0; i < 20 && useCompareSession.getState().active; i += 1) await flush();
    expect(useCompareSession.getState().active).toBe(false);
    expect(modeOf()).not.toBe('compare');
  });

  it('连续深链示例：先发出的回调后完成时不会覆盖后发出的示例', async () => {
    // 每次调用返回独立的 Promise，便于让先发出的请求后完成。
    const calls: Gate[] = [];
    const syncMod = await import('@/app/useAppUrlSync');
    syncMod.deepLinkIntentLoader.load = async () => {
      const g = gate();
      calls.push(g);
      await g.promise;
      return vi.importActual<typeof import('@/app/deep-link-intent')>('@/app/deep-link-intent');
    };
    const api: { apply?: (e: { href: string }) => void } = {};
    const { useAppUrlSync } = await import('@/app/useAppUrlSync');
    function Harness() {
      const sync = useAppUrlSync({ lessons: [], stories: [], isMobile: false });
      useEffect(() => {
        api.apply = sync.applyDeepLink as (e: { href: string }) => void;
      });
      return null;
    }
    const host = miniDocument.createElement('div');
    miniDocument.body.appendChild(host);
    const root = createRoot(host as unknown as Element);
    roots.push(root);
    await act(async () => {
      root.render(createElement(Harness));
    });
    expect(api.apply).toBeTypeOf('function');
    await act(async () => {
      api.apply!({ href: '?m=compare&t=955&tB=1111&cmp=swipe&pos=0.5' });
      api.apply!({ href: '?m=route&t=1100' });
    });
    expect(loc.search).toBe('');
    expect(calls).toHaveLength(2);
    // 后发出的先完成。
    await release(calls[1]!);
    // 后发出的请求在门控释放后仍需完成动态导入
    for (let i = 0; i < 100 && modeOf() !== 'route'; i += 1) {
      await flush();
      await new Promise((r) => setTimeout(r, 10));
    }
    expect(modeOf()).toBe('route');
    // 先发出的后完成，不得覆盖后发出的示例。
    await release(calls[0]!);
    const { useCompareSession } = await import('@/modes/compare/store');
    expect(modeOf()).toBe('route');
    expect(useCompareSession.getState().active).toBe(false);
  });
});

describe('TR-227 P1-2 Service Worker 按需资源离线兜底', () => {
  function instantiateSwFetchHandler(fetchImpl: (req: Request) => Promise<Response>) {
    const src = renderServiceWorkerSource({
      version: 'chm-v1-tr227-test',
      precacheUrls: ['./', 'index.html'],
    });
    const cacheStores = new Map<string, Map<string, Response>>();
    const putCalls: Array<{ cacheName: string; key: string }> = [];
    const getStore = (name: string) => {
      let s = cacheStores.get(name);
      if (!s) {
        s = new Map();
        cacheStores.set(name, s);
      }
      return s;
    };
    const cachesMock = {
      async open(name: string) {
        const store = getStore(name);
        return {
          async match(key: string) {
            return store.get(typeof key === 'string' ? key : String(key));
          },
          async put(key: string, resp: Response) {
            putCalls.push({ cacheName: name, key: String(key) });
            store.set(String(key), resp);
          },
          async delete(key: string) {
            return store.delete(String(key));
          },
          async addAll() {
            return undefined;
          },
        };
      },
      async keys() {
        return Array.from(cacheStores.keys());
      },
      async delete(name: string) {
        return cacheStores.delete(name);
      },
    };
    const listeners = new Map<string, (event: unknown) => void>();
    const selfMock = {
      registration: { scope: 'https://example.test/china-history-map/' },
      location: {
        origin: 'https://example.test',
        href: 'https://example.test/china-history-map/sw.js',
      },
      addEventListener(type: string, fn: (event: unknown) => void) {
        listeners.set(type, fn);
      },
      skipWaiting: async () => undefined,
      clients: { claim: async () => undefined },
    };
    const runner = new Function(
      'self',
      'caches',
      'fetch',
      'Response',
      'Headers',
      'Request',
      'URL',
      src,
    );
    runner(selfMock, cachesMock, fetchImpl, Response, Headers, Request, URL);
    return {
      putCalls,
      seed(name: string, key: string, resp: Response) {
        getStore(name).set(key, resp);
      },
      cacheNames() {
        return Array.from(cacheStores.keys());
      },
      async dispatchFetch(request: Request): Promise<Response> {
        let promised: Promise<Response> | null = null;
        const listener = listeners.get('fetch');
        if (!listener) throw new Error('SW did not register fetch listener');
        listener({
          request,
          respondWith(p: Promise<Response>) {
            promised = p;
          },
        });
        if (!promised) throw new Error('SW did not call respondWith');
        return promised;
      },
    };
  }

  it('离线且未缓存的 assets/* 按需资源返回 503，不抛出未捕获异常，也不写入缓存', async () => {
    const sw = instantiateSwFetchHandler(async () => {
      throw new TypeError('Failed to fetch');
    });
    const res = await sw.dispatchFetch(
      new Request('https://example.test/china-history-map/assets/mode-actions-abc123.js'),
    );
    expect(res.status).toBe(503);
    expect(res.statusText).toBe('Service Unavailable');
    expect(sw.putCalls).toHaveLength(0);
  });

  it('联网时未缓存的 assets/* 仍从网络获取并写入缓存', async () => {
    const sw = instantiateSwFetchHandler(async () => new Response('export {}', { status: 200 }));
    const res = await sw.dispatchFetch(
      new Request('https://example.test/china-history-map/assets/mode-actions-abc123.js'),
    );
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('export {}');
    expect(sw.putCalls).toHaveLength(1);
  });
});

type Fixture = { id: string; name: string; modern?: string; level?: string };

function entriesOf(fixtures: Fixture[]) {
  const index: UnitIndex = { schema: 'unit-index/1', units: {}, places: {} };
  for (const f of fixtures) {
    const placeId = `place:${f.id}`;
    index.units[f.id] = {
      name: f.name,
      level: f.level ?? 'county',
      vf: 960,
      vt: 1279,
      parents: [],
      placeId,
      seat: { lng: 110, lat: 34 },
    };
    index.places[placeId] = { name: f.modern ?? '无关今地' };
  }
  return buildSearchEntries(index, pinyinKeys);
}

function ids(entries: ReturnType<typeof entriesOf>, query: string): string[] {
  return searchUnits(entries, query).flatMap((g) => g.hits.map((h) => h.unitId));
}

const poly = entriesOf([
  { id: 'lueyang', name: '略阳县' },
  { id: 'linlu', name: '林虑县' },
  { id: 'linglu', name: '零绿县' },
  { id: 'guolue', name: '虢略县' },
  { id: 'luliang', name: '吕梁' },
  { id: 'nuzhen', name: '女真' },
  { id: 'kuaiji', name: '会稽县' },
  { id: 'yuzhou', name: '蔚州', level: 'r2' },
  { id: 'shexian', name: '歙县' },
  { id: 'xiezhou', name: '解州', level: 'r2' },
  { id: 'shanxian', name: '单县' },
  { id: 'shanfu', name: '单父县' },
  { id: 'laoling', name: '乐陵县' },
  { id: 'biyang', name: '泌阳县' },
  { id: 'hongtong', name: '洪洞县' },
  { id: 'guoyang', name: '涡阳县' },
  { id: 'hangzhou', name: '杭州', level: 'r2' },
  { id: 'changzhou', name: '常州', level: 'r2' },
  { id: 'zhangzhou', name: '漳州', level: 'r2' },
  { id: 'yuzhou-henan', name: '豫州', level: 'r2' },
]);

describe('TR-227 P1-3 拼音 ü 归一与历史多音字地名', () => {
  it('ü 不再被当作非字母删除', () => {
    expect(pinyinKeys('略阳县').full).toBe('lueyangxian');
    expect(pinyinKeys('林虑县').full).toBe('linluxian');
    expect(pinyinKeys('零绿县').full).toBe('lingluxian');
    expect(pinyinKeys('吕梁').full).toBe('luliang');
    expect(pinyinKeys('女真').full).toBe('nuzhen');
    expect(pinyinKeys('略阳县').syllables).toEqual(['lue', 'yang', 'xian']);
  });

  it('lueyang / lveyang / lüeyang 及 lv、lü 写法都能命中含 ü 的地名', () => {
    for (const q of ['lueyang', 'lveyang', 'lüeyang', 'lǚeyang', 'Lve Yang', 'lue-yang']) {
      expect(ids(poly, q), q).toContain('lueyang');
    }
    for (const q of ['linlu', 'linlv', 'linlü', 'linlǚ']) {
      expect(ids(poly, q), q).toContain('linlu');
    }
    for (const q of ['linglu', 'linglv', 'linglü']) {
      expect(ids(poly, q), q).toContain('linglu');
    }
    for (const q of ['guolue', 'guolve', 'guolüe']) {
      expect(ids(poly, q), q).toContain('guolue');
    }
    expect(ids(poly, 'luliang')).toContain('luliang');
    expect(ids(poly, 'lvliang')).toContain('luliang');
    expect(ids(poly, 'nüzhen')).toContain('nuzhen');
    expect(ids(poly, 'nvzhen')).toContain('nuzhen');
  });

  const cases: Array<[string, string[], string[]]> = [
    ['kuaiji', ['kuaiji', 'kuai', 'kj'], ['kuaiji']],
    ['yuzhou', ['yuzhou', 'yz'], ['yuzhou']],
    ['shexian', ['shexian', 'she', 'sx'], ['shexian']],
    ['xiezhou', ['xiezhou', 'xz'], ['xiezhou']],
    ['shanxian', ['shanxian'], ['shanxian']],
    ['shanfu', ['shanfu', 'shanfuxian'], ['shanfu']],
    ['laoling', ['laoling', 'lao'], ['laoling']],
    ['biyang', ['biyang'], ['biyang']],
    ['hongtong', ['hongtong', 'ht'], ['hongtong']],
    ['guoyang', ['guoyang'], ['guoyang']],
  ];

  it('9 个高频历史多音字地名按标准历史读音（全拼、前缀、首字母）均可命中', () => {
    for (const [, queries, expected] of cases) {
      for (const q of queries) {
        for (const id of expected) expect(ids(poly, q), `${q} -> ${id}`).toContain(id);
      }
    }
  });

  it('默认通用读音仍然可命中，且备选读音不破坏音节边界', () => {
    expect(ids(poly, 'huiji')).toContain('kuaiji');
    expect(ids(poly, 'weizhou')).toContain('yuzhou');
    expect(ids(poly, 'danxian')).toContain('shanxian');
    expect(ids(poly, 'hongdong')).toContain('hongtong');
    // 备选读音同样按音节起点匹配，不接受音节内部子串。
    expect(ids(poly, 'uaiji')).not.toContain('kuaiji');
    expect(ids(poly, 'uai')).not.toContain('kuaiji');
  });

  it('音节边界匹配不退化：hangzhou 不误命中常州、漳州', () => {
    const hang = ids(poly, 'hangzhou');
    expect(hang).toContain('hangzhou');
    expect(hang).not.toContain('changzhou');
    expect(hang).not.toContain('zhangzhou');
    expect(ids(poly, 'zhou')).toEqual(
      expect.arrayContaining(['hangzhou', 'changzhou', 'zhangzhou']),
    );
    expect(ids(poly, 'angzhou')).toEqual([]);
  });
});
