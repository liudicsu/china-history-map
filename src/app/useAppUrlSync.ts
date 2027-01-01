import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  parseChapterParam,
  parseCompareBYearParam,
  parseComparePosParam,
  parseCompareSubModeParam,
  parseEntityParam,
  parseLessonParam,
  parseModeParam,
  parseStoryParam,
  parseViewParams,
  parseYearClampInfo,
  parseYearParam,
  replaceEntityInLocation,
  replaceLessonInLocation,
  resolveUrlEntitySyncAction,
  withCompareParams,
  withLessonParam,
  withModeParam,
  withRouteParams,
  withStoryParams,
  withYearParam,
  type AppMode,
  type CompareSubMode,
  type ViewParams,
  type YearClampInfo,
} from '@/map/url';
import { normalizeCompareSubModeForViewport } from '@/mobile/viewport';
import { useCompareSession } from '@/modes/compare/store';
import { useStorySession } from '@/modes/story/store';
import type { TryExample } from '@/onboarding/examples';
import { useEntityPanel } from '@/store/entity-panel';
import { useMapCommands } from '@/store/map-commands';
import { useMobileUi } from '@/store/mobile-ui';
import type { Lesson } from '../../schema/lesson';
import type { Story } from '../../schema/story';

export { parseYearClampInfo, resolveUrlEntitySyncAction };

export interface PopStateWindowLike {
  location: { search: string };
  addEventListener(type: 'popstate', listener: () => void): void;
  removeEventListener(type: 'popstate', listener: () => void): void;
}

export function attachPopStateSync(
  win: PopStateWindowLike,
  callbacks: {
    onFollowLessonUrl: (follow: boolean) => void;
    onYearClampNotice: (info: YearClampInfo | null) => void;
    onBumpUrlEpoch: () => void;
  },
): () => void {
  const onPop = () => {
    callbacks.onFollowLessonUrl(true);
    callbacks.onYearClampNotice(parseYearClampInfo(win.location.search));
    callbacks.onBumpUrlEpoch();
  };
  win.addEventListener('popstate', onPop);
  return () => win.removeEventListener('popstate', onPop);
}

export type HistoryLocationTarget = Pick<Window, 'location' | 'history'>;

/**
 * 统一收口 window.history.replaceState 写回，避免无变化重复写入并保留 pathname/hash。
 */
export function replaceLocationSearch(
  search: string,
  win: HistoryLocationTarget = window,
): boolean {
  const normalized = search === '' || search.startsWith('?') ? search : `?${search}`;
  if (normalized === win.location.search) {
    return false;
  }
  win.history.replaceState(null, '', `${win.location.pathname}${normalized}${win.location.hash}`);
  return true;
}

export function buildExploreSearch(currentSearch: string): string {
  return withRouteParams(
    withCompareParams(withStoryParams(withModeParam(currentSearch, null), null, null), {
      tB: null,
      cmp: null,
      pos: null,
    }),
    { rf: null, rt: null, rmode: null, ry: null },
  );
}

export function buildStoryEntrySearch(currentSearch: string): string {
  return withRouteParams(
    withCompareParams(withStoryParams(withModeParam(currentSearch, 'story'), null, null), {
      tB: null,
      cmp: null,
      pos: null,
    }),
    { rf: null, rt: null, rmode: null, ry: null },
  );
}

export function buildStorySessionSearch(
  currentSearch: string,
  storyId: string,
  chapter: number,
): string {
  return withStoryParams(withModeParam(currentSearch, 'story'), storyId, chapter);
}

export function buildClearStorySearch(currentSearch: string): string {
  return withStoryParams(withModeParam(currentSearch, null), null, null);
}

export function buildCompareSearch(
  currentSearch: string,
  params: { yearA?: number; yearB: number; cmp: CompareSubMode; pos: number },
): string {
  let search = withModeParam(currentSearch, 'compare');
  if (params.yearA !== undefined) {
    search = withYearParam(search, params.yearA);
  }
  return withCompareParams(search, {
    tB: params.yearB,
    cmp: params.cmp,
    pos: params.pos,
  });
}

export function buildClearCompareSearch(currentSearch: string): string {
  return withCompareParams(withModeParam(currentSearch, null), {
    tB: null,
    cmp: null,
    pos: null,
  });
}

export function buildRouteSearch(currentSearch: string, clearOtherModes = true): string {
  if (!clearOtherModes) {
    return withModeParam(currentSearch, 'route');
  }
  return withCompareParams(withStoryParams(withModeParam(currentSearch, 'route'), null, null), {
    tB: null,
    cmp: null,
    pos: null,
  });
}

