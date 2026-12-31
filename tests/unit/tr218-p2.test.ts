import './year-control-minidom';
import { createElement, act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CompareBar } from '../../src/modes/compare/CompareBar';
import { useCompareSession } from '../../src/modes/compare/store';
import { RoutePanel } from '../../src/modes/route/RoutePanel';
import { PriceCardPanel } from '../../src/price/PriceCardPanel';
import { usePriceCard } from '../../src/store/price-card';
import { clampYearInput } from '../../src/timeline/YearNumberInput';
import { gradeQuiz } from '../../src/learn/grade';
import type { LessonQuiz } from '../../schema/lesson';
import { SITE_BRAND_NAME } from '../../scripts/build/static-pages';
import {
  MiniElement,
  MiniEvent,
  MiniNode,
  findByTestId,
  miniDocument,
  miniWindow,
  queryByTestId,
  setNativeValue,
} from './year-control-minidom';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const roots: Root[] = [];

function textOf(node: MiniNode): string {
  if (!(node instanceof MiniElement)) return node.textContent;
  if (node.childNodes.length === 0) return node.textContent;
  return node.childNodes.map(textOf).join('');
}

function mount(element: ReturnType<typeof createElement>) {
  const host = miniDocument.createElement('div');
  miniDocument.body.appendChild(host);
  const root = createRoot(host as unknown as Element);
  roots.push(root);
  act(() => {
    root.render(element);
  });
  return {
    host,
    rerender: (next: ReturnType<typeof createElement>) =>
      act(() => {
        root.render(next);
      }),
  };
}

function setLocationSearch(search: string) {
  (miniWindow as unknown as { location: { search: string } }).location = { search };
}

function typeInto(input: MiniElement, raw: string) {
  act(() => {
    input.focus();
  });
  act(() => {
    setNativeValue(input, raw);
    input.dispatchEvent(new MiniEvent('input', { bubbles: true }));
    input.dispatchEvent(new MiniEvent('change', { bubbles: true }));
  });
}

function pressEnter(input: MiniElement) {
  act(() => {
    input.dispatchEvent(new MiniEvent('keydown', { bubbles: true, key: 'Enter' }));
  });
}

function blur(input: MiniElement) {
  act(() => {
    input.blur();
  });
}

async function flush() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

beforeEach(() => {
  setLocationSearch('');
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        generatedAt: 'test',
        slices: [],
        nodes: [],
        edges: [],
        borderRules: [],
        residuals: [],
      }),
    })),
  );
  useCompareSession.setState({ yearA: 955, yearB: 1111, cmp: 'swipe', active: true });
  usePriceCard.setState({ open: true, activeTab: 'converter', selectedPresetId: null });
});

afterEach(() => {
  for (const root of roots.splice(0)) {
    act(() => {
      root.unmount();
    });
  }
  miniDocument.body.childNodes.splice(0);
  vi.unstubAllGlobals();
});

describe('TR-218 P2-1 clampYearInput', () => {
  it('clamps to [907, 1368], truncates and falls back on non-finite input', () => {
    expect(clampYearInput(0, 1111)).toBe(907);
    expect(clampYearInput(800, 1111)).toBe(907);
    expect(clampYearInput(2000, 1111)).toBe(1368);
    expect(clampYearInput(1127.9, 1111)).toBe(1127);
    expect(clampYearInput(Number.NaN, 1111)).toBe(1111);
    expect(clampYearInput(Number.POSITIVE_INFINITY, 955)).toBe(955);
  });
});

describe('TR-218 P2-1 compare store clamps years', () => {
  it('clamps setYearA / setYearB / open and keeps the current year for NaN', () => {
    const s = useCompareSession.getState();
    s.setYearA(0);
    expect(useCompareSession.getState().yearA).toBe(907);
    s.setYearB(5000);
    expect(useCompareSession.getState().yearB).toBe(1368);
    s.setYearA(Number.NaN);
    expect(useCompareSession.getState().yearA).toBe(907);
    s.setYearA(1127);
    expect(useCompareSession.getState().yearA).toBe(1127);
    useCompareSession.getState().open({ yearA: 100, yearB: 1400 });
    expect(useCompareSession.getState().yearA).toBe(907);
    expect(useCompareSession.getState().yearB).toBe(1368);
  });
});

