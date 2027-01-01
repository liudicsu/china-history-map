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

  return (
    <>
      {searchOpen || priceCardOpen || helpOpen || tableViewsOpen ? (
        <ErrorBoundary title="浮层加载失败" variant="panel">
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
