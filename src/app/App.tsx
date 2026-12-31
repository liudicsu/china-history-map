import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppHeader, type DesktopAppMode } from '@/app/AppHeader';
import { AppOverlays } from '@/app/AppOverlays';
import { AppWorkspaceShell } from '@/app/AppWorkspaceShell';
import { useAppKeyboardShortcuts } from '@/app/useAppKeyboardShortcuts';
import {
  buildCompareSearch,
  buildExploreSearch,
  buildLessonModeSearch,
  buildRouteSearch,
  buildStoryEntrySearch,
  buildStorySessionSearch,
  useAppUrlSync,
} from '@/app/useAppUrlSync';
import { YearClampNotice } from '@/app/YearClampNotice';
import type { SearchHit } from '@/lib/search/types';
import { clearUnitIndexCache, loadUnitIndex, type UnitIndex } from '@/map/unit-index';
import { replaceYearInLocation } from '@/map/url';
import type { MobileAppMode } from '@/mobile/layout-model';
import { useIsMobile } from '@/mobile/useIsMobile';
import { useCompareSession } from '@/modes/compare/store';
import { useStorySession } from '@/modes/story/store';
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
import { OfflineBanner } from '@/offline/OfflineBanner';
import { SwUpdateNotice } from '@/offline/SwUpdateNotice';
import type { ShortcutModeId } from '@/shortcuts/model';
import { useMapCommands } from '@/store/map-commands';
import { useMobileUi } from '@/store/mobile-ui';
import { usePriceCard } from '@/store/price-card';
import { useShortcuts } from '@/store/shortcuts';
import type { LookupStore } from '@/workers/lookup-types';
import type { Lesson } from '../../schema/lesson';
import type { Story } from '../../schema/story';
import '@/learn/learn.css';
import '@/search/search.css';
import '@/mobile/mobile.css';

