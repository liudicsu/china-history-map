/**
 * TR-238：第 9 轮查漏补缺全部 3 项 P2 行为单测。
 * 零 public/data/ 依赖：所有数据与模块加载均使用内存夹具。
 */
import './year-control-minidom';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LessonMenu } from '@/learn/LessonMenu';
import { pinyinKeys } from '@/lib/search/pinyin';
import type { Lesson } from '../../schema/lesson';
import {
  miniDocument,
  miniWindow,
  MiniEvent,
  queryByTestId,
  type MiniElement,
  type MiniNode,
} from './year-control-minidom';

const REPO_ROOT = resolve(__dirname, '../..');

const yearClampChunk = vi.hoisted(() => ({ fail: false }));

vi.mock('@/app/YearClampNotice', async (importOriginal) => {
  if (yearClampChunk.fail) {
    throw new TypeError('Failed to fetch dynamically imported module: YearClampNotice');
  }
  return importOriginal<typeof import('@/app/YearClampNotice')>();
});

const roots: Root[] = [];

function mount(element: ReturnType<typeof createElement>): MiniElement {
  const host = miniDocument.createElement('div');
  miniDocument.body.appendChild(host);
  const root = createRoot(host as unknown as Element);
  roots.push(root);
  act(() => {
    root.render(element);
  });
  return host;
}

function textOf(node: MiniNode | null): string {
  if (!node) return '';
  if (node.childNodes.length === 0) return node.textContent;
  return node.childNodes.map((child) => textOf(child)).join('');
}

afterEach(() => {
  while (roots.length > 0) {
    const root = roots.pop();
    act(() => {
      root?.unmount();
    });
  }
  miniDocument.body.childNodes.length = 0;
  miniDocument.activeElement = miniDocument.body;
});

const SAMPLE_LESSONS: Lesson[] = [
  {
    id: 'lesson-1004',
    title: '澶渊之盟（1004）',
    t: 1004,
    camera: { center: [114.3, 34.8], zoom: 6 },
    aiGenerated: true,
    summary: '课程摘要',
    mapNote: '地图说明',
    paragraphs: [{ text: '正文', cites: [] }],
    quiz: [],
    citations: [],
    sources: [],
  },
];

describe('TR-238 P2-1 — LessonMenu Escape capture-phase guard & focus return', () => {
  it('closes only LessonMenu on Escape, returns focus to trigger, and blocks bubble listeners', () => {
    const underlyingEsc = vi.fn();
    // 模拟 App 挂载阶段先注册的全局冒泡阶段 keydown 监听（如 useAppKeyboardShortcuts）
    miniWindow.addEventListener('keydown', underlyingEsc);
    try {
      const host = mount(
        createElement(LessonMenu, {
          lessons: SAMPLE_LESSONS,
          activeId: 'lesson-1004',
          onOpen: vi.fn(),
        }),
      );
      const trigger = queryByTestId(host, 'lesson-menu-button');
      expect(trigger).not.toBeNull();
      act(() => {
        trigger!.click();
      });
      expect(queryByTestId(host, 'lesson-menu-list')).not.toBeNull();

      const escEvent = new MiniEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
      act(() => {
        miniWindow.dispatchEvent(escEvent);
      });

      expect(escEvent.defaultPrevented).toBe(true);
      expect(escEvent.immediatePropagationStopped).toBe(true);
      expect(queryByTestId(host, 'lesson-menu-list')).toBeNull();
      expect(miniDocument.activeElement).toBe(trigger);
      // 底层面板/模式的 Escape 监听不得被穿透触发
      expect(underlyingEsc).not.toHaveBeenCalled();

      // 菜单关闭后再次按 Escape：捕获监听已卸载，应正常交由底层监听处理
      const secondEsc = new MiniEvent('keydown', {
        key: 'Escape',
        bubbles: true,
        cancelable: true,
      });
      act(() => {
        miniWindow.dispatchEvent(secondEsc);
      });
      expect(underlyingEsc).toHaveBeenCalledTimes(1);
    } finally {
      miniWindow.removeEventListener('keydown', underlyingEsc);
    }
  });

  it('ignores Escape during IME composition (isComposing or keyCode === 229)', () => {
    const host = mount(
      createElement(LessonMenu, {
        lessons: SAMPLE_LESSONS,
        activeId: null,
        onOpen: vi.fn(),
      }),
    );
    const trigger = queryByTestId(host, 'lesson-menu-button');
    act(() => {
      trigger!.click();
    });
    expect(queryByTestId(host, 'lesson-menu-list')).not.toBeNull();

    const composingEsc = new MiniEvent('keydown', {
      key: 'Escape',
      isComposing: true,
      bubbles: true,
      cancelable: true,
    });
    act(() => {
      miniWindow.dispatchEvent(composingEsc);
    });
    expect(queryByTestId(host, 'lesson-menu-list')).not.toBeNull();
    expect(composingEsc.immediatePropagationStopped).toBe(false);

    const keyCode229Esc = new MiniEvent('keydown', {
      key: 'Escape',
      isComposing: false,
      keyCode: 229,
      bubbles: true,
      cancelable: true,
    });
    act(() => {
      miniWindow.dispatchEvent(keyCode229Esc);
    });
    expect(queryByTestId(host, 'lesson-menu-list')).not.toBeNull();
    expect(keyCode229Esc.immediatePropagationStopped).toBe(false);
  });

  it('does not block non-Escape keys while open', () => {
    const underlying = vi.fn();
    miniWindow.addEventListener('keydown', underlying);
    try {
      const host = mount(
        createElement(LessonMenu, {
          lessons: SAMPLE_LESSONS,
          activeId: null,
          onOpen: vi.fn(),
        }),
      );
      act(() => {
        queryByTestId(host, 'lesson-menu-button')!.click();
      });
      const arrowDown = new MiniEvent('keydown', { key: 'ArrowDown', bubbles: true });
      act(() => {
        miniWindow.dispatchEvent(arrowDown);
      });
      expect(queryByTestId(host, 'lesson-menu-list')).not.toBeNull();
      expect(underlying).toHaveBeenCalledTimes(1);
    } finally {
      miniWindow.removeEventListener('keydown', underlying);
    }
  });
});

