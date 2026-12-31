/**
 * M2 2.8 — EntityPanel + lookup wiring (no search / 2.9).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import type { UnitIndex } from '../../src/map/unit-index';
import { EntityPanel } from '../../src/panels/EntityPanel';
import { HomonymPanel } from '../../src/panels/HomonymPanel';
import { connectorBetween, NameLineageSwimlane } from '../../src/panels/NameLineageSwimlane';
import { claimsFromEntity, sourcesFromEntity } from '../../src/panels/panel-sources';
import { lookupStoreFromIndex } from '../../src/panels/load-lookup-store';
import { createLookupStore, lookupEntity } from '../../src/workers/lookup-query';

type ExpectFile = {
  entries: Array<{
    tgazId: string;
    name: string;
    from: number;
    to: number;
    level: string;
    unitId?: string;
    sources: Array<{ id: string; locator: string }>;
  }>;
};

const expectFile = JSON.parse(
  readFileSync(join(process.cwd(), 'tests/fixtures/units-expect.json'), 'utf8'),
) as ExpectFile;

function entry(name: string, tgazId?: string) {
  const hit = expectFile.entries.find(
    (e) => e.name === name && (tgazId ? e.tgazId === tgazId : true),
  );
  if (!hit) throw new Error(`missing fixture ${name}`);
  expect(hit.sources.length).toBeGreaterThan(0);
  return hit;
}

function loadRealIndex(): UnitIndex | null {
  try {
    return JSON.parse(
      readFileSync(join(process.cwd(), 'public/data/admin/unit-index.json'), 'utf8'),
    ) as UnitIndex;
  } catch {
    return null;
  }
}

describe('EntityPanel with fixture store', () => {
  const hang = entry('杭州', 'hvd_32336');
  const linan = entry('临安府', 'hvd_32344');
  const INDEX: UnitIndex = {
    schema: 'unit-index/1',
    units: {
      [hang.unitId ?? `unit:${hang.tgazId}`]: {
        name: hang.name,
        level: hang.level,
        vf: hang.from,
        vt: hang.to,
        seat: { lng: 120.16862, lat: 30.29412 },
        parents: [{ id: 'unit:circuit', from: hang.from, to: hang.to }],
      },
      [linan.unitId ?? `unit:${linan.tgazId}`]: {
        name: linan.name,
        level: linan.level,
        vf: linan.from,
        vt: linan.to,
        seat: { lng: 120.16862, lat: 30.29412 },
        parents: [{ id: 'unit:circuit', from: linan.from, to: linan.to }],
      },
      'unit:circuit': {
        name: '两浙路',
        level: 'r1',
        vf: 907,
        vt: 1278,
        seat: { lng: 120.2, lat: 30.3 },
        parents: [],
      },
      'unit:shanyin-zj': {
        name: '山阴县',
        level: 'county',
        vf: 907,
        vt: 1369,
        seat: { lng: 120.57826, lat: 30.00451 },
        parents: [],
      },
      'unit:kuaiji': {
        name: '会稽县',
        level: 'county',
        vf: 907,
        vt: 1369,
        seat: { lng: 120.57826, lat: 30.00451 },
        parents: [],
      },
      'unit:shanyin-sx': {
        name: '山阴县',
        level: 'county',
        vf: 1167,
        vt: 1214,
        placeId: 'place:cn-140621',
        seat: { lng: 112.94273, lat: 39.44044 },
        parents: [],
      },
    },
    places: { 'place:cn-140621': { name: '山阴县' } },
  };
  const store = createLookupStore(INDEX, []);

  it('@m1 Hangzhou swimlane has ≥2 州府 blocks; t=1200 shows 临安府', () => {
    const id = hang.unitId ?? `unit:${hang.tgazId}`;
    const result = lookupEntity(store, { id, t: 1200 });
    expect(result.lineage.length).toBeGreaterThanOrEqual(2);
    expect(result.lineage.map((s) => s.name)).toEqual(expect.arrayContaining(['杭州', '临安府']));
    const at1200 = result.lineage.find(
      (s) => s.vf != null && s.vt != null && s.vf <= 1200 && 1200 < s.vt,
    );
    expect(at1200?.name).toBe('临安府');
    expect(at1200?.vf).toBe(linan.from);
    const html = renderToStaticMarkup(
      createElement(EntityPanel, {
        entityId: id,
        year: 1200,
        store,
        onClose: () => undefined,
      }),
    );
    expect(html).toContain('data-testid="name-lineage-swimlane"');
    expect(html).toContain('data-name="临安府"');
    expect(html).toContain('data-testid="ai-badge"');
    expect(html).toContain('data-testid="source-list"');
    expect(html).toContain('data-testid="claims-chip"');
  });

  it('@m1 HomonymPanel lists Shanxi 山阴 when inside MVP', () => {
    const result = lookupEntity(store, { id: 'unit:shanyin-zj', t: 1100 });
    expect(result.homonyms.map((h) => h.unitId)).toContain('unit:shanyin-sx');
    expect(result.samePlaceDifferentNames.map((s) => s.name)).toContain('会稽县');
    expect(result.lineage.map((s) => s.name)).toEqual(['山阴县']);
    const html = renderToStaticMarkup(
      createElement(HomonymPanel, {
        name: '山阴县',
        homonyms: result.homonyms,
        samePlace: result.samePlaceDifferentNames,
      }),
    );
    expect(html).toContain('data-testid="homonym-in-range"');
    expect(html).toContain('unit:shanyin-sx');
  });

  it('@m1 grey tabs stay present but disabled when empty', () => {
    const id = hang.unitId ?? `unit:${hang.tgazId}`;
    const html = renderToStaticMarkup(
      createElement(EntityPanel, {
        entityId: id,
        year: 1100,
        store,
        onClose: () => undefined,
      }),
    );
    expect(html).toContain('data-testid="entity-tab-geo"');
    expect(html).toMatch(/data-testid="entity-tab-geo"[^>]*data-enabled="false"/);
    // M5（TR-182，f663378）起经济页签展示当前年份的物价与货币参照，实体存在时启用；
    // 仍无数据的地理、军事页签保持置灰禁用。
    expect(html).toContain('data-testid="entity-tab-econ"');
    expect(html).toMatch(/data-testid="entity-tab-econ"[^>]*data-enabled="true"/);
    expect(html).toContain('data-testid="entity-tab-military"');
    expect(html).toMatch(/data-testid="entity-tab-military"[^>]*data-enabled="false"/);
  });

  it('@m1 sources and claims derive from TGAZ id without inventing quotes', () => {
    const id = hang.unitId ?? `unit:${hang.tgazId}`;
    const result = lookupEntity(store, { id, t: 1100 });
    const sources = sourcesFromEntity(result);
    expect(sources.some((s) => s.id === 'tgaz' && s.locator === hang.tgazId)).toBe(true);
    expect(claimsFromEntity(result).some((c) => c.id === 'tgaz')).toBe(true);
  });
});

describe('HomonymPanel empty vs 区间外', () => {
  it('@m1 no homonyms: only empty, no 区间外 hint (杭州-style)', () => {
    const html = renderToStaticMarkup(
      createElement(HomonymPanel, { name: '杭州', homonyms: [], samePlace: [] }),
    );
    expect(html).toContain('data-testid="homonym-empty"');
    expect(html).toContain('未发现同名异地实体');
    expect(html).not.toContain('homonym-outside-hint');
    expect(html).not.toContain('区间外');
  });

  it('@m1 all homonyms outside MVP_RANGE: only 区间外 hint, no empty', () => {
    const html = renderToStaticMarkup(
      createElement(HomonymPanel, {
        name: '示例县',
        homonyms: [
          {
            unitId: 'unit:outside',
            name: '示例县',
            level: 'county',
            vf: 700,
            vt: 800,
            seatDistanceM: 1_000_000,
          },
        ],
        samePlace: [],
      }),
    );
    expect(html).toContain('data-testid="homonym-outside-hint"');
    expect(html).toContain('区间外');
    expect(html).not.toContain('homonym-empty');
    expect(html).not.toContain('未发现同名异地实体');
    expect(html).not.toContain('homonym-in-range');
  });
});

describe('swimlane connectors', () => {
  const a = { unitId: 'unit:hang', name: '杭州', level: 'r2', vf: 907, vt: 1129 };
  const b = { unitId: 'unit:linan', name: '临安府', level: 'r2', vf: 1129, vt: 1278 };

  it('@m1 rename involving the pair uses │', () => {
    expect(
      connectorBetween(a, b, [
        {
          id: 'chg:rename',
          kind: 'rename',
          year: 1129,
          from: ['unit:hang'],
          to: ['unit:linan'],
          derivedFrom: 'seat-lineage-abut',
        },
      ]),
    ).toBe('│');
  });

  it('@m1 unrelated reparent at the abut year does not paint ⇢', () => {
    expect(
      connectorBetween(a, b, [
        {
          id: 'chg:reparent-other',
          kind: 'reparent',
          year: 1129,
          from: ['unit:old-parent'],
          to: ['unit:new-parent'],
          derivedFrom: 'parent-link-boundary',
        },
      ]),
    ).toBeNull();
  });

  it('@m1 reparent involving the two lineage ids uses ⇢', () => {
    expect(
      connectorBetween(a, b, [
        {
          id: 'chg:reparent-pair',
          kind: 'reparent',
          year: 1129,
          from: ['unit:hang'],
          to: ['unit:linan'],
          derivedFrom: 'parent-link-boundary',
        },
      ]),
    ).toBe('⇢');
  });
});

describe('EntityPanel real unit-index (when present)', () => {
  const index = loadRealIndex();
  const itMaybe = index ? it : it.skip;

  itMaybe('@m1 real 杭州 lineage ≥2; 1200 → 临安府; no 杭州路 in r2 lineage', () => {
    const store = lookupStoreFromIndex(index!);
    const hang = entry('杭州', 'hvd_32336');
    const linan = entry('临安府', 'hvd_32344');
    const id = hang.unitId ?? `unit:${hang.tgazId}`;
    const result = lookupEntity(store, { id, t: 1200 });
    expect(result.lineage.length).toBeGreaterThanOrEqual(2);
    expect(result.lineage.every((s) => s.level === 'r2')).toBe(true);
    expect(result.lineage.map((s) => s.name)).not.toContain('杭州路');
    const at1200 = result.lineage.find(
      (s) => s.vf != null && s.vt != null && s.vf <= 1200 && 1200 < s.vt,
    );
    expect(at1200?.name).toBe(linan.name);
    expect(at1200?.vf).toBe(linan.from);
    const html = renderToStaticMarkup(
      createElement(NameLineageSwimlane, {
        lineage: result.lineage,
        changes: result.changes,
        year: 1200,
      }),
    );
    expect(html).toContain('data-name="临安府"');
  });

  itMaybe('@m1 real 越州→绍兴府 rename@1131 from worker', () => {
    const store = lookupStoreFromIndex(index!);
    const yue = entry('越州', 'hvd_32188');
    const shao = entry('绍兴府', 'hvd_32187');
    const result = lookupEntity(store, { id: yue.unitId ?? `unit:${yue.tgazId}` });
    const rename = result.changes.find(
      (c) => c.kind === 'rename' && c.year === shao.from && c.note?.includes('越州→绍兴府'),
    );
    expect(rename).toBeTruthy();
  });

  itMaybe('@m1 real HomonymPanel 山阴 includes Shanxi ids from fixture years', () => {
    const store = lookupStoreFromIndex(index!);
    const zj = entry('山阴县', 'hvd_40762');
    const sx = entry('山阴县', 'hvd_95058');
    const result = lookupEntity(store, { id: zj.unitId ?? `unit:${zj.tgazId}`, t: 1180 });
    expect(result.homonyms.map((h) => h.unitId)).toContain(sx.unitId ?? `unit:${sx.tgazId}`);
    expect(result.lineage.map((s) => s.name)).toEqual(['山阴县']);
    expect(result.samePlaceDifferentNames.map((s) => s.name)).toContain('会稽县');
  });

  itMaybe('@m1 roster cities resolve in unit-index', () => {
    const names = ['杭州', '开封县', '扬州', '成都县', '越州', '山阴县'];
    for (const name of names) {
      const hits = Object.values(index!.units).filter((u) => u.name === name);
      expect(hits.length, name).toBeGreaterThan(0);
    }
    // 南京 area: 上元/江宁 / 建康府
    expect(Object.values(index!.units).some((u) => u.name === '上元县')).toBe(true);
    expect(Object.values(index!.units).some((u) => u.name === '江宁县')).toBe(true);
    expect(Object.values(index!.units).some((u) => u.name === '建康府')).toBe(true);
  });
});
