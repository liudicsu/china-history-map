import { useCompareSession } from '@/modes/compare/store';
import { resolveShortcut } from '@/shortcuts/resolve';
import type { EscStackSnapshot } from '@/shortcuts/model';
import { useChartDock } from '@/store/chart-dock';
import { useEntityPanel } from '@/store/entity-panel';
import { useMobileUi } from '@/store/mobile-ui';
import { usePriceCard } from '@/store/price-card';
import { useShortcuts } from '@/store/shortcuts';
import { useTableViews } from '@/store/table-views';
import type { UseAppKeyboardShortcutsOptions } from './useAppKeyboardShortcuts';

/** Esc 状态快照：同步预判与异步分发共用，避免两套浮层判定不一致。 */
export function getAppEscSnapshot(options: UseAppKeyboardShortcutsOptions): EscStackSnapshot {
  const { searchOpen, showOnboarding, hasActiveLesson, isMobile, urlMode } = options;
  const sc = useShortcuts.getState();
  const mob = useMobileUi.getState();
  const ent = useEntityPanel.getState();
  return {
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
  };
}

/** 在动态加载分发器之前同步判断本次按键是否需要阻止浏览器默认行为。 */
export function shouldPreventShortcutDefault(
  event: KeyboardEvent,
  options: UseAppKeyboardShortcutsOptions,
): boolean {
  const action = resolveShortcut(event, { helpOpen: useShortcuts.getState().helpOpen });
  if (!action) return false;
  if (action.type === 'escape') return Object.values(getAppEscSnapshot(options)).some(Boolean);
  return true;
}
