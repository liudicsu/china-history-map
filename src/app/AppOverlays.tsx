import { Suspense } from 'react';
import { AiNotice } from '@/app/AiNotice';
import { ErrorBoundary } from '@/app/ErrorBoundary';
import { createRetryableLazy } from '@/app/retryable-lazy';
import type { SearchHit } from '@/lib/search/types';
import type { UnitIndex } from '@/map/unit-index';
import { usePriceCard } from '@/store/price-card';
import { useShortcuts } from '@/store/shortcuts';
import { useTableViews } from '@/store/table-views';
import type { LookupStore } from '@/workers/lookup-types';

export interface OverlayOpenState {
  searchOpen: boolean;
  priceCardOpen: boolean;
  helpOpen: boolean;
  tableViewsOpen: boolean;
}

/**
 * TR-230：外层 OverlayPanels chunk 自身加载失败时，内层各浮层的错误边界尚未挂载。
 * 外层边界按当前打开的浮层给出与内层一致的失败标题。
 */
export function overlayLoadFailureTitle(state: OverlayOpenState): string {
  if (state.priceCardOpen) return '物价换算面板加载失败';
  if (state.searchOpen) return '搜索面板加载失败';
  if (state.helpOpen) return '快捷键帮助加载失败';
  if (state.tableViewsOpen) return '表格视图加载失败';
  return '浮层加载失败';
}

const OverlayPanels = createRetryableLazy(() =>
  import('@/app/OverlayPanels').then((m) => ({ default: m.OverlayPanels })),
);

export interface AppOverlaysProps {
  year: number;
  lookupStore: LookupStore | null;
  unitIndex: UnitIndex | null;
  unitIndexLoading: boolean;
  unitIndexError: string | null;
  searchOpen: boolean;
  searchEpoch: number;
  onRetryIndexes: () => void;
  onCloseSearch: () => void;
  onSelectSearchHit: (hit: SearchHit) => void;
}

export function AppOverlays({
  year,
  lookupStore,
  unitIndex,
  unitIndexLoading,
  unitIndexError,
  searchOpen,
  searchEpoch,
  onRetryIndexes,
  onCloseSearch,
  onSelectSearchHit,
}: AppOverlaysProps) {
  const priceCardOpen = usePriceCard((s) => s.open);
  const helpOpen = useShortcuts((s) => s.helpOpen);
  const tableViewsOpen = useTableViews((s) => s.open);

  const overlayResetKey = `${+searchOpen}${+priceCardOpen}${+helpOpen}${+tableViewsOpen}${searchEpoch}`;

  const handleDismissOverlays = () => {
    onCloseSearch();
    usePriceCard.getState().closeCard();
    useShortcuts.getState().setHelpOpen(false);
    useTableViews.getState().setOpen(false);
  };

  return (
    <>
      {searchOpen || priceCardOpen || helpOpen || tableViewsOpen ? (
        <ErrorBoundary
          title={overlayLoadFailureTitle({ searchOpen, priceCardOpen, helpOpen, tableViewsOpen })}
          variant="overlay"
          resetKey={overlayResetKey}
          onDismiss={handleDismissOverlays}
        >
          <Suspense fallback={null}>
            <OverlayPanels
              year={year}
              lookupStore={lookupStore}
              unitIndex={unitIndex}
              unitIndexLoading={unitIndexLoading}
              unitIndexError={unitIndexError}
              searchOpen={searchOpen}
              searchEpoch={searchEpoch}
              onRetryIndexes={onRetryIndexes}
              onCloseSearch={onCloseSearch}
              onSelectSearchHit={onSelectSearchHit}
            />
          </Suspense>
        </ErrorBoundary>
      ) : null}
      <AiNotice />
    </>
  );
}
