import { useEffect, useMemo, useState } from 'react';
import { createEraIndex, type EraIndex, type ErasData } from '@/lib/era';
import { paintedRegimes, type TerritoryIndex } from '@/map/territory';
import { formatMobileYearBadge } from './layout-model';
import { useIsMobile } from './useIsMobile';

let cachedEraIndex: EraIndex | null = null;
let inflightEraPromise: Promise<EraIndex | null> | null = null;

function loadEraIndex(baseUrl: string): Promise<EraIndex | null> {
  if (cachedEraIndex) return Promise.resolve(cachedEraIndex);
  if (inflightEraPromise) return inflightEraPromise;
  inflightEraPromise = fetch(`${baseUrl}data/eras/eras.json`)
    .then((res) => (res.ok ? (res.json() as Promise<ErasData>) : null))
    .then((data) => {
      if (!data || !Array.isArray(data.eras)) return null;
      cachedEraIndex = createEraIndex(data);
      return cachedEraIndex;
    })
    .catch(() => null);
  return inflightEraPromise;
}

export function MobileYearBadge({
  year,
  territoryIndex,
}: {
  year: number;
  territoryIndex: TerritoryIndex | null;
}) {
  const isMobile = useIsMobile();
  const [eraIndex, setEraIndex] = useState<EraIndex | null>(cachedEraIndex);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    if (!isMobile || eraIndex) return;
    let cancelled = false;
    void loadEraIndex(import.meta.env.BASE_URL).then((idx) => {
      if (!cancelled && idx) setEraIndex(idx);
    });
    return () => {
      cancelled = true;
    };
  }, [isMobile, eraIndex]);

  const badge = useMemo(() => {
    const yearLabel = eraIndex ? eraIndex.getYearLabels(year) : null;
    const fallbackRegimes = territoryIndex
      ? paintedRegimes(territoryIndex, year).map((item) => item.name)
      : [];
    return formatMobileYearBadge(year, yearLabel, fallbackRegimes);
  }, [eraIndex, year, territoryIndex]);

  if (!isMobile) return null;

  return (
    <div className="mobile-year-badge-wrap" data-testid="mobile-year-badge-wrap">
      <button
        type="button"
        className="mobile-year-badge"
        data-testid="mobile-year-badge"
        aria-expanded={expanded}
        aria-label={`年份角标：${badge.text}，点击展开并立政权与年号`}
        onClick={() => setExpanded((v) => !v)}
      >
        <span className="mobile-year-badge-text">{badge.text}</span>
        <span className="mobile-year-badge-caret" aria-hidden="true">
          {expanded ? '▴' : '▾'}
        </span>
      </button>
      {expanded ? (
        <div
          className="mobile-year-badge-popover"
          data-testid="mobile-year-badge-popover"
          role="dialog"
          aria-label={`${year} 年并立政权与年号`}
        >
          <div className="mobile-year-badge-popover-head">
            <strong>
              {year} 年{badge.ganzhi ? ` · ${badge.ganzhi}` : ''}
            </strong>
            <button
              type="button"
              data-testid="mobile-year-badge-close"
              aria-label="收起年份角标详情"
              onClick={() => setExpanded(false)}
            >
              ✕
            </button>
          </div>
          {badge.entries.length > 0 ? (
            <ul className="mobile-year-badge-list" data-testid="mobile-year-badge-list">
              {badge.entries.map((entry, idx) => (
                <li key={`${entry.regimeId}-${idx}`}>
                  <span className="mobile-year-badge-regime">{entry.regime}</span>
                  {entry.label ? (
                    <span className="mobile-year-badge-era">{entry.label}</span>
                  ) : null}
                  {entry.ruler ? (
                    <span className="mobile-year-badge-meta">{entry.ruler}</span>
                  ) : null}
                  {entry.months ? (
                    <span className="mobile-year-badge-meta">{entry.months}</span>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mobile-year-badge-empty">本年暂无更多年号记录</p>
          )}
        </div>
      ) : null}
    </div>
  );
}
