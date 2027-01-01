import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  attachPopStateSync,
  buildClearCompareSearch,
  buildClearStorySearch,
  buildCompareSearch,
  buildExploreSearch,
  buildOpenLessonSearch,
  buildStorySessionSearch,
  replaceLocationSearch,
  resolveActiveLessonId,
  resolveCompareUrlInit,
  resolveUrlEntitySyncAction,
  type HistoryLocationTarget,
  type PopStateWindowLike,
} from '@/app/useAppUrlSync';
import { parseDeepLinkIntent } from '@/app/deep-link-intent';
import {
  buildLessonModeSearch,
  buildRouteSearch,
  buildStoryEntrySearch,
} from '@/app/mode-search-builders';
import type { YearClampInfo } from '@/map/url';

function createMockHistoryTarget(initial: { pathname?: string; search?: string; hash?: string }): {
  target: HistoryLocationTarget;
  calls: string[];
} {
  const calls: string[] = [];
  const location = {
    pathname: initial.pathname ?? '/china-history-map/',
    search: initial.search ?? '',
    hash: initial.hash ?? '',
  };
  const history = {
    replaceState: vi.fn((_data: unknown, _unused: string, url?: string | URL | null) => {
      const next = String(url ?? '');
      calls.push(next);
      const parsed = new URL(next, 'https://example.test');
      location.pathname = parsed.pathname;
      location.search = parsed.search;
      location.hash = parsed.hash;
    }),
  };
  return {
    target: {
      location: location as unknown as Location,
      history: history as unknown as History,
    },
    calls,
  };
}

class MockPopStateWindow implements PopStateWindowLike {
  location = { search: '' };
  private listeners = new Set<() => void>();

  addEventListener(_type: 'popstate', listener: () => void): void {
    this.listeners.add(listener);
  }

  removeEventListener(_type: 'popstate', listener: () => void): void {
    this.listeners.delete(listener);
  }

  dispatchPopState(nextSearch: string): void {
    this.location.search = nextSearch;
    for (const listener of Array.from(this.listeners)) {
      listener();
    }
  }

  get listenerCount(): number {
    return this.listeners.size;
  }
}

describe('TR-209 P2-5: replaceLocationSearch unified history.replaceState', () => {
  it('writes pathname + search + hash and skips redundant writes when unchanged', () => {
    const { target, calls } = createMockHistoryTarget({
      pathname: '/china-history-map/',
      search: '?t=1111',
      hash: '#map',
    });

    expect(replaceLocationSearch('?t=1111', target)).toBe(false);
    expect(calls).toHaveLength(0);

    expect(replaceLocationSearch('?t=1142&m=compare', target)).toBe(true);
    expect(calls).toEqual(['/china-history-map/?t=1142&m=compare#map']);

    // Normalizes missing leading '?'
    expect(replaceLocationSearch('t=1142&m=compare', target)).toBe(false);
    expect(calls).toHaveLength(1);

    // Clearing search preserves pathname and hash
    expect(replaceLocationSearch('', target)).toBe(true);
    expect(calls).toEqual(['/china-history-map/?t=1142&m=compare#map', '/china-history-map/#map']);
  });
});