export default function App() {
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [loadingLessons, setLoadingLessons] = useState(true);
  const [lessonError, setLessonError] = useState<string | null>(null);
  const [lessonRequest, setLessonRequest] = useState(0);
  const [lookupStore, setLookupStore] = useState<LookupStore | null>(null);
  const [unitIndex, setUnitIndex] = useState<UnitIndex | null>(null);
  const [unitIndexLoading, setUnitIndexLoading] = useState(true);
  const [unitIndexError, setUnitIndexError] = useState<string | null>(null);
  const [indexRequest, setIndexRequest] = useState(0);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchEpoch, setSearchEpoch] = useState(0);
  const [stories, setStories] = useState<Story[]>([]);
  const [storiesError, setStoriesError] = useState<string | null>(null);
  const [onboarding, setOnboarding] = useState(() => createInitialOnboardingState());

  const priceCardOpen = usePriceCard((s) => s.open);
  const helpOpen = useShortcuts((s) => s.helpOpen);
  const profileActive = useShortcuts((s) => s.mapOverlays.profileActive);
  const compareDiffOpen = useCompareSession((s) => s.active && s.cmp === 'diff');
  const openStorySession = useStorySession((s) => s.openStory);
  const storySessionId = useStorySession((s) => s.storyId);
  const closeStorySession = useStorySession((s) => s.closeStory);
  const compareActive = useCompareSession((s) => s.active);
  const openCompare = useCompareSession((s) => s.open);
  const closeCompare = useCompareSession((s) => s.close);
  const mapYear = useMapCommands((s) => s.year);
  const isMobile = useIsMobile();
  const mobileLongPress = useMobileUi((s) => s.longPress);
  const setMobileDrawerSnap = useMobileUi((s) => s.setDrawerSnap);

  const baseHref = useMemo(
    () => new URL(import.meta.env.BASE_URL, window.location.origin).href,
    [],
  );
  const year = mapYear ?? 1111;

  const {
    urlEpoch,
    bumpUrlEpoch,
    replaceSearchAndBump,
    yearClampNotice,
    dismissYearClampNotice,
    urlMode,
    resolvedActiveId,
    openLesson,
    closeLesson,
    handleOpenEntity,
    handleCloseEntity,
    closeStoryAndClearUrl,
    closeStoryEmptyAndClearUrl,
    closeCompareAndClearUrl,
    applyDeepLink,
  } = useAppUrlSync({ lessons, stories, isMobile });

  useEffect(() => {
    let cancelled = false;
    void import('@/learn/progress')
      .then(({ hydrateLearnState, installLearnFlushHooks }) => {
        if (cancelled) return;
        installLearnFlushHooks();
        return hydrateLearnState();
      })
      .catch(() => {
        /* progress storage optional; degrade without unhandledrejection */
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

  const active = lessons.find((lesson) => lesson.id === resolvedActiveId) ?? null;

  const handleOpenSearch = () => {
    setSearchEpoch((n) => n + 1);
    setSearchOpen(true);
  };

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
    void import('@/lib/search/resolve-place')
      .then(({ resolveModernPlaceSelection }) => {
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
        if (resolved.seat && !useMapCommands.getState().lockPlace) {
          useMapCommands.getState().go({
            camera: { center: [resolved.seat.lng, resolved.seat.lat], zoom: 9 },
          });
        }
      })
      .catch(() => {
        /* transient chunk load failure: keep current map view usable */
      });
  };

  const currentMobileMode: MobileAppMode = compareActive
    ? 'compare'
    : urlMode === 'story'
      ? 'story'
      : urlMode === 'route'
        ? 'route'
        : active
          ? 'lesson'
          : 'explore';

  const currentDesktopMode: DesktopAppMode = compareActive
    ? 'compare'
    : urlMode === 'story'
      ? 'story'
      : urlMode === 'route'
        ? 'route'
        : 'explore';

  const handleDesktopModeChange = (nextMode: DesktopAppMode) => {
    closeLesson();
    if (nextMode !== 'compare' && compareActive) closeCompare();
    if (storySessionId) closeStorySession();

    if (nextMode === 'explore') {
      replaceSearchAndBump(buildExploreSearch(window.location.search));
      return;
    }
    if (nextMode === 'story') {
      replaceSearchAndBump(buildStoryEntrySearch(window.location.search));
      return;
    }
    if (nextMode === 'compare') {
      const yearA = year;
      const yearB = yearA === 1111 ? 1142 : 1111;
      openCompare({ yearA, yearB, cmp: 'swipe', pos: 0.5 });
      replaceSearchAndBump(
        buildCompareSearch(window.location.search, { yearB, cmp: 'swipe', pos: 0.5 }),
      );
      return;
    }
    replaceSearchAndBump(buildRouteSearch(window.location.search, true));
  };

  const handleSelectStory = (storyId: string) => {
    setStoriesError(null);
    openStorySession(storyId, 1);
    replaceSearchAndBump(buildStorySessionSearch(window.location.search, storyId, 1));
  };

  const handleMobileModeChange = (nextMode: MobileAppMode) => {
    if (nextMode === 'explore') {
      closeLesson();
      if (compareActive) closeCompare();
      if (storySessionId) closeStorySession();
      replaceSearchAndBump(buildExploreSearch(window.location.search));
      return;
    }
    if (nextMode === 'compare') {
      closeLesson();
      if (storySessionId) closeStorySession();
      const yearA = year;
      const yearB = yearA === 1111 ? 1142 : 1111;
      openCompare({ yearA, yearB, cmp: 'swipe', pos: 0.5 });
      replaceSearchAndBump(
        buildCompareSearch(window.location.search, { yearB, cmp: 'swipe', pos: 0.5 }),
      );
      return;
    }
    if (nextMode === 'story') {
      closeLesson();
      if (compareActive) closeCompare();
      const activateStory = (firstStory: Story | undefined) => {
        if (!firstStory) {
          setStoriesError('当前暂无可用专题，请稍后重试。');
          return;
        }
        handleSelectStory(firstStory.id);
      };
      if (stories[0]) {
        activateStory(stories[0]);
      } else {
        setStoriesError(null);
        void import('@/modes/story/load')
          .then(({ loadStories }) => loadStories(baseHref))
          .then((loaded) => {
            setStories(loaded);
            activateStory(loaded[0]);
          })
          .catch(() => {
            setStoriesError('专题数据加载失败，请检查网络或离线缓存后重试。');
          });
      }
      return;
    }
    if (nextMode === 'route') {
      closeLesson();
      if (compareActive) closeCompare();
      if (storySessionId) closeStorySession();
      replaceSearchAndBump(buildRouteSearch(window.location.search, false));
      return;
    }
    if (compareActive) closeCompare();
    if (storySessionId) closeStorySession();
    replaceSearchAndBump(buildLessonModeSearch(window.location.search, false));
    if (!active && lessons.length > 0) {
      openLesson(lessons[0]!.id);
    }
  };

  const handleOnboardingDemo = (stepId: OnboardingStepId) => {
    if (stepId === 'timeline') {
      useMapCommands.getState().go({ year: ONBOARDING_DEMO_YEAR });
      replaceYearInLocation(ONBOARDING_DEMO_YEAR);
      bumpUrlEpoch();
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
      replaceSearchAndBump(
        buildCompareSearch(window.location.search, { yearA: 955, yearB: 1111, cmp, pos: 0.5 }),
      );
      return;
    }
    if (stepId === 'story') {
      if (compareActive) closeCompare();
      const openDemoStory = (loaded: Story[]) => {
        const target = loaded.find((s) => s.id === ONBOARDING_DEMO_STORY_ID) ?? loaded[0];
        if (!target) {
          setStoriesError('当前暂无可用专题，请稍后重试。');
          return;
        }
        handleSelectStory(target.id);
      };
      if (stories.length > 0) {
        openDemoStory(stories);
      } else {
        setStoriesError(null);
        void import('@/modes/story/load')
          .then(({ loadStories }) => loadStories(baseHref))
          .then((loaded) => {
            setStories(loaded);
            openDemoStory(loaded);
          })
          .catch(() => {
            setStoriesError('专题数据加载失败，请检查网络或离线缓存后重试。');
          });
      }
    }
  };

  const onboardingStep = getCurrentOnboardingStep(onboarding);
  const showOnboarding = Boolean(
    onboardingStep &&
    !helpOpen &&
    !searchOpen &&
    !priceCardOpen &&
    !active &&
    !mobileLongPress &&
    !profileActive &&
    !compareDiffOpen,
  );

  const handleShortcutModeSwitch = (nextMode: ShortcutModeId) => {
    if (isMobile) {
      handleMobileModeChange(nextMode);
      return;
    }
    if (nextMode === 'lesson') {
      if (compareActive) closeCompare();
      if (storySessionId) closeStorySession();
      replaceSearchAndBump(buildLessonModeSearch(window.location.search, true));
      if (!active && lessons.length > 0) {
        openLesson(lessons[0]!.id);
      }
      return;
    }
    handleDesktopModeChange(nextMode);
  };

  useAppKeyboardShortcuts({
    year,
    urlMode,
    stories,
    isMobile,
    searchOpen,
    showOnboarding,
    hasActiveLesson: Boolean(active),
    onOpenSearch: handleOpenSearch,
    onCloseSearch: () => setSearchOpen(false),
    onSkipOnboarding: () => setOnboarding((s) => skipOnboarding(s)),
    onCloseEntity: handleCloseEntity,
    onCloseLesson: closeLesson,
    onSwitchMode: handleShortcutModeSwitch,
    onExitModeToExplore: () => handleDesktopModeChange('explore'),
  });

  return (
    <div className="app-shell">
      <AppHeader
        lessons={lessons}
        activeId={resolvedActiveId}
        loading={loadingLessons}
        error={lessonError}
        desktopMode={currentDesktopMode}
        mobileMode={currentMobileMode}
        isMobile={isMobile}
        onOpenLesson={openLesson}
        onDesktopMode={handleDesktopModeChange}
        onMobileMode={handleMobileModeChange}
        onOpenSearch={handleOpenSearch}
      />
      <OfflineBanner />
      <SwUpdateNotice />
      <YearClampNotice info={yearClampNotice} onDismiss={dismissYearClampNotice} />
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
      {storiesError ? (
        <div role="alert" className="lesson-load-error" data-testid="stories-load-error">
          <p>{storiesError}</p>
          <button
            type="button"
            data-testid="stories-load-retry"
            onClick={() => {
              setStoriesError(null);
              void import('@/modes/story/load')
                .then(({ loadStories }) => loadStories(baseHref))
                .then((loaded) => {
                  setStories(loaded);
                  if (loaded[0]) handleSelectStory(loaded[0].id);
                  else setStoriesError('当前暂无可用专题，请稍后重试。');
                })
                .catch(() => {
                  setStoriesError('专题数据加载失败，请检查网络或离线缓存后重试。');
                });
            }}
          >
            重试加载专题
          </button>
          <button
            type="button"
            data-testid="stories-load-dismiss"
            onClick={() => setStoriesError(null)}
          >
            关闭
          </button>
        </div>
      ) : null}
      <AppWorkspaceShell
        isMobile={isMobile}
        year={year}
        urlEpoch={urlEpoch}
        urlMode={urlMode}
        activeLesson={active}
        stories={stories}
        unitIndex={unitIndex}
        lookupStore={lookupStore}
        showOnboarding={showOnboarding}
        onboardingStep={onboardingStep}
        onSelectPlace={handleTreeSelect}
        onSelectExample={applyDeepLink}
        onCloseLesson={closeLesson}
        onSelectStory={handleSelectStory}
        onCloseStory={closeStoryAndClearUrl}
        onCloseStoryEmpty={closeStoryEmptyAndClearUrl}
        onCloseCompare={closeCompareAndClearUrl}
        onOpenEntity={handleOpenEntity}
        onCloseEntity={handleCloseEntity}
        onOnboardingDemo={handleOnboardingDemo}
        onOnboardingPrev={() => setOnboarding((s) => prevOnboardingStep(s))}
        onOnboardingNext={() => setOnboarding((s) => nextOnboardingStep(s))}
        onOnboardingSkip={() => setOnboarding((s) => skipOnboarding(s))}
      />
      <AppOverlays
        year={year}
        lookupStore={lookupStore}
        unitIndex={unitIndex}
        unitIndexLoading={unitIndexLoading}
        unitIndexError={unitIndexError}
        searchOpen={searchOpen}
        searchEpoch={searchEpoch}
        onRetryIndexes={handleRetryIndexes}
        onCloseSearch={() => setSearchOpen(false)}
        onSelectSearchHit={handleSearchSelect}
      />
    </div>
  );
}
