import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AiNotice } from '@/app/AiNotice';
import { ErrorBoundary } from '@/app/ErrorBoundary';
import { createRetryableLazy } from '@/app/retryable-lazy';
import { OfflineBanner } from '@/offline/OfflineBanner';
import { SwUpdateNotice } from '@/offline/SwUpdateNotice';
import { YearClampNotice } from '@/app/YearClampNotice';
const LessonMenu = createRetryableLazy(() =>
  import('@/learn/LessonMenu').then((m) => ({ default: m.LessonMenu })),
);
const LessonPanel = createRetryableLazy(() =>
  import('@/learn/LessonPanel').then((m) => ({ default: m.LessonPanel })),
);
const MapView = createRetryableLazy(() =>
  import('@/map/MapView').then((m) => ({ default: m.MapView })),
);
const SearchPalette = createRetryableLazy(() =>
  import('@/search/SearchPalette').then((m) => ({ default: m.SearchPalette })),
);
const PlaceTreePanel = createRetryableLazy(() =>
  import('@/search/PlaceTreePanel').then((m) => ({ default: m.PlaceTreePanel })),
);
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
  resolveUrlEntitySyncAction,
  parseYearParam,
  replaceEntityInLocation,
  replaceLessonInLocation,
  replaceYearInLocation,
  withCompareParams,
  withModeParam,
  withRouteParams,
  withStoryParams,
  withYearParam,
} from '@/map/url';
import { useCompareSession } from '@/modes/compare/store';
const CompareShell = createRetryableLazy(() =>
  import('@/modes/compare/CompareShell').then((m) => ({ default: m.CompareShell })),
);
const StoryPanel = createRetryableLazy(() =>
  import('@/modes/story/StoryPanel').then((m) => ({ default: m.StoryPanel })),
);
const StoryEmptyPanel = createRetryableLazy(() =>
  import('@/modes/story/StoryEmptyPanel').then((m) => ({ default: m.StoryEmptyPanel })),
);
const RoutePanel = createRetryableLazy(() =>
  import('@/modes/route/RoutePanel').then((m) => ({ default: m.RoutePanel })),
);
import { useStorySession } from '@/modes/story/store';
import type { Story } from '../../schema/story';
const EntityPanel = createRetryableLazy(() =>
  import('@/panels/EntityPanel').then((m) => ({ default: m.EntityPanel })),
);
import type { SearchHit } from '@/lib/search/types';
const PriceCardPanel = createRetryableLazy(() =>
  import('@/price/PriceCardPanel').then((m) => ({ default: m.PriceCardPanel })),
);
import { useChartDock } from '@/store/chart-dock';
import { useEntityPanel } from '@/store/entity-panel';
import { usePriceCard } from '@/store/price-card';
import { useMapCommands } from '@/store/map-commands';
import { useShortcuts } from '@/store/shortcuts';
import { useTableViews } from '@/store/table-views';
const ShortcutHelpOverlay = createRetryableLazy(() => import('@/shortcuts/ShortcutHelpOverlay'));
const TableViewsPanel = createRetryableLazy(() => import('@/a11y/TableViewsPanel'));
import {
  isEditableTarget,
  resolveNextEscClose,
  resolveShortcut,
  stepKeyframeYear,
  stepStoryChapter,
  stepYearClamped,
  type ShortcutModeId,
} from '@/shortcuts/model';
import { clearUnitIndexCache, loadUnitIndex, type UnitIndex } from '@/map/unit-index';
import type { LookupStore } from '@/workers/lookup-types';
import type { Lesson } from '../../schema/lesson';
import '@/learn/learn.css';
import '@/search/search.css';
import '@/mobile/mobile.css';
const MobileBottomDrawer = createRetryableLazy(() =>
  import('@/mobile/MobileBottomDrawer').then((m) => ({ default: m.MobileBottomDrawer })),
);
const MobileHeaderTools = createRetryableLazy(() =>
  import('@/mobile/MobileHeaderTools').then((m) => ({ default: m.MobileHeaderTools })),
);
import { normalizeCompareSubModeForViewport, type MobileAppMode } from '@/mobile/layout-model';
import { useIsMobile } from '@/mobile/useIsMobile';
import { useMobileUi } from '@/store/mobile-ui';
const OnboardingBubble = createRetryableLazy(() =>
  import('@/onboarding/OnboardingBubble').then((m) => ({ default: m.OnboardingBubble })),
);
import { TryExamples } from '@/onboarding/TryExamples';
import type { TryExample } from '@/onboarding/examples';
import {
  createInitialOnboardingState,
  getCurrentOnboardingStep,
  nextOnboardingStep,
  ONBOARDING_DEMO_HANGZHOU,
  ONBOARDING_DEMO_STORY_ID,
  ONBOARDING_DEMO_YEAR,
  prevOnboardingStep,
  skipOnboarding,
  type OnboardingStepId,
} from '@/onboarding/model';

const DESKTOP_MODE_OPTIONS: ReadonlyArray<{
  id: 'explore' | 'story' | 'compare' | 'route';
  label: string;
}> = [
  { id: 'explore', label: '探索' },
  { id: 'story', label: '专题' },
  { id: 'compare', label: '对比' },
  { id: 'route', label: '路线' },
];