export function buildLessonModeSearch(currentSearch: string, clearOtherModes = false): string {
  if (!clearOtherModes) {
    return withModeParam(currentSearch, null);
  }
  return buildExploreSearch(currentSearch);
}

/** 打开课程时清除对比/专题/路线等互斥模式参数，并写入 lesson=<id>。 */
export function buildOpenLessonSearch(currentSearch: string, lessonId: string): string {
  return withLessonParam(buildExploreSearch(currentSearch), lessonId);
}

/** 初载或 popstate 进入对比模式时按视口归一子模式（移动端禁止并排 side）。 */
export function resolveCompareUrlInit(
  search: string,
  isMobile: boolean,
): { yearA: number; yearB: number; cmp: CompareSubMode; pos: number } {
  const yearA = parseYearParam(search);
  return {
    yearA,
    yearB: parseCompareBYearParam(search, yearA),
    cmp: normalizeCompareSubModeForViewport(parseCompareSubModeParam(search), isMobile),
    pos: parseComparePosParam(search),
  };
}

/** 会挂载独立面板、与课程面板互斥的 URL 模式。place / period 不挂载此类面板，不抑制课程。 */
const EXCLUSIVE_LESSON_MODES: ReadonlySet<AppMode> = new Set(['compare', 'story', 'route']);

/** 互斥解析当前激活课程：URL 同时携带 m=compare|story|route 与 lesson= 时，以 m= 模式优先，避免双面板叠层。 */
export function resolveActiveLessonId(
  followLessonUrl: boolean,
  urlLessonId: string | null,
  activeId: string | null,
  urlMode: AppMode | null,
): string | null {
  if (followLessonUrl) {
    return urlMode !== null && EXCLUSIVE_LESSON_MODES.has(urlMode) ? null : urlLessonId;
  }
  return activeId;
}

export interface DeepLinkIntent {
  nextSearch: string;
  nextMode: AppMode | null;
  nextYear: number;
  nextView: ViewParams;
  hasCamera: boolean;
  nextEntity: string | null;
  nextStory: string | null;
  nextChapter: number | null;
  yearClampNotice: YearClampInfo | null;
  compareParams: {
    yearA: number;
    yearB: number;
    cmp: CompareSubMode;
    pos: number;
  } | null;
}

export function parseDeepLinkIntent(
  href: string,
  baseHref: string,
  isMobile: boolean,
): DeepLinkIntent {
  const nextUrl = new URL(href, baseHref);
  const nextSearch = nextUrl.search;
  const nextMode = parseModeParam(nextSearch);
  const nextYear = parseYearParam(nextSearch);
  const nextView = parseViewParams(nextSearch);
  const hasCamera = nextSearch.includes('c=');
  const nextEntity = parseEntityParam(nextSearch);
  const nextStory = parseStoryParam(nextSearch);
  const nextChapter = parseChapterParam(nextSearch);
  const yearClampNotice = parseYearClampInfo(nextSearch);
  const compareParams =
    nextMode === 'compare'
      ? {
          yearA: nextYear,
          yearB: parseCompareBYearParam(nextSearch, nextYear),
          cmp: normalizeCompareSubModeForViewport(parseCompareSubModeParam(nextSearch), isMobile),
          pos: parseComparePosParam(nextSearch),
        }
      : null;

  return {
    nextSearch,
    nextMode,
    nextYear,
    nextView,
    hasCamera,
    nextEntity,
    nextStory,
    nextChapter,
    yearClampNotice,
    compareParams,
  };
}

export interface UseAppUrlSyncOptions {
  lessons: readonly Lesson[];
  stories: readonly Story[];
  isMobile: boolean;
}

