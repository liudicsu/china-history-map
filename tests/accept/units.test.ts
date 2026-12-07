/**
 * M2 acceptance — 沿革 / 附郭 / 同名异地 (TASKS 验收 M2 🤖 units bullets).
 * Years and ids are read from tests/fixtures/units-expect.json (each row sourced).
 * Skip honestly when the local unit-index product is absent.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MVP_RANGE } from '../../src/config';
import {
  buildSearchEntries,
  seatForModernPlace,
  searchUnits,
  unitsForModernPlace,
} from '../../src/lib/search';
import type { UnitIndex } from '../../src/map/unit-index';
import { HomonymPanel } from '../../src/panels/HomonymPanel';
import { lookupStoreFromIndex } from '../../src/panels/load-lookup-store';
import {
  SEAT_LINEAGE_METERS,
  deriveRenameChanges,
  findSamePlaceDifferentNames,
  haversineMeters,
  isUsableSeat,
  lineageForUnit,
  findHomonyms,
} from '../../src/workers/lookup-query';
import type { LineageSegment, LookupStore } from '../../src/workers/lookup-types';
import type { SourceRef } from '../../schema/types';

const INDEX_PATH = join(process.cwd(), 'public/data/admin/unit-index.json');
const EXPECT_PATH = join(process.cwd(), 'tests/fixtures/units-expect.json');
const hasIndex = existsSync(INDEX_PATH);
const itIndex = hasIndex ? it : it.skip;

type ExpectEntry = {
  tgazId: string;
  name: string;
  from: number;
  to: number;
  level?: string;
  unitId?: string;
  sources: SourceRef[];
};

type ExpectFile = { entries: ExpectEntry[] };

const expectFile = JSON.parse(readFileSync(EXPECT_PATH, 'utf8')) as ExpectFile;

function entry(name: string, tgazId: string): ExpectEntry {
  const hit = expectFile.entries.find((e) => e.name === name && e.tgazId === tgazId);
  if (!hit) throw new Error(`missing fixture ${name} ${tgazId}`);
  expect(hit.sources.length, `${name} ${tgazId} unsourced`).toBeGreaterThan(0);
  return hit;
}

function unitIdOf(row: ExpectEntry): string {
  return row.unitId ?? `unit:${row.tgazId}`;
}

/** [907, 1279) and [917, 1279) windows named in TASKS; end is exclusive. */
const HANGZHOU_FUGOU_END = 1279;
const NANJING_COEXIST_FROM = 917;
const NANJING_COEXIST_TO = 1279;
const KAIFENG_PARENT_TO = 1279;

function windowsOverlap(a0: number, a1: number, b0: number, b1: number): boolean {
  return a0 < b1 && b0 < a1;
}

function loadIndex(): UnitIndex {
  return JSON.parse(readFileSync(INDEX_PATH, 'utf8')) as UnitIndex;
}

function loadStore(): LookupStore {
  return lookupStoreFromIndex(loadIndex());
}

const LEVEL_ALIAS: Record<string, string> = {
  prefecture: 'r2',
  county: 'county',
  r1: 'r1',
  r2: 'r2',
};

/**
 * Test-local helper: name lineage for a modern place at an admin level.
 * Uses placeId-linked units when present; otherwise the sourced modern seat
 * and lineageForUnit (same 500 m / non-overlap rules). Not a new product path.
 */
function lineage(placeId: string, level: string, store: LookupStore): LineageSegment[] {
  const want = LEVEL_ALIAS[level] ?? level;
  const linked = unitsForModernPlace(store.index, placeId).filter((id) => {
    const e = store.index.units[id];
    return e?.level === want && isUsableSeat(e.seat);
  });
  const fromSeat: string[] = [];
  if (linked.length === 0) {
    const seat = seatForModernPlace(placeId);
    if (!seat) return [];
    for (const [id, e] of Object.entries(store.index.units)) {
      if (e.level !== want) continue;
      if (!isUsableSeat(e.seat)) continue;
      if (haversineMeters(e.seat, seat) > SEAT_LINEAGE_METERS) continue;
      fromSeat.push(id);
    }
  }
  const ids = linked.length > 0 ? linked : fromSeat;
  if (ids.length === 0) return [];
  ids.sort((a, b) => {
    const af = store.index.units[a]?.vf ?? Number.POSITIVE_INFINITY;
    const bf = store.index.units[b]?.vf ?? Number.POSITIVE_INFINITY;
    return af - bf || a.localeCompare(b);
  });
  return lineageForUnit(store, ids[0]!);
}

