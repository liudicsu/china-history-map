import { describe, expect, it } from 'vitest';
import {
  CLIP_NEIGHBOR_CHGIS_YEARS,
  exactSphericalAreaKm2,
} from '../../scripts/build/territory-clip-chgis-by-tan';
import { buildTerritoryIndex, buildTerritoryLayers } from '../../scripts/build/regimes';
import type { PieceRecord } from '../../scripts/lib/regimes';
import {
  KEY_YEAR_BORROWS,
  KEY_YEAR_BORROW_LABEL,
  borrowIndexEntries,
  borrowYearsByRegime,
  buildBorrowFeatures,
  regimeLives,
  type KeyYearBorrow,
} from '../../scripts/lib/territory-borrow';
import { checkKeyYearBorrows } from '../../scripts/validate/territory';
import { borrowedRegimes, territoryLayers, type TerritoryIndex } from '../../src/map/territory';

/** TR-56 关键年借图：离散年份、按存续裁、本年数据优先。 */
function box(x0: number, y0: number, x1: number, y1: number) {
  return {
    type: 'Polygon',
    coordinates: [
      [
        [x0, y0],
        [x1, y0],
        [x1, y1],
        [x0, y1],
        [x0, y0],
      ],
    ],
  };
}

let nextFid = 1;
function piece(
  id: string,
  regimeId: string,
  vf: number,
  vt: number,
  tracedFrom: string,
  geometry: unknown,
): PieceRecord {
  return {
    props: {
      id,
      type: 'territory-piece',
      regimeId,
      vf,
      vt,
      confidence: 'low',
      geomRef: { pkg: 'core', fid: nextFid++ },
      sources: [{ id: 'fx', license: 'CC0-1.0', tracedFrom, locator: 'fx#1' }],
    },
    geometry,
  };
}

const SONG = 'regime:northern-song';
const LIAO = 'regime:khitan-liao';
const XIA = 'regime:western-xia';
const REGIMES = [
  { id: SONG, name: '北宋', start: 960, end: 1127 },
  { id: LIAO, name: '辽', start: 907, end: 1125 },
  { id: XIA, name: '西夏', start: 1038, end: 1227 },
];
const RANGE = [907, 1280] as const;

function fixturePieces(): PieceRecord[] {
  nextFid = 1;
  return [
    piece('piece:song-tan-a', SONG, 1111, 1111, 'tan-atlas', box(0, 0, 10, 10)),
    piece('piece:song-tan-b', SONG, 1111, 1111, 'tan-atlas', box(10, 0, 20, 10)),
    // 同政权 CHGIS 1111：不借
    piece('piece:song-chgis-1111', SONG, 1111, 1111, 'chgis', box(20, 0, 22, 10)),
    // CHGIS 邻年残片（与谭图北宋面不重叠，与辽借面重叠 1×2）
    piece('piece:song-chgis-1000', SONG, 1000, 1000, 'chgis', box(20, 10, 22, 12)),
    piece('piece:song-chgis-1100', SONG, 1100, 1100, 'chgis', box(20, 0, 22, 1)),
    piece('piece:liao-tan', LIAO, 1111, 1111, 'tan-atlas', box(0, 10, 21, 20)),
    piece('piece:xia-tan', XIA, 1111, 1111, 'tan-atlas', box(-10, 0, 0, 10)),
  ];
}

