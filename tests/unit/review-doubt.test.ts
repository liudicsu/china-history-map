import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildReviewDoubtBundle } from '../../scripts/build/review-doubt';
import { ROOT_DIR } from '../../scripts/lib/io';
import {
  findDoubtForEntity,
  findDoubtForStoryChapter,
  findDoubtsForStory,
  getDoubtDisplayText,
  indexReviewDoubt,
  loadReviewDoubt,
  resetReviewDoubtCacheForTest,
  type ReviewDoubtItem,
} from '@/data/review-doubt';
import { DoubtBadge } from '@/app/DoubtBadge';
import { StoryEmptyPanel } from '@/modes/story/StoryEmptyPanel';
import { loadStories as loadStoriesClient } from '@/modes/story/load';
import { CaoyunPanel } from '@/map/caoyun/CaoyunPanel';
import { ProfileControl } from '@/map/profile/ProfileControl';
import { TerritoryLegend } from '@/map/TerritoryLegend';
import type { TerritoryIndex } from '@/map/territory';
import { WallJinPanel } from '@/map/walls/panel';
import { StoryPanel } from '@/modes/story/StoryPanel';
import { EntityPanel } from '@/panels/EntityPanel';
import type { UnitIndex } from '@/map/unit-index';
import { createLookupStore } from '@/workers/lookup-query';
import type { Story } from '../../schema/story';

afterEach(() => {
  resetReviewDoubtCacheForTest();
  vi.restoreAllMocks();
});

