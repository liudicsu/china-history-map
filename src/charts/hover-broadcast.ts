/**
 * Hover broadcast helpers (DESIGN §3.6, TR-180 QC).
 *
 * Chart series hover writes a stable id into useChartDock.hoverEntityId:
 * - local place series → 'place:<繁简归一地名>'
 * - global series (全国漕粮、温度距平…) → 'series:<id>' (no map entity; views do not fake a highlight)
 *
 * Consumers (map, selection card, detail panel) match the broadcast id against
 * the entities they can identify, by exact 繁简-normalized place name.
 */
import { extractPlaceToken, placeNameKey } from './series-model';

export const PLACE_HOVER_PREFIX = 'place:';

export function placeHoverId(placeName: string): string {
  return PLACE_HOVER_PREFIX + placeNameKey(placeName);
}

/** Place name carried by a broadcast id, or null for global series / none. */
export function placeFromHoverId(hoverId: string | null | undefined): string | null {
  if (!hoverId || !hoverId.startsWith(PLACE_HOVER_PREFIX)) return null;
  const name = hoverId.slice(PLACE_HOVER_PREFIX.length);
  return name ? name : null;
}

/** True when a view label (e.g. 「开封府（今开封市）」) names the broadcast place. */
export function labelMatchesHover(
  label: string | null | undefined,
  hoverId: string | null | undefined,
): boolean {
  const place = placeFromHoverId(hoverId);
  if (!place || !label) return false;
  const token = extractPlaceToken(label);
  return token !== '' && placeNameKey(token) === placeNameKey(place);
}

export type UnitLike = {
  name: string;
  level?: string;
  vf?: number | null;
  vt?: number | null;
};

export type PlaceUnitMatch = { unitId: string; level: string };

/**
 * Units in the unit index whose name equals the broadcast place (繁简-normalized)
 * and that are in force at year. No match → [] (no highlight).
 */
export function unitsForHoverPlace(
  units: Record<string, UnitLike> | null | undefined,
  hoverId: string | null | undefined,
  year: number,
): PlaceUnitMatch[] {
  const place = placeFromHoverId(hoverId);
  if (!place || !units) return [];
  const key = placeNameKey(place);
  const out: PlaceUnitMatch[] = [];
  for (const [unitId, entry] of Object.entries(units)) {
    if (!entry || placeNameKey(entry.name) !== key) continue;
    if (entry.vf != null && entry.vt != null && !(entry.vf <= year && year < entry.vt)) continue;
    out.push({ unitId, level: entry.level ?? 'r2' });
  }
  return out;
}

export type FeatureStateTarget = {
  source: string;
  sourceLayer: string;
  id: string | number;
};

export type FeatureStateMap = {
  setFeatureState: (target: FeatureStateTarget, state: Record<string, unknown>) => void;
};

/**
 * Apply / clear the broadcast light-highlight (feature-state chartHover) on the map.
 * Separate from the pointer hover state so existing map hover is not weakened.
 * Returns the targets now highlighted, to be passed back as previous next time.
 */
export function syncChartHoverFeatureState(
  map: FeatureStateMap,
  previous: readonly FeatureStateTarget[],
  next: readonly FeatureStateTarget[],
): FeatureStateTarget[] {
  const key = (t: FeatureStateTarget) => t.source + '|' + t.sourceLayer + '|' + String(t.id);
  const nextKeys = new Set(next.map(key));
  const prevKeys = new Set(previous.map(key));
  for (const t of previous) {
    if (nextKeys.has(key(t))) continue;
    try {
      map.setFeatureState(t, { chartHover: false });
    } catch {
      /* feature may have left the loaded tiles */
    }
  }
  for (const t of next) {
    if (prevKeys.has(key(t))) continue;
    try {
      map.setFeatureState(t, { chartHover: true });
    } catch {
      /* ignore */
    }
  }
  return [...next];
}