describe('@m1 TR-56 key-year borrow', () => {
  it('@m1 borrow years match the TR-28 neighbor CHGIS years, discrete, excluding 1111', () => {
    expect(KEY_YEAR_BORROWS).toHaveLength(1);
    const [borrow] = KEY_YEAR_BORROWS;
    expect(borrow!.tanYear).toBe(1111);
    expect([...borrow!.years]).toEqual([...CLIP_NEIGHBOR_CHGIS_YEARS]);
    expect(borrow!.years).not.toContain(1111);
    expect([...borrow!.regimeIds].sort()).toEqual([LIAO, SONG, XIA].sort());
    expect(borrow!.label).toBe('邻年近似、借 1111 谭图');
  });

  it('@m1 clips borrow years to each regime lifespan (辽 not in 1126, 西夏 not in 1000)', () => {
    const years = borrowYearsByRegime(
      KEY_YEAR_BORROWS[0]!,
      fixturePieces(),
      regimeLives(REGIMES),
      RANGE,
    );
    expect(years.get(SONG)).toEqual([1000, 1040, 1080, 1100, 1126]);
    expect(years.get(LIAO)).toEqual([1000, 1040, 1080, 1100]);
    expect(years.get(XIA)).toEqual([1040, 1080, 1100, 1126]);
  });

  it('@m1 only borrows vf=vt=tanYear tan-atlas pieces, one feature per (year, piece), own fids', () => {
    const features = buildBorrowFeatures(fixturePieces(), regimeLives(REGIMES), RANGE);
    const ids = new Set(features.map((f) => f.properties.id));
    expect(ids).toEqual(
      new Set(['piece:song-tan-a', 'piece:song-tan-b', 'piece:liao-tan', 'piece:xia-tan']),
    );
    expect(features).toHaveLength(5 * 2 + 4 + 4);
    expect(features.map((f) => f.properties.fid)).toEqual(features.map((_, i) => i + 1));
    for (const f of features) {
      expect(f.properties.y1).toBe(f.properties.y0 + 1);
      expect([1000, 1040, 1080, 1100, 1126]).toContain(f.properties.y0);
      expect(f.properties.borrowedFrom).toBe(1111);
      expect(f.properties.approx).toBe(KEY_YEAR_BORROW_LABEL);
    }
  });

  it('@m1 never borrows into 1111 itself or an in-between year like 1105', () => {
    const features = buildBorrowFeatures(fixturePieces(), regimeLives(REGIMES), RANGE);
    for (const year of [999, 1001, 1039, 1105, 1110, 1111, 1112, 1125, 1127]) {
      expect(features.filter((f) => f.properties.y0 <= year && f.properties.y1 > year)).toEqual([]);
    }
  });

  it('@m1 same-year native data of another regime wins over the borrowed approximation', () => {
    const features = buildBorrowFeatures(fixturePieces(), regimeLives(REGIMES), RANGE);
    const liao1000 = features.find(
      (f) => f.properties.id === 'piece:liao-tan' && f.properties.y0 === 1000,
    );
    const liao1040 = features.find(
      (f) => f.properties.id === 'piece:liao-tan' && f.properties.y0 === 1040,
    );
    // 1000 年 CHGIS 宋残片 [20,22]×[10,12] 与辽借面 [0,21]×[10,20] 重叠 [20,21]×[10,12]，被减去。
    expect(liao1000!.geometry).not.toEqual(box(0, 10, 21, 20));
    const km2 = (g: unknown) => exactSphericalAreaKm2(g as never);
    expect(km2(liao1000!.geometry)).toBeCloseTo(
      km2(box(0, 10, 21, 20)) - km2(box(20, 10, 21, 12)),
      3,
    );
    // 1040 年无本年其他政权 piece：几何原样。
    expect(liao1040!.geometry).toEqual(box(0, 10, 21, 20));
    // 宋自己的谭图借面不与同政权 CHGIS 残片求差（TR-28 已裁），原样。
    const songA = features.filter((f) => f.properties.id === 'piece:song-tan-a');
    for (const f of songA) expect(f.geometry).toEqual(box(0, 0, 10, 10));
  });

  it('@m1 stops borrowing a regime-year once a same-year tan-atlas piece exists', () => {
    const pieces = [
      ...fixturePieces(),
      piece('piece:song-tan-1100', SONG, 1100, 1100, 'tan-atlas', box(30, 0, 31, 1)),
    ];
    const years = borrowYearsByRegime(KEY_YEAR_BORROWS[0]!, pieces, regimeLives(REGIMES), RANGE);
    expect(years.get(SONG)).toEqual([1000, 1040, 1080, 1126]);
    expect(years.get(LIAO)).toEqual([1000, 1040, 1080, 1100]);
  });

  it('@m1 a regime with no donor piece borrows nothing', () => {
    const custom: KeyYearBorrow = { ...KEY_YEAR_BORROWS[0]!, regimeIds: ['regime:jin'] };
    expect(buildBorrowFeatures(fixturePieces(), regimeLives(REGIMES), RANGE, [custom])).toEqual([]);
  });

  it('@m1 leaves piece vf/vt untouched and writes borrow summary into the index', () => {
    const pieces = fixturePieces();
    const input = { regimes: REGIMES, pieces, missing: [], capitals: [], tribal: [] };
    const layers = buildTerritoryLayers(input);
    for (const f of layers.piece) {
      const src = pieces.find((p) => p.props.id === f.properties?.id)!;
      expect([f.properties?.vf, f.properties?.vt]).toEqual([src.props.vf, src.props.vt]);
    }
    const index = buildTerritoryIndex(input, layers);
    expect(index.borrows).toEqual(borrowIndexEntries(pieces, regimeLives(REGIMES), [907, 1280]));
    expect(index.borrows.map((b) => [b.regimeId, b.years, b.pieceCount])).toEqual([
      [LIAO, [1000, 1040, 1080, 1100], 1],
      [SONG, [1000, 1040, 1080, 1100, 1126], 2],
      [XIA, [1040, 1080, 1100, 1126], 1],
    ]);
  });
});

