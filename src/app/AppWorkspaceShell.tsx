import { Suspense } from 'react';
import { ErrorBoundary } from '@/app/ErrorBoundary';
import { createRetryableLazy } from '@/app/retryable-lazy';
import type { UnitIndex } from '@/map/unit-index';
import type { AppMode } from '@/map/url';
import { useCompareSession } from '@/modes/compare/store';
import { useStorySession } from '@/modes/story/store';
import type { TryExample } from '@/onboarding/examples';
import type { OnboardingStep, OnboardingStepId } from '@/onboarding/model';
import { useEntityPanel } from '@/store/entity-panel';
import { useMapCommands } from '@/store/map-commands';
import { useMobileUi } from '@/store/mobile-ui';
import type { LookupStore } from '@/workers/lookup-types';
import type { Lesson } from '../../schema/lesson';
import type { Story } from '../../schema/story';

const LessonPanel = createRetryableLazy(() =>
  import('@/learn/LessonPanel').then((m) => ({ default: m.LessonPanel })),
);
const MapView = createRetryableLazy(() =>
  import('@/map/MapView').then((m) => ({ default: m.MapView })),
);
const PlaceTreePanel = createRetryableLazy(() =>
  import('@/search/PlaceTreePanel').then((m) => ({ default: m.PlaceTreePanel })),
);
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
const EntityPanel = createRetryableLazy(() =>
  import('@/panels/EntityPanel').then((m) => ({ default: m.EntityPanel })),
);
const MobileBottomDrawer = createRetryableLazy(() =>
  import('@/mobile/MobileBottomDrawer').then((m) => ({ default: m.MobileBottomDrawer })),
);
const OnboardingBubble = createRetryableLazy(() =>
  import('@/onboarding/OnboardingBubble').then((m) => ({ default: m.OnboardingBubble })),
);
const TryExamples = createRetryableLazy(() =>
  import('@/onboarding/TryExamples').then((m) => ({ default: m.TryExamples })),
);

export interface AppWorkspaceShellProps {
  isMobile: boolean;
  year: number;
  urlEpoch: number;
  urlMode: AppMode | null;
  activeLesson: Lesson | null;
  stories: Story[];
  unitIndex: UnitIndex | null;
  lookupStore: LookupStore | null;
  showOnboarding: boolean;
  onboardingStep: OnboardingStep | null;
  onSelectPlace: (placeId: string) => void;
  onSelectExample: (example: TryExample) => void;
  onCloseLesson: () => void;
  onSelectStory: (storyId: string) => void;
  onCloseStory: () => void;
  onCloseStoryEmpty: () => void;
  onCloseCompare: () => void;
  onOpenEntity: (id: string) => void;
  onCloseEntity: () => void;
  onOnboardingDemo: (stepId: OnboardingStepId) => void;
  onOnboardingPrev: () => void;
  onOnboardingNext: () => void;
  onOnboardingSkip: () => void;
}

