import { Suspense } from 'react';
import { AiNotice } from '@/app/AiNotice';
import { ErrorBoundary } from '@/app/ErrorBoundary';
import { createRetryableLazy } from '@/app/retryable-lazy';
import type { SearchHit } from '@/lib/search/types';
import type { UnitIndex } from '@/map/unit-index';
import { useEntityPanel } from '@/store/entity-panel';
import { usePriceCard } from '@/store/price-card';
import { useShortcuts } from '@/store/shortcuts';
import { useTableViews } from '@/store/table-views';
import type { LookupStore } from '@/workers/lookup-types';

const SearchPalette = createRetryableLazy(() =>
  import('@/search/SearchPalette').then((m) => ({ default: m.SearchPalette })),
);
const PriceCardPanel = createRetryableLazy(() =>
  import('@/price/PriceCardPanel').then((m) => ({ default: m.PriceCardPanel })),
);
const ShortcutHelpOverlay = createRetryableLazy(() => import('@/shortcuts/ShortcutHelpOverlay'));
const TableViewsPanel = createRetryableLazy(() => import('@/a11y/TableViewsPanel'));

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
  const entityId = useEntityPanel((s) => s.entityId);
  const priceCardOpen = usePriceCard((s) => s.open);
  const helpOpen = useShortcuts((s) => s.helpOpen);
  const setHelpOpen = useShortcuts((s) => s.setHelpOpen);
  const tableViewsOpen = useTableViews((s) => s.open);

  return (
    <>
      {searchOpen ? (
        <ErrorBoundary title="搜索面板加载失败" variant="panel" resetKey={searchEpoch}>
          <Suspense fallback={null}>
            <SearchPalette
              key={searchEpoch}
              open={searchOpen}
              index={unitIndex}
              year={year}
              loading={unitIndexLoading}
              error={unitIndexError}
              onRetry={onRetryIndexes}
              onClose={onCloseSearch}
              onSelect={onSelectSearchHit}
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
    </>
  );
}
