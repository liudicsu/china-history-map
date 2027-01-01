/**
 * Persist a drawn profile polyline in the URL (`profile=lng,lat;lng,lat;…`).
 * Does not touch year / compare / terrain / view params.
 */
import { withQueryParams } from '../url';
import type { LngLat } from './geometry';

const PROFILE_PARAM = 'profile';

export function parseProfileParam(search: string): LngLat[] | null {
  const raw = new URLSearchParams(search).get(PROFILE_PARAM)?.trim();
  if (!raw) return null;
  const parts = raw
    .split(';')
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length < 2) return null;
  const points: LngLat[] = [];
  for (const part of parts) {
    const coords = part.split(',');
    if (coords.length !== 2) return null;
    const lngRaw = coords[0]?.trim() ?? '';
    const latRaw = coords[1]?.trim() ?? '';
    if (!lngRaw || !latRaw) return null;
    const lng = Number(lngRaw);
    const lat = Number(latRaw);
    if (!Number.isFinite(lng) || !Number.isFinite(lat)) return null;
    if (Math.abs(lng) > 180 || Math.abs(lat) > 90) return null;
    points.push({ lng, lat });
  }
  return points.length >= 2 ? points : null;
}

export function formatProfileParam(points: LngLat[]): string {
  return points.map((p) => `${Number(p.lng.toFixed(5))},${Number(p.lat.toFixed(5))}`).join(';');
}

export function replaceProfileInLocation(points: LngLat[] | null): void {
  const next = withQueryParams(window.location.search, {
    [PROFILE_PARAM]: points && points.length >= 2 ? formatProfileParam(points) : null,
  });
  const url = `${window.location.pathname}${next}${window.location.hash}`;
  window.history.replaceState(window.history.state, '', url);
}