describe('TR-198 P1-3 — review-doubt.json extraction & UI indicators', () => {
  it('extracts exactly 27 doubt entries from review/*.json deterministically within a few KB', () => {
    const bundle = buildReviewDoubtBundle(ROOT_DIR);
    expect(bundle.version).toBe(1);
    expect(bundle.count).toBe(27);
    expect(bundle.items).toHaveLength(27);

    // Deterministically sorted by entityId
    const ids = bundle.items.map((item) => item.entityId);
    expect(ids).toEqual([...ids].sort((a, b) => a.localeCompare(b)));

    // Type distribution matches the 27 doubt entries
    const byType = new Map<string, number>();
    for (const item of bundle.items) {
      expect(item.rationale.length).toBeGreaterThan(0);
      byType.set(item.type, (byType.get(item.type) ?? 0) + 1);
    }
    expect(Object.fromEntries([...byType.entries()].sort())).toEqual({
      pass: 4,
      regime: 1,
      'story-chapter': 6,
      'territory-piece': 6,
      wall: 3,
      water: 4,
      work: 3,
    });

    // Payload stays compact (a few KB)
    const rawBytes = Buffer.byteLength(JSON.stringify(bundle, null, 2), 'utf8');
    expect(rawBytes).toBeLessThan(10 * 1024);
  });

  it('degrades silently to empty map when fetch returns 404 or rejects', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 404,
      }),
    );
    const map404 = await loadReviewDoubt('/china-history-map/');
    expect(map404.size).toBe(0);

    resetReviewDoubtCacheForTest();
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    const mapOffline = await loadReviewDoubt('/china-history-map/');
    expect(mapOffline.size).toBe(0);
  });

  it('indexes and queries entity, story, and chapter doubt records accurately', () => {
    const map = indexReviewDoubt({
      version: 1,
      count: 2,
      items: [
        {
          entityId: 'story:bian-river:abandoned-after-1128',
          type: 'story',
          rationale: '缺 quote.text',
        },
        { entityId: 'wall:jin-jiehao-central', type: 'wall', rationale: 'dynastyGuess 未复核' },
      ],
    });
    expect(findDoubtForEntity(map, 'wall:jin-jiehao-central')?.rationale).toBe(
      'dynastyGuess 未复核',
    );
    expect(findDoubtForEntity(map, 'unit:hvd_40079')).toBeNull();
    expect(findDoubtForStoryChapter(map, 'bian-river', 'abandoned-after-1128')?.rationale).toBe(
      '缺 quote.text',
    );
    expect(findDoubtForStoryChapter(map, 'bian-river', 'xiande-context')).toBeNull();
    expect(findDoubtsForStory(map, 'bian-river')).toHaveLength(1);
    expect(findDoubtsForStory(map, 'clean-story')).toHaveLength(0);
  });

  it('renders DoubtBadge in EntityPanel only when entityId is in doubtMap (positive & negative)', () => {
    const unitIndex: UnitIndex = {
      schema: 'unit-index/1',
      units: {
        'unit:hvd_40079': {
          name: '钱塘县',
          level: 'county',
          vf: 907,
          vt: 1369,
          seat: { lng: 120.15, lat: 30.25 },
          parents: [],
        },
      },
      places: {},
    };
    const store = createLookupStore(unitIndex, []);

    const doubtMap = new Map<string, ReviewDoubtItem>([
      [
        'unit:hvd_40079',
        { entityId: 'unit:hvd_40079', type: 'place', rationale: '测试存疑说明。' },
      ],
    ]);

    const doubtHtml = renderToStaticMarkup(
      createElement(EntityPanel, {
        entityId: 'unit:hvd_40079',
        year: 1111,
        store,
        onClose: () => {},
        doubtMap,
      }),
    );
    expect(doubtHtml).toContain('data-testid="review-doubt-badge"');
    expect(doubtHtml).toContain('待复核 / 存疑');
    expect(doubtHtml).toContain('测试存疑说明。');

    const passHtml = renderToStaticMarkup(
      createElement(EntityPanel, {
        entityId: 'unit:hvd_40079',
        year: 1111,
        store,
        onClose: () => {},
        doubtMap: new Map(),
      }),
    );
    expect(passHtml).not.toContain('data-testid="review-doubt-badge"');
    expect(passHtml).not.toContain('待复核 / 存疑');
  });

  it('renders DoubtBadge in StoryPanel only for doubt chapters and never for pass chapters', () => {
    const story: Story = {
      id: 'bian-river',
      title: '汴河：北宋的命脉',
      aiGenerated: true,
      chapters: [
        {
          id: 'xiande-context',
          t: 959,
          title: '后周显德',
          text: '已核章节正文。',
          camera: { center: [114.3, 34.8], zoom: 6 },
        },
        {
          id: 'abandoned-after-1128',
          t: 1128,
          title: '南渡之后',
          text: '存疑章节正文。',
          camera: { center: [114.3, 34.8], zoom: 6 },
        },
      ],
    };

    const doubtMap = new Map<string, ReviewDoubtItem>([
      [
        'story:bian-river:abandoned-after-1128',
        {
          entityId: 'story:bian-river:abandoned-after-1128',
          type: 'story',
          rationale: '本章无 quote.text 可核；诚实存疑。',
        },
      ],
    ]);

    const html = renderToStaticMarkup(createElement(StoryPanel, { story, doubtMap }));
    expect(html).toContain('data-testid="story-doubt-summary"');
    expect(html).toContain('本专题含 1 章待复核内容');
    expect(html.match(/data-testid="review-doubt-badge"/g)?.length).toBe(1);
    expect(html).toContain('本章无 quote.text 可核；诚实存疑。');

    const cleanHtml = renderToStaticMarkup(
      createElement(StoryPanel, { story, doubtMap: new Map() }),
    );
    expect(cleanHtml).not.toContain('data-testid="story-doubt-summary"');
    expect(cleanHtml).not.toContain('data-testid="review-doubt-badge"');
  });

  it('renders DoubtBadge in WallJinPanel for doubt wall segments and not for pass ones', () => {
    const wall = {
      id: 'wall:jin-jiehao-central',
      type: 'wall' as const,
      geomRef: { pkg: 'osm' as const, fid: 1 },
      name: '金界壕中段',
      period: 'jin' as const,
      builder: '金',
      builtFrom: 1192,
      context: ['防蒙古'],
      remains: 'partial' as const,
    };
    const doubtMap = new Map<string, ReviewDoubtItem>([
      [
        'wall:jin-jiehao-central',
        { entityId: 'wall:jin-jiehao-central', type: 'wall', rationale: 'dynastyGuess 尚未复核。' },
      ],
    ]);

    const doubtHtml = renderToStaticMarkup(
      createElement(WallJinPanel, { wall, onClose: () => {}, doubtMap }),
    );
    expect(doubtHtml).toContain('data-testid="review-doubt-badge"');
    expect(doubtHtml).toContain('dynastyGuess 尚未复核。');

    const passHtml = renderToStaticMarkup(
      createElement(WallJinPanel, { wall, onClose: () => {}, doubtMap: new Map() }),
    );
    expect(passHtml).not.toContain('data-testid="review-doubt-badge"');
  });
  it('renders DoubtBadge in TerritoryLegend for regime, territory-piece, and active water/work geoms (positive & negative)', () => {
    const index: TerritoryIndex = {
      schema: 'territory-hand/1',
      range: [907, 1369],
      pieces: [
        {
          id: 'piece:northern-song-chgis-1000',
          regimeId: 'regime:northern-song',
          vf: 1000,
          vt: 1000,
        },
        {
          id: 'piece:northern-song-pass-1001',
          regimeId: 'regime:northern-song',
          vf: 1001,
          vt: 1001,
        },
      ],
      missing: [{ regimeId: 'regime:guge', from: 950, to: 1630, fids: [] }],
      capitals: [],
      tribal: [],
      regimes: [
        { id: 'regime:northern-song', name: '北宋', start: 960, end: 1127 },
        { id: 'regime:guge', name: '古格', start: 950, end: 1630 },
      ],
    };

    const doubtMap = new Map<string, ReviewDoubtItem>([
      [
        'regime:guge',
        { entityId: 'regime:guge', type: 'regime', rationale: '古格无可核验冻结原文引文。' },
      ],
      [
        'piece:northern-song-chgis-1000',
        {
          entityId: 'piece:northern-song-chgis-1000',
          type: 'territory-piece',
          rationale: 'CHGIS 北宋 1000 几何切片无冻结原文引文。',
        },
      ],
      [
        'water:tai-hu:1000-modern-proxy',
        {
          entityId: 'water:tai-hu:1000-modern-proxy',
          type: 'water',
          rationale: '太湖今岸代理几何无冻结原文引文。',
        },
      ],
      [
        'water:yellow-river:1060-ergu-dongliu',
        {
          entityId: 'water:yellow-river:1060-ergu-dongliu',
          type: 'water',
          rationale: '二股东流河道无冻结原文引文。',
        },
      ],
    ]);

    // Positive: year 1000 has regime:guge + piece:northern-song-chgis-1000 + active water doubts
    const doubtHtml = renderToStaticMarkup(
      createElement(TerritoryLegend, {
        index,
        year: 1000,
        activeGeomIds: ['water:tai-hu:1000-modern-proxy', 'water:yellow-river:1060-ergu-dongliu'],
        doubtMap,
      }),
    );
    expect(doubtHtml).toContain('data-entity-id="regime:guge"');
    expect(doubtHtml).toContain('古格无可核验冻结原文引文。');
    expect(doubtHtml).toContain('data-testid="territory-legend-piece-doubts"');
    expect(doubtHtml).toContain('data-entity-id="piece:northern-song-chgis-1000"');
    expect(doubtHtml).toContain('data-testid="territory-legend-geom-doubts"');
    expect(doubtHtml).toContain('data-entity-id="water:tai-hu:1000-modern-proxy"');
    expect(doubtHtml).toContain('data-entity-id="water:yellow-river:1060-ergu-dongliu"');

    // Negative: year 1001 with empty doubtMap renders zero doubt indicators
    const passHtml = renderToStaticMarkup(
      createElement(TerritoryLegend, {
        index,
        year: 1001,
        activeGeomIds: ['water:subei-coast:fan-gong-di-11c'],
        doubtMap: new Map(),
      }),
    );
    expect(passHtml).not.toContain('data-testid="review-doubt-badge"');
    expect(passHtml).not.toContain('territory-legend-piece-doubts');
    expect(passHtml).not.toContain('territory-legend-geom-doubts');
  });

  it('renders DoubtBadge in ProfileControl for doubt passes (pass:jianmen/juyong/tongguan/yanmen) and not for pass items', () => {
    const doubtMap = new Map<string, ReviewDoubtItem>([
      [
        'pass:jianmen',
        {
          entityId: 'pass:jianmen',
          type: 'pass',
          rationale: '剑门关钉点取自社区坐标，无可核验冻结原文引文。',
        },
      ],
    ]);

    const doubtHtml = renderToStaticMarkup(
      createElement(ProfileControl, {
        active: true,
        vertexCount: 2,
        series: null,
        hoverT: null,
        busy: false,
        error: null,
        onToggle: () => {},
        onClear: () => {},
        onHoverT: () => {},
        selectedPass: { id: 'pass:jianmen', name: '剑门关' },
        doubtMap,
      }),
    );
    expect(doubtHtml).toContain('data-testid="review-doubt-badge"');
    expect(doubtHtml).toContain('data-entity-id="pass:jianmen"');
    expect(doubtHtml).toContain('剑门关钉点取自社区坐标');

    const cleanHtml = renderToStaticMarkup(
      createElement(ProfileControl, {
        active: false,
        vertexCount: 0,
        series: null,
        hoverT: null,
        busy: false,
        error: null,
        onToggle: () => {},
        onClear: () => {},
        onHoverT: () => {},
        selectedPass: null,
        doubtMap,
      }),
    );
    expect(cleanHtml).not.toContain('data-testid="review-doubt-badge"');
  });

  it('renders DoubtBadge in CaoyunPanel and StoryPanel for doubt works (work:bian-he / zhen-yang-chu-si-locks / jiangnan-canal)', () => {
    const doubtMap = new Map<string, ReviewDoubtItem>([
      [
        'work:bian-he',
        { entityId: 'work:bian-he', type: 'work', rationale: '汴河存在无法核验引文。' },
      ],
      [
        'work:zhen-yang-chu-si-locks',
        {
          entityId: 'work:zhen-yang-chu-si-locks',
          type: 'work',
          rationale: '真扬楚泗船闸无冻结原文引文。',
        },
      ],
      [
        'work:jiangnan-canal',
        { entityId: 'work:jiangnan-canal', type: 'work', rationale: '江南运河无冻结原文引文。' },
      ],
    ]);

    const caoyunHtml = renderToStaticMarkup(
      createElement(CaoyunPanel, {
        resolution: {
          requestedYear: 1007,
          status: 'observed',
          activeObservation: null,
          nearestObservation: null,
          thinDashed: false,
          lineWidthPx: 6,
          particleCount: 10,
          transportMode: 'canal',
          color: '#c89b3c',
          dataYearLabel: '1007 年',
          statusNote: '北宋汴河漕运活跃。',
          speedBadge: '示意速度',
          speedNotice: '仅示意流向。',
        },
        series: [],
        legendSteps: [],
        detailOpen: false,
        onToggleDetail: () => {},
        onClose: () => {},
        doubtMap,
      }),
    );
    expect(caoyunHtml).toContain('data-entity-id="work:bian-he"');
    expect(caoyunHtml).toContain('data-entity-id="work:zhen-yang-chu-si-locks"');

    const cleanCaoyunHtml = renderToStaticMarkup(
      createElement(CaoyunPanel, {
        resolution: {
          requestedYear: 1007,
          status: 'observed',
          activeObservation: null,
          nearestObservation: null,
          thinDashed: false,
          lineWidthPx: 6,
          particleCount: 10,
          transportMode: 'canal',
          color: '#c89b3c',
          dataYearLabel: '1007 年',
          statusNote: '北宋汴河漕运活跃。',
          speedBadge: '示意速度',
          speedNotice: '仅示意流向。',
        },
        series: [],
        legendSteps: [],
        detailOpen: false,
        onToggleDetail: () => {},
        onClose: () => {},
        doubtMap: new Map(),
      }),
    );
    expect(cleanCaoyunHtml).not.toContain('data-testid="review-doubt-badge"');

    // StoryPanel also surfaces shown work:jiangnan-canal doubt
    const canalStory: Story = {
      id: 'canal-demo',
      title: '运河专题',
      aiGenerated: true,
      chapters: [
        {
          id: 'ch-jiangnan',
          t: 1000,
          title: '江南运河',
          text: '展示江南运河。',
          camera: { center: [120, 31], zoom: 7 },
          show: ['work:jiangnan-canal'],
        },
      ],
    };
    const storyHtml = renderToStaticMarkup(
      createElement(StoryPanel, { story: canalStory, doubtMap }),
    );
    expect(storyHtml).toContain('data-entity-id="work:jiangnan-canal"');
    expect(storyHtml).toContain('江南运河无冻结原文引文。');
  });

  it('deduplicates shared work:bian-he DoubtBadge across 7 chapters in StoryPanel while keeping chapter-unique doubts (TR-199)', () => {
    const doubtMap = new Map<string, ReviewDoubtItem>([
      [
        'work:bian-he',
        { entityId: 'work:bian-he', type: 'work', rationale: '汴河存在无法核验引文。' },
      ],
      [
        'work:zhen-yang-chu-si-locks',
        {
          entityId: 'work:zhen-yang-chu-si-locks',
          type: 'work',
          rationale: '真扬楚泗船闸无冻结原文引文。',
        },
      ],
      [
        'story:bian-river:abandoned-after-1128',
        {
          entityId: 'story:bian-river:abandoned-after-1128',
          type: 'story-chapter',
          rationale: '本章无 quote.text 可核；诚实存疑。',
        },
      ],
    ]);

    const bianStory: Story = {
      id: 'bian-river',
      title: '汴河漕运',
      aiGenerated: true,
      chapters: Array.from({ length: 7 }, (_, idx) => ({
        id: idx === 6 ? 'abandoned-after-1128' : `ch-${idx + 1}`,
        t: 960 + idx * 25,
        title: `第 ${idx + 1} 章`,
        text: '汴河章节正文。',
        camera: { center: [116.2, 34.0] as [number, number], zoom: 7 },
        show: idx === 2 ? ['work:bian-he', 'work:zhen-yang-chu-si-locks'] : ['work:bian-he'],
      })),
    };

    const html = renderToStaticMarkup(createElement(StoryPanel, { story: bianStory, doubtMap }));
    expect(html).toContain('data-testid="story-shared-doubts"');
    expect(html.match(/data-entity-id="work:bian-he"/g)?.length).toBe(1);
    expect(html.match(/data-entity-id="work:zhen-yang-chu-si-locks"/g)?.length).toBe(1);
    expect(html.match(/data-entity-id="story:bian-river:abandoned-after-1128"/g)?.length).toBe(1);
  });

  it('TR-213 P1-4: all 27 built doubt items have reader-friendly userNote free of internal jargon', () => {
    const bundle = buildReviewDoubtBundle();
    expect(bundle.count).toBe(27);
    const jargonRe =
      /quote\.text|OPEN_ISSUES|dynastyGuess|reviewed\s*=|osmium|无\s*fail|TR-\d+|battles|doubt|ODbL|本票|Geofabrik|greatwallarchive/i;
    for (const item of bundle.items) {
      const note = item.userNote ?? '';
      expect(note.trim().length, item.entityId).toBeGreaterThanOrEqual(12);
      expect(note, item.entityId).not.toMatch(jargonRe);
      expect(getDoubtDisplayText(item)).toBe(note);
    }

    const badgeHtml = renderToStaticMarkup(createElement(DoubtBadge, { item: bundle.items[0]! }));
    const visibleText = badgeHtml.replace(/<[^>]+>/g, '');
    expect(visibleText).toContain(bundle.items[0]!.userNote ?? '');
    expect(visibleText).not.toMatch(jargonRe);
  });

  it('TR-213 P1-4: StoryPanel/StoryEmptyPanel/story load copy hides internal debug and CLI tokens', async () => {
    const emptyHtml = renderToStaticMarkup(
      createElement(StoryEmptyPanel, { onSelectExample: () => {}, onClose: () => {} }),
    );
    expect(emptyHtml).not.toContain('MVP');
    expect(emptyHtml).toContain('精选专题');

    const storyHtml = renderToStaticMarkup(
      createElement(StoryPanel, {
        story: {
          id: 'bian-river',
          title: '汴河',
          chapters: [
            {
              id: 'ch1',
              title: '第一章',
              t: 1000,
              camera: { center: [114.3, 34.8], zoom: 6 },
              text: '正文',
              show: ['work:bian-he'],
              dim: [],
              animate: [{ entity: 'work:bian-he', kind: 'pulse' }],
              sources: [{ id: 'songshi-wikisource', license: 'CC0-1.0' }],
            },
          ],
        },
        onClose: () => {},
        doubtMap: new Map(),
      }),
    );
    expect(storyHtml).not.toContain('编排：');
    expect(storyHtml).not.toContain('animate');

    await expect(
      loadStoriesClient('https://example.com/', async () => {
        throw new Error('offline');
      }),
    ).rejects.toThrow(/请稍后刷新重试/);
    await expect(
      loadStoriesClient('https://example.com/', async () => {
        throw new Error('offline');
      }),
    ).rejects.not.toThrow(/npm run data:build/);
  });
});
