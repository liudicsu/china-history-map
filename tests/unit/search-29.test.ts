/**
 * M2 2.9 — search groups, 今政区树, lockPlace, outline, S1/S5.
 * Skip honestly when public unit-index (and faces for PIP) are absent.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  buildPlaceTreeFromIndex,
  buildSearchEntries,
  featureForShapeId,
  hydratePlaceAdm2Map,
  outlineForModernPlace,
  parseSearchQuery,
  resolveModernPlaceSelection,
  searchUnits,
  shapeIdForPlace,
  simplifyChinese,
  type OutlineFeatureCollection,
} from '../../src/lib/search';
import type { UnitIndex } from '../../src/map/unit-index';
import { ParentStairs } from '../../src/panels/ParentStairs';
import { NameLineageSwimlane } from '../../src/panels/NameLineageSwimlane';
import { lookupStoreFromIndex } from '../../src/panels/load-lookup-store';
import { loadFacesFromUnitsPmtilesBytes } from '../../src/panels/load-units-pmtiles';
import { lookupEntity } from '../../src/workers/lookup-query';
import { useMapCommands } from '../../src/store/map-commands';
import seatsFixture from '../fixtures/modern-place-seats.json';

const INDEX_PATH = join(process.cwd(), 'public/data/admin/unit-index.json');
const PMTILES_PATH = join(process.cwd(), 'public/data/admin/units.pmtiles');
const hasIndex = existsSync(INDEX_PATH);
const hasFaces = existsSync(PMTILES_PATH);
const itIndex = hasIndex ? it : it.skip;
const itProduct = hasIndex && hasFaces ? it : it.skip;

function loadIndex(): UnitIndex {
  return JSON.parse(readFileSync(INDEX_PATH, 'utf8')) as UnitIndex;
}

function isGhostPlaceKey(key: string): boolean {
  return key === 'unit-only' || key.startsWith('unit-only');
}

describe('M2 2.9 search normalize', () => {
  it('simplifies traditional and parses type prefix', () => {
    expect(simplifyChinese('應天府')).toBe('应天府');
    const q = parseSearchQuery('关:剑门');
    expect(q.typePrefix).toBe('关');
    expect(q.text).toBe('剑门');
  });
});

describe('M2 2.9 search groups (今地不同, no lng=0 ghosts)', () => {
  itIndex('@m1 应天府 / 东京 / 越州 / 山阴县 each ≥ 2 real groups', () => {
    const index = loadIndex();
    const entries = buildSearchEntries(index);
    for (const q of ['应天府', '东京', '越州', '山阴县'] as const) {
      const groups = searchUnits(entries, q);
      expect(groups.length, q).toBeGreaterThanOrEqual(2);
      for (const g of groups) {
        expect(isGhostPlaceKey(g.placeKey), `${q} ghost ${g.placeKey}`).toBe(false);
        // Every hit in a seat:* group must have usable seat; placeId groups are fine.
        if (g.placeKey.startsWith('seat:')) {
          expect(g.hits.every((h) => h.seat && h.seat.lng !== 0)).toBe(true);
        }
      }
      const keys = new Set(groups.map((g) => g.placeKey));
      expect(keys.size, `${q} distinct 今地`).toBeGreaterThanOrEqual(2);
      // No hit is an unusable-seat ghost without placeId
      for (const g of groups) {
        for (const h of g.hits) {
          if (!h.placeId) {
            expect(h.seat && h.seat.lng !== 0).toBe(true);
          }
        }
      }
    }
  });

  itIndex('@m1 应天府 / 越州 do not surface lng=0 ghost unit ids', () => {
    const entries = buildSearchEntries(loadIndex());
    const ghosts = new Set(['unit:hvd_90270', 'unit:hvd_90436']);
    for (const q of ['应天府', '越州']) {
      const ids = searchUnits(entries, q).flatMap((g) => g.hits.map((h) => h.unitId));
      for (const g of ghosts) {
        expect(ids.includes(g), `${q} still has ${g}`).toBe(false);
      }
    }
  });

  it('繁体 應天府 hits same as simplified when index present', () => {
    if (!hasIndex) return;
    const entries = buildSearchEntries(loadIndex());
    const a = searchUnits(entries, '应天府');
    const b = searchUnits(entries, '應天府');
    expect(b.length).toBeGreaterThanOrEqual(2);
    expect(a.length).toBe(b.length);
  });
});

const ADM2_MAP_PATH = join(process.cwd(), 'public/assets/place-adm2-map.json');
hydratePlaceAdm2Map(JSON.parse(readFileSync(ADM2_MAP_PATH, 'utf8')) as Record<string, string>);

describe('M2 2.9 modern outline (sourced ADM2 shapeId)', () => {
  it('越城区 place:cn-330602 has empty adm2ShapeId → no outline feature', () => {
    expect(shapeIdForPlace('place:cn-330602')).toBeNull();
    const empty = outlineForModernPlace('place:cn-330602', {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: { shapeID: 'SHOULD_NOT_MATCH' },
          geometry: {
            type: 'Polygon',
            coordinates: [
              [
                [0, 0],
                [1, 0],
                [1, 1],
                [0, 0],
              ],
            ],
          },
        },
      ],
    });
    expect(empty.features).toEqual([]);
  });

  it('nonempty adm2ShapeId + fixture geometry → outline FeatureCollection', () => {
    // 山阴县 (山西) has sourced ADM2 link in place-crosswalk.
    const shapeId = shapeIdForPlace('place:cn-140621');
    expect(shapeId).toBeTruthy();
    const fixture: OutlineFeatureCollection = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: { shapeID: shapeId!, shapeName: 'Shanyinxian' },
          geometry: {
            type: 'Polygon',
            coordinates: [
              [
                [112.8, 39.3],
                [113.0, 39.3],
                [113.0, 39.5],
                [112.8, 39.5],
                [112.8, 39.3],
              ],
            ],
          },
        },
      ],
    };
    expect(featureForShapeId(fixture, shapeId)?.geometry).toBeTruthy();
    const outline = outlineForModernPlace('place:cn-140621', fixture);
    expect(outline.features).toHaveLength(1);
    expect(outline.features[0]!.properties.shapeID).toBe(shapeId);
  });

  it('missing boundaries collection → empty outline (honest)', () => {
    expect(outlineForModernPlace('place:cn-140621', null).features).toEqual([]);
  });
});

describe('M2 2.9 今政区树', () => {
  itIndex('@m1 tree has 浙江省/绍兴市/越城区; skips 西沙区/南沙区', () => {
    const tree = buildPlaceTreeFromIndex(loadIndex());
    expect(tree.notice).toContain('今界为 2017 年近似');
    const zj = tree.provinces.find((p) => p.name === '浙江省');
    expect(zj).toBeTruthy();
    const sx = zj!.prefectures.find((p) => p.name === '绍兴市');
    expect(sx).toBeTruthy();
    expect(sx!.counties.some((c) => c.name === '越城区' && c.id === 'place:cn-330602')).toBe(true);
    const codes = new Set(
      tree.provinces.flatMap((p) =>
        p.prefectures.flatMap((pref) => pref.counties.map((c) => c.gbCode)),
      ),
    );
    expect(codes.has('460302')).toBe(false);
    expect(codes.has('460303')).toBe(false);
  });
});

describe('M2 2.9 S1 search 杭州 → swimlane ≥2 州府', () => {
  itIndex('@m1 r2 杭州 unit:hvd_32336 lineage includes 杭州 and 临安府', () => {
    const index = loadIndex();
    const entries = buildSearchEntries(index);
    const groups = searchUnits(entries, '杭州');
    const hit =
      groups
        .flatMap((g) => g.hits)
        .find((h) => h.name === '杭州' && h.level === 'r2' && h.unitId === 'unit:hvd_32336') ??
      groups.flatMap((g) => g.hits).find((h) => h.name === '杭州' && h.level === 'r2');
    expect(hit).toBeTruthy();
    expect(hit!.name).toBe('杭州');
    expect(hit!.level).toBe('r2');
    const store = lookupStoreFromIndex(index, []);
    const result = lookupEntity(store, { id: hit!.unitId, t: 1100 });
    const r2Names = result.lineage.filter((s) => s.level === 'r2').map((s) => s.name);
    expect(r2Names).toEqual(expect.arrayContaining(['杭州', '临安府']));
    expect(new Set(r2Names).size).toBeGreaterThanOrEqual(2);
    const html = renderToStaticMarkup(
      createElement(NameLineageSwimlane, {
        lineage: result.lineage,
        changes: result.changes,
        year: 1100,
      }),
    );
    expect(html).toContain('data-testid="name-lineage-swimlane"');
    expect(html).toContain('data-name="杭州"');
    expect(html).toContain('data-name="临安府"');
  });
});

describe('M2 2.9 S5 越城区 → ParentStairs ≥3', () => {
  itProduct('@m1 tree 越城区 → ParentStairs / parentChainAtT ≥ 3 levels', async () => {
    const index = loadIndex();
    const faces = await loadFacesFromUnitsPmtilesBytes(new Uint8Array(readFileSync(PMTILES_PATH)));
    const store = lookupStoreFromIndex(index, faces);
    const fixture = (seatsFixture as { entries: { placeId: string }[] }).entries.find(
      (e) => e.placeId === 'place:cn-330602',
    );
    expect(fixture).toBeTruthy();
    const resolved = resolveModernPlaceSelection(index, 'place:cn-330602', 1100, { store });
    expect(['placeId', 'seat-pip', 'seat-index']).toContain(resolved.via);
    expect(resolved.unitId).toBeTruthy();
    // Honest: 越城区 has no ADM2 outline
    expect(shapeIdForPlace('place:cn-330602')).toBeNull();
    const result = lookupEntity(store, { id: resolved.unitId!, t: 1100 });
    expect(result.parentChainAtT).toBeTruthy();
    expect(result.parentChainAtT!.length).toBeGreaterThanOrEqual(3);
    const html = renderToStaticMarkup(
      createElement(ParentStairs, {
        parentLinks: result.parentLinks,
        parentChainAtT: result.parentChainAtT,
        index,
        year: 1100,
      }),
    );
    expect(html).toContain('data-testid="parent-stairs"');
    expect(html).toContain('越州');
  });
});

describe('M2 2.9 lockPlace store', () => {
  it('toggles lockPlace and clears locked LOD when unlocked', () => {
    useMapCommands.getState().setLockPlace(true);
    useMapCommands.getState().setLockedAdminLevel('county');
    expect(useMapCommands.getState().lockPlace).toBe(true);
    useMapCommands.getState().setLockPlace(false);
    expect(useMapCommands.getState().lockPlace).toBe(false);
    expect(useMapCommands.getState().lockedAdminLevel).toBeNull();
  });
});