type YearField = {
  name: string;
  testId: string;
  read: () => number;
  setExternal: (year: number) => void;
  initial: number;
};

const compareFields: YearField[] = [
  {
    name: 'compare A',
    testId: 'compare-year-a',
    read: () => useCompareSession.getState().yearA,
    setExternal: (year) => act(() => useCompareSession.getState().setYearA(year)),
    initial: 955,
  },
  {
    name: 'compare B',
    testId: 'compare-year-b',
    read: () => useCompareSession.getState().yearB,
    setExternal: (year) => act(() => useCompareSession.getState().setYearB(year)),
    initial: 1111,
  },
];

describe('TR-218 P2-1 compare year inputs', () => {
  for (const field of compareFields) {
    describe(field.name, () => {
      const mountBar = () => mount(createElement(CompareBar, { onClose: () => {} }));

      it('renders min=907 / max=1368 and the current year', () => {
        const { host } = mountBar();
        const input = findByTestId(host, field.testId);
        expect(input.getAttribute('min')).toBe('907');
        expect(input.getAttribute('max')).toBe('1368');
        expect(input.value).toBe(String(field.initial));
      });

      it('does not write year 0 when the field is cleared by backspace', () => {
        const { host } = mountBar();
        const input = findByTestId(host, field.testId);
        typeInto(input, '');
        expect(input.value).toBe('');
        expect(field.read()).toBe(field.initial);
        blur(input);
        expect(field.read()).toBe(field.initial);
        expect(input.value).toBe(String(field.initial));
      });

      it('commits an in-range 4 digit year while typing, not partial prefixes', () => {
        const { host } = mountBar();
        const input = findByTestId(host, field.testId);
        typeInto(input, '1');
        expect(field.read()).toBe(field.initial);
        typeInto(input, '11');
        expect(field.read()).toBe(field.initial);
        typeInto(input, '112');
        expect(field.read()).toBe(field.initial);
        typeInto(input, '1127');
        expect(field.read()).toBe(1127);
      });

      it('clamps out-of-range integers on blur and Enter', () => {
        const { host } = mountBar();
        const input = findByTestId(host, field.testId);
        typeInto(input, '800');
        expect(field.read()).toBe(field.initial);
        blur(input);
        expect(field.read()).toBe(907);
        expect(input.value).toBe('907');
        typeInto(input, '2000');
        pressEnter(input);
        expect(field.read()).toBe(1368);
        expect(input.value).toBe('1368');
        typeInto(input, '0');
        blur(input);
        expect(field.read()).toBe(907);
      });

      it('restores the current year for illegal drafts on Enter', () => {
        const { host } = mountBar();
        const input = findByTestId(host, field.testId);
        for (const bad of ['', 'abc', '11.5']) {
          typeInto(input, bad);
          pressEnter(input);
          expect(field.read(), bad).toBe(field.initial);
          expect(input.value, bad).toBe(String(field.initial));
        }
      });

      it('syncs the draft when the year changes externally (store / swap)', () => {
        const { host } = mountBar();
        field.setExternal(1200);
        expect(findByTestId(host, field.testId).value).toBe('1200');
        act(() => {
          findByTestId(host, 'compare-swap').click();
        });
        expect(findByTestId(host, field.testId).value).toBe(String(field.read()));
        expect(field.read()).not.toBe(1200);
      });
    });
  }
});