export function useAppUrlSync({ lessons, stories, isMobile }: UseAppUrlSyncOptions) {
  /** false 后以用户开关课为准；popstate 时再回到跟随 URL。 */
  const [followLessonUrl, setFollowLessonUrl] = useState(true);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [urlEpoch, setUrlEpoch] = useState(0);
  const [yearClampNotice, setYearClampNotice] = useState<YearClampInfo | null>(() =>
    parseYearClampInfo(window.location.search),
  );
  const lastEntityUrlEpochRef = useRef(0);
  /** 仅在浏览器前进/后退（popstate）时递增，用于区分对比模式内的外部 URL 切换。 */
  const [popEpoch, setPopEpoch] = useState(0);
  const lastComparePopEpochRef = useRef(0);
  /** popstate 已切换对比 URL、但 store 尚未同步时为 true，阻止旧状态写回覆盖新 URL。 */
  const pendingComparePopSyncRef = useRef(false);

  const openStorySession = useStorySession((s) => s.openStory);
  const storySessionId = useStorySession((s) => s.storyId);
  const storySessionChapter = useStorySession((s) => s.chapter);
  const closeStorySession = useStorySession((s) => s.closeStory);
  const compareActive = useCompareSession((s) => s.active);
  const compareYearA = useCompareSession((s) => s.yearA);
  const compareYearB = useCompareSession((s) => s.yearB);
  const compareCmp = useCompareSession((s) => s.cmp);
  const comparePos = useCompareSession((s) => s.pos);
  const openCompare = useCompareSession((s) => s.open);
  const closeCompare = useCompareSession((s) => s.close);
  const openEntity = useEntityPanel((s) => s.openEntity);
  const closeEntity = useEntityPanel((s) => s.close);
  const setMobileDrawerSnap = useMobileUi((s) => s.setDrawerSnap);

  const knownLessonIds = useMemo(() => new Set(lessons.map((lesson) => lesson.id)), [lessons]);
  const urlLessonId = useMemo(() => {
    void urlEpoch;
    return parseLessonParam(window.location.search, knownLessonIds);
  }, [knownLessonIds, urlEpoch]);
  const urlEntityId = useMemo(() => {
    void urlEpoch;
    return parseEntityParam(window.location.search);
  }, [urlEpoch]);
  const knownStoryIds = useMemo(() => new Set(stories.map((story) => story.id)), [stories]);
  const urlMode = useMemo(() => {
    void urlEpoch;
    return parseModeParam(window.location.search);
  }, [urlEpoch]);
  const urlStoryId = useMemo(() => {
    void urlEpoch;
    return parseStoryParam(
      window.location.search,
      knownStoryIds.size > 0 ? knownStoryIds : undefined,
    );
  }, [knownStoryIds, urlEpoch]);
  const urlChapter = useMemo(() => {
    void urlEpoch;
    return parseChapterParam(window.location.search);
  }, [urlEpoch]);

  const resolvedActiveId = resolveActiveLessonId(followLessonUrl, urlLessonId, activeId, urlMode);

  const bumpUrlEpoch = useCallback(() => {
    setUrlEpoch((value) => value + 1);
  }, []);

  const replaceSearchAndBump = useCallback((search: string) => {
    replaceLocationSearch(search);
    setUrlEpoch((value) => value + 1);
  }, []);

  const dismissYearClampNotice = useCallback(() => {
    setYearClampNotice(null);
  }, []);

  useEffect(
    () =>
      attachPopStateSync(window, {
        onFollowLessonUrl: setFollowLessonUrl,
        onYearClampNotice: setYearClampNotice,
        onBumpUrlEpoch: () => {
          bumpUrlEpoch();
          setPopEpoch((value) => value + 1);
        },
      }),
    [bumpUrlEpoch],
  );

  useEffect(() => {
    const epochChanged = urlEpoch !== lastEntityUrlEpochRef.current;
    lastEntityUrlEpochRef.current = urlEpoch;
    const action = resolveUrlEntitySyncAction({
      urlEntityId,
      epochChanged,
      entityOpen: useEntityPanel.getState().open,
    });
    if (action.type === 'open') {
      openEntity(action.entityId);
      if (isMobile) setMobileDrawerSnap('half');
    } else if (action.type === 'close') {
      closeEntity();
    }
  }, [urlEntityId, urlEpoch, openEntity, closeEntity, isMobile, setMobileDrawerSnap]);

  useEffect(() => {
    if (urlMode === 'story' && urlStoryId) {
      openStorySession(urlStoryId, urlChapter ?? 1);
      return;
    }
    if ((urlMode !== 'story' || !urlStoryId) && storySessionId) {
      closeStorySession();
    }
  }, [urlMode, urlStoryId, urlChapter, openStorySession, closeStorySession, storySessionId]);

  useEffect(() => {
    const popChanged = popEpoch !== lastComparePopEpochRef.current;
    lastComparePopEpochRef.current = popEpoch;
    if (urlMode === 'compare') {
      // Open once from URL; do not re-parse after MapView year sync (would clobber A with B).
      // 例外：浏览器前进/后退（popstate）切换到另一组对比参数时，按新 URL 重新同步。
      if (compareActive && !popChanged) return;
      const init = resolveCompareUrlInit(window.location.search, isMobile);
      if (compareActive) {
        const current = useCompareSession.getState();
        const same =
          current.yearA === init.yearA &&
          current.yearB === init.yearB &&
          current.cmp === init.cmp &&
          current.pos === init.pos;
        // 参数完全一致时 store 不会变化，无需挂起写回。
        pendingComparePopSyncRef.current = !same;
        if (same) return;
      }
      openCompare(init);
    } else if (compareActive) {
      pendingComparePopSyncRef.current = false;
      closeCompare();
    }
  }, [urlMode, openCompare, closeCompare, compareActive, urlEpoch, popEpoch, isMobile]);

  useEffect(() => {
    if (!compareActive) return;
    if (pendingComparePopSyncRef.current) {
      const init = resolveCompareUrlInit(window.location.search, isMobile);
      const synced =
        init.yearA === compareYearA &&
        init.yearB === compareYearB &&
        init.cmp === compareCmp &&
        init.pos === comparePos;
      // store 仍是 popstate 之前的旧值：不要把旧状态写回地址栏。
      if (!synced) return;
      pendingComparePopSyncRef.current = false;
    }
    replaceLocationSearch(
      buildCompareSearch(window.location.search, {
        yearA: compareYearA,
        yearB: compareYearB,
        cmp: compareCmp,
        pos: comparePos,
      }),
    );
  }, [compareActive, compareYearA, compareYearB, compareCmp, comparePos, isMobile]);

  useEffect(() => {
    if (!storySessionId) return;
    replaceLocationSearch(
      buildStorySessionSearch(window.location.search, storySessionId, storySessionChapter),
    );
  }, [storySessionId, storySessionChapter]);

  const openLesson = useCallback(
    (id: string) => {
      if (compareActive) closeCompare();
      if (storySessionId) closeStorySession();
      setFollowLessonUrl(false);
      setActiveId(id);
      replaceSearchAndBump(buildOpenLessonSearch(window.location.search, id));
    },
    [compareActive, closeCompare, storySessionId, closeStorySession, replaceSearchAndBump],
  );

  const closeLesson = useCallback(() => {
    setFollowLessonUrl(false);
    setActiveId(null);
    replaceLessonInLocation(null);
  }, []);

  const handleCloseEntity = useCallback(() => {
    closeEntity();
    replaceEntityInLocation(null);
  }, [closeEntity]);

  const handleOpenEntity = useCallback(
    (id: string) => {
      openEntity(id);
      replaceEntityInLocation(id);
    },
    [openEntity],
  );

  const closeStoryAndClearUrl = useCallback(() => {
    closeStorySession();
    replaceSearchAndBump(buildClearStorySearch(window.location.search));
  }, [closeStorySession, replaceSearchAndBump]);

  const closeStoryEmptyAndClearUrl = useCallback(() => {
    replaceSearchAndBump(buildClearStorySearch(window.location.search));
  }, [replaceSearchAndBump]);

  const closeCompareAndClearUrl = useCallback(() => {
    closeCompare();
    replaceSearchAndBump(buildClearCompareSearch(window.location.search));
  }, [closeCompare, replaceSearchAndBump]);

  const applyDeepLink = useCallback(
    (example: TryExample) => {
      const intent = parseDeepLinkIntent(example.href, window.location.href, isMobile);
      replaceLocationSearch(intent.nextSearch);

      setFollowLessonUrl(false);
      setActiveId(null);
      setYearClampNotice(intent.yearClampNotice);

      if (intent.nextMode !== 'compare' && compareActive) closeCompare();
      if (intent.nextMode !== 'story' && storySessionId) closeStorySession();

      if (intent.nextMode === 'story' && intent.nextStory) {
        openStorySession(intent.nextStory, intent.nextChapter ?? 1);
      } else if (intent.nextMode === 'compare' && intent.compareParams) {
        openCompare(intent.compareParams);
        if (intent.hasCamera) {
          useMapCommands.getState().go({ camera: intent.nextView });
        }
      } else if (intent.nextEntity) {
        useMapCommands.getState().go({
          year: intent.nextYear,
          focusUnit: {
            unitId: intent.nextEntity,
            flyTo: intent.hasCamera ? intent.nextView : undefined,
          },
        });
        openEntity(intent.nextEntity);
        if (isMobile) setMobileDrawerSnap('half');
      } else {
        useMapCommands.getState().go({
          year: intent.nextYear,
          camera: intent.hasCamera ? intent.nextView : undefined,
        });
      }

      setUrlEpoch((n) => n + 1);
    },
    [
      compareActive,
      closeCompare,
      storySessionId,
      closeStorySession,
      openStorySession,
      openCompare,
      openEntity,
      isMobile,
      setMobileDrawerSnap,
    ],
  );

  return {
    urlEpoch,
    bumpUrlEpoch,
    replaceSearchAndBump,
    yearClampNotice,
    dismissYearClampNotice,
    urlMode,
    urlStoryId,
    urlChapter,
    urlEntityId,
    urlLessonId,
    resolvedActiveId,
    openLesson,
    closeLesson,
    handleOpenEntity,
    handleCloseEntity,
    closeStoryAndClearUrl,
    closeStoryEmptyAndClearUrl,
    closeCompareAndClearUrl,
    applyDeepLink,
  };
}
