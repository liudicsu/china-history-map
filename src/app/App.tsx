import { useCallback, useEffect, useMemo, useState } from 'react';
import { AiNotice } from '@/app/AiNotice';
import { LessonMenu } from '@/learn/LessonMenu';
import { LessonPanel } from '@/learn/LessonPanel';
import { loadLessons } from '@/learn/load';
import { hydrateLearnState, installLearnFlushHooks } from '@/learn/progress';
import { MapView } from '@/map/MapView';
import { SearchPalette } from '@/search/SearchPalette';
import { PlaceTreePanel } from '@/search/PlaceTreePanel';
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
import { CompareShell, useCompareSession } from '@/modes/compare';
import { StoryPanel } from '@/modes/story/StoryPanel';
import { StoryEmptyPanel } from '@/modes/story/StoryEmptyPanel';
import { RoutePanel } from '@/modes/route/RoutePanel';
import { loadStories } from '@/modes/story/load';
import { useStorySession } from '@/modes/story/store';
import type { Story } from '../../schema/story';
import { EntityPanel } from '@/panels/EntityPanel';
import { loadLookupStore } from '@/panels/load-lookup-store';
import { resolveModernPlaceSelection, type SearchHit } from '@/lib/search';
import { PriceCardPanel } from '@/price/PriceCardPanel';
import { useEntityPanel } from '@/store/entity-panel';
import { usePriceCard } from '@/store/price-card';
import { useMapCommands } from '@/store/map-commands';
import { loadUnitIndex, type UnitIndex } from '@/map/unit-index';
import type { LookupStore } from '@/workers/lookup-types';
import type { Lesson } from '../../schema/lesson';
import '@/learn/learn.css';
import '@/search/search.css';
import '@/mobile/mobile.css';
import { MobileBottomDrawer } from '@/mobile/MobileBottomDrawer';
import { MobileHeaderTools } from '@/mobile/MobileHeaderTools';
import { normalizeCompareSubModeForViewport, type MobileAppMode } from '@/mobile/layout-model';
import { useIsMobile } from '@/mobile/useIsMobile';
import { useMobileUi } from '@/store/mobile-ui';
import { OnboardingBubble } from '@/onboarding/OnboardingBubble';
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
  const [lookupStore, setLookupStore] = useState<LookupStore | null>(null);
  const [unitIndex, setUnitIndex] = useState<UnitIndex | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchEpoch, setSearchEpoch] = useState(0);
  const [stories, setStories] = useState<Story[]>([]);
  const [onboarding, setOnboarding] = useState(() => createInitialOnboardingState());
  const priceCardOpen = usePriceCard((s) => s.open);
  const togglePriceCard = usePriceCard((s) => s.toggleCard);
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
    installLearnFlushHooks();
    void hydrateLearnState();
  }, []);

  useEffect(() => {
    let cancelled = false;
    void loadLessons(baseHref)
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
    void loadStories(baseHref)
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
    void loadLookupStore(baseHref).then((store) => {
      if (!cancelled) setLookupStore(store);
    });
    return () => {
      cancelled = true;
    };
  }, [baseHref]);

  useEffect(() => {
    let cancelled = false;
    void loadUnitIndex(baseHref).then((idx) => {
      if (!cancelled) setUnitIndex(idx);
    });
    return () => {
      cancelled = true;
    };
  }, [baseHref]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      const typing = tag === 'input' || tag === 'textarea' || target?.isContentEditable;
      if (
        (event.key === '/' ||
          ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k')) &&
        !typing
      ) {
        event.preventDefault();
        setSearchEpoch((n) => n + 1);
        setSearchOpen(true);
        return;
      }
      if (
        event.key.toLowerCase() === 'l' &&
        !typing &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey
      ) {
        event.preventDefault();
        const cur = useMapCommands.getState();
        const next = !cur.lockPlace;
        cur.setLockPlace(next);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    const onPop = () => {
      setFollowLessonUrl(true);
      setUrlEpoch((value) => value + 1);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    if (urlEntityId) {
      openEntity(urlEntityId);
      if (isMobile) setMobileDrawerSnap('half');
    }
  }, [urlEntityId, openEntity, isMobile, setMobileDrawerSnap]);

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
        void loadStories(baseHref).then((loaded) => {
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
        void loadStories(baseHref).then((loaded) => {
          setStories(loaded);
          openDemoStory(loaded);
        });
      }
    }
  };

  const onboardingStep = getCurrentOnboardingStep(onboarding);
  const showOnboardingBubble = Boolean(onboardingStep && !searchOpen && !priceCardOpen && !active);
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
        <LessonMenu
          lessons={lessons}
          activeId={resolvedActiveId}
          onOpen={openLesson}
          loading={loadingLessons}
          error={lessonError}
        />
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
          <MobileHeaderTools
            currentMode={currentMobileMode}
            onModeChange={handleMobileModeChange}
          />
        </div>
      </header>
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
        <MapView />
        {isMobile && isExploreEmpty ? (
          <TryExamples
            mode="explore"
            compact
            className="mobile-explore-try-bar"
            heading="试试看"
            onSelectExample={applyDeepLink}
          />
        ) : null}
        {active ? <LessonPanel key={active.id} lesson={active} onClose={closeLesson} /> : null}
        {urlMode === 'story' && storySessionId ? (
          (() => {
            const activeStory = stories.find((s) => s.id === storySessionId);
            return activeStory ? (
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
            ) : null;
          })()
        ) : urlMode === 'story' && !storySessionId ? (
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
        ) : null}
        {urlMode === 'route' ? (
          <RoutePanel urlEpoch={urlEpoch} onSelectExample={applyDeepLink} />
        ) : null}
        {compareActive ? (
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
        ) : null}
        {!isMobile && entityOpen && entityId && lookupStore ? (
          <EntityPanel
            entityId={entityId}
            year={year}
            store={lookupStore}
            onClose={handleCloseEntity}
            onYearChange={(y) => useMapCommands.getState().go({ year: y })}
            onOpenEntity={handleOpenEntity}
          />
        ) : null}
        {isMobile ? (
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
              <EntityPanel
                entityId={entityId}
                year={year}
                store={lookupStore}
                onClose={handleCloseEntity}
                onYearChange={(y) => useMapCommands.getState().go({ year: y })}
                onOpenEntity={handleOpenEntity}
              />
            ) : null}
          </MobileBottomDrawer>
        ) : null}
        {showOnboardingBubble && onboardingStep ? (
          <OnboardingBubble
            step={onboardingStep}
            onDemo={handleOnboardingDemo}
            onPrev={() => setOnboarding((s) => prevOnboardingStep(s))}
            onNext={() => setOnboarding((s) => nextOnboardingStep(s))}
            onSkip={() => setOnboarding((s) => skipOnboarding(s))}
          />
        ) : null}
      </main>
      <SearchPalette
        key={searchEpoch}
        open={searchOpen}
        index={unitIndex}
        onClose={() => setSearchOpen(false)}
        onSelect={handleSearchSelect}
      />
      <PriceCardPanel year={year} />
      <AiNotice />
    </div>
  );
}
