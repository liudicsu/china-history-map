/**
 * TR-237：第 8 轮查漏补缺全部 3 项 P2 与全局快捷键 keyCode===229 守卫行为单测。
 * 零 public/data/ 依赖：所有数据与模块加载均使用内存夹具。
 */
import './year-control-minidom';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createKeyboardShortcutLoader,
  useAppKeyboardShortcuts,
  type KeyboardShortcutDispatcherModule,
  type UseAppKeyboardShortcutsOptions,
} from '@/app/useAppKeyboardShortcuts';
import { LessonPanel } from '@/learn/LessonPanel';
import { pinyinKeys } from '@/lib/search/pinyin';
import { parseProfileParam } from '@/map/profile/url';
import { resolveShortcut } from '@/shortcuts/resolve';
import {
  evaluateBundleBudget,
  MAX_INITIAL_JS_GZIP_BYTES,
  SOFT_WARN_INITIAL_JS_GZIP_BYTES,
} from '../../scripts/validate/bundle';
import type { Lesson } from '../../schema/lesson';
import { miniDocument, miniWindow, MiniEvent, queryByTestId } from './year-control-minidom';

const REPO_ROOT = resolve(__dirname, '../..');
const roots: Root[] = [];

function createOptions(
  overrides: Partial<UseAppKeyboardShortcutsOptions> = {},
): UseAppKeyboardShortcutsOptions {
  return {
    year: 1111,
    urlMode: null,
    stories: [],
    isMobile: false,
    searchOpen: false,
    showOnboarding: false,
    hasActiveLesson: false,
    onOpenSearch: vi.fn(),
    onCloseSearch: vi.fn(),
    onSkipOnboarding: vi.fn(),
    onCloseEntity: vi.fn(),
    onCloseLesson: vi.fn(),
    onSwitchMode: vi.fn(),
    onExitModeToExplore: vi.fn(),
    ...overrides,
  };
}

function mount(element: ReturnType<typeof createElement>) {
  const host = miniDocument.createElement('div');
  miniDocument.body.appendChild(host);
  const root = createRoot(host as unknown as Element);
  roots.push(root);
  act(() => {
    root.render(element);
  });
  return host;
}

afterEach(() => {
  while (roots.length > 0) {
    const r = roots.pop()!;
    act(() => {
      r.unmount();
    });
  }
  miniDocument.body.childNodes.length = 0;
  vi.restoreAllMocks();
});

describe('TR-237 P2-1 — lazy shortcut resolution, keyCode 229 IME guard & 80 KB soft warning', () => {
  it('removes static shortcut-default and resolve imports from useAppKeyboardShortcuts', () => {
    const src = readFileSync(resolve(REPO_ROOT, 'src/app/useAppKeyboardShortcuts.ts'), 'utf8');
    expect(src).not.toContain("from './shortcut-default'");
    expect(src).not.toContain("from '@/shortcuts/resolve'");
    expect(src).toContain("import('@/app/keyboard-shortcut-dispatcher')");
  });

  it('ignores synthetic/legacy IME keyCode === 229 even when isComposing is false', async () => {
    expect(resolveShortcut({ key: 'Escape', isComposing: false, keyCode: 229 })).toBeNull();
    expect(resolveShortcut({ key: '/', isComposing: false, keyCode: 229 })).toBeNull();
    expect(resolveShortcut({ key: 'Escape', isComposing: false, keyCode: 27 })).toEqual({
      type: 'escape',
    });
    expect(resolveShortcut({ key: '/', isComposing: false, keyCode: 191 })).toEqual({
      type: 'open-search',
    });

    const dispatch = vi.fn();
    const importer = vi.fn(async (): Promise<KeyboardShortcutDispatcherModule> => ({
      dispatchKeyboardShortcut: dispatch,
    }));
    const loader = createKeyboardShortcutLoader(importer);
    const options = createOptions({ searchOpen: true });

    function Harness() {
      useAppKeyboardShortcuts(options, loader);
      return createElement('div');
    }
    mount(createElement(Harness));

    const imeEsc = new MiniEvent('keydown', { key: 'Escape' });
    Object.assign(imeEsc, { isComposing: false, keyCode: 229 });
    miniWindow.dispatchEvent(imeEsc);
    await new Promise((r) => setTimeout(r, 0));
    expect(imeEsc.defaultPrevented).toBe(false);
    expect(importer).not.toHaveBeenCalled();
    expect(dispatch).not.toHaveBeenCalled();

    // First real slash keypress triggers lazy import and dispatches without dropping the key
    const slash = new MiniEvent('keydown', { key: '/' });
    Object.assign(slash, { isComposing: false, keyCode: 191 });
    miniWindow.dispatchEvent(slash);
    expect(slash.defaultPrevented).toBe(true);
    await new Promise((r) => setTimeout(r, 0));
    expect(importer).toHaveBeenCalledTimes(1);
    expect(dispatch).toHaveBeenCalledTimes(1);

    // Loaded dispatcher path also ignores keyCode === 229 before invoking dispatcher
    const imeEscAfterLoad = new MiniEvent('keydown', { key: 'Escape' });
    Object.assign(imeEscAfterLoad, { isComposing: false, keyCode: 229 });
    miniWindow.dispatchEvent(imeEscAfterLoad);
    expect(dispatch).toHaveBeenCalledTimes(1);
  });

  it('adds an 80 KB soft warning line in bundle.ts without altering the 400 KB hard gate', () => {
    expect(SOFT_WARN_INITIAL_JS_GZIP_BYTES).toBe(80 * 1024);
    expect(MAX_INITIAL_JS_GZIP_BYTES).toBe(400 * 1024);

    const underSoft = evaluateBundleBudget({
      jsChunks: [{ file: 'assets/index.js', rawBytes: 200_000, gzipBytes: 79 * 1024 }],
      dataFiles: [{ file: 'data/eras/eras.json', rawBytes: 1000, gzipBytes: 400 }],
    });
    expect(underSoft.ok).toBe(true);
    expect(underSoft.warnings).toEqual([]);
    expect(underSoft.errors).toEqual([]);

    const overSoft = evaluateBundleBudget({
      jsChunks: [
        {
          file: 'assets/index.js',
          rawBytes: 260_000,
          gzipBytes: SOFT_WARN_INITIAL_JS_GZIP_BYTES + 1,
        },
      ],
      dataFiles: [{ file: 'data/eras/eras.json', rawBytes: 1000, gzipBytes: 400 }],
    });
    expect(overSoft.ok).toBe(true);
    expect(overSoft.errors).toEqual([]);
    expect(overSoft.warnings).toHaveLength(1);
    expect(overSoft.warnings[0]).toContain('软告警线');

    const overHard = evaluateBundleBudget({
      jsChunks: [
        { file: 'assets/index.js', rawBytes: 1_500_000, gzipBytes: MAX_INITIAL_JS_GZIP_BYTES + 1 },
      ],
      dataFiles: [{ file: 'data/eras/eras.json', rawBytes: 1000, gzipBytes: 400 }],
    });
    expect(overHard.ok).toBe(false);
    expect(overHard.errors).toHaveLength(1);
  });
});

