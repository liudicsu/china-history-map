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
  allBorrowRules,
  borrowCoversYear,
  borrowIndexEntries,
  borrowYearsByRegime,
  buildBorrowFeatures,
  loadBorrowWindows,
  regimeLives,
  type KeyYearBorrow,
} from '../../scripts/lib/territory-borrow';
import {
  checkBorrowExcludes,
  checkKeyYearBorrows,
  checkTerritory,
} from '../../scripts/validate/territory';
import { ROOT_DIR } from '../../scripts/lib/io';
import { loadTerritoryPieces } from '../../scripts/lib/regimes';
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
    expect([...(borrow!.years ?? [])]).toEqual([...CLIP_NEIGHBOR_CHGIS_YEARS]);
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

const WINDOW: KeyYearBorrow = {
  tanYear: 1111,
  windows: [{ from: 1101, to: 1110 }],
  regimeIds: [SONG, LIAO, XIA],
  label: KEY_YEAR_BORROW_LABEL,
  note: 'fixture window',
  tr: 'TR-57',
};

const MERGED: KeyYearBorrow[] = [...KEY_YEAR_BORROWS, WINDOW];

describe('@m1 TR-57 borrow windows', () => {
  it('@m1 merges a range window with discrete key years and does not copy 10 yearly faces', () => {
    const features = buildBorrowFeatures(fixturePieces(), regimeLives(REGIMES), RANGE, MERGED);
    const songA = features.filter((f) => f.properties.id === 'piece:song-tan-a');
    const discrete = songA.filter((f) => f.properties.y1 === f.properties.y0 + 1);
    const ranged = songA.filter((f) => f.properties.y0 === 1101 && f.properties.y1 === 1111);
    expect(discrete.map((f) => f.properties.y0).sort((a, b) => a - b)).toEqual([
      1000, 1040, 1080, 1100, 1126,
    ]);
    expect(ranged).toHaveLength(1);
    expect(songA).toHaveLength(6);
    for (const f of ranged) {
      expect(f.properties.approx).toBe(KEY_YEAR_BORROW_LABEL);
      expect(f.properties.borrowedFrom).toBe(1111);
    }
    // 1100 stays a single-year feature, not merged into the adjacent window.
    expect(songA.find((f) => f.properties.y0 === 1100)?.properties.y1).toBe(1101);
  });

  it('@m1 window years 1105/1110 are covered; 1001/1039/1111/1112/1125 stay empty of the window', () => {
    const features = buildBorrowFeatures(fixturePieces(), regimeLives(REGIMES), RANGE, MERGED);
    for (const year of [1101, 1105, 1110]) {
      expect(
        features.filter((f) => f.properties.y0 <= year && f.properties.y1 > year).length,
      ).toBeGreaterThan(0);
    }
    for (const year of [1001, 1039, 1111, 1112, 1125, 1127]) {
      const hits = features.filter((f) => f.properties.y0 <= year && f.properties.y1 > year);
      if (
        year === 1111 ||
        year === 1001 ||
        year === 1039 ||
        year === 1112 ||
        year === 1125 ||
        year === 1127
      )
        expect(hits).toEqual([]);
    }
  });

  it('@m1 clips windows to each regime lifespan and still keeps 辽 off 1126', () => {
    const years = borrowYearsByRegime(WINDOW, fixturePieces(), regimeLives(REGIMES), RANGE);
    expect(years.get(SONG)).toEqual([1101, 1102, 1103, 1104, 1105, 1106, 1107, 1108, 1109, 1110]);
    expect(years.get(LIAO)).toEqual([1101, 1102, 1103, 1104, 1105, 1106, 1107, 1108, 1109, 1110]);
    expect(years.get(XIA)).toEqual([1101, 1102, 1103, 1104, 1105, 1106, 1107, 1108, 1109, 1110]);
    const late: KeyYearBorrow = { ...WINDOW, windows: [{ from: 1120, to: 1127 }] };
    const lateYears = borrowYearsByRegime(late, fixturePieces(), regimeLives(REGIMES), RANGE);
    expect(lateYears.get(SONG)).toEqual([1120, 1121, 1122, 1123, 1124, 1125, 1126, 1127]);
    expect(lateYears.get(LIAO)).toEqual([1120, 1121, 1122, 1123, 1124, 1125]);
    expect(lateYears.has(LIAO) && lateYears.get(LIAO)!.includes(1126)).toBe(false);
  });

  it('@m1 an empty window yields no features; a window must not be merged when clips change mid-range', () => {
    const empty: KeyYearBorrow = { ...WINDOW, windows: [{ from: 1108, to: 1107 }] };
    expect(buildBorrowFeatures(fixturePieces(), regimeLives(REGIMES), RANGE, [empty])).toEqual([]);

    const midClip = [
      ...fixturePieces(),
      piece('piece:song-chgis-1105', SONG, 1105, 1105, 'chgis', box(20, 10, 22, 12)),
    ];
    const features = buildBorrowFeatures(midClip, regimeLives(REGIMES), RANGE, [WINDOW]);
    const liao = features.filter((f) => f.properties.id === 'piece:liao-tan');
    // 1105 clips Liao; neighbouring years stay full. Two (or more) ranges, not one 1101–1111.
    expect(liao.some((f) => f.properties.y0 === 1101 && f.properties.y1 === 1111)).toBe(false);
    expect(liao.some((f) => f.properties.y0 === 1101 && f.properties.y1 === 1105)).toBe(true);
    expect(liao.some((f) => f.properties.y0 === 1106 && f.properties.y1 === 1111)).toBe(true);
    const liao1105 = liao.find((f) => f.properties.y0 <= 1105 && f.properties.y1 > 1105);
    expect(liao1105!.geometry).not.toEqual(box(0, 10, 21, 20));
  });

  it('@m1 index lists discrete years and the window side by side; client legend uses the range', () => {
    const pieces = fixturePieces();
    const input = { regimes: REGIMES, pieces, missing: [], capitals: [], tribal: [] };
    const layers = buildTerritoryLayers(input, RANGE, MERGED);
    const index = buildTerritoryIndex(input, layers, RANGE, MERGED);
    const song = index.borrows.find((b) => b.regimeId === SONG)!;
    expect(song.years).toEqual([1000, 1040, 1080, 1100, 1126]);
    expect(song.windows).toEqual([{ from: 1101, to: 1110 }]);
    expect(song.tr).toContain('TR-56');
    expect(song.tr).toContain('TR-57');
    expect(borrowCoversYear(song, 1105)).toBe(true);
    expect(borrowCoversYear(song, 1111)).toBe(false);

    const clientIndex = {
      schema: 'territory-hand/1',
      range: [907, 1280],
      pieces: [],
      missing: [],
      capitals: [],
      tribal: [],
      regimes: REGIMES,
      borrows: [song],
    } as unknown as TerritoryIndex;
    expect(borrowedRegimes(clientIndex, 1105).map((r) => r.name)).toEqual(['北宋']);
    expect(borrowedRegimes(clientIndex, 1100).map((r) => r.name)).toEqual(['北宋']);
    expect(borrowedRegimes(clientIndex, 1112)).toEqual([]);
    expect(borrowedRegimes(clientIndex, 1111)).toEqual([]);
  });

  it('@m1 validator accepts merged rules and rejects an empty window, a window through 1111, and overlap', () => {
    const loc = <T>(value: T) => ({ value, file: 'fx', path: '$' });
    const regimes = REGIMES.map((r) => loc(r as Record<string, unknown>));
    const pieces = () => fixturePieces().map(loc);
    expect(checkKeyYearBorrows(regimes, pieces(), MERGED)).toEqual([]);

    const empty: KeyYearBorrow = { ...WINDOW, windows: [{ from: 1108, to: 1107 }] };
    const through: KeyYearBorrow = { ...WINDOW, windows: [{ from: 1105, to: 1111 }] };
    const overlapYear: KeyYearBorrow = {
      ...WINDOW,
      years: [1105],
      windows: [{ from: 1101, to: 1110 }],
    };
    const overlapWindows: KeyYearBorrow = {
      ...WINDOW,
      windows: [
        { from: 1101, to: 1105 },
        { from: 1105, to: 1110 },
      ],
    };
    expect(checkKeyYearBorrows(regimes, pieces(), [empty]).map((i) => i.message)).toContain(
      '借图年段为空（from 1108 > to 1107）',
    );
    expect(checkKeyYearBorrows(regimes, pieces(), [through]).map((i) => i.message)).toContain(
      '借图年段 1105–1111 不得含被借年 1111',
    );
    expect(checkKeyYearBorrows(regimes, pieces(), [overlapYear]).map((i) => i.message)).toEqual(
      expect.arrayContaining([expect.stringMatching(/重叠/)]),
    );
    expect(checkKeyYearBorrows(regimes, pieces(), [overlapWindows]).map((i) => i.message)).toEqual(
      expect.arrayContaining([expect.stringMatching(/重叠/)]),
    );
    const shipped = allBorrowRules();
    expect(shipped.issues).toEqual([]);
    expect(checkKeyYearBorrows(regimes, pieces(), shipped.rules)).toEqual([]);
  });

  it('@m1 coverage treats a borrow window as filled, and release forbids borrow + missing', () => {
    const loc = <T>(value: T, file = 'fx') => ({ value, file, path: '$' });
    const regimes = REGIMES.map((r) => loc(r as Record<string, unknown>));
    const pieces = fixturePieces().map((value) => loc(value, 'pieces.geojson'));
    const uncovered = checkTerritory({ regimes, pieces, missing: [] }, RANGE, {
      strictCoverage: true,
      borrows: [WINDOW],
    });
    expect(uncovered.filter((i) => /1105/.test(i.message))).toEqual([]);

    const both = checkTerritory(
      {
        regimes,
        pieces,
        missing: [loc({ regimeId: SONG, from: 1105, to: 1105 }, 'missing.yaml')],
      },
      RANGE,
      { buildKind: 'release', borrows: [WINDOW] },
    );
    expect(
      both.some((i) => i.level === 'error' && /既有 piece 或借图又标了 missing/.test(i.message)),
    ).toBe(true);
  });
});

