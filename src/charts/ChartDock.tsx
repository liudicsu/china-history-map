/**
 * ChartDock — DESIGN §3.6 / §11.1 (TR-180 / M5 5.2).
 * Bottom expandable series dock aligned with the main timeline.
 */
import { useEffect, useMemo, useState } from 'react';
import { useChartDock } from '@/store/chart-dock';
import { DEFAULT_GLOBAL_SERIES, PINNABLE_GLOBALS } from '@/store/chart-dock-series';
import { SeriesChart } from './SeriesChart';
import {
  buildGlobalSeriesCatalog,
  findLocalSeriesForLabel,
  hasLocalSeriesForSelection,
  observationsFromFile,
  resolveVisibleSeries,
  type ChartSeries,
} from './series-model';
import type { Observation } from '../../schema/types';
import './chart-dock.css';

export type ChartDockProps = {
  year: number;
  onYearChange: (year: number) => void;
  selectionLabel?: string | null;
  coreObservations?: Observation[];
  econNcObservations?: Observation[];
  open?: boolean;
};

async function fetchJson(url: string): Promise<unknown | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export function ChartDock({
  year,
  onYearChange,
  selectionLabel = null,
  coreObservations,
  econNcObservations,
  open: openProp,
}: ChartDockProps) {
  const openStore = useChartDock((s) => s.open);
  const open = openProp ?? openStore;
  const pinnedSeriesIds = useChartDock((s) => s.pinnedSeriesIds);
  const toggleOpen = useChartDock((s) => s.toggleOpen);
  const togglePin = useChartDock((s) => s.togglePin);
  const setHoverEntityId = useChartDock((s) => s.setHoverEntityId);

  const [fetchedCore, setFetchedCore] = useState<Observation[] | null>(null);
  const [fetchedNc, setFetchedNc] = useState<Observation[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (coreObservations) return;
    let cancelled = false;
    const base = import.meta.env.BASE_URL;
    void (async () => {
      const raw = await fetchJson(base + 'data/core/econ-observations.json');
      if (cancelled) return;
      if (!raw) {
        setLoadError('序列数据未加载');
        return;
      }
      setFetchedCore(observationsFromFile(raw));
      setLoadError(null);
    })();
    return () => {
      cancelled = true;
    };
  }, [coreObservations]);

  useEffect(() => {
    if (econNcObservations) return;
    let cancelled = false;
    const base = import.meta.env.BASE_URL;
    void (async () => {
      const raw = await fetchJson(base + 'data/econ-nc/econ-observations.json');
      if (cancelled) return;
      if (raw) setFetchedNc(observationsFromFile(raw));
    })();
    return () => {
      cancelled = true;
    };
  }, [econNcObservations]);

  const core = useMemo(
    () => coreObservations ?? fetchedCore ?? [],
    [coreObservations, fetchedCore],
  );
  const econNc = useMemo(
    () => econNcObservations ?? fetchedNc ?? [],
    [econNcObservations, fetchedNc],
  );

  const catalog = useMemo(() => buildGlobalSeriesCatalog(core, econNc), [core, econNc]);
  const local = useMemo(
    () => findLocalSeriesForLabel(core, selectionLabel),
    [core, selectionLabel],
  );
  const visible: ChartSeries[] = useMemo(
    () =>
      resolveVisibleSeries({
        catalog,
        local,
        pinnedIds: pinnedSeriesIds,
        max: 3,
      }),
    [catalog, local, pinnedSeriesIds],
  );
  const showEmptyLocal =
    Boolean(selectionLabel) && !hasLocalSeriesForSelection(local, selectionLabel);

  return (
    <div
      className={'chart-dock' + (open ? ' is-open' : '')}
      data-testid="chart-dock"
      data-open={open ? '1' : '0'}
    >
      <div className="chart-dock-bar">
        <button
          type="button"
          className="chart-dock-toggle"
          data-testid="chart-dock-toggle"
          aria-expanded={open}
          onClick={toggleOpen}
        >
          图表坞{open ? '▾' : '▴'}
        </button>
        {open ? (
          <div className="chart-dock-pins" data-testid="chart-dock-pins">
            {PINNABLE_GLOBALS.map((p) => {
              const pinned = pinnedSeriesIds.includes(p.id);
              return (
                <button
                  key={p.id}
                  type="button"
                  className={'chart-dock-pin' + (pinned ? ' is-pinned' : '')}
                  data-testid={'chart-pin-' + p.id}
                  aria-pressed={pinned}
                  onClick={() => togglePin(p.id)}
                >
                  {pinned ? '钉住·' : '钉住 '}
                  {p.label}
                </button>
              );
            })}
          </div>
        ) : null}
      </div>
      {open ? (
        <div className="chart-dock-body" data-testid="chart-dock-body" style={{ height: 200 }}>
          {loadError ? <p className="chart-dock-error">{loadError}</p> : null}
          {showEmptyLocal ? (
            <p className="chart-dock-empty-local" data-testid="chart-dock-empty-local">
              该地暂无序列数据
            </p>
          ) : null}
          <div className="chart-dock-charts">
            {visible.map((s) => (
              <SeriesChart
                key={s.id}
                series={s}
                year={year}
                onYearChange={onYearChange}
                onHoverEntity={setHoverEntityId}
                width={Math.floor(900 / Math.max(1, visible.length))}
                height={170}
              />
            ))}
            {visible.length === 0 && !loadError ? (
              <p className="chart-dock-empty">
                暂无可用序列（默认 {DEFAULT_GLOBAL_SERIES.join(', ')}）
              </p>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