describe('TR-209 P2-5: URL mode search builders', () => {
  it('builds explore / story / compare / route / lesson queries while preserving unrelated params', () => {
    const base = '?t=1111&c=114.3,34.8&z=7&entity=unit:hvd_kaifeng';

    const cmp = buildCompareSearch(base, { yearA: 955, yearB: 1111, cmp: 'diff', pos: 0.5 });
    expect(cmp).toContain('m=compare');
    expect(cmp).toContain('t=955');
    expect(cmp).toContain('tB=1111');
    expect(cmp).toContain('cmp=diff');
    expect(cmp).toContain('pos=0.5');
    expect(cmp).toContain('entity=unit:hvd_kaifeng');

    const clearedCmp = buildClearCompareSearch(cmp);
    expect(clearedCmp).not.toContain('m=');
    expect(clearedCmp).not.toContain('tB=');
    expect(clearedCmp).not.toContain('cmp=');
    expect(clearedCmp).not.toContain('pos=');
    expect(clearedCmp).toContain('t=955');

    const story = buildStorySessionSearch(base, 'bian-river', 2);
    expect(story).toContain('m=story');
    expect(story).toContain('story=bian-river');
    expect(story).toContain('ch=2');

    const clearedStory = buildClearStorySearch(story);
    expect(clearedStory).not.toContain('m=');
    expect(clearedStory).not.toContain('story=');
    expect(clearedStory).not.toContain('ch=');

    const routeDesktop = buildRouteSearch(`${story}&tB=1142&cmp=swipe&pos=0.5`, true);
    expect(routeDesktop).toContain('m=route');
    expect(routeDesktop).not.toContain('story=');
    expect(routeDesktop).not.toContain('tB=');

    const routeMobile = buildRouteSearch('?t=1111', false);
    expect(routeMobile).toBe('?t=1111&m=route');

    const storyEntry = buildStoryEntrySearch('?t=1111&m=route&rf=a&rt=b&rmode=foot&ry=1111');
    expect(storyEntry).toContain('m=story');
    expect(storyEntry).not.toContain('rf=');
    expect(storyEntry).not.toContain('rt=');

    const explore = buildExploreSearch(`${routeDesktop}&rf=a&rt=b&rmode=water&ry=1111`);
    expect(explore).not.toContain('m=');
    expect(explore).not.toContain('rf=');
    expect(explore).not.toContain('story=');
    expect(explore).not.toContain('tB=');
    expect(explore).toContain('t=1111');
    expect(explore).toContain('entity=unit:hvd_kaifeng');

    const lessonDesktop = buildLessonModeSearch('?t=1111&m=story&story=bian-river&ch=1', true);
    expect(lessonDesktop).toBe('?t=1111');
    const lessonMobile = buildLessonModeSearch('?t=1111&m=route', false);
    expect(lessonMobile).toBe('?t=1111');
  });
});

describe('TR-209 P2-5: attachPopStateSync & URL entity close guard', () => {
  it('increments urlEpoch, refreshes yearClampNotice, and cleans up listener on unmount', () => {
    const win = new MockPopStateWindow();
    let epoch = 0;
    const followCalls: boolean[] = [];
    const clampHistory: Array<YearClampInfo | null> = [];

    const detach = attachPopStateSync(win, {
      onFollowLessonUrl: (f) => followCalls.push(f),
      onYearClampNotice: (info) => clampHistory.push(info),
      onBumpUrlEpoch: () => {
        epoch += 1;
      },
    });

    expect(win.listenerCount).toBe(1);

    win.dispatchPopState('?t=800&entity=unit:hvd_kaifeng');
    expect(epoch).toBe(1);
    expect(followCalls).toEqual([true]);
    expect(clampHistory).toEqual([{ requestedYear: 800, clampedYear: 907 }]);

    win.dispatchPopState('?t=1111');
    expect(epoch).toBe(2);
    expect(clampHistory).toEqual([{ requestedYear: 800, clampedYear: 907 }, null]);

    // Popstate back to URL without entity= closes URL-opened EntityPanel
    expect(
      resolveUrlEntitySyncAction({ urlEntityId: null, epochChanged: true, entityOpen: true }),
    ).toEqual({ type: 'close' });
    // Map-click opened EntityPanel (no epoch change) stays open
    expect(
      resolveUrlEntitySyncAction({ urlEntityId: null, epochChanged: false, entityOpen: true }),
    ).toEqual({ type: 'noop' });

    detach();
    expect(win.listenerCount).toBe(0);
    win.dispatchPopState('?t=1500');
    expect(epoch).toBe(2);
  });
});