describe('TR-238 P2-2 — YearClampNotice ErrorBoundary title, resetKey & onDismiss', () => {
  type Loc = { pathname: string; search: string; hash: string; origin: string; href: string };

  async function mountAppAt(search: string): Promise<{ host: MiniElement; uncaught: unknown[] }> {
    const loc: Loc = {
      pathname: '/china-history-map/',
      search,
      hash: '',
      origin: 'http://localhost',
      href: 'http://localhost/china-history-map/' + search,
    };
    const w = miniWindow as unknown as Record<string, unknown>;
    w.location = loc;
    w.history = { replaceState: () => undefined, pushState: () => undefined };
    (globalThis as Record<string, unknown>).location = loc;
    (globalThis as Record<string, unknown>).history = w.history;
    const fetchStub = async () => new Response('{}', { status: 404 });
    (globalThis as Record<string, unknown>).fetch = fetchStub;
    w.fetch = fetchStub;

    const uncaught: unknown[] = [];
    const { default: App } = await import('@/app/App');
    const host = miniDocument.createElement('div');
    miniDocument.body.appendChild(host);
    const root = createRoot(host as unknown as Element, {
      onUncaughtError: (error: unknown) => {
        uncaught.push(error);
      },
    });
    roots.push(root);
    await act(async () => {
      root.render(createElement(App));
    });
    for (let i = 0; i < 6; i += 1) {
      await act(async () => {
        await new Promise((r) => setTimeout(r, 10));
      });
    }
    return { host, uncaught };
  }

  afterEach(() => {
    yearClampChunk.fail = false;
    vi.resetModules();
  });

  function queryByClass(node: MiniNode, cls: string): MiniElement | null {
    const el = node as MiniElement;
    if ((el.getAttribute?.('class') ?? '').split(/\s+/).includes(cls)) return el;
    for (const child of node.childNodes) {
      const hit = queryByClass(child, cls);
      if (hit) return hit;
    }
    return null;
  }

  it('shows 年份提示加载失败 and dismisses the fallback card when clicking 关闭', async () => {
    yearClampChunk.fail = true;
    const { host, uncaught } = await mountAppAt('?t=500');
    expect(uncaught).toEqual([]);

    const fallback = queryByClass(host, 'year-clamp-notice-boundary');
    expect(fallback).not.toBeNull();
    expect(textOf(fallback)).toContain('年份提示加载失败');

    const dismissBtn = queryByTestId(fallback!, 'error-boundary-dismiss');
    expect(dismissBtn).not.toBeNull();

    await act(async () => {
      dismissBtn!.click();
    });
    expect(queryByClass(host, 'year-clamp-notice-boundary')).toBeNull();
  });

  it('passes title, resetKey and onDismiss on the YearClampNotice ErrorBoundary in App.tsx', () => {
    const app = readFileSync(resolve(REPO_ROOT, 'src/app/App.tsx'), 'utf8');
    expect(app).toContain('title="年份提示加载失败"');
    expect(app).toContain(
      'resetKey={`${yearClampNotice.requestedYear}-${yearClampNotice.clampedYear}`}',
    );
    expect(app).toContain('onDismiss={dismissYearClampNotice}');
  });
});

describe('TR-238 P2-3 — remaining 5 historical polyphone place readings', () => {
  it('generates standard historical pinyin alternates for 蔚县/浚县/平乐府/繁峙县/荥泽县', () => {
    const cases: readonly {
      name: string;
      expectedFull: string;
      expectedInitials: string;
      expectedSyllables: string[];
    }[] = [
      {
        name: '蔚县',
        expectedFull: 'yuxian',
        expectedInitials: 'yx',
        expectedSyllables: ['yu', 'xian'],
      },
      {
        name: '浚县',
        expectedFull: 'xunxian',
        expectedInitials: 'xx',
        expectedSyllables: ['xun', 'xian'],
      },
      {
        name: '平乐府',
        expectedFull: 'pinglefu',
        expectedInitials: 'plf',
        expectedSyllables: ['ping', 'le', 'fu'],
      },
      {
        name: '繁峙县',
        expectedFull: 'fanshixian',
        expectedInitials: 'fsx',
        expectedSyllables: ['fan', 'shi', 'xian'],
      },
      {
        name: '繁畤县',
        expectedFull: 'fanshixian',
        expectedInitials: 'fsx',
        expectedSyllables: ['fan', 'shi', 'xian'],
      },
      {
        name: '荥泽县',
        expectedFull: 'xingzexian',
        expectedInitials: 'xzx',
        expectedSyllables: ['xing', 'ze', 'xian'],
      },
    ];

    for (const c of cases) {
      const keys = pinyinKeys(c.name);
      const allReadings = [keys, ...(keys.alternates ?? [])];
      const matched = allReadings.find(
        (r) =>
          r.full === c.expectedFull &&
          r.initials === c.expectedInitials &&
          r.syllables.join(' ') === c.expectedSyllables.join(' '),
      );
      expect(matched, c.name).toBeDefined();
    }

    // 非多音字基线不受影响
    const hangzhou = pinyinKeys('杭州');
    expect(hangzhou.full).toBe('hangzhou');
    expect(hangzhou.alternates).toBeUndefined();
  });
});