describe('TR-218 P2-1 route year inputs', () => {
  async function mountRoute() {
    const view = mount(createElement(RoutePanel, {}));
    await flush();
    return view;
  }

  for (const c of [
    { testId: 'route-year', initial: 1100 },
    { testId: 'route-year-b', initial: 1135 },
  ]) {
    it(`${c.testId}: min/max, empty draft keeps the year, live commit, blur/Enter clamp`, async () => {
      const { host } = await mountRoute();
      const input = findByTestId(host, c.testId);
      expect(input.getAttribute('min')).toBe('907');
      expect(input.getAttribute('max')).toBe('1368');
      expect(input.value).toBe(String(c.initial));

      typeInto(input, '');
      expect(input.value).toBe('');
      blur(input);
      expect(input.value).toBe(String(c.initial));

      typeInto(input, '12');
      expect(input.value).toBe('12');
      typeInto(input, '1234');
      blur(input);
      expect(input.value).toBe('1234');

      typeInto(input, '500');
      pressEnter(input);
      expect(input.value).toBe('907');
      typeInto(input, '1500');
      blur(input);
      expect(input.value).toBe('1368');
      typeInto(input, 'abc');
      blur(input);
      expect(input.value).toBe('1368');
    });
  }

  it('route-year-b heading follows the committed comparison year, never 0 while clearing', async () => {
    const { host } = await mountRoute();
    const input = findByTestId(host, 'route-year-b');
    expect(textOf(host)).toContain('跨时代比较（1135）');
    typeInto(input, '');
    expect(textOf(host)).toContain('跨时代比较（1135）');
    expect(textOf(host)).not.toContain('跨时代比较（0）');
    typeInto(input, '1142');
    blur(input);
    expect(textOf(host)).toContain('跨时代比较（1142）');
    typeInto(input, '99');
    blur(input);
    expect(textOf(host)).toContain('跨时代比较（907）');
  });

  it('syncs drafts when the URL deep link changes the route years (urlEpoch)', async () => {
    const view = await mountRoute();
    setLocationSearch('?m=route&rf=kaifeng&rt=hangzhou&ry=1200,1250');
    view.rerender(createElement(RoutePanel, { urlEpoch: 1 }));
    await flush();
    expect(findByTestId(view.host, 'route-year').value).toBe('1200');
    expect(findByTestId(view.host, 'route-year-b').value).toBe('1250');
  });
});

describe('TR-218 P2-2 CompareBar tabs use aria-selected', () => {
  it('marks the active tab with aria-selected and never aria-pressed', () => {
    const { host } = mount(createElement(CompareBar, { onClose: () => {} }));
    for (const id of ['swipe', 'side', 'ghost', 'diff']) {
      const tab = findByTestId(host, `compare-mode-${id}`);
      expect(tab.getAttribute('role')).toBe('tab');
      expect(tab.getAttribute('aria-pressed')).toBeNull();
      expect(tab.getAttribute('aria-selected')).toBe(id === 'swipe' ? 'true' : 'false');
    }
    act(() => {
      findByTestId(host, 'compare-mode-diff').click();
    });
    expect(findByTestId(host, 'compare-mode-diff').getAttribute('aria-selected')).toBe('true');
    expect(findByTestId(host, 'compare-mode-swipe').getAttribute('aria-selected')).toBe('false');
    expect(findByTestId(host, 'compare-mode-diff').getAttribute('aria-pressed')).toBeNull();
  });
});

