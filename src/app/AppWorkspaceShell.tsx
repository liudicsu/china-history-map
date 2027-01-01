import { Suspense } from 'react';
import { ErrorBoundary } from '@/app/ErrorBoundary';
import { createRetryableLazy } from '@/app/retryable-lazy';
import type { UnitIndex } from '@/map/unit-index';
import type { AppMode } from '@/map/url';
import { useCompareSession } from '@/modes/compare/store';
import type { TryExample } from '@/onboarding/examples';
import type { OnboardingDemoPayload } from '@/onboarding/OnboardingHost';
import { useEntityPanel } from '@/store/entity-panel';
import { useMapCommands } from '@/store/map-commands';
import { useMobileUi } from '@/store/mobile-ui';
import type { LookupStore } from '@/workers/lookup-types';
import type { Lesson } from '../../schema/lesson';
import type { Story } from '../../schema/story';

const MapView = createRetryableLazy(() =>
  import('@/map/MapView').then((m) => ({ default: m.MapView })),
);
const WorkspacePanels = createRetryableLazy(() =>
  import('@/app/WorkspacePanels').then((m) => ({ default: m.WorkspacePanels })),
);
const PlaceTreePanel = createRetryableLazy(() =>
  import('@/search/PlaceTreePanel').then((m) => ({ default: m.PlaceTreePanel })),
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
  onboardingStepIndex: number;
  onOnboardingStepChange: (stepIndex: number) => void;
  onSelectPlace: (placeId: string) => void;
  onSelectExample: (example: TryExample) => void;
  onCloseLesson: () => void;
  onSelectStory: (storyId: string) => void;
  onCloseStory: () => void;
  onCloseStoryEmpty: () => void;
  onCloseCompare: () => void;
  onOpenEntity: (id: string) => void;
  onCloseEntity: () => void;
  onOnboardingDemo: (payload: OnboardingDemoPayload) => void;
  onOnboardingDismiss: () => void;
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
  onboardingStepIndex,
  onOnboardingStepChange,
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
  onOnboardingDismiss,
}: AppWorkspaceShellProps) {
  const compareActive = useCompareSession((s) => s.active);
  const modernPlaceId = useMapCommands((s) => s.modernPlaceId);
  const entityId = useEntityPanel((s) => s.entityId);
  const entityOpen = useEntityPanel((s) => s.open);
  const mobilePlaceTreeOpen = useMobileUi((s) => s.placeTreeOpen);
  const setMobilePlaceTreeOpen = useMobileUi((s) => s.setPlaceTreeOpen);

  const isExploreEmpty =
    !compareActive &&
    urlMode !== 'story' &&
    urlMode !== 'route' &&
    !activeLesson &&
    !(entityOpen && entityId);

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
      <ErrorBoundary title="面板区域加载失败" variant="panel" resetKey={urlEpoch}>
        <Suspense fallback={null}>
          <WorkspacePanels
            isMobile={isMobile}
            year={year}
            urlEpoch={urlEpoch}
            urlMode={urlMode}
            activeLesson={activeLesson}
            stories={stories}
            unitIndex={unitIndex}
            lookupStore={lookupStore}
            showOnboarding={showOnboarding}
            onboardingStepIndex={onboardingStepIndex}
            onOnboardingStepChange={onOnboardingStepChange}
            onSelectExample={onSelectExample}
            onCloseLesson={onCloseLesson}
            onSelectStory={onSelectStory}
            onCloseStory={onCloseStory}
            onCloseStoryEmpty={onCloseStoryEmpty}
            onCloseCompare={onCloseCompare}
            onOpenEntity={onOpenEntity}
            onCloseEntity={onCloseEntity}
            onOnboardingDemo={onOnboardingDemo}
            onOnboardingDismiss={onOnboardingDismiss}
          />
        </Suspense>
      </ErrorBoundary>
    </main>
  );
}
