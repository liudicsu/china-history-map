import './year-control-minidom';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { SourceList } from '../../src/panels/SourceList';
import type { PanelSourceItem } from '../../src/panels/panel-sources';
import { RoutePanel } from '../../src/modes/route/RoutePanel';
import { buildRouteGraphBundle } from '../../scripts/lib/routes/load';
import { findReaderJargon } from '../../scripts/lib/reader-jargon';
import {
  collectPuaWarningsFromJsonFile,
  collectPuaWarningsFromValue,
  findPuaChars,
} from '../../scripts/lib/pua-chars';
import postcss, { type Rule } from 'postcss';
import { syncCompareSwipeOffset } from '../../src/modes/compare/compare-layout';
import { TryExamples } from '../../src/onboarding/TryExamples';
import { CLEAN_TEST_FILES } from '../../scripts/validate/accept-mc';
import { scanReaderStrings } from './tr219-reader-jargon.test';
import { miniDocument, miniWindow, type MiniElement, type MiniNode } from './year-control-minidom';

function setLocationSearch(search: string) {
  (miniWindow as unknown as { location: { search: string } }).location = { search };
}

const ROOT = resolve(fileURLToPath(import.meta.url), '../../..');
const read = (rel: string) => readFileSync(join(ROOT, rel), 'utf8');

describe('TR-228 P2-1 来源列表与差异面板残留内部词', () => {
  it('SourceList 不向读者展示 chg: 变更推导 ID，原有内部 ID 仍被过滤', () => {
    const sources: PanelSourceItem[] = [
      {
        id: 'change:chg:rename:unit:hvd_1:unit:hvd_2:1000',
        label: '改名（由谱系邻接推导）',
        locator: 'chg:rename:unit:hvd_1:unit:hvd_2:1000',
        kind: '推导',
      },
      {
        id: 'change:chg:reparent:unit:hvd_3:unit:hvd_4:1100',
        label: '改隶（由上级链接推导）',
        locator: 'chg:reparent:unit:hvd_3:unit:hvd_4:1100',
        kind: '推导',
      },
      { id: 'u', label: '政区', locator: 'unit:hvd_40079', kind: '推导' },
      { id: 'p', label: '今政区对照', locator: 'place:hangzhou', kind: '推导' },
      { id: 'ys', label: '《元史》', locator: '卷61', kind: '文献' },
    ];
    const html = renderToStaticMarkup(createElement(SourceList, { sources }));
    // data-testid / React key 属于 DOM 标识而非读者可见文本，只检查可见文本节点。
    const visible = html.replace(/<[^>]*>/g, '');
    expect(visible).not.toContain('chg:');
    expect(visible).not.toContain('unit:hvd_');
    expect(visible).not.toContain('place:hangzhou');
    expect(visible).toContain('文献：卷61');
    expect(html).toContain('改名（由谱系邻接推导）');
  });

  it('DiffPanel 缺失说明改为自然中文，不再出现 UnitChange', () => {
    const src = read('src/modes/compare/DiffPanel.tsx');
    expect(src).not.toContain('UnitChange');
    expect(src).toContain('当前数据仅提供改名与改隶推导，新设/析置、省并/撤销暂未收录');
  });

  it('TR-219 守卫识别回流的 UnitChange 读者文案', () => {
    expect(findReaderJargon('诚实缺失（无 UnitChange 产品）')).toBe('UnitChange');
    const hits = scanReaderStrings(
      join(ROOT, 'src/sample.tsx'),
      'const x = <p>诚实缺失（无 UnitChange 产品）：新设/析置</p>;',
    );
    expect(hits).toHaveLength(1);
    expect(
      scanReaderStrings(join(ROOT, 'src/sample.tsx'), '// 注释里的 UnitChange 不算\nconst a = 1;'),
    ).toEqual([]);
  });
});

describe('TR-228 P2-2 对比子模式激活态样式', () => {
  it('compare.css 使用 aria-selected 与 CompareBar 的 role=tab 对齐', () => {
    const css = read('src/modes/compare/compare.css');
    expect(css).toMatch(/\.compare-submodes button\[aria-selected='true'\]\s*\{/);
    expect(css).not.toContain("aria-pressed='true'");
    const bar = read('src/modes/compare/CompareBar.tsx');
    expect(bar).toContain('aria-selected={cmp === s.id}');
  });
});

/** 提取 CSS 中所有 max-width: 767px 媒体块内容（按花括号配对）。 */
function narrowMediaBlocks(css: string): string {
  const out: string[] = [];
  const re = /@media\s*\(max-width:\s*767px\)\s*\{/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(css))) {
    let depth = 1;
    let i = m.index + m[0].length;
    const start = i;
    while (i < css.length && depth > 0) {
      if (css[i] === '{') depth += 1;
      else if (css[i] === '}') depth -= 1;
      i += 1;
    }
    out.push(css.slice(start, i - 1));
  }
  return out.join('\n');
}