export function AppWorkspaceShell({
  isMobile,
  year,
  urlEpoch,
  urlMode,
  activeLesson,
  stories,
  unitIndex,
  lookupStore,
  showOnboarding,
  onboardingStep,
  onSelectPlace,
  onSelectExample,
  onCloseLesson,
  onSelectStory,
  onCloseStory,
  onCloseStoryEmpty,
  onCloseCompare,
  onOpenEntity,
  onCloseEntity,
  onOnboardingDemo,
  onOnboardingPrev,
  onOnboardingNext,
  onOnboardingSkip,
}: AppWorkspaceShellProps) {
  const storySessionId = useStorySession((s) => s.storyId);
  const compareActive = useCompareSession((s) => s.active);
  const modernPlaceId = useMapCommands((s) => s.modernPlaceId);
  const entityId = useEntityPanel((s) => s.entityId);
  const entityOpen = useEntityPanel((s) => s.open);
  const mobilePlaceTreeOpen = useMobileUi((s) => s.placeTreeOpen);
  const setMobilePlaceTreeOpen = useMobileUi((s) => s.setPlaceTreeOpen);
  const setMobileDrawerSnap = useMobileUi((s) => s.setDrawerSnap);
  const mobileMapActions = useMobileUi((s) => s.mapActions);

  const isExploreEmpty =
    !compareActive &&
    urlMode !== 'story' &&
    urlMode !== 'route' &&
    !activeLesson &&
    !(entityOpen && entityId);

  const mobileEntityTitle =
    entityOpen && entityId ? (unitIndex?.units[entityId]?.name ?? entityId) : null;

  const activeStory =
    urlMode === 'story' && storySessionId
      ? stories.find((s) => s.id === storySessionId)
      : undefined;

  return (
    <main
      className={`app-main app-main-with-tree${isMobile && activeLesson ? ' has-mobile-lesson' : ''}`}
    >
      <ErrorBoundary title="地名目录加载失败" variant="panel">
        <Suspense fallback={<aside className="place-tree" aria-hidden="true" />}>
          <PlaceTreePanel
            index={unitIndex}
            selectedPlaceId={modernPlaceId}
            onSelectPlace={(placeId) => {
              onSelectPlace(placeId);
              if (isMobile) setMobilePlaceTreeOpen(false);
            }}
            mobileOpen={isMobile && mobilePlaceTreeOpen}
            onCloseMobile={() => setMobilePlaceTreeOpen(false)}
            showExploreExamples={!isMobile && isExploreEmpty}
            onSelectExample={onSelectExample}
          />
        </Suspense>
      </ErrorBoundary>
      <ErrorBoundary title="地图引擎加载失败" variant="map">
        <Suspense
          fallback={
            <div className="map-view map-view-loading" role="status" aria-label="正在加载地图引擎">
              正在加载历史地图…
            </div>
          }
        >
          <MapView />
        </Suspense>
      </ErrorBoundary>
      {isMobile && isExploreEmpty ? (
        <ErrorBoundary
          title="示例入口加载失败"
          variant="inline"
          resetKey={urlEpoch}
          fallbackClassName="mobile-explore-try-error"
        >
          <Suspense fallback={null}>
            <TryExamples
              mode="explore"
              compact
              className="mobile-explore-try-bar"
              heading="试试看"
              onSelectExample={onSelectExample}
            />
          </Suspense>
        </ErrorBoundary>
      ) : null}
      {activeLesson ? (
        <ErrorBoundary title="课程面板加载失败" variant="panel" resetKey={activeLesson.id}>
          <Suspense fallback={null}>
            <LessonPanel key={activeLesson.id} lesson={activeLesson} onClose={onCloseLesson} />
          </Suspense>
        </ErrorBoundary>
      ) : null}
      {urlMode === 'story' && storySessionId ? (
        activeStory ? (
          <ErrorBoundary title="专题面板加载失败" variant="panel" resetKey={activeStory.id}>
            <Suspense fallback={null}>
              <StoryPanel
                key={activeStory.id}
                story={activeStory}
                stories={stories}
                onSelectStory={onSelectStory}
                onClose={onCloseStory}
              />
            </Suspense>
          </ErrorBoundary>
        ) : null
      ) : urlMode === 'story' && !storySessionId ? (
        <ErrorBoundary title="专题入口加载失败" variant="panel" resetKey={urlEpoch}>
          <Suspense fallback={null}>
            <StoryEmptyPanel onSelectExample={onSelectExample} onClose={onCloseStoryEmpty} />
          </Suspense>
        </ErrorBoundary>
      ) : null}
      {urlMode === 'route' ? (
        <ErrorBoundary title="路线估算面板加载失败" variant="panel" resetKey={urlEpoch}>
          <Suspense fallback={null}>
            <RoutePanel urlEpoch={urlEpoch} onSelectExample={onSelectExample} />
          </Suspense>
        </ErrorBoundary>
      ) : null}
      {compareActive ? (
        <ErrorBoundary title="对比视图加载失败" variant="panel" resetKey={urlEpoch}>
          <Suspense fallback={null}>
            <CompareShell
              index={unitIndex}
              onSelectExample={onSelectExample}
              onClose={onCloseCompare}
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
              onClose={onCloseEntity}
              onYearChange={(y) => useMapCommands.getState().go({ year: y })}
              onOpenEntity={onOpenEntity}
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
                onOpenEntity(id);
              }}
              onCloseAll={() => {
                onCloseEntity();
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
                    onClose={onCloseEntity}
                    onYearChange={(y) => useMapCommands.getState().go({ year: y })}
                    onOpenEntity={onOpenEntity}
                  />
                </Suspense>
              ) : null}
            </MobileBottomDrawer>
          </Suspense>
        </ErrorBoundary>
      ) : null}
      {showOnboarding && onboardingStep ? (
        <ErrorBoundary title="引导提示加载失败" variant="inline" resetKey={onboardingStep.id}>
          <Suspense fallback={null}>
            <OnboardingBubble
              step={onboardingStep}
              onDemo={onOnboardingDemo}
              onPrev={onOnboardingPrev}
              onNext={onOnboardingNext}
              onSkip={onOnboardingSkip}
            />
          </Suspense>
        </ErrorBoundary>
      ) : null}
    </main>
  );
}
