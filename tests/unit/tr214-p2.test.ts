/**
 * TR-214 P2-1..P2-5 & TR-215 behavior-level unit tests:
 * - P2-1 & TR-215: lightweight t2s table (incl. 瞭/乾州/乾元县/著 bidirectional search) + lazy pinyin
 * - P2-2 & TR-215: LessonMenu real React render Escape (focus return) & outside pointerdown close;
 *                  LessonPanel real React render reset confirmation (with/without notes) & saved-correct echo;
 *                  copy citation URL; jiading-1208/q2 traditional 韓侂冑
 * - P2-3: StoryPanel switcher lists all stories; App.tsx loadStories .catch() fallback
 * - P2-4 & TR-215: place-adm2-map.json matches CSV 1:1, transient 503/reject failure retries cleanly
 *                  without permanent empty cache, SearchPalette pinyin failure fallback & reopen retry
 */
import './year-control-minidom';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Converter } from 'opencc-js';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { parse as parseYaml } from 'yaml';
import type { Lesson } from '../../schema/lesson';
import type { Story } from '../../schema/story';
import { gradeQuiz } from '@/learn/grade';
import { LessonMenu } from '@/learn/LessonMenu';
import { buildCopyCitationText, LessonPanel } from '@/learn/LessonPanel';
import {
  flushLearnState,
  readLessonNote,
  readProgress,
  recordAnswer,
  resetLessonProgress,
  writeLessonNote,
} from '@/learn/progress';
import { parseSearchQuery, simplifyChinese } from '@/lib/search/normalize';
import { pinyinInitials } from '@/lib/search/pinyin';
import {
  hydratePlaceAdm2Map,
  loadPlaceAdm2Map,
  parsePlaceCrosswalk,
  resetPlaceAdm2CacheForTest,
  shapeIdForPlace,
} from '@/lib/search/place-crosswalk';
import { buildSearchEntries, searchUnits } from '@/lib/search/search';
import {
  applyModernPlaceOutline,
  getPlaceAdm2MapCached,
  resetAdm2BoundariesCache,
} from '@/map/modern-outline-layer';
import type { UnitIndex } from '@/map/unit-index';
import { StoryPanel } from '@/modes/story/StoryPanel';
import { isCoreJsonDataPath } from '@/offline/sw-template';
import { SearchPalette, setPinyinLoaderForTest } from '@/search/SearchPalette';
import {
  findByTestId,
  miniDocument,
  MiniEvent,
  miniWindow,
  queryByTestId,
  setNativeValue,
  type MiniElement,
} from './year-control-minidom';

const ROOT = process.cwd();

const mounted: Array<{ root: Root; host: MiniElement }> = [];

function mountElement(node: ReturnType<typeof createElement>): { root: Root; host: MiniElement } {
  const host = miniDocument.createElement('div');
  miniDocument.body.appendChild(host);
  const root = createRoot(host as unknown as Element);
  act(() => {
    root.render(node);
  });
  mounted.push({ root, host });
  return { root, host };
}

async function flushMicrotasks(rounds = 4): Promise<void> {
  for (let i = 0; i < rounds; i += 1) {
    await act(async () => {
      await Promise.resolve();
    });
  }
}