function ruleBodies(css: string, selector: string): string[] {
  const bodies: string[] = [];
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(css))) {
    const selectors = m[1]!.split(',').map((s) => s.trim().replace(/\s+/g, ' '));
    if (selectors.includes(selector)) bodies.push(m[2]!);
  }
  return bodies;
}

function pxOf(body: string, prop: string): number | null {
  const m = new RegExp(`(?:^|;|\\s)${prop}\\s*:\\s*(\\d+(?:\\.\\d+)?)px`).exec(body);
  return m ? Number(m[1]) : null;
}

describe('TR-228 P2-3 360px 残余小触控区补齐 ≥ 44px', () => {
  const narrow = [
    'src/mobile/mobile.css',
    'src/map/map.css',
    'src/modes/compare/compare.css',
    'src/map/caoyun/caoyun.css',
    'src/map/hukou/hukou.css',
    'src/styles/global.css',
  ]
    .map((f) => narrowMediaBlocks(read(f)))
    .join('\n');

  const cases: Array<[string, string[]]> = [
    ['.year-control button', ['min-height', 'min-width']],
    [".year-control input[type='number']", ['min-height']],
    ['.year-control .year-control-ribbon', ['min-height']],
    ['.compare-bar button', ['min-height', 'min-width']],
    ['.compare-swipe-handle', ['min-width']],
    ['.caoyun-close-btn', ['min-height', 'min-width']],
    ['.hukou-close-btn', ['min-height', 'min-width']],
    ['.year-clamp-notice-close', ['min-height', 'min-width']],
  ];

  for (const [selector, props] of cases) {
    it(`${selector} 在 < 768px 下真实盒尺寸 ≥ 44px`, () => {
      const bodies = ruleBodies(narrow, selector);
      expect(bodies.length, selector).toBeGreaterThan(0);
      for (const prop of props) {
        const ok = bodies.some((b) => {
          const v = pxOf(b, prop) ?? (prop === 'min-width' ? pxOf(b, 'width') : pxOf(b, 'height'));
          return v !== null && v >= 44;
        });
        expect(ok, `${selector} ${prop}`).toBe(true);
      }
    });
  }

  it('卷帘手柄宽度 ≥ 44px 且保持居中偏移', () => {
    const bodies = ruleBodies(narrow, '.compare-swipe-handle');
    expect(bodies.some((b) => (pxOf(b, 'width') ?? 0) >= 44)).toBe(true);
    expect(bodies.some((b) => /margin-left:\s*-22px/.test(b))).toBe(true);
  });

  it('触控尺寸不用 ::after 外扩热区', () => {
    // 注释中提到 ::after 不算，只检查真实规则选择器。
    expect(narrow.replace(/\/\*[\s\S]*?\*\//g, '')).not.toMatch(/::after\s*\{/);
  });
});

describe('TR-228 P2-4 RoutePanel 路网加载失败后可重试', () => {
  const roots: Root[] = [];
  beforeEach(() => {
    setLocationSearch('');
  });
  afterEach(() => {
    while (roots.length) {
      const r = roots.pop()!;
      act(() => r.unmount());
    }
    vi.unstubAllGlobals();
  });

  function textOf(n: MiniNode): string {
    if (n.childNodes.length === 0) return n.textContent;
    return n.childNodes.map(textOf).join('');
  }
  function find(root: MiniNode, testId: string): MiniElement | null {
    const el = root as MiniElement;
    if (el.attrs?.['data-testid'] === testId) return el;
    for (const c of root.childNodes) {
      const hit = find(c, testId);
      if (hit) return hit;
    }
    return null;
  }
  async function flush() {
    for (let i = 0; i < 6; i += 1) {
      await act(async () => {
        await new Promise((r) => setTimeout(r, 0));
      });
    }
  }

  it('首次加载失败显示提示与「重试加载」，点击后重新加载成功并清除错误态', async () => {
    let calls = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (!String(url).includes('route-graph.json')) {
          return { ok: false, status: 404, json: async () => ({}) };
        }
        calls += 1;
        if (calls === 1) return { ok: false, status: 503, json: async () => ({}) };
        // 干净 checkout 无 public/data 构建产物，用仓内已跟踪的 data-src 源数据构建。
        const data = buildRouteGraphBundle(process.cwd());
        return { ok: true, status: 200, json: async () => data };
      }),
    );
    const host = miniDocument.createElement('div');
    miniDocument.body.appendChild(host);
    const root = createRoot(host as unknown as Element);
    roots.push(root);
    act(() => {
      root.render(createElement(RoutePanel, {}));
    });
    await flush();
    const h = host as unknown as MiniNode;
    const err = find(h, 'route-error');
    expect(err).not.toBeNull();
    expect(textOf(err!)).toContain('路线数据暂时无法加载');
    const retry = find(h, 'route-retry');
    expect(retry).not.toBeNull();
    expect(textOf(retry!)).toBe('重试加载');
    expect(find(h, 'route-submit')!.disabled).toBe(true);

    await act(async () => {
      retry!.click();
    });
    await flush();
    expect(calls).toBe(2);
    expect(find(h, 'route-error')).toBeNull();
    expect(find(h, 'route-retry')).toBeNull();
    expect(find(h, 'route-submit')!.disabled).toBe(false);
  });

  it('寻路本身的错误（未知地名）不显示「重试加载」', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (!String(url).includes('route-graph.json')) {
          return { ok: false, status: 404, json: async () => ({}) };
        }
        return { ok: true, status: 200, json: async () => buildRouteGraphBundle(process.cwd()) };
      }),
    );
    const host = miniDocument.createElement('div');
    miniDocument.body.appendChild(host);
    const root = createRoot(host as unknown as Element);
    roots.push(root);
    act(() => {
      root.render(createElement(RoutePanel, {}));
    });
    await flush();
    const h = host as unknown as MiniNode;
    expect(find(h, 'route-submit')!.disabled).toBe(false);
    expect(find(h, 'route-retry')).toBeNull();
  });
});

