/**
 * M2 2.9 — 今政区树 from place:cn-<GB> ids already in unit-index.places.
 * Hierarchy = GB code (province xx0000 / prefecture xxyy00 / county). No invented nodes.
 */
import { MODERN_ADMIN_BOUNDARY_NOTICE } from '@/app/AiNotice';
import type { UnitIndex } from '@/map/unit-index';
import type { PlaceTree, PlaceTreeCounty, PlaceTreePrefecture, PlaceTreeProvince } from './types';

export { MODERN_ADMIN_BOUNDARY_NOTICE };

const SENSITIVE_GB = new Set([
  '460302', // 西沙区 — 2.4 sensitiveSkip
  '460303', // 南沙区
]);

export function gbCodeFromPlaceId(placeId: string): string | null {
  const m = /^place:cn-(\d{6})$/.exec(placeId);
  return m ? m[1]! : null;
}

export function placeIdFromGb(code: string): string {
  return `place:cn-${code}`;
}

function levelFromGb(code: string): 'province' | 'prefecture' | 'county' | null {
  if (!/^\d{6}$/.test(code)) return null;
  if (code.endsWith('0000')) return 'province';
  if (code.endsWith('00')) return 'prefecture';
  return 'county';
}

function parentGb(code: string): string | null {
  const level = levelFromGb(code);
  if (level === 'county') {
    const pref = `${code.slice(0, 4)}00`;
    return pref;
  }
  if (level === 'prefecture') return `${code.slice(0, 2)}0000`;
  return null;
}

/**
 * Build province → prefecture → county tree from unit-index.places.
 * Skips 西沙区 / 南沙区 (same as 2.4 sensitiveSkip). No empty/virtual nodes.
 */
export function buildPlaceTreeFromIndex(index: UnitIndex): PlaceTree {
  const provinces = new Map<string, PlaceTreeProvince>();
  const prefectures = new Map<string, PlaceTreePrefecture>();

  for (const [id, place] of Object.entries(index.places)) {
    const code = gbCodeFromPlaceId(id);
    if (!code) continue;
    if (SENSITIVE_GB.has(code)) continue;
    const level = levelFromGb(code);
    if (!level) continue;
    const name = place.name?.trim();
    if (!name) continue;

    if (level === 'province') {
      if (!provinces.has(id)) {
        provinces.set(id, { id, name, gbCode: code, prefectures: [] });
      }
      continue;
    }

    if (level === 'prefecture') {
      let pref = prefectures.get(id);
      if (!pref) {
        pref = { id, name, gbCode: code, counties: [] };
        prefectures.set(id, pref);
      }
      const pGb = parentGb(code);
      const pId = pGb ? placeIdFromGb(pGb) : null;
      if (pId && index.places[pId]) {
        let prov = provinces.get(pId);
        if (!prov) {
          prov = {
            id: pId,
            name: index.places[pId]!.name,
            gbCode: pGb!,
            prefectures: [],
          };
          provinces.set(pId, prov);
        }
        if (!prov.prefectures.some((x) => x.id === id)) prov.prefectures.push(pref);
      }
      continue;
    }

    // county
    const county: PlaceTreeCounty = { id, name, gbCode: code };
    const prefGb = parentGb(code)!;
    const prefId = placeIdFromGb(prefGb);
    let pref = prefectures.get(prefId);
    if (!pref) {
      const prefName = index.places[prefId]?.name;
      if (!prefName) continue; // no virtual prefecture
      pref = { id: prefId, name: prefName, gbCode: prefGb, counties: [] };
      prefectures.set(prefId, pref);
      const pGb = parentGb(prefGb);
      const pId = pGb ? placeIdFromGb(pGb) : null;
      if (pId && index.places[pId]) {
        let prov = provinces.get(pId);
        if (!prov) {
          prov = {
            id: pId,
            name: index.places[pId]!.name,
            gbCode: pGb!,
            prefectures: [],
          };
          provinces.set(pId, prov);
        }
        if (!prov.prefectures.some((x) => x.id === prefId)) prov.prefectures.push(pref);
      }
    }
    if (!pref.counties.some((c) => c.id === id)) pref.counties.push(county);
  }

  const list = [...provinces.values()].sort((a, b) => a.gbCode.localeCompare(b.gbCode));
  for (const p of list) {
    p.prefectures.sort((a, b) => a.gbCode.localeCompare(b.gbCode));
    for (const pref of p.prefectures) {
      pref.counties.sort((a, b) => a.gbCode.localeCompare(b.gbCode));
    }
  }

  return { notice: MODERN_ADMIN_BOUNDARY_NOTICE, provinces: list };
}

/** Find path labels for a place id (province / prefecture / county names). */
export function placePathLabels(
  tree: PlaceTree,
  placeId: string,
): { province?: string; prefecture?: string; county?: string } {
  for (const prov of tree.provinces) {
    if (prov.id === placeId) return { province: prov.name };
    for (const pref of prov.prefectures) {
      if (pref.id === placeId) return { province: prov.name, prefecture: pref.name };
      for (const c of pref.counties) {
        if (c.id === placeId) {
          return { province: prov.name, prefecture: pref.name, county: c.name };
        }
      }
    }
  }
  return {};
}