describe('@m1 TR-59 borrow excludePieceIds (府州子集)', () => {
  const HINTERLAND: KeyYearBorrow = {
    tanYear: 1111,
    windows: [
      { from: 1001, to: 1039 },
      { from: 1041, to: 1079 },
    ],
    regimeIds: [SONG],
    excludePieceIds: ['piece:song-tan-b'],
    label: KEY_YEAR_BORROW_LABEL,
    note: 'fixture hinterland',
    tr: 'TR-59',
  };

  it('@m1 an excluded 1111 piece is not borrowed in the window; the rest is, and key years keep it', () => {
    const features = buildBorrowFeatures(fixturePieces(), regimeLives(REGIMES), RANGE, [
      ...KEY_YEAR_BORROWS,
      HINTERLAND,
    ]);
    const inWindow = features.filter(
      (f) =>
        f.properties.y0 >= 1001 &&
        f.properties.y0 <= 1079 &&
        f.properties.y0 !== 1040 &&
        f.properties.regimeId === SONG,
    );
    expect(inWindow.map((f) => [f.properties.id, f.properties.y0, f.properties.y1])).toEqual([
      ['piece:song-tan-a', 1001, 1040],
      ['piece:song-tan-a', 1041, 1080],
    ]);
    // TR-56 关键年规则没有排除，1040 仍借 b。
    const at1040 = features.filter(
      (f) => f.properties.y0 === 1040 && f.properties.regimeId === SONG,
    );
    expect(at1040.map((f) => f.properties.id).sort()).toEqual([
      'piece:song-tan-a',
      'piece:song-tan-b',
    ]);
    const index = borrowIndexEntries(fixturePieces(), regimeLives(REGIMES), RANGE, [HINTERLAND]);
    expect(index.find((e) => e.regimeId === SONG)?.pieceCount).toBe(1);
  });

  it('@m1 validator rejects an unknown, duplicated, or all-excluding excludePieceIds', () => {
    const loc = <T>(value: T) => ({ value, file: 'fx', path: '$' });
    const pieces = fixturePieces().map(loc);
    expect(checkBorrowExcludes(pieces, [HINTERLAND])).toEqual([]);
    const messages = (rule: KeyYearBorrow) =>
      checkBorrowExcludes(pieces, [rule]).map((i) => i.message);
    expect(messages({ ...HINTERLAND, excludePieceIds: ['piece:song-tan-x'] })).toEqual([
      '借图排除面 piece:song-tan-x 不是本条规则可借的 1111 谭图面（TR-59）',
    ]);
    // 同政权 CHGIS 1111 不是可借谭图面，也不能拿来“排除”。
    expect(messages({ ...HINTERLAND, excludePieceIds: ['piece:song-chgis-1111'] })).toHaveLength(1);
    expect(
      messages({ ...HINTERLAND, excludePieceIds: ['piece:song-tan-b', 'piece:song-tan-b'] }),
    ).toEqual(['借图排除面 piece:song-tan-b 重复（TR-59）']);
    expect(
      messages({ ...HINTERLAND, excludePieceIds: ['piece:song-tan-a', 'piece:song-tan-b'] }),
    ).toEqual(['借图规则 TR-59 排除了全部可借面']);
  });

  it('@m1 shipped TR-59 rule: 北宋 only, four windows around the 1000/1040/1080 key years, 25 frontier pieces excluded', () => {
    const loaded = loadBorrowWindows();
    expect(loaded.issues).toEqual([]);
    const rule = loaded.items.find((r) => r.tr === 'TR-59');
    expect(rule?.regimeIds).toEqual([SONG]);
    expect(rule?.windows).toEqual([
      { from: 979, to: 999 },
      { from: 1001, to: 1039 },
      { from: 1041, to: 1079 },
      { from: 1081, to: 1099 },
    ]);
    expect(rule?.excludePieceIds).toHaveLength(25);
    for (const id of [
      'piece:northern-song-tan-m0526-xizhou-1111',
      'piece:northern-song-tan-m0526-lanzhou-1111',
      'piece:northern-song-tan-m0526-xiningzhou-1111',
      'piece:northern-song-tan-gn-ping-1111',
    ])
      expect(rule?.excludePieceIds).toContain(id);
    const realPieces = loadTerritoryPieces(ROOT_DIR).items;
    expect(checkBorrowExcludes(realPieces, loaded.items)).toEqual([]);
  });
});
