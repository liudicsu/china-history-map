import { useEffect } from 'react';
import { replaceYearInLocation, type AppMode } from '@/map/url';
import { useCompareSession } from '@/modes/compare/store';
import { useStorySession } from '@/modes/story/store';
import {
  isEditableTarget,
  resolveNextEscClose,
  resolveShortcut,
  stepKeyframeYear,
  stepStoryChapter,
  stepYearClamped,
  type ShortcutModeId,
} from '@/shortcuts/model';
import { useChartDock } from '@/store/chart-dock';
import { useEntityPanel } from '@/store/entity-panel';
import { useMapCommands } from '@/store/map-commands';
import { useMobileUi } from '@/store/mobile-ui';
import { usePriceCard } from '@/store/price-card';
import { useShortcuts } from '@/store/shortcuts';
import { useTableViews } from '@/store/table-views';
import type { Story } from '../../schema/story';

export interface UseAppKeyboardShortcutsOptions {
  year: number;
  urlMode: AppMode | null;
  stories: readonly Story[];
  isMobile: boolean;
  searchOpen: boolean;
  showOnboarding: boolean;
  hasActiveLesson: boolean;
  onOpenSearch: () => void;
  onCloseSearch: () => void;
  onSkipOnboarding: () => void;
  onCloseEntity: () => void;
  onCloseLesson: () => void;
  onSwitchMode: (mode: ShortcutModeId) => void;
  onExitModeToExplore: () => void;
}

export function useAppKeyboardShortcuts({
  year,
  urlMode,
  stories,
  isMobile,
  searchOpen,
  showOnboarding,
  hasActiveLesson,
  onOpenSearch,
  onCloseSearch,
  onSkipOnboarding,
  onCloseEntity,
  onCloseLesson,
  onSwitchMode,
  onExitModeToExplore,
}: UseAppKeyboardShortcutsOptions): void {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const action = resolveShortcut(event, { helpOpen: useShortcuts.getState().helpOpen });
      if (!action) return;

      switch (action.type) {
        case 'open-search': {
          event.preventDefault();
          onOpenSearch();
          return;
        }
        case 'toggle-help': {
          event.preventDefault();
          useShortcuts.getState().toggleHelp();
          return;
        }
        case 'switch-mode': {
          event.preventDefault();
          onSwitchMode(action.mode);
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
          const st = useStorySession.getState();
          if (urlMode === 'story' && st.storyId) {
            const activeStory = stories.find((s) => s.id === st.storyId);
            if (activeStory && activeStory.chapters.length > 0) {
              st.setChapter(
                stepStoryChapter(st.chapter, action.direction, activeStory.chapters.length),
              );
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
            onboardingVisible: showOnboarding,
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
            lessonPanelOpen: hasActiveLesson,
            placeTreeOpen: isMobile && mob.placeTreeOpen,
            profileActive: sc.mapOverlays.profileActive,
            storyModeOpen: urlMode === 'story',
            compareModeOpen: useCompareSession.getState().active,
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
              onCloseSearch();
              return;
            case 'onboarding-bubble':
              onSkipOnboarding();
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
              onCloseEntity();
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
              onCloseLesson();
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
              onExitModeToExplore();
              return;
          }
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
}