export default function App() {
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [loadingLessons, setLoadingLessons] = useState(true);
  const [lessonError, setLessonError] = useState<string | null>(null);
  const [lessonRequest, setLessonRequest] = useState(0);
  /** false 后以用户开关课为准；popstate 时再回到跟随 URL。 */
  const [followLessonUrl, setFollowLessonUrl] = useState(true);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [urlEpoch, setUrlEpoch] = useState(0);
  const [yearClampNotice, setYearClampNotice] = useState(() =>
    parseYearClampInfo(window.location.search),
  );
  const [lookupStore, setLookupStore] = useState<LookupStore | null>(null);
  const [unitIndex, setUnitIndex] = useState<UnitIndex | null>(null);
  const [unitIndexLoading, setUnitIndexLoading] = useState(true);
  const [unitIndexError, setUnitIndexError] = useState<string | null>(null);
  const [indexRequest, setIndexRequest] = useState(0);
  const lastEntityUrlEpochRef = useRef(0);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchEpoch, setSearchEpoch] = useState(0);
  const [stories, setStories] = useState<Story[]>([]);
  const [onboarding, setOnboarding] = useState(() => createInitialOnboardingState());
  const priceCardOpen = usePriceCard((s) => s.open);
  const togglePriceCard = usePriceCard((s) => s.toggleCard);
  const helpOpen = useShortcuts((s) => s.helpOpen);
  const setHelpOpen = useShortcuts((s) => s.setHelpOpen);
  const toggleHelp = useShortcuts((s) => s.toggleHelp);
  const tableViewsOpen = useTableViews((s) => s.open);
  const toggleTableViews = useTableViews((s) => s.toggleOpen);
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
  const modernPlaceId = useMapCommands((s) => s.modernPlaceId);
  const entityId = useEntityPanel((s) => s.entityId);
  const entityOpen = useEntityPanel((s) => s.open);
  const openEntity = useEntityPanel((s) => s.openEntity);
  const closeEntity = useEntityPanel((s) => s.close);
  const mapYear = useMapCommands((s) => s.year);
  const isMobile = useIsMobile();
  const mobilePlaceTreeOpen = useMobileUi((s) => s.placeTreeOpen);
  const mobileLongPress = useMobileUi((s) => s.longPress);
  const setMobilePlaceTreeOpen = useMobileUi((s) => s.setPlaceTreeOpen);
  const setMobileDrawerSnap = useMobileUi((s) => s.setDrawerSnap);
  const mobileMapActions = useMobileUi((s) => s.mapActions);
  const baseHref = useMemo(
    () => new URL(import.meta.env.BASE_URL, window.location.origin).href,
    [],
  );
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
  const resolvedActiveId = followLessonUrl ? urlLessonId : activeId;
  const year = mapYear ?? 1111;

  useEffect(() => {
    let cancelled = false;
    void import('@/learn/progress').then(({ hydrateLearnState, installLearnFlushHooks }) => {
      if (cancelled) return;
      installLearnFlushHooks();
      void hydrateLearnState();
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    void import('@/learn/load')
      .then(({ loadLessons }) => loadLessons(baseHref))
      .then((loaded) => {
        if (!cancelled) setLessons(loaded);
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setLessons([]);
          setLessonError(error instanceof Error ? error.message : '课程加载失败，请重试。');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingLessons(false);
      });
    return () => {
      cancelled = true;
    };
  }, [baseHref, lessonRequest]);

  useEffect(() => {
    let cancelled = false;
    void import('@/modes/story/load')
      .then(({ loadStories }) => loadStories(baseHref))
      .then((loaded) => {
        if (!cancelled) setStories(loaded);
      })
      .catch(() => {
        // Honest empty: stories.json is a build artifact; engine still unit-tested from yaml.
        if (!cancelled) setStories([]);
      });
    return () => {
      cancelled = true;
    };
  }, [baseHref]);

  useEffect(() => {
    let cancelled = false;
    void import('@/panels/load-lookup-store')
      .then(({ loadLookupStore }) => loadLookupStore(baseHref))
      .then((store) => {
        if (!cancelled) setLookupStore(store);
      })
      .catch(() => {
        if (!cancelled) setLookupStore(null);
      });
    return () => {
      cancelled = true;
    };
  }, [baseHref, indexRequest]);

  useEffect(() => {
    let cancelled = false;
    void loadUnitIndex(baseHref)
      .then((idx) => {
        if (cancelled) return;
        setUnitIndex(idx);
        if (!idx) {
          setUnitIndexError('政区索引加载失败，请检查网络后重试。');
        }
      })
      .catch(() => {
        if (cancelled) return;
        setUnitIndex(null);
        setUnitIndexError('政区索引加载失败，请检查网络后重试。');
      })
      .finally(() => {
        if (!cancelled) setUnitIndexLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [baseHref, indexRequest]);

  const handleRetryIndexes = useCallback(() => {
    clearUnitIndexCache(baseHref);
    void import('@/panels/load-lookup-store')
      .then(({ clearLookupStoreCache }) => clearLookupStoreCache(baseHref))
      .catch(() => undefined);
    setUnitIndexLoading(true);
    setUnitIndexError(null);
    setIndexRequest((n) => n + 1);
  }, [baseHref]);

  useEffect(() => {
    const onPop = () => {
      setFollowLessonUrl(true);
      setYearClampNotice(parseYearClampInfo(window.location.search));
      setUrlEpoch((value) => value + 1);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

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
    if (urlMode === 'compare') {
      // Open once from URL; do not re-parse after MapView year sync (would clobber A with B).
      if (compareActive) return;
      const yearA = parseYearParam(window.location.search);
      openCompare({
        yearA,
        yearB: parseCompareBYearParam(window.location.search, yearA),
        cmp: parseCompareSubModeParam(window.location.search),
        pos: parseComparePosParam(window.location.search),
      });
    } else if (compareActive) {
      closeCompare();
    }
  }, [urlMode, openCompare, closeCompare, compareActive, urlEpoch]);

  useEffect(() => {
    if (!compareActive) return;
    let search = withModeParam(window.location.search, 'compare');
    search = withYearParam(search, compareYearA);
    search = withCompareParams(search, {
      tB: compareYearB,
      cmp: compareCmp,
      pos: comparePos,
    });
    window.history.replaceState(
      null,
      '',
      `${window.location.pathname}${search}${window.location.hash}`,
    );
  }, [compareActive, compareYearA, compareYearB, compareCmp, comparePos]);

  useEffect(() => {
    if (!storySessionId) return;
    let search = withModeParam(window.location.search, 'story');
    search = withStoryParams(search, storySessionId, storySessionChapter);
    window.history.replaceState(
      null,
      '',
      `${window.location.pathname}${search}${window.location.hash}`,
    );
  }, [storySessionId, storySessionChapter]);

  const openLesson = (id: string) => {
    setFollowLessonUrl(false);
    setActiveId(id);
    replaceLessonInLocation(id);
  };

  const closeLesson = () => {
    setFollowLessonUrl(false);
    setActiveId(null);
    replaceLessonInLocation(null);
  };

  const handleCloseEntity = () => {
    closeEntity();
    replaceEntityInLocation(null);
  };

  const handleOpenEntity = (id: string) => {
    openEntity(id);
    replaceEntityInLocation(id);
  };

  const active = lessons.find((lesson) => lesson.id === resolvedActiveId) ?? null;

  const handleSearchSelect = (hit: SearchHit) => {
    const camera = hit.seat
      ? { center: [hit.seat.lng, hit.seat.lat] as [number, number], zoom: 8 }
      : undefined;
    useMapCommands.getState().go({
      focusUnit: {
        unitId: hit.unitId,
        flyTo: camera,
        modernPlaceId: hit.placeId,
      },
    });
  };

  const handleTreeSelect = (placeId: string) => {
    const y = year;
    if (!unitIndex) return;
    void import('@/lib/search/resolve-place').then(({ resolveModernPlaceSelection }) => {
      const resolved = resolveModernPlaceSelection(unitIndex, placeId, y, {
        store: lookupStore,
      });
      useMapCommands.getState().setModernPlaceId(placeId);
      if (resolved.unitId) {
        const camera = resolved.seat
          ? { center: [resolved.seat.lng, resolved.seat.lat] as [number, number], zoom: 9 }
          : undefined;
        useMapCommands.getState().go({
          focusUnit: {
            unitId: resolved.unitId,
            flyTo: camera,
            modernPlaceId: placeId,
          },
        });
        return;
      }
      // Honest: seat known but no PIP unit — still fly, no invented unit.
      if (resolved.seat && !useMapCommands.getState().lockPlace) {
        useMapCommands.getState().go({
          camera: { center: [resolved.seat.lng, resolved.seat.lat], zoom: 9 },
        });
      }
    });
  };

  const applyDeepLink = useCallback(
    (example: TryExample) => {
      const nextUrl = new URL(example.href, window.location.href);
      const nextSearch = nextUrl.search;
      window.history.replaceState(
        null,
        '',
        `${window.location.pathname}${nextSearch}${window.location.hash}`,
      );

      const nextMode = parseModeParam(nextSearch);
      const nextYear = parseYearParam(nextSearch);
      const nextView = parseViewParams(nextSearch);
      const nextEntity = parseEntityParam(nextSearch);
      const nextStory = parseStoryParam(nextSearch);
      const nextChapter = parseChapterParam(nextSearch);

      setFollowLessonUrl(false);
      setActiveId(null);
      setYearClampNotice(parseYearClampInfo(nextSearch));

      if (nextMode !== 'compare' && compareActive) closeCompare();
      if (nextMode !== 'story' && storySessionId) closeStorySession();

      if (nextMode === 'story' && nextStory) {
        openStorySession(nextStory, nextChapter ?? 1);
      } else if (nextMode === 'compare') {
        const yearB = parseCompareBYearParam(nextSearch, nextYear);
        const cmp = normalizeCompareSubModeForViewport(
          parseCompareSubModeParam(nextSearch),
          isMobile,
        );
        openCompare({
          yearA: nextYear,
          yearB,
          cmp,
          pos: parseComparePosParam(nextSearch),
        });
        if (nextSearch.includes('c=')) {
          useMapCommands.getState().go({ camera: nextView });
        }
      } else if (nextEntity) {
        useMapCommands.getState().go({
          year: nextYear,
          focusUnit: {
            unitId: nextEntity,
            flyTo: nextSearch.includes('c=') ? nextView : undefined,
          },
        });
        openEntity(nextEntity);
        if (isMobile) setMobileDrawerSnap('half');
      } else {
        useMapCommands.getState().go({
          year: nextYear,
          camera: nextSearch.includes('c=') ? nextView : undefined,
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

  const currentMobileMode: MobileAppMode = compareActive
    ? 'compare'
    : urlMode === 'story'
      ? 'story'
      : urlMode === 'route'
        ? 'route'
        : active
          ? 'lesson'
          : 'explore';

  const currentDesktopMode: 'explore' | 'story' | 'compare' | 'route' = compareActive
    ? 'compare'
    : urlMode === 'story'
      ? 'story'
      : urlMode === 'route'
        ? 'route'
        : 'explore';

  const handleDesktopModeChange = (nextMode: 'explore' | 'story' | 'compare' | 'route') => {
    if (nextMode === 'explore') {
      closeLesson();
      if (compareActive) closeCompare();
      if (storySessionId) closeStorySession();
      const search = withRouteParams(
        withCompareParams(
          withStoryParams(withModeParam(window.location.search, null), null, null),
          { tB: null, cmp: null, pos: null },
        ),
        { rf: null, rt: null, rmode: null, ry: null },
      );
      window.history.replaceState(
        null,
        '',
        `${window.location.pathname}${search}${window.location.hash}`,
      );
      setUrlEpoch((n) => n + 1);
      return;
    }

    if (nextMode === 'story') {
      closeLesson();
      if (compareActive) closeCompare();
      if (storySessionId) closeStorySession();
      const search = withRouteParams(
        withCompareParams(
          withStoryParams(withModeParam(window.location.search, 'story'), null, null),
          { tB: null, cmp: null, pos: null },
        ),
        { rf: null, rt: null, rmode: null, ry: null },
      );
      window.history.replaceState(
        null,
        '',
        `${window.location.pathname}${search}${window.location.hash}`,
      );
      setUrlEpoch((n) => n + 1);
      return;
    }

    if (nextMode === 'compare') {
      closeLesson();
      if (storySessionId) closeStorySession();
      const yearA = year;
      const yearB = yearA === 1111 ? 1142 : 1111;
      openCompare({ yearA, yearB, cmp: 'swipe', pos: 0.5 });
      const search = withCompareParams(withModeParam(window.location.search, 'compare'), {
        tB: yearB,
        cmp: 'swipe',
        pos: 0.5,
      });
      window.history.replaceState(
        null,
        '',
        `${window.location.pathname}${search}${window.location.hash}`,
      );
      setUrlEpoch((n) => n + 1);
      return;
    }

    if (nextMode === 'route') {
      closeLesson();
      if (compareActive) closeCompare();
      if (storySessionId) closeStorySession();
      const search = withCompareParams(
        withStoryParams(withModeParam(window.location.search, 'route'), null, null),
        { tB: null, cmp: null, pos: null },
      );
      window.history.replaceState(
        null,
        '',
        `${window.location.pathname}${search}${window.location.hash}`,
      );
      setUrlEpoch((n) => n + 1);
    }
  };

  const handleMobileModeChange = (nextMode: MobileAppMode) => {
    if (nextMode === 'explore') {
      closeLesson();
      if (compareActive) closeCompare();
      if (storySessionId) closeStorySession();
      const search = withRouteParams(
        withCompareParams(
          withStoryParams(withModeParam(window.location.search, null), null, null),
          { tB: null, cmp: null, pos: null },
        ),
        { rf: null, rt: null, rmode: null, ry: null },
      );
      window.history.replaceState(
        null,
        '',
        `${window.location.pathname}${search}${window.location.hash}`,
      );
      setUrlEpoch((n) => n + 1);
      return;
    }

    if (nextMode === 'compare') {
      closeLesson();
      if (storySessionId) closeStorySession();
      const yearA = year;
      const yearB = yearA === 1111 ? 1142 : 1111;
      openCompare({ yearA, yearB, cmp: 'swipe', pos: 0.5 });
      const search = withCompareParams(withModeParam(window.location.search, 'compare'), {
        tB: yearB,
        cmp: 'swipe',
        pos: 0.5,
      });
      window.history.replaceState(
        null,
        '',
        `${window.location.pathname}${search}${window.location.hash}`,
      );
      setUrlEpoch((n) => n + 1);
      return;
    }

    if (nextMode === 'story') {
      closeLesson();
      if (compareActive) closeCompare();
      const activateStory = (firstStory: Story | undefined) => {
        if (!firstStory) return;
        openStorySession(firstStory.id, 1);
        const search = withStoryParams(
          withModeParam(window.location.search, 'story'),
          firstStory.id,
          1,
        );
        window.history.replaceState(
          null,
          '',
          `${window.location.pathname}${search}${window.location.hash}`,
        );
        setUrlEpoch((n) => n + 1);
      };
      if (stories[0]) {
        activateStory(stories[0]);
      } else {
        void import('@/modes/story/load')
          .then(({ loadStories }) => loadStories(baseHref))
          .then((loaded) => {
            setStories(loaded);
            activateStory(loaded[0]);
          });
      }
      return;
    }

    if (nextMode === 'route') {
      closeLesson();
      if (compareActive) closeCompare();
      if (storySessionId) closeStorySession();
      const search = withModeParam(window.location.search, 'route');
      window.history.replaceState(
        null,
        '',
        `${window.location.pathname}${search}${window.location.hash}`,
      );
      setUrlEpoch((n) => n + 1);
      return;
    }

    if (nextMode === 'lesson') {
      if (compareActive) closeCompare();
      if (storySessionId) closeStorySession();
      const search = withModeParam(window.location.search, null);
      window.history.replaceState(
        null,
        '',
        `${window.location.pathname}${search}${window.location.hash}`,
      );
      setUrlEpoch((n) => n + 1);
      if (!active && lessons.length > 0) {
        openLesson(lessons[0]!.id);
      }
    }
  };

  const handleOnboardingDemo = (stepId: OnboardingStepId) => {
    if (stepId === 'timeline') {
      useMapCommands.getState().go({ year: ONBOARDING_DEMO_YEAR });
      replaceYearInLocation(ONBOARDING_DEMO_YEAR);
      setUrlEpoch((n) => n + 1);
      return;
    }
    if (stepId === 'county') {
      if (compareActive) closeCompare();
      if (storySessionId) closeStorySession();
      useMapCommands.getState().go({
        year: ONBOARDING_DEMO_HANGZHOU.year,
        camera: {
          center: [ONBOARDING_DEMO_HANGZHOU.center[0], ONBOARDING_DEMO_HANGZHOU.center[1]],
          zoom: ONBOARDING_DEMO_HANGZHOU.zoom,
        },
      });
      handleOpenEntity(ONBOARDING_DEMO_HANGZHOU.unitId);
      if (isMobile) setMobileDrawerSnap('half');
      return;
    }
    if (stepId === 'mode') {
      if (storySessionId) closeStorySession();
      const cmp = isMobile ? 'swipe' : 'diff';
      openCompare({ yearA: 955, yearB: 1111, cmp, pos: 0.5 });
      const search = withCompareParams(
        withYearParam(withModeParam(window.location.search, 'compare'), 955),
        { tB: 1111, cmp, pos: 0.5 },
      );
      window.history.replaceState(
        null,
        '',
        `${window.location.pathname}${search}${window.location.hash}`,
      );
      setUrlEpoch((n) => n + 1);
      return;
    }
    if (stepId === 'story') {
      if (compareActive) closeCompare();
      const openDemoStory = (loaded: Story[]) => {
        const target = loaded.find((s) => s.id === ONBOARDING_DEMO_STORY_ID) ?? loaded[0];
        if (!target) return;
        openStorySession(target.id, 1);
        const search = withStoryParams(
          withModeParam(window.location.search, 'story'),
          target.id,
          1,
        );
        window.history.replaceState(
          null,
          '',
          `${window.location.pathname}${search}${window.location.hash}`,
        );
        setUrlEpoch((n) => n + 1);
      };
      if (stories.length > 0) {
        openDemoStory(stories);
      } else {
        void import('@/modes/story/load')
          .then(({ loadStories }) => loadStories(baseHref))
          .then((loaded) => {
            setStories(loaded);
            openDemoStory(loaded);
          });
      }
    }
  };

  const onboardingStep = getCurrentOnboardingStep(onboarding);
  const showOnboardingBubble = Boolean(
    onboardingStep && !helpOpen && !searchOpen && !priceCardOpen && !active && !mobileLongPress,
  );

  const handleShortcutModeSwitch = (nextMode: ShortcutModeId) => {
    if (isMobile) {
      handleMobileModeChange(nextMode);
      return;
    }
    if (nextMode === 'lesson') {
      if (compareActive) closeCompare();
      if (storySessionId) closeStorySession();
      const search = withRouteParams(
        withCompareParams(
          withStoryParams(withModeParam(window.location.search, null), null, null),
          { tB: null, cmp: null, pos: null },
        ),
        { rf: null, rt: null, rmode: null, ry: null },
      );
      window.history.replaceState(
        null,
        '',
        `${window.location.pathname}${search}${window.location.hash}`,
      );
      setUrlEpoch((n) => n + 1);
      if (!active && lessons.length > 0) {
        openLesson(lessons[0]!.id);
      }
      return;
    }
    handleDesktopModeChange(nextMode);
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const action = resolveShortcut(event, { helpOpen: useShortcuts.getState().helpOpen });
      if (!action) return;

      switch (action.type) {
        case 'open-search': {
          event.preventDefault();
          setSearchEpoch((n) => n + 1);
          setSearchOpen(true);
          return;
        }
        case 'toggle-help': {
          event.preventDefault();
          useShortcuts.getState().toggleHelp();
          return;
        }
        case 'switch-mode': {
          event.preventDefault();
          handleShortcutModeSwitch(action.mode);
          return;
        }
        case 'toggle-play': {
          event.preventDefault();
          useShortcuts.getState().toggleTimelinePlaying();
          return;
        }
        case 'step-year': {
          event.preventDefault();
          useShortcuts.getState().setTimelinePlaying(false);
          const nextYear = stepYearClamped(year, action.delta);
          useMapCommands.getState().go({ year: nextYear });
          replaceYearInLocation(nextYear);
          return;
        }
        case 'step-keyframe': {
          event.preventDefault();
          if (urlMode === 'story' && storySessionId) {
            const activeStory = stories.find((s) => s.id === storySessionId);
            if (activeStory && activeStory.chapters.length > 0) {
              const nextCh = stepStoryChapter(
                storySessionChapter,
                action.direction,
                activeStory.chapters.length,
              );
              useStorySession.getState().setChapter(nextCh);
              return;
            }
          }
          useShortcuts.getState().setTimelinePlaying(false);
          const nextYear = stepKeyframeYear(
            year,
            action.direction,
            useShortcuts.getState().keyframeYears,
          );
          useMapCommands.getState().go({ year: nextYear });
          replaceYearInLocation(nextYear);
          return;
        }
        case 'focus-year': {
          event.preventDefault();
          useShortcuts.getState().mapHandlers.focusYearInput?.();
          return;
        }
        case 'toggle-lock-place': {
          event.preventDefault();
          const cur = useMapCommands.getState();
          cur.setLockPlace(!cur.lockPlace);
          return;
        }
        case 'toggle-terrain': {
          event.preventDefault();
          useShortcuts.getState().mapHandlers.toggleTerrain?.();
          return;
        }
        case 'toggle-profile': {
          event.preventDefault();
          useShortcuts.getState().mapHandlers.toggleProfile?.();
          return;
        }
        case 'escape': {
          const sc = useShortcuts.getState();
          const mob = useMobileUi.getState();
          const ent = useEntityPanel.getState();
          const target = resolveNextEscClose({
            helpOpen: sc.helpOpen,
            searchOpen,
            onboardingVisible: showOnboardingBubble,
            priceCardOpen: usePriceCard.getState().open,
            mobileMenuOpen: mob.menuOpen,
            longPressOpen: mob.longPress !== null,
            adminSelectionOpen: sc.mapOverlays.adminSelectionOpen,
            wallPanelOpen: sc.mapOverlays.wallPanelOpen,
            campaignPanelOpen: sc.mapOverlays.campaignPanelOpen,
            tableViewsOpen: useTableViews.getState().open,
            entityPanelOpen: ent.open && Boolean(ent.entityId),
            chartDockOpen: useChartDock.getState().open,
            hukouPanelOpen: sc.mapOverlays.hukouPanelOpen,
            caoyunPanelOpen: sc.mapOverlays.caoyunPanelOpen,
            lessonPanelOpen: Boolean(active),
            placeTreeOpen: isMobile && mob.placeTreeOpen,
            profileActive: sc.mapOverlays.profileActive,
            storyModeOpen: urlMode === 'story',
            compareModeOpen: compareActive,
            routeModeOpen: urlMode === 'route',
          });

          if (!target) {
            if (isEditableTarget(event.target)) {
              (event.target as HTMLElement).blur?.();
            }
            return;
          }

          event.preventDefault();
          switch (target) {
            case 'help-overlay':
              sc.setHelpOpen(false);
              return;
            case 'search-palette':
              setSearchOpen(false);
              return;
            case 'onboarding-bubble':
              setOnboarding((s) => skipOnboarding(s));
              return;
            case 'price-card':
              usePriceCard.getState().closeCard();
              return;
            case 'mobile-menu':
              mob.setMenuOpen(false);
              return;
            case 'long-press-menu':
              mob.setLongPress(null);
              return;
            case 'admin-selection-card':
              sc.mapHandlers.closeAdminSelection?.();
              return;
            case 'wall-panel':
              sc.mapHandlers.closeWallPanel?.();
              return;
            case 'campaign-panel':
              sc.mapHandlers.closeCampaignPanel?.();
              return;
            case 'table-views':
              useTableViews.getState().setOpen(false);
              return;
            case 'entity-panel':
              handleCloseEntity();
              return;
            case 'chart-dock':
              useChartDock.getState().setOpen(false);
              return;
            case 'hukou-panel':
              sc.mapHandlers.closeHukouPanel?.();
              return;
            case 'caoyun-panel':
              sc.mapHandlers.closeCaoyunPanel?.();
              return;
            case 'lesson-panel':
              closeLesson();
              return;
            case 'place-tree':
              mob.setPlaceTreeOpen(false);
              return;
            case 'profile-tool':
              sc.mapHandlers.clearProfile?.();
              return;
            case 'story-mode':
            case 'compare-mode':
            case 'route-mode':
              handleDesktopModeChange('explore');
              return;
          }
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  const isExploreEmpty =
    !compareActive &&
    urlMode !== 'story' &&
    urlMode !== 'route' &&
    !active &&
    !(entityOpen && entityId);

  const mobileEntityTitle =
    entityOpen && entityId ? (unitIndex?.units[entityId]?.name ?? entityId) : null;

  return (
    <div className="app-shell">
      <header className="app-header">
        <h1>舆图千年</h1>
        <ErrorBoundary title="课程菜单加载失败" variant="inline">
          <Suspense
            fallback={
              <button type="button" className="lesson-menu-btn" disabled>
                课程
              </button>
            }
          >
            <LessonMenu
              lessons={lessons}
              activeId={resolvedActiveId}
              onOpen={openLesson}
              loading={loadingLessons}
              error={lessonError}
            />
          </Suspense>
        </ErrorBoundary>
        <nav
          className="desktop-mode-switcher"
          data-testid="desktop-mode-switcher"
          aria-label="任务模式切换"
        >
          {DESKTOP_MODE_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              className={currentDesktopMode === opt.id ? 'is-active' : undefined}
              data-testid={`desktop-mode-${opt.id}`}
              aria-pressed={currentDesktopMode === opt.id}
              onClick={() => handleDesktopModeChange(opt.id)}
            >
              {opt.label}
            </button>
          ))}
        </nav>
        <div className="app-header-search">
          <button
            type="button"
            data-testid="search-open"
            onClick={() => {
              setSearchEpoch((n) => n + 1);
              setSearchOpen(true);
            }}
          >
            搜索
          </button>
          <button
            type="button"
            className="app-header-price-btn"
            data-testid="price-card-open"
            aria-label="打开物价卡与换算器"
            aria-pressed={priceCardOpen}
            onClick={togglePriceCard}
          >
            ¥ 物价
          </button>
          <button
            type="button"
            className="app-header-table-btn"
            data-testid="table-views-open"
            aria-expanded={tableViewsOpen}
            aria-pressed={tableViewsOpen}
            onClick={toggleTableViews}
          >
            表格视图
          </button>
          <button
            type="button"
            className="app-header-help-btn"
            data-testid="shortcut-help-open"
            aria-label="快捷键帮助"
            aria-pressed={helpOpen}
            title="快捷键帮助 (?)"
            onClick={toggleHelp}
          >
            ?
          </button>
          {isMobile ? (
            <ErrorBoundary title="顶栏工具加载失败" variant="inline" resetKey={currentMobileMode}>
              <Suspense fallback={null}>
                <MobileHeaderTools
                  currentMode={currentMobileMode}
                  onModeChange={handleMobileModeChange}
                />
              </Suspense>
            </ErrorBoundary>
          ) : null}
        </div>
      </header>
      <OfflineBanner />
      <SwUpdateNotice />
      <YearClampNotice info={yearClampNotice} onDismiss={() => setYearClampNotice(null)} />
      {lessonError ? (
        <div role="alert" className="lesson-load-error" data-testid="lesson-load-error">
          <p>{lessonError}</p>
          <button
            type="button"
            data-testid="lesson-load-retry"
            onClick={() => {
              setLoadingLessons(true);
              setLessonError(null);
              setLessons([]);
              setLessonRequest((value) => value + 1);
            }}
          >
            重试加载课程
          </button>
        </div>
      ) : null}
      <main
        className={`app-main app-main-with-tree${isMobile && active ? ' has-mobile-lesson' : ''}`}
      >
        <ErrorBoundary title="地名目录加载失败" variant="panel">
          <Suspense fallback={<aside className="place-tree" aria-hidden="true" />}>
            <PlaceTreePanel
              index={unitIndex}
              selectedPlaceId={modernPlaceId}
              onSelectPlace={(placeId) => {
                handleTreeSelect(placeId);
                if (isMobile) setMobilePlaceTreeOpen(false);
              }}
              mobileOpen={isMobile && mobilePlaceTreeOpen}
              onCloseMobile={() => setMobilePlaceTreeOpen(false)}
              showExploreExamples={!isMobile && isExploreEmpty}
              onSelectExample={applyDeepLink}
            />
          </Suspense>
        </ErrorBoundary>
        <ErrorBoundary title="地图引擎加载失败" variant="map">
          <Suspense
            fallback={
              <div
                className="map-view map-view-loading"
                role="status"
                aria-label="正在加载地图引擎"
              >
                正在加载历史地图…
              </div>
            }
          >
            <MapView />
          </Suspense>
        </ErrorBoundary>
        {isMobile && isExploreEmpty ? (
          <TryExamples
            mode="explore"
            compact
            className="mobile-explore-try-bar"
            heading="试试看"
            onSelectExample={applyDeepLink}
          />
        ) : null}
        {active ? (
          <ErrorBoundary title="课程面板加载失败" variant="panel" resetKey={active.id}>
            <Suspense fallback={null}>
              <LessonPanel key={active.id} lesson={active} onClose={closeLesson} />
            </Suspense>
          </ErrorBoundary>
        ) : null}
        {urlMode === 'story' && storySessionId ? (
          (() => {
            const activeStory = stories.find((s) => s.id === storySessionId);
            return activeStory ? (
              <ErrorBoundary title="专题面板加载失败" variant="panel" resetKey={activeStory.id}>
                <Suspense fallback={null}>
                  <StoryPanel
                    key={activeStory.id}
                    story={activeStory}
                    onClose={() => {
                      closeStorySession();
                      const search = withStoryParams(
                        withModeParam(window.location.search, null),
                        null,
                        null,
                      );
                      window.history.replaceState(
                        null,
                        '',
                        `${window.location.pathname}${search}${window.location.hash}`,
                      );
                      setUrlEpoch((n) => n + 1);
                    }}
                  />
                </Suspense>
              </ErrorBoundary>
            ) : null;
          })()
        ) : urlMode === 'story' && !storySessionId ? (
          <ErrorBoundary title="专题入口加载失败" variant="panel" resetKey={urlEpoch}>
            <Suspense fallback={null}>
              <StoryEmptyPanel
                onSelectExample={applyDeepLink}
                onClose={() => {
                  const search = withStoryParams(
                    withModeParam(window.location.search, null),
                    null,
                    null,
                  );
                  window.history.replaceState(
                    null,
                    '',
                    `${window.location.pathname}${search}${window.location.hash}`,
                  );
                  setUrlEpoch((n) => n + 1);
                }}
              />
            </Suspense>
          </ErrorBoundary>
        ) : null}
        {urlMode === 'route' ? (
          <ErrorBoundary title="路线估算面板加载失败" variant="panel" resetKey={urlEpoch}>
            <Suspense fallback={null}>
              <RoutePanel urlEpoch={urlEpoch} onSelectExample={applyDeepLink} />
            </Suspense>
          </ErrorBoundary>
        ) : null}
        {compareActive ? (
          <ErrorBoundary title="对比视图加载失败" variant="panel" resetKey={urlEpoch}>
            <Suspense fallback={null}>
              <CompareShell
                index={unitIndex}
                onSelectExample={applyDeepLink}
                onClose={() => {
                  closeCompare();
                  const search = withCompareParams(withModeParam(window.location.search, null), {
                    tB: null,
                    cmp: null,
                    pos: null,
                  });
                  window.history.replaceState(
                    null,
                    '',
                    `${window.location.pathname}${search}${window.location.hash}`,
                  );
                  setUrlEpoch((n) => n + 1);
                }}
              />
            </Suspense>
          </ErrorBoundary>
        ) : null}
        {!isMobile && entityOpen && entityId && lookupStore ? (
          <ErrorBoundary title="地名详情面板加载失败" variant="panel" resetKey={entityId}>
            <Suspense fallback={null}>
              <EntityPanel
                entityId={entityId}
                year={year}
                store={lookupStore}
                onClose={handleCloseEntity}
                onYearChange={(y) => useMapCommands.getState().go({ year: y })}
                onOpenEntity={handleOpenEntity}
              />
            </Suspense>
          </ErrorBoundary>
        ) : null}
        {isMobile ? (
          <ErrorBoundary title="移动端抽屉加载失败" variant="panel" resetKey={entityId ?? 'drawer'}>
            <Suspense fallback={null}>
              <MobileBottomDrawer
                entityOpen={Boolean(entityOpen && entityId && lookupStore)}
                entityTitle={mobileEntityTitle}
                onOpenDetail={(id) => {
                  handleOpenEntity(id);
                }}
                onCloseAll={() => {
                  handleCloseEntity();
                  mobileMapActions.clearSelection?.();
                  useMobileUi.getState().clearMultiSelect();
                  setMobileDrawerSnap('collapsed');
                }}
              >
                {entityOpen && entityId && lookupStore ? (
                  <Suspense fallback={null}>
                    <EntityPanel
                      entityId={entityId}
                      year={year}
                      store={lookupStore}
                      onClose={handleCloseEntity}
                      onYearChange={(y) => useMapCommands.getState().go({ year: y })}
                      onOpenEntity={handleOpenEntity}
                    />
                  </Suspense>
                ) : null}
              </MobileBottomDrawer>
            </Suspense>
          </ErrorBoundary>
        ) : null}
        {showOnboardingBubble && onboardingStep ? (
          <ErrorBoundary title="引导提示加载失败" variant="inline" resetKey={onboardingStep.id}>
            <Suspense fallback={null}>
              <OnboardingBubble
                step={onboardingStep}
                onDemo={handleOnboardingDemo}
                onPrev={() => setOnboarding((s) => prevOnboardingStep(s))}
                onNext={() => setOnboarding((s) => nextOnboardingStep(s))}
                onSkip={() => setOnboarding((s) => skipOnboarding(s))}
              />
            </Suspense>
          </ErrorBoundary>
        ) : null}
      </main>
      {searchOpen ? (
        <ErrorBoundary title="搜索面板加载失败" variant="panel" resetKey={searchEpoch}>
          <Suspense fallback={null}>
            <SearchPalette
              key={searchEpoch}
              open={searchOpen}
              index={unitIndex}
              loading={unitIndexLoading}
              error={unitIndexError}
              onRetry={handleRetryIndexes}
              onClose={() => setSearchOpen(false)}
              onSelect={handleSearchSelect}
            />
          </Suspense>
        </ErrorBoundary>
      ) : null}
      {priceCardOpen ? (
        <ErrorBoundary title="物价换算面板加载失败" variant="panel" resetKey={year}>
          <Suspense fallback={null}>
            <PriceCardPanel year={year} />
          </Suspense>
        </ErrorBoundary>
      ) : null}
      {helpOpen ? (
        <ErrorBoundary title="快捷键帮助加载失败" variant="panel">
          <Suspense fallback={null}>
            <ShortcutHelpOverlay open={helpOpen} onClose={() => setHelpOpen(false)} />
          </Suspense>
        </ErrorBoundary>
      ) : null}
      {tableViewsOpen ? (
        <ErrorBoundary title="表格视图加载失败" variant="panel" resetKey={year}>
          <Suspense fallback={null}>
            <TableViewsPanel
              year={year}
              entityId={entityId}
              lookupStore={lookupStore}
              unitIndex={unitIndex}
            />
          </Suspense>
        </ErrorBoundary>
      ) : null}
      <AiNotice />
    </div>
  );
}