describe('TR-218 P2-3 price converter quantity and unit labels', () => {
  async function mountConverter() {
    const view = mount(createElement(PriceCardPanel, { year: 1100 }));
    await flush();
    return view;
  }

  it('shows 「请输入大于 0 的数量」 for empty, zero and negative quantities', async () => {
    const { host } = await mountConverter();
    const qty = findByTestId(host, 'converter-qty');
    for (const bad of ['', '0', '-3']) {
      typeInto(qty, bad);
      const result = findByTestId(host, 'converter-target-result');
      expect(textOf(result), bad).toContain('请输入大于 0 的数量');
      expect(textOf(result), bad).not.toContain('缺少');
      expect(textOf(result), bad).not.toContain('无可靠数据');
      expect(textOf(findByTestId(host, 'converter-modern-results')), bad).toContain(
        '请输入大于 0 的数量',
      );
    }
    typeInto(qty, '1');
    expect(queryByTestId(host, 'converter-qty-invalid')).toBeNull();
  });

  it('renders conversion steps with Chinese unit labels, not internal unit ids', async () => {
    const { host } = await mountConverter();
    const from = findByTestId(host, 'converter-from-unit');
    const to = findByTestId(host, 'converter-to-unit');
    const ids = /\b(wen|guan|guan_shengmo|tieqian|jiaozi|huizi|liang_silver|juan_pi|shi_rice)\b/;
    let sawSteps = false;
    for (const [f, t] of [
      ['guan', 'shi_rice'],
      ['wen', 'liang_silver'],
      ['liang_silver', 'juan_pi'],
      ['jiaozi', 'shi_rice'],
    ]) {
      act(() => {
        setNativeValue(from, f);
        from.dispatchEvent(new MiniEvent('change', { bubbles: true }));
      });
      act(() => {
        setNativeValue(to, t);
        to.dispatchEvent(new MiniEvent('change', { bubbles: true }));
      });
      const steps = queryByTestId(host, 'converter-steps');
      if (!steps) continue;
      sawSteps = true;
      const text = textOf(steps);
      expect(text, `${f}->${t}`).not.toMatch(ids);
      expect(text, `${f}->${t}`).toContain('→');
    }
    expect(sawSteps).toBe(true);
  });
});

describe('TR-218 P2-4 lesson 9 variant and homepage SEO', () => {
  it('accepts both 侄 and 姪 for longxing-1165 q2', () => {
    const doc = parseYaml(
      readFileSync(join(ROOT, 'data-src/lessons/longxing-1165.yaml'), 'utf8'),
    ) as { quiz: LessonQuiz[] };
    const q2 = doc.quiz.find((q) => q.id === 'q2');
    expect(q2?.kind).toBe('name-at-time');
    expect(gradeQuiz(q2!, { kind: 'name-at-time', input: '侄' })).toBe(true);
    expect(gradeQuiz(q2!, { kind: 'name-at-time', input: '姪' })).toBe(true);
    expect(gradeQuiz(q2!, { kind: 'name-at-time', input: '叔' })).toBe(false);
  });

  it('index.html has canonical, Open Graph tags and the unified brand title', () => {
    const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
    expect(html).toContain(
      '<link rel="canonical" href="https://liudicsu.github.io/china-history-map/" />',
    );
    expect(html).toContain('<meta property="og:title" content="舆图千年 · 中国历史地图" />');
    expect(html).toMatch(/<meta\s+property="og:description"/);
    expect(html).toContain(
      '<meta property="og:url" content="https://liudicsu.github.io/china-history-map/" />',
    );
    expect(html).toContain('<meta property="og:type" content="website" />');
    expect(html).toContain('<meta property="og:locale" content="zh_CN" />');
    expect(html).toContain(`<title>${SITE_BRAND_NAME}</title>`);
  });
});

describe('TR-218 P2-4 lessons validator keeps accept uniqueness but allows 侄/姪 variants', () => {
  it('builds lessons.json with longxing-1165 q2 accept [侄, 姪] and 15 lessons / 48 quizzes', async () => {
    const { loadLessons } = await import('../../scripts/lib/lessons');
    const { lessons, issues } = loadLessons(ROOT);
    expect(issues.filter((issue) => issue.level === 'error')).toEqual([]);
    expect(lessons).toHaveLength(15);
    expect(lessons.reduce((n, lesson) => n + lesson.quiz.length, 0)).toBe(48);
    const lesson = lessons.find((item) => item.id === 'longxing-1165');
    const q2 = lesson?.quiz.find((item) => item.id === 'q2');
    expect(q2 && q2.kind === 'name-at-time' ? q2.accept : null).toEqual(['侄', '姪']);
  });
});