describe('@m1 TR-56 client borrow layers and legend', () => {
  it('@m1 draws borrow fill + dashed line from the borrow source-layer with the year filter', () => {
    const layers = territoryLayers(1100) as unknown as Record<string, unknown>[];
    const fill = layers.find((l) => l.id === 'territory-borrow-fill')!;
    const line = layers.find((l) => l.id === 'territory-borrow-line')!;
    expect(fill['source-layer']).toBe('borrow');
    expect(line['source-layer']).toBe('borrow');
    expect((line.paint as Record<string, unknown>)['line-dasharray']).toEqual([3, 2]);
    expect(fill.filter).toEqual(['all', ['<=', ['get', 'y0'], 1100], ['>', ['get', 'y1'], 1100]]);
  });

  it('@m1 lists borrowed regimes only in their borrow years', () => {
    const index = {
      schema: 'territory-hand/1',
      range: [907, 1280],
      pieces: [],
      missing: [],
      capitals: [],
      tribal: [],
      regimes: REGIMES,
      borrows: [
        { regimeId: LIAO, tanYear: 1111, years: [1000, 1100], label: KEY_YEAR_BORROW_LABEL },
        { regimeId: SONG, tanYear: 1111, years: [1000, 1100, 1126], label: KEY_YEAR_BORROW_LABEL },
      ],
    } as unknown as TerritoryIndex;
    expect(borrowedRegimes(index, 1100).map((r) => r.name)).toEqual(['辽', '北宋']);
    expect(borrowedRegimes(index, 1126).map((r) => r.name)).toEqual(['北宋']);
    expect(borrowedRegimes(index, 1105)).toEqual([]);
    expect(borrowedRegimes(index, 1111)).toEqual([]);
    expect(borrowedRegimes({ ...index, borrows: undefined }, 1100)).toEqual([]);
  });
});

describe('@m1 TR-56 validator check for the borrow config', () => {
  const loc = <T>(value: T) => ({ value, file: 'fx', path: '$' });
  const regimes = REGIMES.map((r) => loc(r as Record<string, unknown>));
  const pieces = () => fixturePieces().map(loc);
  const base = KEY_YEAR_BORROWS[0]!;

  it('@m1 accepts the shipped config on fixtures', () => {
    expect(checkKeyYearBorrows(regimes, pieces(), [base])).toEqual([]);
  });

  it('@m1 skips the regime checks when none of the borrow regimes is in the regime table', () => {
    const other = [loc({ id: 'regime:fx', name: '夹具', start: 900, end: 1200 })];
    expect(checkKeyYearBorrows(other, [], [base])).toEqual([]);
  });

  it('@m1 rejects tanYear among borrow years, duplicates, empty label', () => {
    const bad: KeyYearBorrow = { ...base, years: [1000, 1111, 1000], label: ' ' };
    const messages = checkKeyYearBorrows(regimes, pieces(), [bad]).map((i) => i.message);
    expect(messages).toEqual([
      '借图年不得含被借年 1111',
      '借图年 1000 重复',
      '借图须有标注 label（邻年近似说明）',
    ]);
  });

  it('@m1 rejects unknown regimes and regimes with nothing to borrow', () => {
    const bad: KeyYearBorrow = { ...base, regimeIds: ['regime:nope', SONG] };
    const noDonor = pieces().filter((p) => p.value.props.regimeId !== SONG);
    const messages = checkKeyYearBorrows(regimes, noDonor, [bad]).map((i) => i.message);
    expect(messages).toEqual([
      '借图政权 regime:nope 不在政权表中',
      '借图政权 regime:northern-song 没有 vf = vt = 1111 且 tracedFrom = tan-atlas 的谭图面可借',
    ]);
    expect(checkKeyYearBorrows(regimes, pieces(), [base]).every((i) => i.level === 'error')).toBe(
      true,
    );
  });
});