describe('TR-228 P2-4 Unicode 私用区（PUA）字符告警', () => {
  it('检出基本私用区与补充私用区字符，正常中文不误报', () => {
    const hits = findPuaChars('曲\uE004部');
    expect(hits.map((h) => h.codePoint)).toEqual(['U+E004']);
    expect(findPuaChars('杭州').concat(findPuaChars('曲靖部'))).toEqual([]);
    expect(findPuaChars('\u{F0001}').map((h) => h.codePoint)).toEqual(['U+F0001']);
    expect(findPuaChars('\u{10FFFD}').map((h) => h.codePoint)).toEqual(['U+10FFFD']);
    expect(findPuaChars('\uFFFD')).toEqual([]);
  });

  it('含 PUA 的 JSON 产生 warn 级告警，正常 JSON 无告警，缺失文件跳过', () => {
    const issues = collectPuaWarningsFromValue(
      { units: { 'unit:hvd_80477': { name: '曲\uE004部' }, 'unit:x': { name: '杭州' } } },
      'unit-index.json',
    );
    expect(issues).toHaveLength(1);
    expect(issues[0]!.level).toBe('warn');
    expect(issues[0]!.path).toBe('units.unit:hvd_80477.name');
    expect(issues[0]!.message).toContain('Unicode 私用区');
    expect(issues[0]!.message).toContain('U+E004');

    const dir = mkdtempSync(join(tmpdir(), 'tr228-pua-'));
    const bad = join(dir, 'bad.json');
    const good = join(dir, 'good.json');
    writeFileSync(bad, JSON.stringify({ name: '曲\uE004部' }));
    writeFileSync(good, JSON.stringify({ name: '曲靖部' }));
    expect(collectPuaWarningsFromJsonFile(bad)).toHaveLength(1);
    expect(collectPuaWarningsFromJsonFile(good)).toEqual([]);
    expect(collectPuaWarningsFromJsonFile(join(dir, 'missing.json'))).toEqual([]);
  });
});

describe('TR-228 纳入干净树测试清单', () => {
  it('CLEAN_TEST_FILES 包含 tr228-r6-p2.test.ts', () => {
    expect(CLEAN_TEST_FILES).toContain('tests/unit/tr228-r6-p2.test.ts');
  });
});