describe('TR-209 P2-5: parseDeepLinkIntent & App.tsx modularization invariants', () => {
  const baseHref = 'https://liudicsu.github.io/china-history-map/';

  it('parses entity, story, compare (viewport-normalized), and out-of-range year deep links', () => {
    const entityIntent = parseDeepLinkIntent(
      '?t=800&entity=unit:hvd_hangzhou&c=120.15,30.25&z=9',
      baseHref,
      false,
    );
    expect(entityIntent.nextYear).toBe(907);
    expect(entityIntent.yearClampNotice).toEqual({ requestedYear: 800, clampedYear: 907 });
    expect(entityIntent.nextEntity).toBe('unit:hvd_hangzhou');
    expect(entityIntent.hasCamera).toBe(true);
    expect(entityIntent.nextView).toEqual({ center: [120.15, 30.25], zoom: 9 });

    const invalidYearIntent = parseDeepLinkIntent('?t=abc', baseHref, false);
    expect(invalidYearIntent.nextYear).toBe(1111);
    expect(invalidYearIntent.yearClampNotice).toBeNull();

    const compareDesktop = parseDeepLinkIntent(
      '?m=compare&t=955&tB=1111&cmp=diff&pos=0.4',
      baseHref,
      false,
    );
    expect(compareDesktop.compareParams).toEqual({
      yearA: 955,
      yearB: 1111,
      cmp: 'diff',
      pos: 0.4,
    });

    const compareMobile = parseDeepLinkIntent(
      '?m=compare&t=955&tB=1111&cmp=side&pos=0.4',
      baseHref,
      true,
    );
    expect(compareMobile.compareParams?.cmp).toBe('swipe');

    const storyIntent = parseDeepLinkIntent('?m=story&story=bian-river&ch=3', baseHref, false);
    expect(storyIntent.nextMode).toBe('story');
    expect(storyIntent.nextStory).toBe('bian-river');
    expect(storyIntent.nextChapter).toBe(3);
  });

  it('TR-213 P1-3: buildOpenLessonSearch clears mutually exclusive compare/story/route params', () => {
    const fromCompare = buildOpenLessonSearch(
      '?m=compare&t=1111&tB=1142&cmp=swipe&pos=0.4',
      'chenqiao-960',
    );
    expect(fromCompare).toContain('lesson=chenqiao-960');
    expect(fromCompare).not.toContain('m=');
    expect(fromCompare).not.toContain('tB=');
    expect(fromCompare).not.toContain('cmp=');
    expect(fromCompare).not.toContain('pos=');

    const fromStory = buildOpenLessonSearch(
      '?m=story&story=bian-river&ch=2&t=1000',
      'mieliao-1125',
    );
    expect(fromStory).toContain('lesson=mieliao-1125');
    expect(fromStory).not.toContain('m=');
    expect(fromStory).not.toContain('story=');
    expect(fromStory).not.toContain('ch=');

    const fromRoute = buildOpenLessonSearch(
      '?m=route&rf=unit:a&rt=unit:b&rmode=foot&ry=1111',
      'jingkang-1127',
    );
    expect(fromRoute).toContain('lesson=jingkang-1127');
    expect(fromRoute).not.toContain('m=');
    expect(fromRoute).not.toContain('rf=');
    expect(fromRoute).not.toContain('rt=');
  });

  it('TR-213 P1-3: resolveCompareUrlInit normalizes cmp=side to swipe on mobile viewports', () => {
    const mobileInit = resolveCompareUrlInit('?m=compare&t=955&tB=1111&cmp=side&pos=0.4', true);
    expect(mobileInit).toEqual({ yearA: 955, yearB: 1111, cmp: 'swipe', pos: 0.4 });

    const desktopInit = resolveCompareUrlInit('?m=compare&t=955&tB=1111&cmp=side&pos=0.4', false);
    expect(desktopInit).toEqual({ yearA: 955, yearB: 1111, cmp: 'side', pos: 0.4 });
  });

  it('TR-213 P1-3: resolveActiveLessonId prevents dual panel mount when URL has both m= and lesson=', () => {
    expect(resolveActiveLessonId(true, 'chenqiao-960', null, 'compare')).toBeNull();
    expect(resolveActiveLessonId(true, 'chenqiao-960', null, 'story')).toBeNull();
    expect(resolveActiveLessonId(true, 'chenqiao-960', null, 'route')).toBeNull();
    expect(resolveActiveLessonId(true, 'chenqiao-960', null, null)).toBe('chenqiao-960');
    expect(resolveActiveLessonId(true, 'chenqiao-960', null, 'place')).toBe('chenqiao-960');
    expect(resolveActiveLessonId(true, 'chenqiao-960', null, 'period')).toBe('chenqiao-960');
    expect(resolveActiveLessonId(false, null, 'chenqiao-960', null)).toBe('chenqiao-960');
  });

  it('keeps App.tsx concise (<= 600 lines) with zero raw window.history.replaceState calls', () => {
    const appSrc = readFileSync(join(process.cwd(), 'src/app/App.tsx'), 'utf8');
    const lineCount = appSrc.split('\n').length;
    expect(lineCount).toBeLessThanOrEqual(600);
    expect(appSrc).not.toContain('window.history.replaceState');
  });
});
