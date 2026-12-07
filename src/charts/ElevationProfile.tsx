/**
 * DESIGN §10 ElevationProfile — D3 area chart (distance × elevation).
 * All readings are pre-rounded to 20 m and labeled 「示意」(§17 C4).
 */
import { useEffect, useMemo, useRef } from 'react';
import { extent, max } from 'd3-array';
import { scaleLinear } from 'd3-scale';
import { area, curveMonotoneX, line } from 'd3-shape';
import type { ProfileAnnotation, ProfileSample } from '../map/profile/sample';

export type ElevationProfileProps = {
  samples: ProfileSample[];
  annotations?: ProfileAnnotation[];
  /** 0–1 fraction along the profile; drives the hover marker sync. */
  hoverT?: number | null;
  onHoverT?: (t: number | null) => void;
  width?: number;
  height?: number;
  className?: string;
};

function fractionForDistance(samples: ProfileSample[], distanceM: number): number {
  const total = samples[samples.length - 1]?.distanceM ?? 0;
  if (total <= 0) return 0;
  return Math.min(1, Math.max(0, distanceM / total));
}

export function ElevationProfile({
  samples,
  annotations = [],
  hoverT = null,
  onHoverT,
  width = 360,
  height = 160,
  className,
}: ElevationProfileProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const margin = { top: 16, right: 12, bottom: 28, left: 44 };
  const innerW = Math.max(10, width - margin.left - margin.right);
  const innerH = Math.max(10, height - margin.top - margin.bottom);

  const { x, y, areaPath, linePath, hoverSample } = useMemo(() => {
    const x = scaleLinear()
      .domain([0, max(samples, (d) => d.distanceM) || 1])
      .range([0, innerW]);
    const yExtent = extent(samples, (d) => d.elevationM) as
      [number, number] | [undefined, undefined];
    const y0 = yExtent[0] ?? 0;
    const y1 = yExtent[1] ?? 100;
    const pad = Math.max(20, (y1 - y0) * 0.1);
    const y = scaleLinear()
      .domain([y0 - pad, y1 + pad])
      .nice()
      .range([innerH, 0]);
    const areaGen = area<ProfileSample>()
      .x((d) => x(d.distanceM))
      .y0(innerH)
      .y1((d) => y(d.elevationM))
      .curve(curveMonotoneX);
    const lineGen = line<ProfileSample>()
      .x((d) => x(d.distanceM))
      .y((d) => y(d.elevationM))
      .curve(curveMonotoneX);
    let hoverSample: ProfileSample | null = null;
    if (hoverT !== null && samples.length > 0) {
      const total = samples[samples.length - 1]!.distanceM;
      const target = hoverT * total;
      hoverSample = samples.reduce((best, s) =>
        Math.abs(s.distanceM - target) < Math.abs(best.distanceM - target) ? s : best,
      );
    }
    return {
      x,
      y,
      areaPath: areaGen(samples) ?? '',
      linePath: lineGen(samples) ?? '',
      hoverSample,
    };
  }, [samples, hoverT, innerW, innerH]);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || !onHoverT) return;
    const onMove = (event: PointerEvent) => {
      const rect = svg.getBoundingClientRect();
      const px = event.clientX - rect.left - margin.left;
      const distanceM = x.invert(Math.min(innerW, Math.max(0, px)));
      onHoverT(fractionForDistance(samples, distanceM));
    };
    const onLeave = () => onHoverT(null);
    svg.addEventListener('pointermove', onMove);
    svg.addEventListener('pointerleave', onLeave);
    return () => {
      svg.removeEventListener('pointermove', onMove);
      svg.removeEventListener('pointerleave', onLeave);
    };
  }, [onHoverT, samples, x, innerW, margin.left]);

  if (samples.length < 2) {
    return (
      <div className={className} data-testid="elevation-profile-empty">
        点击地图至少两点以绘制剖面
      </div>
    );
  }

  const yTicks = y.ticks(4);
  const xTicks = x.ticks(4);
  const totalKm = ((samples[samples.length - 1]?.distanceM ?? 0) / 1000).toFixed(1);

  return (
    <div className={className} data-testid="elevation-profile">
      <svg
        ref={svgRef}
        width={width}
        height={height}
        role="img"
        aria-label={`海拔剖面示意，全长约 ${totalKm} 公里`}
      >
        <g transform={`translate(${margin.left},${margin.top})`}>
          <path d={areaPath} className="elevation-profile-area" />
          <path d={linePath} className="elevation-profile-line" fill="none" />
          {yTicks.map((tick) => (
            <g key={`y-${tick}`} transform={`translate(0,${y(tick)})`}>
              <line x1={0} x2={innerW} className="elevation-profile-grid" />
              <text x={-6} dy="0.32em" textAnchor="end" className="elevation-profile-tick">
                {tick}
              </text>
            </g>
          ))}
          {xTicks.map((tick) => (
            <g key={`x-${tick}`} transform={`translate(${x(tick)},${innerH})`}>
              <text y={14} textAnchor="middle" className="elevation-profile-tick">
                {(tick / 1000).toFixed(tick >= 10000 ? 0 : 1)}
              </text>
            </g>
          ))}
          <text
            x={innerW / 2}
            y={innerH + 26}
            textAnchor="middle"
            className="elevation-profile-axis-label"
          >
            距离（km）
          </text>
          <text
            transform={`translate(${-34},${innerH / 2}) rotate(-90)`}
            textAnchor="middle"
            className="elevation-profile-axis-label"
          >
            海拔（m，示意）
          </text>
          {annotations.map((ann) => {
            const total = samples[samples.length - 1]!.distanceM;
            const dist = ann.at * total;
            const nearest = samples.reduce((best, s) =>
              Math.abs(s.distanceM - dist) < Math.abs(best.distanceM - dist) ? s : best,
            );
            return (
              <g
                key={`${ann.at}-${ann.text}`}
                transform={`translate(${x(nearest.distanceM)},${y(nearest.elevationM)})`}
                data-testid="elevation-profile-annotation"
              >
                <circle r={3} className="elevation-profile-annotation-dot" />
                <text y={-8} textAnchor="middle" className="elevation-profile-annotation-text">
                  {ann.text}
                </text>
              </g>
            );
          })}
          {hoverSample ? (
            <g
              transform={`translate(${x(hoverSample.distanceM)},${y(hoverSample.elevationM)})`}
              data-testid="elevation-profile-hover"
            >
              <circle r={4} className="elevation-profile-hover-dot" />
              <text y={-10} textAnchor="middle" className="elevation-profile-hover-label">
                {hoverSample.label}
              </text>
            </g>
          ) : null}
        </g>
      </svg>
      <p className="elevation-profile-caption" data-testid="elevation-profile-caption">
        高程取整 20 m，仅供示意（非实测）
      </p>
    </div>
  );
}
