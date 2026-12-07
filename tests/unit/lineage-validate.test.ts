/**
 * M2 2.10 lineage gate — fixtures + real product when present.
 */
import { existsSync, readFileSync, mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { describe, expect, it } from 'vitest';
import {
  FUGUO_PAIRS,
  findFuguoLineageLeakage,
  findParentCoverageGaps,
  findParentCycles,
  findSameNameOverlapsInLineage,
  findUnitsMissingSources,
  unitIdFromTgaz,
  validateLineage,
} from '../../scripts/lib/lineage-validate';
import type { UnitIndex } from '../../src/map/unit-index';
import { createLookupStore, lineageForUnit } from '../../src/workers/lookup-query';
import type { UnitVersion } from '../../schema/types';

const ROOT = process.cwd();
const INDEX_PATH = join(ROOT, 'public/data/admin/unit-index.json');
const VERSIONS_PATH = join(ROOT, 'data-build/admin/units/unit-versions.json');
const hasIndex = existsSync(INDEX_PATH);
const hasVersions = existsSync(VERSIONS_PATH);
const itIndex = hasIndex ? it : it.skip;

function tinyIndex(): UnitIndex {
  return {
    schema: 'unit-index/1',
    units: {
      'unit:a': {
        name: '甲县',
        level: 'county',
        vf: 900,
        vt: 1000,
        parents: [{ id: 'unit:p', from: 900, to: 1000 }],
        seat: { lng: 120, lat: 30 },
      },
      'unit:b': {
        name: '甲县',
        level: 'county',
        vf: 950,
        vt: 1050,
        parents: [{ id: 'unit:p', from: 950, to: 1050 }],
        seat: { lng: 120, lat: 30 },
      },
      'unit:p': {
        name: '乙州',
        level: 'r2',
        vf: 900,
        vt: 1100,
        parents: [],
        seat: { lng: 120.1, lat: 30.1 },
      },
      'unit:fuguo1': {
        name: '钱塘县',
        level: 'county',
        vf: 900,
        vt: 1100,
        parents: [{ id: 'unit:p', from: 900, to: 1100 }],
        seat: { lng: 121, lat: 31 },
      },
      'unit:fuguo2': {
        name: '仁和县',
        level: 'county',
        vf: 950,
        vt: 1100,
        parents: [{ id: 'unit:p', from: 950, to: 1100 }],
        seat: { lng: 121, lat: 31 },
      },
    },
    places: {},
  };
}

describe('lineage-validate pure rules', () => {
  it('detects parent cycles', () => {
    const index: UnitIndex = {
      schema: 'unit-index/1',
      units: {
        'unit:x': {
          name: 'X',
          level: 'r2',
          vf: 1,
          vt: 2,
          parents: [{ id: 'unit:y', from: 1, to: 2 }],
          seat: null,
        },
        'unit:y': {
          name: 'Y',
          level: 'r1',
          vf: 1,
          vt: 2,
          parents: [{ id: 'unit:x', from: 1, to: 2 }],
          seat: null,
        },
      },
      places: {},
    };
    expect(findParentCycles(index).length).toBeGreaterThan(0);
  });

  it("overlapping same-name windows are excluded from each other's lineage (not flagged as 通名 overlap)", () => {
    const index = tinyIndex();
    // a [900,1000) overlaps b [950,1050) → b not in a lineage
    expect(findSameNameOverlapsInLineage(index, ['unit:a'])).toEqual([]);
    const store = createLookupStore(index, []);
    expect(lineageForUnit(store, 'unit:a').map((s) => s.unitId)).not.toContain('unit:b');
  });

  it('parent coverage: link must sit inside parent [vf,vt)', () => {
    const index = tinyIndex();
    index.units['unit:a']!.parents = [{ id: 'unit:p', from: 900, to: 1200 }];
    const gaps = findParentCoverageGaps(index, ['unit:a']);
    expect(gaps.some((g) => g.kind === 'coverage')).toBe(true);
  });

  it('orphan parent link is kind=orphan', () => {
    const index = tinyIndex();
    index.units['unit:a']!.parents = [{ id: 'unit:missing', from: 900, to: 950 }];
    const gaps = findParentCoverageGaps(index, ['unit:a']);
    expect(gaps).toEqual([expect.objectContaining({ kind: 'orphan', parentId: 'unit:missing' })]);
  });

  it('sources: empty sources array is missing', () => {
    const versions = [
      {
        id: 'unit:z',
        type: 'unit',
        name: 'Z',
        confidence: 'high',
        sources: [],
      } as unknown as UnitVersion,
      {
        id: 'unit:ok',
        type: 'unit',
        name: 'OK',
        confidence: 'high',
        sources: [{ id: 'tgaz', locator: 'hvd_1', license: 'CC-BY-NC-4.0', kind: 'dataset' }],
      } as unknown as UnitVersion,
    ];
    expect(findUnitsMissingSources(versions)).toEqual(['unit:z']);
  });

  it('附郭 different 专名 overlapping windows are not co-lineage', () => {
    const index = tinyIndex();
    const store = createLookupStore(index, []);
    const lin1 = lineageForUnit(store, 'unit:fuguo1').map((s) => s.unitId);
    const lin2 = lineageForUnit(store, 'unit:fuguo2').map((s) => s.unitId);
    expect(lin1).not.toContain('unit:fuguo2');
    expect(lin2).not.toContain('unit:fuguo1');
    expect(findFuguoLineageLeakage(index)).toEqual([]);
  });
});

describe('lineage-validate against product (skip if absent)', () => {
  itIndex('@m1 no parent cycles on unit-index', () => {
    const index = JSON.parse(readFileSync(INDEX_PATH, 'utf8')) as UnitIndex;
    expect(findParentCycles(index)).toEqual([]);
  });

  itIndex("@m1 钱塘/仁和 and 山阴/会稽 stay out of each other's name lineage", () => {
    const index = JSON.parse(readFileSync(INDEX_PATH, 'utf8')) as UnitIndex;
    const store = createLookupStore(index, []);
    for (const [a, b] of FUGUO_PAIRS) {
      expect(index.units[a], a).toBeTruthy();
      expect(index.units[b], b).toBeTruthy();
      const linA = lineageForUnit(store, a).map((s) => s.unitId);
      const linB = lineageForUnit(store, b).map((s) => s.unitId);
      expect(linA).not.toContain(b);
      expect(linB).not.toContain(a);
    }
    expect(findFuguoLineageLeakage(index)).toEqual([]);
  });

  itIndex('@m1 expect-seed Hangzhou lineage has 杭州 then 临安府 without same-name overlap', () => {
    const index = JSON.parse(readFileSync(INDEX_PATH, 'utf8')) as UnitIndex;
    const hang = unitIdFromTgaz('hvd_32336');
    const overlaps = findSameNameOverlapsInLineage(index, [hang]);
    expect(overlaps).toEqual([]);
    const store = createLookupStore(index, []);
    const names = lineageForUnit(store, hang).map((s) => s.name);
    expect(names).toEqual(expect.arrayContaining(['杭州', '临安府']));
  });

  itIndex('@m1 expect-mode validateLineage has 0 errors on current fixtures', () => {
    const result = validateLineage({ rootDir: ROOT, all: false });
    const errors = result.issues.filter((i) => i.level === 'error');
    expect(errors, JSON.stringify(errors.slice(0, 5))).toEqual([]);
  });

  it('skips honestly when products missing', () => {
    const dir = mkdtempSync(join(tmpdir(), 'lineage-skip-'));
    mkdirSync(join(dir, 'tests/fixtures'), { recursive: true });
    writeFileSync(join(dir, 'tests/fixtures/units-expect.json'), JSON.stringify({ entries: [] }));
    const result = validateLineage({ rootDir: dir, all: false });
    expect(result.skipped).toBe(true);
  });
});

describe('sources on unit-versions when present', () => {
  const itVer = hasVersions ? it : it.skip;
  itVer('@m1 every expect unit has ≥1 source in unit-versions', () => {
    const versions = JSON.parse(readFileSync(VERSIONS_PATH, 'utf8')) as UnitVersion[];
    const expectFile = JSON.parse(
      readFileSync(join(ROOT, 'tests/fixtures/units-expect.json'), 'utf8'),
    ) as { entries: { tgazId: string }[] };
    const ids = new Set(expectFile.entries.map((e) => unitIdFromTgaz(e.tgazId)));
    expect(findUnitsMissingSources(versions, ids)).toEqual([]);
  });
});
