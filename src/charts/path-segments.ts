/**
 * Gap-aware path helpers for ChartDock (DESIGN §11.1).
 * Missing years break the line; do not interpolate across gaps.
 */

export type ChartPoint = {
  y: number;
  value: number;
  /** Source definition of this observation (e.g. zhuhu / kehu / registered), when kept. */
  definition?: string;
  /** Human label for the definition (主户 / 客户 / 总户), when kept. */
  definitionLabel?: string;
};

export type PathSegment = ChartPoint[];

export type GapLabel = { fromY: number; toY: number; midY: number };

/**
 * Split sorted points into polyline segments.
 * - `cross-section`: never connect distinct years (one point per segment).
 * - `decade`: connect when successive years differ by ≤ maxGap (default 15).
 * - `sparse`: connect when successive years differ by ≤ maxGap (default 25);
 *   larger jumps leave a gap (e.g. Maddison 1000→1090).
 */
export function breakIntoSegments(
  points: readonly ChartPoint[],
  kind: 'line' | 'cross-section' | 'decade' | 'sparse' = 'sparse',
  maxGap?: number,
): PathSegment[] {
  const sorted = [...points].sort((a, b) => a.y - b.y);
  if (sorted.length === 0) return [];
  if (kind === 'cross-section') {
    return sorted.map((p) => [p]);
  }
  const gap = maxGap ?? (kind === 'decade' ? 15 : kind === 'sparse' ? 25 : 25);
  const segments: PathSegment[] = [];
  let current: PathSegment = [sorted[0]!];
  for (let i = 1; i < sorted.length; i += 1) {
    const prev = sorted[i - 1]!;
    const next = sorted[i]!;
    if (next.y - prev.y <= gap) {
      current.push(next);
    } else {
      segments.push(current);
      current = [next];
    }
  }
  segments.push(current);
  return segments;
}

/** Count SVG path subpaths (M / m commands). */
export function countPathSubpaths(d: string): number {
  const matches = d.match(/[Mm]/g);
  return matches?.length ?? 0;
}

/**
 * Build a multi-subpath SVG `d` string. Each segment becomes its own M…L… run.
 * Single-point segments emit a tiny mark (M x,y L x,y) so they still count as a subpath.
 */
export function segmentsToSvgPath(
  segments: readonly PathSegment[],
  xOf: (y: number) => number,
  yOf: (value: number) => number,
): string {
  const parts: string[] = [];
  for (const seg of segments) {
    if (seg.length === 0) continue;
    if (seg.length === 1) {
      const p = seg[0]!;
      const x = xOf(p.y);
      const y = yOf(p.value);
      parts.push(`M${x},${y} L${x},${y}`);
      continue;
    }
    const [first, ...rest] = seg;
    let d = `M${xOf(first!.y)},${yOf(first!.value)}`;
    for (const p of rest) {
      d += ` L${xOf(p.y)},${yOf(p.value)}`;
    }
    parts.push(d);
  }
  return parts.join(' ');
}

/** Gap intervals between consecutive segments (for 「无数据」 labels). */
export function gapLabelsForSegments(segments: readonly PathSegment[]): GapLabel[] {
  const labels: GapLabel[] = [];
  for (let i = 0; i < segments.length - 1; i += 1) {
    const a = segments[i]!;
    const b = segments[i + 1]!;
    const fromY = a[a.length - 1]!.y;
    const toY = b[0]!.y;
    if (toY - fromY <= 1) continue;
    labels.push({ fromY, toY, midY: (fromY + toY) / 2 });
  }
  return labels;
}

/** Map a pointer x (inner chart coords) to a year within [lo, hi]. */
export function yearFromPointerX(x: number, innerWidth: number, lo: number, hi: number): number {
  if (innerWidth <= 0) return lo;
  const t = Math.min(1, Math.max(0, x / innerWidth));
  return Math.round(lo + t * (hi - lo));
}