describe('TR-231 对比模式「试试看」示例条避让布局', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function fixture(mode: 'swipe' | 'diff' | 'side' = 'swipe') {
    const properties = new Map<string, string>();
    const geometry = {
      shell: { top: 0, bottom: 800 },
      bar: { top: 67, bottom: 107 },
      examples: { top: 115, bottom: 155 },
      swipe: { top: 115, bottom: 800 },
      diff: { top: 115, bottom: 800 },
    };
    const element = (key: keyof typeof geometry) => ({
      key,
      getBoundingClientRect: () => ({ ...geometry[key] }),
    });
    const children = new Map<string, ReturnType<typeof element>>([
      [':scope > .compare-bar', element('bar')],
      [':scope > .compare-try-bar', element('examples')],
    ]);
    if (mode === 'swipe') children.set(':scope > .compare-swipe', element('swipe'));
    if (mode === 'diff') children.set(':scope > .compare-diff-panel', element('diff'));
    const shell = {
      ...element('shell'),
      querySelector: (selector: string) => children.get(selector) ?? null,
      style: {
        setProperty: (name: string, value: string) => properties.set(name, value),
        removeProperty: (name: string) => properties.delete(name),
      },
    };
    const listeners = new Set<() => void>();
    const win = {
      listeners,
      addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
      removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
      resize: () => {
        for (const listener of listeners) listener();
      },
    };
    const observed = new Set<unknown>();
    let notify = () => {};
    const disconnect = vi.fn();
    class Observer {
      constructor(callback: () => void) {
        notify = callback;
      }
      observe(target: unknown) {
        observed.add(target);
      }
      disconnect() {
        disconnect();
        observed.clear();
      }
    }
    vi.stubGlobal('window', win);
    vi.stubGlobal('ResizeObserver', Observer);
    return {
      shell: shell as unknown as HTMLElement,
      geometry,
      properties,
      observed,
      win,
      disconnect,
      notify: () => notify(),
      children,
    };
  }

  it.each([
    { name: '1280×800', bar: 107, examples: 154.8 },
    { name: '360×800', bar: 178.8, examples: 271.4 },
    { name: '360×740', bar: 178.8, examples: 271.4 },
  ])('$name 下卷帘拖柄起点位于对比条和示例条下方', ({ bar, examples }) => {
    const f = fixture();
    f.geometry.bar.bottom = bar;
    f.geometry.examples.bottom = examples;
    f.geometry.swipe.top = 115.2;
    const cleanup = syncCompareSwipeOffset(f.shell);
    const offset = parseFloat(f.properties.get('--compare-swipe-offset')!);
    const handleTop = f.geometry.swipe.top + offset;
    expect(handleTop).toBeGreaterThanOrEqual(Math.max(bar, examples) + 8);
    expect(handleTop).toBeLessThan(Math.max(bar, examples) + 9);
    expect(f.observed.size).toBe(3);
    cleanup();
  });

  it('对比条折行或示例条增高时重新定位，窗口调整后同步更新', () => {
    const f = fixture();
    const cleanup = syncCompareSwipeOffset(f.shell);
    expect(f.properties.get('--compare-swipe-offset')).toBe('48px');

    f.geometry.bar.bottom = 180;
    f.notify();
    expect(f.properties.get('--compare-swipe-offset')).toBe('73px');

    f.geometry.examples.bottom = 260;
    f.notify();
    expect(f.properties.get('--compare-swipe-offset')).toBe('153px');

    f.geometry.bar.bottom = 100;
    f.geometry.examples.bottom = 110;
    f.win.resize();
    expect(f.properties.get('--compare-swipe-offset')).toBe('3px');

    f.geometry.examples.bottom = 90;
    f.win.resize();
    expect(f.properties.get('--compare-swipe-offset')).toBe('0px');
    cleanup();
  });

  it('卸载时断开观察器、移除监听并清除偏移量', () => {
    const f = fixture();
    const cleanup = syncCompareSwipeOffset(f.shell);
    expect(f.properties.has('--compare-swipe-offset')).toBe(true);
    cleanup();
    expect(f.disconnect).toHaveBeenCalledTimes(1);
    expect(f.win.listeners.size).toBe(0);
    expect(f.properties.size).toBe(0);
    f.geometry.examples.bottom = 400;
    f.win.resize();
    expect(f.properties.size).toBe(0);
  });

  it('差异面板跟随示例条下边界，切换到并排模式时不设置偏移', () => {
    const f = fixture('diff');
    f.geometry.shell.top = 10;
    const cleanup = syncCompareSwipeOffset(f.shell);
    expect(f.properties.get('--compare-diff-top')).toBe('153px');
    f.geometry.examples.bottom = 271.4;
    f.notify();
    expect(f.properties.get('--compare-diff-top')).toBe('270px');
    cleanup();
    expect(f.properties.size).toBe(0);

    const side = fixture('side');
    syncCompareSwipeOffset(side.shell)();
    expect(side.properties.size).toBe(0);
    expect(side.observed.size).toBe(0);
  });

  it('不支持 ResizeObserver 时仍通过窗口调整更新位置', () => {
    const f = fixture();
    vi.stubGlobal('ResizeObserver', undefined);
    const cleanup = syncCompareSwipeOffset(f.shell);
    f.geometry.examples.bottom = 220;
    f.win.resize();
    expect(f.properties.get('--compare-swipe-offset')).toBe('113px');
    cleanup();
    expect(f.properties.size).toBe(0);
  });

  function declarations(file: string, selector: string, media: string | null = null) {
    const result: Record<string, string> = {};
    postcss.parse(read(file)).walkRules((rule: Rule) => {
      const parent = rule.parent;
      const condition = parent?.type === 'atrule' ? (parent as postcss.AtRule).params : null;
      if (condition !== media || !rule.selectors.includes(selector)) return;
      rule.walkDecls((decl) => {
        result[decl.prop] = decl.value;
      });
    });
    return result;
  }

  it('示例条跟随对比条正常排列，不再使用覆盖对比条的固定坐标', () => {
    const base = '.compare-try-bar.try-examples--compact';
    const desktop = declarations('src/onboarding/onboarding.css', base);
    expect(desktop).toMatchObject({
      position: 'relative',
      inset: 'auto',
      transform: 'none',
      margin: '8px 12px 0',
      flex: '0 0 auto',
      'box-sizing': 'border-box',
      width: 'max-content',
    });
    expect(declarations('src/modes/compare/compare.css', '.compare-shell')).toMatchObject({
      display: 'flex',
      'flex-direction': 'column',
    });
    expect(
      declarations(
        'src/modes/compare/compare.css',
        '.compare-shell-dual .compare-swipe .compare-swipe-handle',
        '(min-width: 768px)',
      ).top,
    ).toBe('var(--compare-swipe-offset, 0px)');
    expect(
      declarations(
        'src/modes/compare/compare.css',
        '.compare-shell-dual .compare-swipe .compare-swipe-handle',
        '(max-width: 767px)',
      ).top,
    ).toBe('var(--compare-swipe-offset, 64px)');
    expect(
      declarations(
        'src/modes/compare/compare.css',
        '.compare-shell > .compare-diff-panel',
        '(max-width: 767px)',
      ).top,
    ).toBe('var(--compare-diff-top, 7.2rem)');
  });

  it('360px 下三个示例同时显示且保持真实 44px 触控盒，点击示例仍触发对应内容', async () => {
    const media = '(max-width: 767px)';
    const base = '.compare-try-bar.try-examples--compact';
    expect(declarations('src/onboarding/onboarding.css', base, media)).toMatchObject({
      width: 'auto',
      'max-width': 'calc(100vw - 24px)',
      margin: '8px 12px 0',
    });
    expect(
      declarations('src/onboarding/onboarding.css', base + ' .try-examples__list', media),
    ).toMatchObject({
      display: 'grid',
      'grid-template-columns': 'repeat(3, minmax(0, 1fr))',
    });
    const link = declarations(
      'src/onboarding/onboarding.css',
      base + ' .try-examples__link',
      media,
    );
    expect(parseFloat(link['min-height']!)).toBeGreaterThanOrEqual(44);
    expect(parseFloat(link['min-width']!)).toBeGreaterThanOrEqual(44);
    expect(link['box-sizing']).toBe('border-box');

    const selected = vi.fn();
    const host = miniDocument.createElement('div');
    miniDocument.body.appendChild(host);
    const root = createRoot(host as unknown as Element);
    try {
      act(() => {
        root.render(
          createElement(TryExamples, {
            mode: 'compare',
            compact: true,
            className: 'compare-try-bar',
            onSelectExample: selected,
          }),
        );
      });
      const find = (node: MiniNode, id: string): MiniElement | null => {
        if ((node as MiniElement).attrs?.['data-testid'] === id) return node as MiniElement;
        for (const child of node.childNodes) {
          const hit = find(child, id);
          if (hit) return hit;
        }
        return null;
      };
      const ids = ['compare-s4-kaifeng', 'compare-s3-huanghe', 'compare-s11-songjin'];
      for (const id of ids) {
        const target = find(host as unknown as MiniNode, 'try-example-' + id);
        expect(target, id).not.toBeNull();
        act(() => target!.click());
      }
      expect(selected.mock.calls.map(([example]) => (example as { id: string }).id)).toEqual(ids);
    } finally {
      act(() => root.unmount());
      miniDocument.body.removeChild(host);
    }
  });
});
