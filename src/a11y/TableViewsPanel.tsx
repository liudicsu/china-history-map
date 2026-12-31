import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDialogFocus } from './useDialogFocus';
import { getCachedEraIndex, loadEraIndex } from '@/lib/era/load';
import type { EraIndex } from '@/lib/era';
import type { UnitIndex } from '@/map/unit-index';
import type { LookupStore } from '@/workers/lookup-types';
import { lookupEntity } from '@/workers/lookup-query';
import { useTableViews } from '@/store/table-views';
import {
  buildRegimeChronologyTable,
  buildRouteSegmentsTable,
  buildUnitLineageTable,
  type TableViewTabId,
} from './table-views';
import './table-views.css';

type Props = {
  year: number;
  entityId: string | null;
  lookupStore: LookupStore | null;
  unitIndex: UnitIndex | null;
};

const TABS: ReadonlyArray<{ id: TableViewTabId; label: string }> = [
  { id: 'regimes', label: '政权纪年表' },
  { id: 'lineage', label: '政区沿革表' },
  { id: 'route', label: '路线分段表' },
];

/**
 * DESIGN §16 — 三类语义化表格替代视图（可折叠二级入口）。
 * 使用语义化 <table> / <caption> / <thead> / <th scope> / <tbody>。
 */
export function TableViewsPanel({ year, entityId, lookupStore, unitIndex }: Props) {
  const open = useTableViews((s) => s.open);
  const activeTab = useTableViews((s) => s.activeTab);
  const setOpen = useTableViews((s) => s.setOpen);
  const setActiveTab = useTableViews((s) => s.setActiveTab);
  const routeSnapshot = useTableViews((s) => s.routeSnapshot);
  const paintedRegimes = useTableViews((s) => s.paintedRegimes);
  const [eraIndex, setEraIndex] = useState<EraIndex | null>(() => getCachedEraIndex());
  const panelRef = useRef<HTMLElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const handleClose = useCallback(() => setOpen(false), [setOpen]);

  useDialogFocus({
    open,
    containerRef: panelRef,
    initialFocusRef: closeBtnRef,
    onEscape: handleClose,
  });

  useEffect(() => {
    if (!open || eraIndex) return;
    let cancelled = false;
    void loadEraIndex(import.meta.env.BASE_URL).then((idx) => {
      if (!cancelled && idx) setEraIndex(idx);
    });
    return () => {
      cancelled = true;
    };
  }, [open, eraIndex]);

  const regimeTable = useMemo(() => {
    const yearLabel = eraIndex ? eraIndex.getYearLabels(year) : null;
    return buildRegimeChronologyTable(year, yearLabel, paintedRegimes);
  }, [eraIndex, year, paintedRegimes]);

  const lineageTable = useMemo(() => {
    const lookupResult =
      entityId && lookupStore ? lookupEntity(lookupStore, { id: entityId, t: year }) : null;
    return buildUnitLineageTable(entityId, year, lookupResult, unitIndex);
  }, [entityId, lookupStore, year, unitIndex]);

  const routeTable = useMemo(() => buildRouteSegmentsTable(routeSnapshot), [routeSnapshot]);

  if (!open) return null;

  return (
    <aside
      ref={panelRef}
      tabIndex={-1}
      className="table-views-panel"
      data-testid="table-views-panel"
      aria-label="地图表格替代视图"
    >
      <header className="table-views-header">
        <h2 className="table-views-title" id="table-views-heading">
          表格替代视图
        </h2>
        <button
          ref={closeBtnRef}
          type="button"
          className="table-views-close"
          data-testid="table-views-close"
          aria-label="收起表格替代视图"
          onClick={() => setOpen(false)}
        >
          收起
        </button>
      </header>

      <div className="table-views-tabs" role="tablist" aria-labelledby="table-views-heading">
        {TABS.map((tab) => {
          const selected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              id={`table-view-tab-${tab.id}`}
              aria-selected={selected}
              aria-controls={`table-view-panel-${tab.id}`}
              data-testid={`table-view-tab-${tab.id}`}
              className={`table-views-tab${selected ? ' is-active' : ''}`}
              onClick={() => setActiveTab(tab.id)}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <div className="table-views-body" tabIndex={0}>
        {activeTab === 'regimes' ? (
          <div
            role="tabpanel"
            id="table-view-panel-regimes"
            aria-labelledby="table-view-tab-regimes"
            data-testid="table-view-panel-regimes"
          >
            {regimeTable.rows.length > 0 ? (
              <div className="table-views-scroll" tabIndex={0}>
                <table className="a11y-data-table" data-testid="table-regimes">
                  <caption>{regimeTable.caption}</caption>
                  <thead>
                    <tr>
                      {regimeTable.columns.map((col) => (
                        <th key={col} scope="col">
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {regimeTable.rows.map((row) => (
                      <tr key={row.id}>
                        <th scope="row">{row.regime}</th>
                        <td>{row.eraLabel}</td>
                        <td>{row.ruler}</td>
                        <td>{row.dateRange}</td>
                        <td>{row.note}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="table-views-empty" data-testid="table-regimes-empty">
                {regimeTable.emptyMessage}
              </p>
            )}
          </div>
        ) : null}

        {activeTab === 'lineage' ? (
          <div
            role="tabpanel"
            id="table-view-panel-lineage"
            aria-labelledby="table-view-tab-lineage"
            data-testid="table-view-panel-lineage"
          >
            {lineageTable.rows.length > 0 ? (
              <div className="table-views-scroll" tabIndex={0}>
                <table className="a11y-data-table" data-testid="table-lineage">
                  <caption>{lineageTable.caption}</caption>
                  <thead>
                    <tr>
                      {lineageTable.columns.map((col) => (
                        <th key={col} scope="col">
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {lineageTable.rows.map((row) => (
                      <tr
                        key={row.id}
                        className={row.isActiveAtYear ? 'is-current-row' : undefined}
                      >
                        <th scope="row">{row.name}</th>
                        <td>{row.level}</td>
                        <td>{row.span}</td>
                        <td>{row.affiliation}</td>
                        <td>{row.note}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="table-views-empty" data-testid="table-lineage-empty">
                {lineageTable.emptyMessage}
              </p>
            )}
          </div>
        ) : null}

        {activeTab === 'route' ? (
          <div
            role="tabpanel"
            id="table-view-panel-route"
            aria-labelledby="table-view-tab-route"
            data-testid="table-view-panel-route"
          >
            {routeTable.summary ? (
              <p className="table-views-summary" data-testid="table-route-summary">
                {routeTable.summary}
              </p>
            ) : null}
            {routeTable.rows.length > 0 ? (
              <div className="table-views-scroll" tabIndex={0}>
                <table className="a11y-data-table" data-testid="table-route">
                  <caption>{routeTable.caption}</caption>
                  <thead>
                    <tr>
                      {routeTable.columns.map((col) => (
                        <th key={col} scope="col">
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {routeTable.rows.map((row) => (
                      <tr key={row.id}>
                        <th scope="row">{row.seq}</th>
                        <td>{row.from}</td>
                        <td>{row.to}</td>
                        <td>{row.mode}</td>
                        <td>{row.lengthKm}</td>
                        <td>{row.confidence}</td>
                        <td>{row.daysLabel}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="table-views-empty" data-testid="table-route-empty">
                {routeTable.emptyMessage}
              </p>
            )}
          </div>
        ) : null}
      </div>
    </aside>
  );
}
export default TableViewsPanel;