function isGhostPlaceKey(key: string): boolean {
  return key === 'unit-only' || key.startsWith('unit-only');
}

describe('M2 accept units (skip if unit-index absent)', () => {
  itIndex(
    '@m2 Hangzhou 附郭 907–1279: 钱塘 coexists with 钱江→仁和; rename year from fixture',
    () => {
      const qiantang = entry('钱塘县', 'hvd_40079');
      const qianjiang = entry('钱江县', 'hvd_40080');
      const renhe = entry('仁和县', 'hvd_40081');
      const windowFrom = MVP_RANGE[0];
      const windowTo = HANGZHOU_FUGOU_END;

      expect(windowsOverlap(qiantang.from, qiantang.to, windowFrom, windowTo)).toBe(true);
      expect(windowsOverlap(qianjiang.from, qianjiang.to, windowFrom, windowTo)).toBe(true);
      expect(windowsOverlap(renhe.from, renhe.to, windowFrom, windowTo)).toBe(true);
      expect(windowsOverlap(qiantang.from, qiantang.to, qianjiang.from, qianjiang.to)).toBe(true);
      expect(windowsOverlap(qiantang.from, qiantang.to, renhe.from, renhe.to)).toBe(true);
      // 钱江 → 仁和 abut at the fixture boundary (half-open).
      expect(qianjiang.to).toBe(renhe.from);

      const store = loadStore();
      const midQianjiang = Math.floor(
        (Math.max(qianjiang.from, windowFrom) + Math.min(qianjiang.to, windowTo)) / 2,
      );
      const midRenhe = Math.floor(
        (Math.max(renhe.from, windowFrom) + Math.min(renhe.to, windowTo)) / 2,
      );
      const besideQianjiang = findSamePlaceDifferentNames(store, unitIdOf(qiantang), midQianjiang);
      const besideRenhe = findSamePlaceDifferentNames(store, unitIdOf(qiantang), midRenhe);
      expect(besideQianjiang.map((s) => s.unitId)).toContain(unitIdOf(qianjiang));
      expect(besideRenhe.map((s) => s.unitId)).toContain(unitIdOf(renhe));

      const renames = deriveRenameChanges(lineageForUnit(store, unitIdOf(qianjiang)));
      const rename = renames.find(
        (c) =>
          c.kind === 'rename' &&
          c.from.includes(unitIdOf(qianjiang)) &&
          c.to.includes(unitIdOf(renhe)),
      );
      expect(rename, '钱江→仁和 rename missing').toBeTruthy();
      expect(rename!.year).toBe(renhe.from);
      expect(rename!.year).toBe(qianjiang.to);
    },
  );

  itIndex(
    "@m2 lineage('place:cn-330102','prefecture') contains 杭州 → 临安府 (from/to from fixture)",
    () => {
      const hangzhou = entry('杭州', 'hvd_32336');
      const linan = entry('临安府', 'hvd_32344');
      expect(hangzhou.to).toBe(linan.from);

      const store = loadStore();
      const segs = lineage('place:cn-330102', 'prefecture', store);
      const names = segs.map((s) => s.name);
      expect(names).toEqual(expect.arrayContaining([hangzhou.name, linan.name]));
      const hangSeg = segs.find((s) => s.unitId === unitIdOf(hangzhou));
      const linanSeg = segs.find((s) => s.unitId === unitIdOf(linan));
      expect(hangSeg).toBeTruthy();
      expect(linanSeg).toBeTruthy();
      expect(linanSeg!.vf).toBe(linan.from);
      expect(linanSeg!.vt).toBe(linan.to);

      const renames = deriveRenameChanges(segs);
      const rename = renames.find(
        (c) =>
          c.kind === 'rename' &&
          c.from.includes(unitIdOf(hangzhou)) &&
          c.to.includes(unitIdOf(linan)),
      );
      expect(rename, '杭州→临安府 rename missing').toBeTruthy();
      expect(rename!.year).toBe(linan.from);
    },
  );

  itIndex(
    '@m2 Nanjing: 上元 and 江宁 coexist 917–1279; prefecture sequence includes 金陵府/江宁府/建康府',
    () => {
      const shangyuan = entry('上元县', 'hvd_40545');
      const jiangning = entry('江宁县', 'hvd_40548');
      const jinling = entry('金陵府', 'hvd_32304');
      const jiangningFuEarly = entry('江宁府', 'hvd_32305');
      const jiangningFuLate = entry('江宁府', 'hvd_32298');
      const jiankang = entry('建康府', 'hvd_32297');

      expect(
        windowsOverlap(shangyuan.from, shangyuan.to, NANJING_COEXIST_FROM, NANJING_COEXIST_TO),
      ).toBe(true);
      expect(
        windowsOverlap(jiangning.from, jiangning.to, NANJING_COEXIST_FROM, NANJING_COEXIST_TO),
      ).toBe(true);
      // Overlap of the two 附郭 covers the whole asked window.
      expect(Math.max(shangyuan.from, jiangning.from)).toBeLessThanOrEqual(NANJING_COEXIST_FROM);
      expect(Math.min(shangyuan.to, jiangning.to)).toBeGreaterThanOrEqual(NANJING_COEXIST_TO);

      const store = loadStore();
      const t = Math.floor((NANJING_COEXIST_FROM + NANJING_COEXIST_TO) / 2);
      const beside = findSamePlaceDifferentNames(store, unitIdOf(shangyuan), t);
      expect(beside.map((s) => s.unitId)).toContain(unitIdOf(jiangning));

      const r2Names = new Set(
        [jinling, jiangningFuEarly, jiangningFuLate, jiankang]
          .filter((row) =>
            windowsOverlap(row.from, row.to, NANJING_COEXIST_FROM, NANJING_COEXIST_TO),
          )
          .map((row) => row.name),
      );
      expect(r2Names.has('金陵府')).toBe(true);
      expect(r2Names.has('江宁府')).toBe(true);
      expect(r2Names.has('建康府')).toBe(true);

      // Product must contain those sourced units (usable seats); do not invent 升州-gap fills.
      for (const row of [
        jinling,
        jiangningFuEarly,
        jiangningFuLate,
        jiankang,
        shangyuan,
        jiangning,
      ]) {
        const u = store.index.units[unitIdOf(row)];
        expect(u, `missing ${row.name} ${row.tgazId}`).toBeTruthy();
        expect(u!.name).toBe(row.name);
        expect(u!.vf).toBe(row.from);
        expect(u!.vt).toBe(row.to);
        expect(isUsableSeat(u!.seat), `${row.tgazId} unusable seat`).toBe(true);
      }
    },
  );

  itIndex(
    '@m2 Kaifeng: 浚仪 → 祥符 rename year from fixture; 开封县 907–1279 parent links asserted honestly',
    () => {
      const junyi = entry('浚仪县', 'hvd_44315');
      const xiangfu = entry('祥符县', 'hvd_44316');
      const kaifeng = entry('开封县', 'hvd_44323');
      expect(junyi.to).toBe(xiangfu.from);

      const store = loadStore();
      const renames = deriveRenameChanges(lineageForUnit(store, unitIdOf(junyi)));
      const rename = renames.find(
        (c) =>
          c.kind === 'rename' &&
          c.from.includes(unitIdOf(junyi)) &&
          c.to.includes(unitIdOf(xiangfu)),
      );
      expect(rename, '浚仪→祥符 rename missing').toBeTruthy();
      expect(rename!.year).toBe(xiangfu.from);
      expect(rename!.year).toBe(junyi.to);

      const kEntry = store.index.units[unitIdOf(kaifeng)];
      expect(kEntry, '开封县 missing from index').toBeTruthy();
      const windowFrom = Math.max(kaifeng.from, MVP_RANGE[0]);
      const windowTo = Math.min(kaifeng.to, KAIFENG_PARENT_TO);
      const links = (kEntry!.parents ?? []).filter((p) =>
        windowsOverlap(p.from, p.to, windowFrom, windowTo),
      );
      // Sourced parent-link list overlapping 907–1279 is non-empty (includes the
      // synthetic orphan id). The parent unit is not in the index — do not invent one.
      expect(links.length, '开封县 907–1279 parent links empty').toBeGreaterThan(0);
      const orphan = links.filter((p) => !store.index.units[p.id]);
      expect(orphan.some((p) => p.id === 'unit:x-kaifeng-xian-parent-907-1288')).toBe(true);
      const resolved = links.filter((p) => store.index.units[p.id]);
      // Honest residual: no in-index parent covers this window on current product.
      expect(resolved).toEqual([]);
    },
  );

  itIndex('@m2 Shaoxing: 越州 → 绍兴府 rename year from fixture', () => {
    const yuezhou = entry('越州', 'hvd_32188');
    const shaoxing = entry('绍兴府', 'hvd_32187');
    expect(yuezhou.to).toBe(shaoxing.from);

    const store = loadStore();
    const renames = deriveRenameChanges(lineageForUnit(store, unitIdOf(yuezhou)));
    const rename = renames.find(
      (c) =>
        c.kind === 'rename' &&
        c.from.includes(unitIdOf(yuezhou)) &&
        c.to.includes(unitIdOf(shaoxing)),
    );
    expect(rename, '越州→绍兴府 rename missing').toBeTruthy();
    expect(rename!.year).toBe(shaoxing.from);
  });

  itIndex(
    '@m2 homonym search 应天府 / 东京 / 越州 / 山阴县 each ≥ 2 groups with different modern places',
    () => {
      const entries = buildSearchEntries(loadIndex());
      for (const q of ['应天府', '东京', '越州', '山阴县'] as const) {
        const groups = searchUnits(entries, q);
        expect(groups.length, q).toBeGreaterThanOrEqual(2);
        const keys = new Set(groups.map((g) => g.placeKey));
        expect(keys.size, `${q} distinct 今地`).toBeGreaterThanOrEqual(2);
        for (const g of groups) {
          expect(isGhostPlaceKey(g.placeKey), `${q} ghost ${g.placeKey}`).toBe(false);
          if (g.placeKey.startsWith('seat:')) {
            expect(g.hits.every((h) => h.seat && h.seat.lng !== 0)).toBe(true);
          }
          for (const h of g.hits) {
            if (!h.placeId) {
              expect(h.seat && h.seat.lng !== 0).toBe(true);
            }
          }
        }
      }
    },
  );

  itIndex("@m2 HomonymPanel('山阴县') includes Shanxi 山阴 (fixture rows inside MVP_RANGE)", () => {
    const zj = entry('山阴县', 'hvd_40762');
    const sxEarly = entry('山阴县', 'hvd_95058');
    const sxLate = entry('山阴县', 'hvd_95059');
    // These Shanxi rows are inside MVP; if they were outside we would assert 区间外.
    for (const row of [sxEarly, sxLate, zj]) {
      expect(
        row.from < MVP_RANGE[1] && row.to > MVP_RANGE[0],
        `${row.tgazId} unexpectedly outside MVP`,
      ).toBe(true);
    }

    const store = loadStore();
    const homonyms = findHomonyms(store, unitIdOf(zj));
    const ids = homonyms.map((h) => h.unitId);
    expect(ids).toContain(unitIdOf(sxEarly));
    expect(ids).toContain(unitIdOf(sxLate));

    const html = renderToStaticMarkup(
      createElement(HomonymPanel, {
        name: zj.name,
        homonyms,
        samePlace: [],
      }),
    );
    expect(html).toContain('data-testid="homonym-in-range"');
    expect(html).toContain(unitIdOf(sxEarly));
    expect(html).toContain(unitIdOf(sxLate));
    expect(html).not.toContain('data-testid="homonym-outside-hint"');
  });
});
