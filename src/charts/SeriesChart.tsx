/**
 * Single series panel for ChartDock (DESIGN §11.1).
 */
import { useMemo, useRef } from 'react';
import { extent } from 'd3-array';
import { scaleLinear } from 'd3-scale';
import { YEAR_RANGE } from '@/map/url';
import type { ChartSeries } from './series-model';
import { confidenceLabel } from '@/lib/level-label';
import {
  breakIntoSegments,
  gapLabelsForSegments,
  segmentsToSvgPath,
  yearFromPointerX,
} from './path-segments';

export type SeriesChartProps = {
  series: ChartSeries;
  year: number;
  onYearChange: (year: number) => void;
  onHoverEntity?: (id: string | null) => void;
  width?: number;
  height?: number;
};

const MARGIN = { top: 28, right: 10, bottom: 24, left: 40 };
const X_DOMAIN: readonly [number, number] = [YEAR_RANGE[0], YEAR_RANGE[1]];

export function SeriesChart({
  series,
  year,
  onYearChange,
  onHoverEntity,
  width = 280,
  height = 180,
}: SeriesChartProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragging = useRef(false);
  const innerW = Math.max(10, width - MARGIN.left - MARGIN.right);
  const innerH = Math.max(10, height - MARGIN.top - MARGIN.bottom);

  const model = useMemo(() => {
    const x = scaleLinear().domain([X_DOMAIN[0], X_DOMAIN[1]]).range([0, innerW]);
    const yExtent = extent(series.points, (d) => d.value) as
      [number, number] | [undefined, undefined];
    const y0 = yExtent[0] ?? 0;
    const y1 = yExtent[1] ?? 1;
    const pad = y0 === y1 ? Math.max(1, Math.abs(y0) * 0.1 || 1) : (y1 - y0) * 0.1;
    const y = scaleLinear()
      .domain([y0 - pad, y1 + pad])
      .nice()
      .range([innerH, 0]);
    const segments = breakIntoSegments(series.points, series.kind);
    const pathD = segmentsToSvgPath(
      segments,
      (yy) => x(yy),
      (v) => y(v),
    );
    const gaps = gapLabelsForSegments(segments);
    const mid = x.ticks(5).filter((t) => t > X_DOMAIN[0] && t < X_DOMAIN[1]);
    const ticks = [X_DOMAIN[0], ...mid, X_DOMAIN[1]];
    return { x, y, pathD, gaps, ticks, segments };
  }, [series, innerW, innerH]);

  const scrub = (clientX: number) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const px = clientX - rect.left - MARGIN.left;
    const next = yearFromPointerX(px, innerW, X_DOMAIN[0], X_DOMAIN[1]);
    onYearChange(next);
  };

  return (
    <div
      className="series-chart"
      data-testid="series-chart"
      data-series-id={series.id}
      data-hover-id={series.entityKey ?? series.id}
      onMouseEnter={() => onHoverEntity?.(series.entityKey ?? series.id)}
      onMouseLeave={() => onHoverEntity?.(null)}
    >
      <div className="series-chart-meta">
        <div className="series-chart-title">{series.title}</div>
        <div className="series-chart-sub">
          <span data-testid="series-unit">{series.unit}</span>
          <span aria-hidden="true"> · </span>
          <span data-testid="series-confidence">{confidenceLabel(series.confidence)}</span>
          <span aria-hidden="true"> · </span>
          <span
            className="series-chart-source"
            data-testid="series-source"
            title={series.sourceLabel}
          >
            {series.sourceLabel}
          </span>
        </div>
      </div>
      {series.definitionLegend && series.definitionLegend.length > 0 ? (
        <div className="series-chart-legend" data-testid="series-definition-legend">
          {series.definitionLegend.map((d) => (
            <span
              key={d.definition}
              className={'series-chart-legend-item is-' + d.definition}
              data-definition={d.definition}
            >
              {d.label}
            </span>
          ))}
        </div>
      ) : null}
      <svg
        ref={svgRef}
        width={width}
        height={height}
        className="series-chart-svg"
        data-testid="series-chart-svg"
        onPointerDown={(e) => {
          dragging.current = true;
          (e.target as Element).setPointerCapture?.(e.pointerId);
          scrub(e.clientX);
        }}
        onPointerMove={(e) => {
          if (!dragging.current) return;
          scrub(e.clientX);
        }}
        onPointerUp={() => {
          dragging.current = false;
        }}
        onPointerLeave={() => {
          dragging.current = false;
        }}
      >
        <g transform={'translate(' + MARGIN.left + ',' + MARGIN.top + ')'}>
          {model.ticks.map((t) => (
            <g key={t} transform={'translate(' + model.x(t) + ',0)'}>
              <line y1={0} y2={innerH} className="series-chart-grid" />
              <text y={innerH + 14} textAnchor="middle" className="series-chart-tick">
                {t}
              </text>
            </g>
          ))}
          <path
            d={model.pathD}
            className="series-chart-line"
            data-testid="series-chart-path"
            data-subpaths={String((model.pathD.match(/[Mm]/g) ?? []).length)}
            fill="none"
          />
          {series.kind === 'cross-section'
            ? series.points.map((p, i) => {
                const cx = model.x(p.y);
                const cy = model.y(p.value);
                // Same-year points (e.g. 1080 主户 and 客户) must not share a key.
                const key = p.y + ':' + (p.definition ?? '') + ':' + i;
                const label = p.definitionLabel;
                // 主户 label above its mark, 客户 label below, so same-year labels do not overlap.
                const below = p.definition === 'kehu';
                return (
                  <g key={key}>
                    {p.definition === 'kehu' ? (
                      <rect
                        x={cx - 3}
                        y={cy - 3}
                        width={6}
                        height={6}
                        className="series-chart-mark series-chart-mark-kehu"
                        data-testid="series-cross-section-mark"
                        data-year={p.y}
                        data-value={p.value}
                        data-definition={p.definition}
                      />
                    ) : p.definition === 'registered' ? (
                      <path
                        d={
                          'M' +
                          cx +
                          ',' +
                          (cy - 4) +
                          'L' +
                          (cx + 4) +
                          ',' +
                          cy +
                          'L' +
                          cx +
                          ',' +
                          (cy + 4) +
                          'L' +
                          (cx - 4) +
                          ',' +
                          cy +
                          'Z'
                        }
                        className="series-chart-mark series-chart-mark-registered"
                        data-testid="series-cross-section-mark"
                        data-year={p.y}
                        data-value={p.value}
                        data-definition={p.definition}
                      />
                    ) : (
                      <circle
                        cx={cx}
                        cy={cy}
                        r={3}
                        className="series-chart-mark"
                        data-testid="series-cross-section-mark"
                        data-year={p.y}
                        data-value={p.value}
                        {...(p.definition ? { 'data-definition': p.definition } : {})}
                      />
                    )}
                    {label ? (
                      <text
                        x={cx + 6}
                        y={below ? cy + 11 : cy - 5}
                        className="series-chart-def-label"
                        data-testid="series-definition-label"
                        data-definition={p.definition}
                      >
                        {label + ' ' + p.value}
                      </text>
                    ) : null}
                  </g>
                );
              })
            : null}
          {model.gaps.map((g) => (
            <text
              key={g.fromY + '-' + g.toY}
              x={model.x(g.midY)}
              y={innerH / 2}
              textAnchor="middle"
              className="series-chart-gap-label"
              data-testid="series-gap-label"
            >
              无数据
            </text>
          ))}
          <line
            x1={model.x(year)}
            x2={model.x(year)}
            y1={0}
            y2={innerH}
            className="series-chart-t-cursor"
            data-testid="chart-t-cursor"
            data-year={year}
          />
        </g>
      </svg>
    </div>
  );
}
