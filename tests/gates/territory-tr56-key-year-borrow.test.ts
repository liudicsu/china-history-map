import { beforeAll, describe, expect, it } from 'vitest';
import {
  buildTerritoryIndex,
  buildTerritoryLayers,
  type TerritoryBuildInput,
  type TerritoryIndex,
  type TerritoryLayers,
} from '../../scripts/build/regimes';
import { exactSphericalAreaKm2 } from '../../scripts/build/territory-clip-chgis-by-tan';
import { ROOT_DIR } from '../../scripts/lib/io';
import {
  aliveIn,
  loadCapitals,
  loadMissingMarks,
  loadRegimes,
  loadTerritoryPieces,
  loadTribalAreas,
} from '../../scripts/lib/regimes';
import { KEY_YEAR_BORROWS } from '../../scripts/lib/territory-borrow';
import { checkKeyYearBorrows } from '../../scripts/validate/territory';

/**
 * TR-56（负责人裁定 2026-11-10）：北宋关键邻年 1000 / 1040 / 1080 / 1100 / 1126 的宋腹地
 * 曾因 TR-28 邻年裁切只剩约 7–8 万 km² CHGIS 边角而整片空白。现借 1111 谭图北宋 / 辽 / 西夏面
 * 在这五个离散年显示（独立 borrow 图层，标「邻年近似、借 1111 谭图」）。本门禁锁定：
 * 五年宋面回到 1111 谭图主体量级；1111 本身不变；非关键年（1105 等）仍缺数据、无借面。
 */
const SONG = 'regime:northern-song';
const LIAO = 'regime:khitan-liao';
const XIA = 'regime:western-xia';
const KEY_YEARS = [1000, 1040, 1080, 1100, 1126];
/** 1111 谭图北宋面主体约 254.8 万 km²；残片约 7.3–8.0 万 km²。 */
const SONG_TAN_BODY_MIN_KM2 = 2_400_000;
const SONG_RESIDUAL_MAX_KM2 = 100_000;

let input: TerritoryBuildInput;
let layers: TerritoryLayers;
let index: TerritoryIndex;
const areaCache = new Map<unknown, number>();

function km2(feature: { geometry: unknown }): number {
  let value = areaCache.get(feature.geometry);
  if (value === undefined) {
    value = exactSphericalAreaKm2(feature.geometry as never);
    areaCache.set(feature.geometry, value);
  }
  return value;
}

function shown(features: TerritoryLayers['piece'], regimeId: string, year: number) {
  return features.filter((f) => {
    const p = f.properties ?? {};
    return p.regimeId === regimeId && p.y0 <= year && p.y1 > year;
  });
}

function areaOf(features: TerritoryLayers['piece']): number {
  return features.reduce((sum, f) => sum + km2(f), 0);
}

beforeAll(() => {
  input = {
    regimes: loadRegimes(ROOT_DIR).items.map((i) => i.value),
    pieces: loadTerritoryPieces(ROOT_DIR).items.map((i) => i.value),
    missing: loadMissingMarks(ROOT_DIR).items.map((i) => i.value),
    capitals: loadCapitals(ROOT_DIR).items.map((i) => i.value),
    tribal: loadTribalAreas(ROOT_DIR).items.map((i) => i.value),
  };
  layers = buildTerritoryLayers(input);
  index = buildTerritoryIndex(input, layers);
}, 120_000);

