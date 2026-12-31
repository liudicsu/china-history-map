import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildReviewDoubtBundle } from '../../scripts/build/review-doubt';
import { ROOT_DIR } from '../../scripts/lib/io';
import {
  findDoubtForEntity,
  findDoubtForStoryChapter,
  findDoubtsForStory,
  indexReviewDoubt,
  loadReviewDoubt,
  resetReviewDoubtCacheForTest,
  type ReviewDoubtItem,
} from '@/data/review-doubt';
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
});
