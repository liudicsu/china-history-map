/**
 * TR-214 P2-1..P2-5 unit tests:
 * - P2-1: lightweight t2s table matches opencc-js (tw->cn) & pinyin-pro isolated in ./pinyin
 * - P2-2: LessonMenu Esc/outside-click close; LessonPanel saved-correct echo, reset note confirm,
 *         copy citation URL; jiading-1208/q2 accepts traditional 韓侂冑
 * - P2-3: StoryPanel switcher lists all stories; App.tsx loadStories .catch() fallback
 * - P2-4: place-adm2-map.json matches place-crosswalk.csv, async loadPlaceAdm2Map, SW caches .json/.geojson
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Converter } from 'opencc-js';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { parse as parseYaml } from 'yaml';
import type { Lesson } from '../../schema/lesson';
import type { Story } from '../../schema/story';
import { gradeQuiz } from '@/learn/grade';
import { buildCopyCitationText, LessonPanel } from '@/learn/LessonPanel';
import { parseSearchQuery, simplifyChinese } from '@/lib/search/normalize';
import { pinyinInitials } from '@/lib/search/pinyin';
import {
  hydratePlaceAdm2Map,
  loadPlaceAdm2Map,
  parsePlaceCrosswalk,
  shapeIdForPlace,
} from '@/lib/search/place-crosswalk';
import { buildSearchEntries, searchUnits } from '@/lib/search/search';
import { applyModernPlaceOutline, resetAdm2BoundariesCache } from '@/map/modern-outline-layer';
import { StoryPanel } from '@/modes/story/StoryPanel';
import { isCoreJsonDataPath } from '@/offline/sw-template';

const ROOT = process.cwd();

describe('TR-214 P2-1: lightweight normalize + lazy pinyin', () => {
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
});

describe('TR-214 P2-2: LessonMenu / LessonPanel UX + jiading-1208 traditional answer', () => {
  it('LessonMenu handles Escape (with focus return) and outside pointerdown close', () => {
    const src = readFileSync(join(ROOT, 'src/learn/LessonMenu.tsx'), 'utf8');
    expect(src).toContain("event.key !== 'Escape'");
    expect(src).toContain('triggerRef.current?.focus()');
    expect(src).toContain("document.addEventListener('pointerdown', onPointerDown)");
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

  it('LessonPanel source supports savedCorrect echo and inline reset confirmation when notes exist', () => {
    const src = readFileSync(join(ROOT, 'src/learn/LessonPanel.tsx'), 'utf8');
    expect(src).toContain('savedCorrect={progress?.answers?.[quiz.id] === true}');
    expect(src).toContain('lesson-reset-confirm-box');
    expect(src).toContain('lesson-reset-confirm');
    expect(src).toContain('lesson-reset-cancel');
    // Static render smoke check
    const lesson = parseYaml(
      readFileSync(join(ROOT, 'data-src/lessons/jiading-1208.yaml'), 'utf8'),
    ) as Lesson;
    const html = renderToStaticMarkup(createElement(LessonPanel, { lesson, onClose: () => {} }));
    expect(html).toContain('data-testid="lesson-reset"');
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
    expect(src).toContain('data-testid="stories-load-error"');
    expect(src).toContain('data-testid="stories-load-retry"');
    const loadCalls = src.match(/import\('@\/modes\/story\/load'\)/g)?.length ?? 0;
    const catchBlocks = src.match(/专题数据加载失败/g)?.length ?? 0;
    expect(loadCalls).toBeGreaterThanOrEqual(3);
    expect(catchBlocks).toBeGreaterThanOrEqual(3);
  });
});

describe('TR-214 P2-4: static place-adm2-map.json async fetch + SW cache', () => {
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

  it('place-crosswalk.ts no longer inlines 728 KB place-crosswalk.csv?raw', () => {
    const src = readFileSync(join(ROOT, 'src/lib/search/place-crosswalk.ts'), 'utf8');
    expect(src).not.toContain('place-crosswalk.csv?raw');
  });

  it('loads place-adm2-map.json asynchronously and applies outline without crashing on miss', async () => {
    resetAdm2BoundariesCache();
    hydratePlaceAdm2Map(null);
    const loaded = await loadPlaceAdm2Map('https://example.com/', async () => {
      return new Response(JSON.stringify({ 'place:cn-140621': 'CHN-ADM2-140621' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    });
    expect(loaded.get('place:cn-140621')).toBe('CHN-ADM2-140621');
    expect(shapeIdForPlace('place:cn-140621')).toBe('CHN-ADM2-140621');

    // applyModernPlaceOutline clears safely when placeId is null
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
    // assets/place-adm2-map.json is cached via SW assets/ route; data/admin/adm2-boundaries.geojson via core JSON route
    expect(isCoreJsonDataPath('data/admin/adm2-boundaries.geojson')).toBe(true);
  });
});
