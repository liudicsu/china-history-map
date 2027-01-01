import {
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppHeader, type DesktopAppMode } from '@/app/AppHeader';
import { beginIntent, invalidateIntent, isCurrentIntent } from '@/app/intent-sequence';
import { LazyLoadNotice } from '@/app/LazyLoadNotice';
import { useLazyLoadNotice } from '@/app/lazy-load-notice';
import { AppOverlays } from '@/app/AppOverlays';
import { AppStatusBanners } from '@/app/AppStatusBanners';
import { AppWorkspaceShell } from '@/app/AppWorkspaceShell';
import { useAppKeyboardShortcuts } from '@/app/useAppKeyboardShortcuts';
import { useAppUrlSync } from '@/app/useAppUrlSync';
import type { ModeActionContext } from '@/app/mode-actions';
import { ErrorBoundary } from '@/app/ErrorBoundary';
import { createRetryableLazy } from '@/app/retryable-lazy';

const YearClampNotice = createRetryableLazy(() =>
  import('@/app/YearClampNotice').then((m) => ({ default: m.YearClampNotice })),
);
import type { SearchHit } from '@/lib/search/types';
import type { UnitIndex } from '@/map/unit-index';
import type { MobileAppMode } from '@/mobile/layout-model';
import { useIsMobile } from '@/mobile/useIsMobile';
import { useCompareSession } from '@/modes/compare/store';
import { useStorySession } from '@/modes/story/store';
import type { OnboardingDemoPayload } from '@/onboarding/OnboardingHost';
import { readOnboardingStatus, writeOnboardingStatus } from '@/onboarding/storage';
import type { ShortcutModeId } from '@/shortcuts/model';
import { useMapCommands } from '@/store/map-commands';
import { useMobileUi } from '@/store/mobile-ui';
import { usePriceCard } from '@/store/price-card';
import { useShortcuts } from '@/store/shortcuts';
import { useTableViews } from '@/store/table-views';
import type { LookupStore } from '@/workers/lookup-types';
import type { Lesson } from '../../schema/lesson';
import type { Story } from '../../schema/story';
import '@/learn/learn.css';
import '@/search/search.css';
import '@/mobile/mobile.css';

