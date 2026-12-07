/** Polyline helpers for the elevation profile tool (TASKS 4.2). */

export type LngLat = { lng: number; lat: number };

const EARTH_RADIUS_M = 6_371_000;

export function haversineMeters(a: LngLat, b: LngLat): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const φ1 = toRad(a.lat);
  const φ2 = toRad(b.lat);
  const Δφ = toRad(b.lat - a.lat);
  const Δλ = toRad(b.lng - a.lng);
  const s = Math.sin(Δφ / 2) ** 2 + Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(s)));
}

/** Cumulative distances (meters) for each vertex, starting at 0. */
export function cumulativeDistancesM(points: LngLat[]): number[] {
  const out = [0];
  for (let i = 1; i < points.length; i++) {
    out.push(out[i - 1]! + haversineMeters(points[i - 1]!, points[i]!));
  }
  return out;
}

/** Densify a polyline so consecutive samples are at most `maxStepM` apart. */
export function densifyLine(points: LngLat[], maxStepM = 250): LngLat[] {
  if (points.length < 2) return points.slice();
  const out: LngLat[] = [points[0]!];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    const dist = haversineMeters(a, b);
    const steps = Math.max(1, Math.ceil(dist / maxStepM));
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      out.push({
        lng: a.lng + (b.lng - a.lng) * t,
        lat: a.lat + (b.lat - a.lat) * t,
      });
    }
  }
  return out;
}

/** Interpolate a point at fraction `t` ∈ [0,1] along the polyline. */
export function pointAtFraction(points: LngLat[], t: number): LngLat | null {
  if (points.length === 0) return null;
  if (points.length === 1) return points[0]!;
  const cum = cumulativeDistancesM(points);
  const total = cum[cum.length - 1]!;
  if (total <= 0) return points[0]!;
  const target = Math.min(1, Math.max(0, t)) * total;
  for (let i = 1; i < cum.length; i++) {
    if (cum[i]! >= target) {
      const a = points[i - 1]!;
      const b = points[i]!;
      const seg = cum[i]! - cum[i - 1]!;
      const u = seg <= 0 ? 0 : (target - cum[i - 1]!) / seg;
      return {
        lng: a.lng + (b.lng - a.lng) * u,
        lat: a.lat + (b.lat - a.lat) * u,
      };
    }
  }
  return points[points.length - 1]!;
}