describe('TR-237 P2-2 — 3 historical polyphone place readings', () => {
  it('generates standard alternate readings for 长乐府, 乐亭县 and 朝邑县', () => {
    const changle = pinyinKeys('长乐府');
    expect(changle.alternates?.some((a) => a.full === 'changlefu' && a.initials === 'clf')).toBe(
      true,
    );

    const laoting = pinyinKeys('乐亭县');
    expect(laoting.alternates?.some((a) => a.full === 'laotingxian' && a.initials === 'ltx')).toBe(
      true,
    );

    const zhaoyi = pinyinKeys('朝邑县');
    expect(zhaoyi.alternates?.some((a) => a.full === 'zhaoyixian' && a.initials === 'zyx')).toBe(
      true,
    );

    // Non-polyphone baseline stays clean
    const hangzhou = pinyinKeys('杭州');
    expect(hangzhou.full).toBe('hangzhou');
    expect(hangzhou.alternates).toBeUndefined();
  });
});

describe('TR-237 P2-3 — profile URL empty-coordinate validation & LessonPanel import aria-label', () => {
  it('rejects empty or malformed coordinate parts instead of silently coercing to 0', () => {
    expect(parseProfileParam('?profile=105,;110,35')).toBeNull();
    expect(parseProfileParam('?profile=,35;110,35')).toBeNull();
    expect(parseProfileParam('?profile=105, ;110,35')).toBeNull();
    expect(parseProfileParam('?profile=105,35,0;110,35')).toBeNull();
    expect(parseProfileParam('?profile=105;110,35')).toBeNull();
    // Explicit 0 coordinate remains valid
    expect(parseProfileParam('?profile=105,0;110,35')).toEqual([
      { lng: 105, lat: 0 },
      { lng: 110, lat: 35 },
    ]);
  });

  it('gives LessonPanel import textarea an explicit aria-label', () => {
    const lesson: Lesson = {
      id: 'test-lesson',
      title: '测试课程',
      t: 1004,
      camera: { center: [114.3, 34.8], zoom: 6 },
      aiGenerated: true,
      summary: '课程摘要',
      mapNote: '地图说明',
      paragraphs: [{ text: '正文', cites: [] }],
      quiz: [],
      citations: [],
      sources: [],
    };
    const host = mount(
      createElement(LessonPanel, {
        lesson,
        onClose: vi.fn(),
      }),
    );
    const textarea = queryByTestId(host, 'lesson-import-text');
    expect(textarea).not.toBeNull();
    expect(textarea?.getAttribute('aria-label')).toBe('学习进度导入 JSON');
  });
});