/** 保持动态 import()，测试可替换该加载函数以模拟首次懒加载延迟或失败。 */
export const modeActionsLoader = {
  load: (): Promise<typeof import('@/app/mode-actions')> => import('@/app/mode-actions'),
};
const loadModeActionsModule = () => modeActionsLoader.load();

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
  const [onboardingActive, setOnboardingActive] = useState(() => readOnboardingStatus() === null);
  const [onboardingStepIndex, setOnboardingStepIndex] = useState(0);

  const priceCardOpen = usePriceCard((s) => s.open);
  const helpOpen = useShortcuts((s) => s.helpOpen);
  const tableViewsOpen = useTableViews((s) => s.open);
  const profileActive = useShortcuts((s) => s.mapOverlays.profileActive);
  // 引导第 3 步演示打开的卷帘对比保留引导气泡；其余对比模式（含差异面板）暂停引导。
  const guidedCompare = useCompareSession((s) => s.active && s.guidedDemo && s.cmp !== 'diff');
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
    void import('@/map/unit-index')
      .then(({ loadUnitIndex }) => loadUnitIndex(baseHref))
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
    void import('@/map/unit-index')
      .then(({ clearUnitIndexCache }) => clearUnitIndexCache(baseHref))
      .catch(() => undefined);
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

  const treeSelectSeqRef = useRef(0);

  const handleTreeSelect = (placeId: string) => {
    const y = year;
    if (!unitIndex) return;
    treeSelectSeqRef.current += 1;
    const treeToken = treeSelectSeqRef.current;
    void import('@/lib/search/resolve-place')
      .then(({ resolveModernPlaceSelection }) => {
        if (treeToken !== treeSelectSeqRef.current) return;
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
        // 仅最近一次选择仍有效时提示；被后续选择取代的失败不再打扰读者。
        if (treeToken === treeSelectSeqRef.current) useLazyLoadNotice.getState().show();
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

  const modeActionsRef = useRef<typeof import('@/app/mode-actions') | null>(null);
  const modeActionsPendingRef = useRef<Promise<typeof import('@/app/mode-actions')> | null>(null);

  const loadModeActions = () => {
    if (modeActionsRef.current) return Promise.resolve(modeActionsRef.current);
    if (!modeActionsPendingRef.current) {
      modeActionsPendingRef.current = loadModeActionsModule()
        .then((mod) => {
          modeActionsRef.current = mod;
          return mod;
        })
        .catch((error: unknown) => {
          modeActionsPendingRef.current = null;
          throw error;
        });
    }
    return modeActionsPendingRef.current;
  };

  const modeActionContextRef = useRef<ModeActionContext | null>(null);

  const modeActionContext = (): ModeActionContext => ({
    year,
    isMobile,
    baseHref,
    lessons,
    stories,
    active,
    compareActive,
    storySessionId,
    closeLesson,
    closeCompare,
    closeStorySession,
    openCompare,
    openStorySession,
    openLesson,
    replaceSearchAndBump,
    bumpUrlEpoch,
    handleOpenEntity,
    setMobileDrawerSnap: (snap) => setMobileDrawerSnap(snap),
    setStories,
    setStoriesError,
  });

  // 每次提交后刷新，异步回调据此读取最新上下文，而不是点击当帧的快照。
  useLayoutEffect(() => {
    modeActionContextRef.current = modeActionContext();
  });

  const latestModeActionContext = (intentToken?: number): ModeActionContext => ({
    ...(modeActionContextRef.current ?? modeActionContext()),
    compareActive: useCompareSession.getState().active,
    storySessionId: useStorySession.getState().storyId,
    intentToken,
  });

  const runModeAction = (
    run: (mod: typeof import('@/app/mode-actions'), ctx: ModeActionContext) => void,
  ) => {
    const token = beginIntent();
    const loaded = modeActionsRef.current;
    if (loaded) {
      run(loaded, latestModeActionContext(token));
      return;
    }
    void loadModeActions()
      .then((mod) => {
        if (!isCurrentIntent(token)) return;
        run(mod, latestModeActionContext(token));
      })
      .catch(() => {
        if (isCurrentIntent(token)) useLazyLoadNotice.getState().show();
      });
  };

  // 同步完成的竞争操作（开课、关闭课程/对比/专题）同样推进序号，丢弃仍在等待的过期回调。
  const openLessonFromUi = (id: string) => {
    invalidateIntent();
    openLesson(id);
  };
  const closeLessonFromUi = () => {
    invalidateIntent();
    closeLesson();
  };
  const closeCompareFromUi = () => {
    invalidateIntent();
    closeCompareAndClearUrl();
  };
  const closeStoryFromUi = () => {
    invalidateIntent();
    closeStoryAndClearUrl();
  };
  const closeStoryEmptyFromUi = () => {
    invalidateIntent();
    closeStoryEmptyAndClearUrl();
  };

  const handleDesktopModeChange = (nextMode: DesktopAppMode) => {
    runModeAction((mod, ctx) => mod.changeDesktopMode(ctx, nextMode));
  };

  const handleSelectStory = (storyId: string) => {
    runModeAction((mod, ctx) => mod.selectStory(ctx, storyId));
  };

  const handleMobileModeChange = (nextMode: MobileAppMode) => {
    runModeAction((mod, ctx) => mod.changeMobileMode(ctx, nextMode));
  };

  const handleOnboardingDemo = (payload: OnboardingDemoPayload) => {
    runModeAction((mod, ctx) => mod.runOnboardingDemo(ctx, payload));
  };

  const handleDismissOnboarding = () => {
    setOnboardingActive(false);
    setOnboardingStepIndex(0);
  };

  const handleSkipOnboarding = () => {
    writeOnboardingStatus('skipped');
    handleDismissOnboarding();
  };

  const showOnboarding = Boolean(
    onboardingActive &&
    !helpOpen &&
    !searchOpen &&
    !priceCardOpen &&
    !tableViewsOpen &&
    !active &&
    !mobileLongPress &&
    !profileActive &&
    (!(compareActive || urlMode === 'compare') || guidedCompare),
  );

  const handleShortcutModeSwitch = (nextMode: ShortcutModeId) => {
    runModeAction((mod, ctx) => mod.switchShortcutMode(ctx, nextMode));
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
    onSkipOnboarding: handleSkipOnboarding,
    onCloseEntity: handleCloseEntity,
    onCloseLesson: closeLessonFromUi,
    onSwitchMode: handleShortcutModeSwitch,
    onExitModeToExplore: () => runModeAction((mod, ctx) => mod.exitModeToExplore(ctx)),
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
        onOpenLesson={openLessonFromUi}
        onDesktopMode={handleDesktopModeChange}
        onMobileMode={handleMobileModeChange}
        onOpenSearch={handleOpenSearch}
      />
      <AppStatusBanners />
      <LazyLoadNotice />
      {yearClampNotice ? (
        <ErrorBoundary
          title="年份提示加载失败"
          variant="inline"
          resetKey={`${yearClampNotice.requestedYear}-${yearClampNotice.clampedYear}`}
          fallbackClassName="year-clamp-notice-boundary"
          onDismiss={dismissYearClampNotice}
        >
          <Suspense fallback={null}>
            <YearClampNotice info={yearClampNotice} onDismiss={dismissYearClampNotice} />
          </Suspense>
        </ErrorBoundary>
      ) : null}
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
        onboardingStepIndex={onboardingStepIndex}
        onOnboardingStepChange={setOnboardingStepIndex}
        onSelectPlace={handleTreeSelect}
        onSelectExample={applyDeepLink}
        onCloseLesson={closeLessonFromUi}
        onSelectStory={handleSelectStory}
        onCloseStory={closeStoryFromUi}
        onCloseStoryEmpty={closeStoryEmptyFromUi}
        onCloseCompare={closeCompareFromUi}
        onOpenEntity={handleOpenEntity}
        onCloseEntity={handleCloseEntity}
        onOnboardingDemo={handleOnboardingDemo}
        onOnboardingDismiss={handleDismissOnboarding}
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