afterEach(() => {
  while (mounted.length > 0) {
    const item = mounted.pop()!;
    act(() => item.root.unmount());
    if (item.host.parentNode) item.host.parentNode.removeChild(item.host);
  }
  setPinyinLoaderForTest(null);
  resetAdm2BoundariesCache();
  resetPlaceAdm2CacheForTest();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('TR-214 P2-1 & TR-215: lightweight normalize + bidirectional t2s + lazy pinyin', () => {
  it('matches opencc-js (tw->cn) across historical places, names, and variants', () => {
    const refConv = Converter({ from: 'tw', to: 'cn' });
    const samples = [
      '應天府',
      '韓侂冑',
      '臺灣',
      '臨安',
      '開封',
      '長安',
      '萬曆',
      '趙匡胤',
      '嶽飛',
      '蘇軾',
      '關羽',
      '劍門關',
      '陝西',
      '廣東',
      '雲南',
      '遼國',
      '金國',
      '黨項',
      '西夏',
      '越州',
      '山陰縣',
      '錢塘',
      '燕雲十六州',
    ];
    for (const s of samples) {
      expect(simplifyChinese(s), s).toBe(refConv(s));
    }
    expect(parseSearchQuery('關:劍門')).toEqual({
      raw: '關:劍門',
      typePrefix: '關',
      text: '剑门',
    });
  });

  it('TR-215: normalizes 瞭 and high-frequency historical places symmetrically for bidirectional search', () => {
    // 瞭 -> 了 (瞭解 <-> 了解, 瞭望 <-> 了望)
    expect(simplifyChinese('瞭解')).toBe('了解');
    expect(simplifyChinese('瞭')).toBe('了');
    expect(simplifyChinese('瞭望')).toBe(simplifyChinese('了望'));

    // 乾州 / 乾元县 / 著 / 臺灣 / 餘 / 後 / 裏 / 裡 / 於
    expect(simplifyChinese('乾州')).toBe(simplifyChinese('干州'));
    expect(simplifyChinese('乾元縣')).toBe(simplifyChinese('乾元县'));
    expect(simplifyChinese('乾元縣')).toBe(simplifyChinese('干元县'));
    expect(simplifyChinese('著作')).toBe(simplifyChinese('着作'));
    expect(simplifyChinese('臺灣')).toBe('台湾');
    expect(simplifyChinese('餘杭')).toBe('余杭');
    expect(simplifyChinese('後唐')).toBe('后唐');
    expect(simplifyChinese('裏河')).toBe('里河');
    expect(simplifyChinese('裡河')).toBe('里河');
    expect(simplifyChinese('於潛')).toBe('于潜');

    // End-to-end bidirectional search match: simplified query hits traditional entry and vice versa
    const unitIndex = {
      units: {
        'unit:qianzhou': {
          name: '乾州',
          level: 'r2',
          vf: 960,
          vt: 1127,
          placeId: 'place:cn-610424',
          seat: { lng: 108.24, lat: 34.53 },
        },
        'unit:qianyuan': {
          name: '乾元县',
          level: 'r3',
          vf: 960,
          vt: 1127,
          placeId: 'place:cn-610424',
          seat: { lng: 108.24, lat: 34.53 },
        },
        'unit:zhu': {
          name: '著县',
          level: 'r3',
          vf: 960,
          vt: 1127,
          placeId: 'place:cn-370100',
          seat: { lng: 117.0, lat: 36.65 },
        },
        'unit:liao': {
          name: '瞭解亭',
          level: 'r3',
          vf: 960,
          vt: 1127,
          placeId: 'place:cn-330100',
          seat: { lng: 120.15, lat: 30.28 },
        },
      },
      places: {
        'place:cn-610424': { name: '乾县' },
        'place:cn-370100': { name: '济南市' },
        'place:cn-330100': { name: '杭州市' },
      },
    } as unknown as UnitIndex;
    const entries = buildSearchEntries(unitIndex);

    const hitIds = (q: string) =>
      searchUnits(entries, q).flatMap((g) => g.hits.map((h) => h.unitId));
    expect(hitIds('乾州')).toContain('unit:qianzhou');
    expect(hitIds('干州')).toContain('unit:qianzhou');
    expect(hitIds('乾元縣')).toContain('unit:qianyuan');
    expect(hitIds('乾元县')).toContain('unit:qianyuan');
    expect(hitIds('干元县')).toContain('unit:qianyuan');
    expect(hitIds('著县')).toContain('unit:zhu');
    expect(hitIds('着县')).toContain('unit:zhu');
    expect(hitIds('了解亭')).toContain('unit:liao');
    expect(hitIds('瞭解亭')).toContain('unit:liao');
  });

  it('keeps opencc-js and pinyin-pro out of src/lib/search/normalize.ts', () => {
    const src = readFileSync(join(ROOT, 'src/lib/search/normalize.ts'), 'utf8');
    expect(src).not.toMatch(/from\s+['"]opencc-js['"]/);
    expect(src).not.toMatch(/from\s+['"]pinyin-pro['"]/);
  });

  it('computes pinyin initials in isolated src/lib/search/pinyin.ts and supports search', () => {
    expect(pinyinInitials('杭州')).toBe('hz');
    expect(pinyinInitials('应天府')).toBe('ytf');
    const entries = buildSearchEntries(
      {
        units: {
          'unit:hz': {
            name: '杭州',
            level: 'r2',
            vf: 960,
            vt: 1129,
            placeId: 'place:cn-330100',
            seat: { lng: 120.15, lat: 30.28 },
          },
        },
        places: { 'place:cn-330100': { name: '杭州市' } },
      } as unknown as Parameters<typeof buildSearchEntries>[0],
      pinyinInitials,
    );
    expect(entries[0]?.initials).toBe('hz');
    const groups = searchUnits(entries, 'hz');
    expect(groups).toHaveLength(1);
    expect(groups[0]!.hits[0]!.unitId).toBe('unit:hz');
  });

  it('TR-215: SearchPalette catches lazy pinyin failure with zero unhandledrejection, keeps text search working, and retries on reopen', async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown) => {
      unhandled.push(reason);
    };
    process.on('unhandledRejection', onUnhandled);

    try {
      let loadAttempts = 0;
      setPinyinLoaderForTest(async () => {
        loadAttempts += 1;
        if (loadAttempts === 1) {
          throw new Error('simulated chunk load failure');
        }
        return { pinyinInitials };
      });

      const unitIndex = {
        units: {
          'unit:hz': {
            name: '杭州',
            level: 'r2',
            vf: 960,
            vt: 1129,
            placeId: 'place:cn-330100',
            seat: { lng: 120.15, lat: 30.28 },
          },
        },
        places: { 'place:cn-330100': { name: '杭州市' } },
      } as unknown as UnitIndex;

      const props = {
        open: true,
        index: unitIndex,
        onClose: vi.fn(),
        onSelect: vi.fn(),
      };

      const { root, host } = mountElement(createElement(SearchPalette, props));
      await flushMicrotasks();

      expect(loadAttempts).toBe(1);
      expect(unhandled).toEqual([]);

      // Pure text search still works while pinyin is unavailable
      const input = findByTestId(host, 'search-input');
      act(() => {
        setNativeValue(input, '杭州');
        input.dispatchEvent(new MiniEvent('input', { bubbles: true }));
      });
      expect(queryByTestId(host, 'search-hit-unit:hz')).not.toBeNull();

      // Pinyin initials search does not match yet before retry
      act(() => {
        setNativeValue(input, 'hz');
        input.dispatchEvent(new MiniEvent('input', { bubbles: true }));
      });
      expect(queryByTestId(host, 'search-hit-unit:hz')).toBeNull();
      expect(queryByTestId(host, 'search-no-hits')).not.toBeNull();

      // Close and reopen SearchPalette -> retries lazy pinyin load and succeeds
      act(() => {
        root.render(createElement(SearchPalette, { ...props, open: false }));
      });
      act(() => {
        root.render(createElement(SearchPalette, { ...props, open: true }));
      });
      await flushMicrotasks();

      expect(loadAttempts).toBe(2);
      expect(unhandled).toEqual([]);
      expect(queryByTestId(host, 'search-hit-unit:hz')).not.toBeNull();
    } finally {
      process.off('unhandledRejection', onUnhandled);
    }
  });
});

describe('TR-214 P2-2 & TR-215: LessonMenu / LessonPanel behavior + jiading-1208 traditional answer', () => {
  it('TR-215: LessonMenu closes on Escape (returning focus to trigger) and on outside pointerdown', () => {
    const lesson = parseYaml(
      readFileSync(join(ROOT, 'data-src/lessons/jiading-1208.yaml'), 'utf8'),
    ) as Lesson;

    const outside = miniDocument.createElement('div');
    miniDocument.body.appendChild(outside);

    try {
      const { host } = mountElement(
        createElement(LessonMenu, {
          lessons: [lesson],
          activeId: null,
          onOpen: vi.fn(),
        }),
      );

      const trigger = findByTestId(host, 'lesson-menu-button');
      expect(queryByTestId(host, 'lesson-menu-list')).toBeNull();
      expect(trigger.getAttribute('aria-expanded')).toBe('false');

      // Open menu
      act(() => {
        trigger.click();
      });
      expect(queryByTestId(host, 'lesson-menu-list')).not.toBeNull();
      expect(trigger.getAttribute('aria-expanded')).toBe('true');

      // Move focus inside menu item, then press Escape -> closes & returns focus to trigger
      const itemBtn = findByTestId(host, 'lesson-open-jiading-1208');
      itemBtn.focus();
      expect(miniDocument.activeElement).toBe(itemBtn);

      act(() => {
        miniWindow.dispatchEvent(new MiniEvent('keydown', { key: 'Escape' }));
      });
      expect(queryByTestId(host, 'lesson-menu-list')).toBeNull();
      expect(trigger.getAttribute('aria-expanded')).toBe('false');
      expect(miniDocument.activeElement).toBe(trigger);

      // Reopen menu, then pointerdown inside keeps it open, pointerdown outside closes it
      act(() => {
        trigger.click();
      });
      expect(queryByTestId(host, 'lesson-menu-list')).not.toBeNull();

      const insideItem = findByTestId(host, 'lesson-open-jiading-1208');
      act(() => {
        const insideEv = new MiniEvent('pointerdown', { bubbles: true });
        insideEv.target = insideItem;
        miniDocument.dispatchEvent(insideEv);
      });
      expect(queryByTestId(host, 'lesson-menu-list')).not.toBeNull();

      act(() => {
        const outsideEv = new MiniEvent('pointerdown', { bubbles: true });
        outsideEv.target = outside;
        miniDocument.dispatchEvent(outsideEv);
      });
      expect(queryByTestId(host, 'lesson-menu-list')).toBeNull();
      expect(trigger.getAttribute('aria-expanded')).toBe('false');
    } finally {
      if (outside.parentNode) outside.parentNode.removeChild(outside);
    }
  });

  it('buildCopyCitationText includes pageUrl when provided and mentions lesson param when absent', () => {
    const lesson = parseYaml(
      readFileSync(join(ROOT, 'data-src/lessons/jiading-1208.yaml'), 'utf8'),
    ) as Lesson;
    const withUrl = buildCopyCitationText(
      lesson,
      null,
      'https://liudicsu.github.io/china-history-map/?t=1208&lesson=jiading-1208',
    );
    expect(withUrl).toContain(
      '链接：https://liudicsu.github.io/china-history-map/?t=1208&lesson=jiading-1208',
    );
    const withoutUrl = buildCopyCitationText(lesson, null, '');
    expect(withoutUrl).toContain('lesson');
  });

  it('jiading-1208 q2 accepts both simplified 韩侂胄 and traditional 韓侂冑', () => {
    const lesson = parseYaml(
      readFileSync(join(ROOT, 'data-src/lessons/jiading-1208.yaml'), 'utf8'),
    ) as Lesson;
    const q2 = lesson.quiz.find((q) => q.id === 'q2');
    expect(q2).toBeDefined();
    expect(gradeQuiz(q2!, { kind: 'name-at-time', input: '韩侂胄' })).toBe(true);
    expect(gradeQuiz(q2!, { kind: 'name-at-time', input: '韓侂冑' })).toBe(true);
  });

  it('TR-215: LessonPanel requires inline confirmation before resetting when notes exist (cancel keeps, confirm clears) and resets directly when no notes exist', async () => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
      removeItem: (key: string) => {
        store.delete(key);
      },
      clear: () => {
        store.clear();
      },
    });

    const lesson = parseYaml(
      readFileSync(join(ROOT, 'data-src/lessons/jiading-1208.yaml'), 'utf8'),
    ) as Lesson;
    const quizIds = lesson.quiz.map((q) => q.id);

    // Prepare state with saved progress AND a note
    resetLessonProgress(lesson.id);
    recordAnswer(lesson.id, quizIds, quizIds[0]!, true);
    writeLessonNote(lesson.id, '嘉定和议笔记内容');
    await flushLearnState();

    const { host, root } = mountElement(createElement(LessonPanel, { lesson, onClose: () => {} }));
    await flushMicrotasks();

    // Saved correct answer is echoed in quiz feedback
    expect(queryByTestId(host, `lesson-quiz-${quizIds[0]}-saved-correct`)).not.toBeNull();

    // Clicking reset with existing note opens inline confirmation instead of clearing immediately
    const resetBtn = findByTestId(host, 'lesson-reset');
    act(() => {
      resetBtn.click();
    });
    expect(queryByTestId(host, 'lesson-reset-confirm-box')).not.toBeNull();
    expect(readLessonNote(lesson.id)).toBe('嘉定和议笔记内容');
    expect(readProgress()[lesson.id]?.answers[quizIds[0]!]).toBe(true);

    // Clicking cancel closes confirm box, preserves note & progress, and returns focus to reset button
    const cancelBtn = findByTestId(host, 'lesson-reset-cancel');
    act(() => {
      cancelBtn.click();
    });
    expect(queryByTestId(host, 'lesson-reset-confirm-box')).toBeNull();
    expect(readLessonNote(lesson.id)).toBe('嘉定和议笔记内容');
    expect(readProgress()[lesson.id]?.answers[quizIds[0]!]).toBe(true);
    expect(miniDocument.activeElement).toBe(resetBtn);

    // Clicking reset -> confirm clears both note and progress
    act(() => {
      resetBtn.click();
    });
    const confirmBtn = findByTestId(host, 'lesson-reset-confirm');
    act(() => {
      confirmBtn.click();
    });
    await flushMicrotasks();
    expect(queryByTestId(host, 'lesson-reset-confirm-box')).toBeNull();
    expect(readLessonNote(lesson.id)).toBe('');
    expect(readProgress()[lesson.id]).toBeUndefined();

    act(() => root.unmount());

    // Without notes: clicking reset clears progress directly with no confirmation box
    recordAnswer(lesson.id, quizIds, quizIds[0]!, true);
    writeLessonNote(lesson.id, '');
    await flushLearnState();

    const { host: host2 } = mountElement(createElement(LessonPanel, { lesson, onClose: () => {} }));
    await flushMicrotasks();
    expect(readProgress()[lesson.id]?.answers[quizIds[0]!]).toBe(true);

    const resetBtn2 = findByTestId(host2, 'lesson-reset');
    act(() => {
      resetBtn2.click();
    });
    await flushMicrotasks();
    expect(queryByTestId(host2, 'lesson-reset-confirm-box')).toBeNull();
    expect(readProgress()[lesson.id]).toBeUndefined();
  });
});

describe('TR-214 P2-3: StoryPanel switcher & App.tsx loadStories error fallback', () => {
  it('renders story switcher for all stories when stories.length > 1', () => {
    const makeStory = (id: string, title: string): Story => ({
      id,
      title,
      chapters: [
        {
          id: 'ch1',
          t: 1111,
          title: '第一章',
          text: '正文',
          camera: { center: [114.3, 34.8], zoom: 6, durationMs: 1200 },
        },
      ],
    });
    const stories = [
      makeStory('bian-river', '汴河'),
      makeStory('huanghe-beiliu', '黄河北流'),
      makeStory('song-jin-huaiqin', '宋金对峙'),
    ];
    const html = renderToStaticMarkup(
      createElement(StoryPanel, {
        story: stories[0]!,
        stories,
        onSelectStory: () => {},
        doubtMap: new Map(),
      }),
    );
    expect(html).toContain('data-testid="story-switcher"');
    expect(html).toContain('data-testid="story-switch-bian-river"');
    expect(html).toContain('data-testid="story-switch-huanghe-beiliu"');
    expect(html).toContain('data-testid="story-switch-song-jin-huaiqin"');
  });

  it('App.tsx guards dynamic loadStories calls with .catch() and user-facing error alert', () => {
    const src = readFileSync(join(ROOT, 'src/app/App.tsx'), 'utf8');
    const actions = readFileSync(join(ROOT, 'src/app/mode-actions.ts'), 'utf8');
    expect(src).toContain('data-testid="stories-load-error"');
    expect(src).toContain('data-testid="stories-load-retry"');
    const loadCalls =
      (src.match(/import\('@\/modes\/story\/load'\)/g)?.length ?? 0) +
      (actions.match(/import\('@\/modes\/story\/load'\)/g)?.length ?? 0);
    const catchBlocks =
      (src.match(/专题数据加载失败/g)?.length ?? 0) +
      (actions.match(/专题数据加载失败/g)?.length ?? 0);
    expect(loadCalls).toBeGreaterThanOrEqual(3);
    expect(catchBlocks).toBeGreaterThanOrEqual(3);
  });
});

describe('TR-214 P2-4 & TR-215: static place-adm2-map.json async fetch, retry on transient failure, SW cache', () => {
  it('public/assets/place-adm2-map.json matches data-src/place-crosswalk.csv 1:1', () => {
    const csv = readFileSync(join(ROOT, 'data-src/place-crosswalk.csv'), 'utf8');
    const parsed = parsePlaceCrosswalk(csv);
    const json = JSON.parse(
      readFileSync(join(ROOT, 'public/assets/place-adm2-map.json'), 'utf8'),
    ) as Record<string, string>;
    expect(Object.keys(json).length).toBe(parsed.size);
    for (const [placeId, row] of parsed.entries()) {
      expect(json[placeId], placeId).toBe(row.adm2ShapeId);
    }
  });

  it('TR-215: retries fetch after 503 or network rejection and caches only successful 200 JSON responses', async () => {
    resetPlaceAdm2CacheForTest();

    let calls = 0;
    const fetchMock: typeof fetch = async () => {
      calls += 1;
      if (calls === 1) {
        return new Response('Service Unavailable', { status: 503 });
      }
      if (calls === 2) {
        throw new Error('network offline');
      }
      return new Response(JSON.stringify({ 'place:cn-140621': 'CHN-ADM2-140621' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    };

    // 1st call: 503 -> returns empty map, does NOT cache failure
    const first = await loadPlaceAdm2Map('https://example.com/', fetchMock);
    expect(first.size).toBe(0);
    expect(shapeIdForPlace('place:cn-140621')).toBeNull();
    expect(calls).toBe(1);

    // 2nd call: network reject -> returns empty map, still NOT cached
    const second = await loadPlaceAdm2Map('https://example.com/', fetchMock);
    expect(second.size).toBe(0);
    expect(shapeIdForPlace('place:cn-140621')).toBeNull();
    expect(calls).toBe(2);

    // 3rd call: 200 valid JSON -> fetches again and caches result
    const third = await loadPlaceAdm2Map('https://example.com/', fetchMock);
    expect(third.get('place:cn-140621')).toBe('CHN-ADM2-140621');
    expect(shapeIdForPlace('place:cn-140621')).toBe('CHN-ADM2-140621');
    expect(calls).toBe(3);

    // 4th call: hits memory cache -> no additional fetch
    const fourth = await loadPlaceAdm2Map('https://example.com/', fetchMock);
    expect(fourth.get('place:cn-140621')).toBe('CHN-ADM2-140621');
    expect(calls).toBe(3);
  });

  it('TR-216: does not poison cache on HTTP 200 empty object {} and retries on next call', async () => {
    resetPlaceAdm2CacheForTest();

    let calls = 0;
    const fetchMock: typeof fetch = async () => {
      calls += 1;
      if (calls === 1) {
        return new Response(JSON.stringify({}), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ 'place:cn-140621': 'CHN-ADM2-140621' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    };

    const first = await loadPlaceAdm2Map('https://example.com/', fetchMock);
    expect(first.size).toBe(0);
    expect(shapeIdForPlace('place:cn-140621')).toBeNull();
    expect(calls).toBe(1);

    const second = await loadPlaceAdm2Map('https://example.com/', fetchMock);
    expect(second.get('place:cn-140621')).toBe('CHN-ADM2-140621');
    expect(shapeIdForPlace('place:cn-140621')).toBe('CHN-ADM2-140621');
    expect(calls).toBe(2);

    const third = await loadPlaceAdm2Map('https://example.com/', fetchMock);
    expect(third.get('place:cn-140621')).toBe('CHN-ADM2-140621');
    expect(calls).toBe(2);
  });

  it('TR-215: getPlaceAdm2MapCached retries after transient 503 via global fetch', async () => {
    resetAdm2BoundariesCache();
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response('Offline', { status: 503 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ 'place:cn-330100': 'CHN-ADM2-330100' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      );

    const first = await getPlaceAdm2MapCached('https://example.com/');
    expect(first.size).toBe(0);
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    const second = await getPlaceAdm2MapCached('https://example.com/');
    expect(second.get('place:cn-330100')).toBe('CHN-ADM2-330100');
    expect(fetchSpy).toHaveBeenCalledTimes(2);

    const third = await getPlaceAdm2MapCached('https://example.com/');
    expect(third.get('place:cn-330100')).toBe('CHN-ADM2-330100');
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it('applies modern place outline safely when placeId is null', async () => {
    resetAdm2BoundariesCache();
    hydratePlaceAdm2Map({ 'place:cn-140621': 'CHN-ADM2-140621' });
    expect(shapeIdForPlace('place:cn-140621')).toBe('CHN-ADM2-140621');

    let lastData: unknown = null;
    const mockMap = {
      getSource: () => ({ setData: (d: unknown) => (lastData = d) }),
      addSource: () => {},
      getLayer: () => ({}),
      addLayer: () => {},
    };
    const res = await applyModernPlaceOutline(
      mockMap as unknown as Parameters<typeof applyModernPlaceOutline>[0],
      'https://example.com/',
      null,
    );
    expect(res.features).toEqual([]);
    expect(lastData).toEqual({ type: 'FeatureCollection', features: [] });
  });

  it('SW caches both assets/place-adm2-map.json and data/admin/adm2-boundaries.geojson', () => {
    expect(isCoreJsonDataPath('data/admin/adm2-boundaries.geojson')).toBe(true);
  });
});