describe('@m1 TR-56 key-year borrow on repository data', () => {
  it('@m1 borrow config passes the validator check', () => {
    expect(
      checkKeyYearBorrows(
        loadRegimes(ROOT_DIR).items,
        loadTerritoryPieces(ROOT_DIR).items,
        KEY_YEAR_BORROWS,
      ),
    ).toEqual([]);
  });

  it('@m1 Song heartland in 1000/1040/1080/1100/1126 is the borrowed 1111 谭图 body, not the ~73–80k km² residual', () => {
    for (const year of KEY_YEARS) {
      const native = areaOf(shown(layers.piece, SONG, year));
      const borrowed = areaOf(shown(layers.borrow, SONG, year));
      expect({ year, residualOnly: native < SONG_RESIDUAL_MAX_KM2 }).toEqual({
        year,
        residualOnly: true,
      });
      expect({ year, body: borrowed > SONG_TAN_BODY_MIN_KM2 }).toEqual({ year, body: true });
      expect({ year, total: native + borrowed > SONG_TAN_BODY_MIN_KM2 }).toEqual({
        year,
        total: true,
      });
    }
  });

  it('@m1 1111 is unchanged: no borrow features, all 1111 pieces drawn from their own data', () => {
    expect(shown(layers.borrow, SONG, 1111)).toEqual([]);
    expect(layers.borrow.filter((f) => f.properties?.y0 === 1111)).toEqual([]);
    const pieces1111 = input.pieces.filter(
      (p) =>
        typeof p.props.vf === 'number' &&
        typeof p.props.vt === 'number' &&
        aliveIn(p.props.vf, p.props.vt, 1111),
    );
    const layer1111 = layers.piece.filter(
      (f) => (f.properties?.y0 as number) <= 1111 && (f.properties?.y1 as number) > 1111,
    );
    expect(layer1111.map((f) => f.properties?.id).sort()).toEqual(
      pieces1111.map((p) => p.props.id).sort(),
    );
    for (const f of layer1111) {
      const src = pieces1111.find((p) => p.props.id === f.properties?.id)!;
      expect(f.geometry).toBe(src.geometry);
      expect([f.properties?.y0, f.properties?.y1]).toEqual([1111, 1112]);
    }
    const song1111 = areaOf(shown(layers.piece, SONG, 1111));
    expect(song1111).toBeGreaterThan(SONG_TAN_BODY_MIN_KM2);
  });

  it('@m1 a non-key year like 1105 keeps the missing hatch and gets no borrowed fill', () => {
    for (const year of [1001, 1039, 1105, 1110, 1112, 1125]) {
      expect(layers.borrow.filter((f) => f.properties?.y0 === year)).toEqual([]);
      expect(shown(layers.piece, SONG, year)).toEqual([]);
      const mark = index.missing.find((m) => m.regimeId === SONG && m.from <= year && m.to >= year);
      expect({ year, missing: mark !== undefined }).toEqual({ year, missing: true });
    }
    const years = new Set(layers.borrow.map((f) => f.properties?.y0 as number));
    expect([...years].sort()).toEqual(KEY_YEARS);
  });

  it('@m1 borrows 辽 / 西夏 only within their lifespans and labels the approximation', () => {
    const byRegime = Object.fromEntries(index.borrows.map((b) => [b.regimeId, b.years]));
    expect(byRegime).toEqual({
      [SONG]: [1000, 1040, 1080, 1100, 1126],
      [LIAO]: [1000, 1040, 1080, 1100],
      [XIA]: [1040, 1080, 1100, 1126],
    });
    expect(shown(layers.borrow, LIAO, 1126)).toEqual([]);
    expect(shown(layers.borrow, XIA, 1000)).toEqual([]);
    for (const entry of index.borrows) expect(entry.label).toBe('邻年近似、借 1111 谭图');
    for (const f of layers.borrow) {
      expect(f.properties?.approx).toBe('邻年近似、借 1111 谭图');
      expect(f.properties?.borrowedFrom).toBe(1111);
    }
  });

  it('@m1 borrowed 辽 yields to the same-year CHGIS Song residual (no cross-regime double fill)', () => {
    const liao1111 = areaOf(shown(layers.piece, LIAO, 1111));
    // 1100 年 CHGIS 已被辽 1111 面裁过（TR-37），辽借面原样；
    expect(areaOf(shown(layers.borrow, LIAO, 1100))).toBeCloseTo(liao1111, 0);
    // 1000 / 1040 / 1080 年 CHGIS 宋残片含易蔚应一带约 7431 km²，辽借面让出。
    for (const year of [1000, 1040, 1080]) {
      const ceded = liao1111 - areaOf(shown(layers.borrow, LIAO, year));
      expect(ceded).toBeGreaterThan(7000);
      expect(ceded).toBeLessThan(8000);
    }
  });

  it('@m1 borrow fids are layer-local 1..n and do not touch stored piece fids', () => {
    expect(layers.borrow.map((f) => f.properties?.fid)).toEqual(layers.borrow.map((_, i) => i + 1));
    for (const f of layers.piece) {
      const src = input.pieces.find((p) => p.props.id === f.properties?.id)!;
      expect(f.properties?.fid).toBe((src.props.geomRef as { fid: number }).fid);
    }
  });
});
