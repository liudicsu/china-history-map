/**
 * M3 3.5 acceptance — compare mode (TASKS 3.5; TR-168).
 * Does not require unfinished 3.6/3.7 accept:m3.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  parseCompareBYearParam,
  parseComparePosParam,
  parseCompareSubModeParam,
  withCompareParams,
  withModeParam,
  withYearParam,
} from '../../src/map/url';
import type { UnitIndex } from '../../src/map/unit-index';
import {
  diffAdmin,
  diffAdminFromIndex,
  diffItemsToCsv,
  kaifengFuBbox,
  pointInBbox,
} from '../../src/modes/compare';
import { createLookupStore } from '../../src/workers/lookup-query';
import { useCompareSession } from '../../src/modes/compare/store';

const ROOT = process.cwd();
const INDEX_PATH = join(ROOT, 'public/data/admin/unit-index.json');
const hasIndex = existsSync(INDEX_PATH);
const itIndex = hasIndex ? it : it.skip;

function loadIndex(): UnitIndex {
  return JSON.parse(readFileSync(INDEX_PATH, 'utf8')) as UnitIndex;
}

describe('M3 3.5 compare URL', () => {
  it('@m3 parses tB/cmp/pos and writes them back', () => {
    const search = '?m=compare&t=955&tB=1111&cmp=diff&pos=0.5';
    expect(parseCompareBYearParam(search, 955)).toBe(1111);
    expect(parseCompareSubModeParam(search)).toBe('diff');
    expect(parseComparePosParam(search)).toBe(0.5);
    let next = withModeParam('', 'compare');
    next = withYearParam(next, 955);
    next = withCompareParams(next, { tB: 1111, cmp: 'swipe', pos: 0.55 });
    expect(next).toContain('m=compare');
    expect(next).toContain('t=955');
    expect(next).toContain('tB=1111');
    expect(next).toContain('cmp=swipe');
    expect(next).toContain('pos=0.55');
  });
});

describe('M3 3.5 swipe keyboard store', () => {
  it('@m3 nudgePos moves handle by 5%', () => {
    useCompareSession.setState({ pos: 0.5 });
    useCompareSession.getState().nudgePos(-0.05);
    expect(useCompareSession.getState().pos).toBeCloseTo(0.45, 5);
    useCompareSession.getState().nudgePos(0.05);
    expect(useCompareSession.getState().pos).toBeCloseTo(0.5, 5);
  });
});

describe('M3 3.5 kaifeng bbox', () => {
  it('@m3 附郭坐封包盒 contains junyi/xiangfu seat', () => {
    const bbox = kaifengFuBbox();
    expect(pointInBbox(114.34333, 34.78548, bbox)).toBe(true);
    expect(pointInBbox(114.345, 34.795, bbox)).toBe(true);
    // Far from Kaifeng
    expect(pointInBbox(120.0, 30.0, bbox)).toBe(false);
  });
});

describe('M3 3.5 diff(955,1111,county,开封府 bbox)', () => {
  itIndex('@m3 contains 浚仪县→祥符县 rename', () => {
    const index = loadIndex();
    const store = createLookupStore(index);
    const result = diffAdmin(store, 955, 1111, 'county', kaifengFuBbox());
    const rename = result.items.find(
      (it) =>
        it.kind === 'rename' &&
        (it.label.includes('浚仪') || it.fromName.includes('浚仪')) &&
        (it.label.includes('祥符') || it.toName.includes('祥符')),
    );
    expect(
      rename,
      JSON.stringify(result.items.filter((i) => i.kind === 'rename').slice(0, 20)),
    ).toBeTruthy();
    expect(rename!.year).toBe(1009);
    expect(rename!.fromIds).toContain('unit:hvd_44315');
    expect(rename!.toIds).toContain('unit:hvd_44316');
    expect(result.counts.rename).toBeGreaterThan(0);
    expect(result.missingKinds).toEqual(['create', 'split', 'merge', 'abolish']);
    const csv = diffItemsToCsv(result.items.filter((i) => i.kind === 'rename'));
    expect(csv).toContain('rename');
    expect(csv).toContain('浚仪');
  });

  itIndex('@m3 diffAdminFromIndex matches store path', () => {
    const index = loadIndex();
    const a = diffAdminFromIndex(index, 955, 1111, 'county', kaifengFuBbox());
    const b = diffAdmin(createLookupStore(index), 955, 1111, 'county', kaifengFuBbox());
    expect(a.counts.rename).toBe(b.counts.rename);
  });

  itIndex('@m3 full lineage bbox=null still includes 浚仪→祥符 (DiffPanel default)', () => {
    const index = loadIndex();
    const full = diffAdmin(createLookupStore(index), 955, 1111, 'county', null);
    const boxed = diffAdmin(createLookupStore(index), 955, 1111, 'county', kaifengFuBbox());
    expect(full.counts.rename).toBeGreaterThanOrEqual(boxed.counts.rename);
    expect(
      full.items.some((it) => it.kind === 'rename' && it.fromIds.includes('unit:hvd_44315')),
    ).toBe(true);
  });
});
