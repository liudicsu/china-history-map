import { describe, expect, it } from 'vitest';
import {
  CHGIS_FILE,
  TAN_FILE,
  type PieceCollection,
  type PieceFeature,
} from '../../scripts/build/territory-clip-chgis-by-tan';
import { type CrossRegimeClip } from '../../scripts/build/territory-clip-cross-regime';
import {
  CONSISTENCY_UNION_CACHE_MAX,
  NEIGHBOR_YEAR_NOTE,
  checkCrossRegimeClipConsistency,
  reclipChgis,
  type ConsistencyUnionCacheStats,
} from '../../scripts/build/territory-reclip-chgis';

/**
 * TR-49：consistency 单次调用内 union 复用。缓存键 = 运算标记 + 实际参与并集的有序 [id, 几何] JSON 串；
 * 只缓存 union，不缓存判断；不跨调用；至多 CONSISTENCY_UNION_CACHE_MAX 个。
 */
type Geom = { type: 'Polygon'; coordinates: number[][][] };
const rect = (x0: number, y0: number, w: number, h: number): Geom => ({
  type: 'Polygon',
  coordinates: [
    [
      [x0, y0],
      [x0 + w, y0],
      [x0 + w, y0 + h],
      [x0, y0 + h],
      [x0, y0],
    ],
  ],
});
/** 不规则五边形，使并集有非平凡节点。 */
const penta = (x0: number, y0: number): Geom => ({
  type: 'Polygon',
  coordinates: [
    [
      [x0, y0],
      [x0 + 1.3, y0 + 0.1],
      [x0 + 1.1, y0 + 1.2],
      [x0 + 0.4, y0 + 0.9],
      [x0 - 0.2, y0 + 0.5],
      [x0, y0],
    ],
  ],
});
const fc = (features: PieceFeature[]): PieceCollection => ({ type: 'FeatureCollection', features });
const piece = (id: string, regimeId: string, geometry: Geom, year = 1111): PieceFeature => ({
  type: 'Feature',
  properties: { id, regimeId, vf: year, vt: year },
  geometry,
});
const chgis = (year: number, geometry: Geom = rect(0, 0, 7, 2)): PieceFeature => ({
  type: 'Feature',
  properties: {
    id: `piece:northern-song-chgis-${year}`,
    regimeId: 'regime:northern-song',
    vf: year,
    vt: year,
    geomRef: { pkg: 'core', fid: 19 },
    sources: [{ id: 'chgis-v6' }],
  },
  geometry,
});
const CLAIMS = 'data-src/regimes/territory/upstream/c.geojson';
const LIAO = 'liao.geojson';
const SONG = 'regime:northern-song';
const sameRegime = (year: number): CrossRegimeClip => ({
  targetFile: CHGIS_FILE,
  targetId: `piece:northern-song-chgis-${year}`,
  tanFile: TAN_FILE,
  tanIds: [],
  claimsFile: CLAIMS,
  sameRegimeTanFile: TAN_FILE,
  // 与真实 songNeighborReason 同：邻年借 1111 谭图须在 note 写明（TR-38 f）
  reason: `谭图优先裁切前：CHGIS 裁前几何（${NEIGHBOR_YEAR_NOTE}）`,
  tr: 'TR-37',
});
/** 与真实 CROSS_REGIME_CLIPS 同形：1000 / 1040 只用北宋谭图（同一有序输入），1111 另先加辽面。 */
const clips: CrossRegimeClip[] = [
  sameRegime(1000),
  sameRegime(1040),
  { ...sameRegime(1111), tanFile: LIAO, tanIds: ['piece:liao-a'] },
];
const fixture = (): Map<string, PieceCollection> =>
  new Map([
    [CHGIS_FILE, fc([chgis(1000), chgis(1040), chgis(1111)])],
    [
      TAN_FILE,
      fc([
        piece('piece:song-a', SONG, rect(0, 0, 1, 1)),
        piece('piece:song-b', SONG, penta(0.8, 0.3)),
        piece('piece:song-c', SONG, rect(3, 0.5, 1, 1)),
      ]),
    ],
    [LIAO, fc([piece('piece:liao-a', 'regime:khitan-liao', rect(5.5, 0, 1, 1))])],
  ]);
const newStats = (traceUnion = true): ConsistencyUnionCacheStats => ({
  hits: 0,
  misses: 0,
  maxEntries: 0,
  traceUnion,
  trace: [],
});
/** 同一输入跑「无缓存」与「缓存」两遍。 */
const both = (
  files: Map<string, PieceCollection>,
  cl: readonly CrossRegimeClip[],
  opts: { epsDeg?: number; roundDigits?: number } = {},
) => {
  const off = newStats();
  const on = newStats();
  const eOff = checkCrossRegimeClipConsistency(files, cl, opts, { disabled: true, stats: off });
  const eOn = checkCrossRegimeClipConsistency(files, cl, opts, { stats: on });
  return { off, on, eOff, eOn };
};
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

describe('@m1 territory-reclip-chgis consistency union cache (TR-49)', () => {
  it('@m1 cached and uncached runs are bit-identical; identical ordered inputs hit once', () => {
    const { files } = reclipChgis(fixture(), clips);
    const { off, on, eOff, eOn } = both(files, clips);
    expect(eOff).toEqual([]);
    expect(eOn).toEqual(eOff);
    expect(on.trace).toHaveLength(3);
    expect(on.trace!.every((t) => typeof t.union === 'string' && t.union.length > 0)).toBe(true);
    // 逐位：union 的 GeoJSON 串与全部面积数严格相等（toStrictEqual 对 number 为 Object.is）
    expect(on.trace).toStrictEqual(off.trace);
    expect([off.hits, off.misses, off.maxEntries]).toEqual([0, 3, 0]);
    expect([on.hits, on.misses, on.maxEntries]).toEqual([1, 2, 2]);
    // 1000 与 1040 用同一 union（命中），1111 先加辽面 → 不同有序输入
    expect(on.trace![1]!.union).toBe(on.trace![0]!.union);
    expect(on.trace![2]!.union).not.toBe(on.trace![0]!.union);
  });

  it('@m1 nothing survives across calls: a second call rebuilds (same counts, accumulating stats)', () => {
    const { files } = reclipChgis(fixture(), clips);
    const s = newStats(false);
    checkCrossRegimeClipConsistency(files, clips, {}, { stats: s });
    checkCrossRegimeClipConsistency(files, clips, {}, { stats: s });
    expect([s.hits, s.misses]).toEqual([2, 4]);
  });

  it('@m1 negative: tampered shared tan geometry still errors for every clip, identically with cache', () => {
    const { files } = reclipChgis(fixture(), clips);
    const tampered = new Map(files);
    const tan = clone(files.get(TAN_FILE)!);
    tan.features[2]!.geometry = rect(2.6, 0.2, 1.4, 1.5);
    tampered.set(TAN_FILE, tan);
    const { on, eOff, eOn } = both(tampered, clips);
    expect(eOn).toEqual(eOff);
    for (const year of [1000, 1040, 1111])
      expect(eOn.join('\n')).toMatch(
        new RegExp(`piece:northern-song-chgis-${year}: .*(过期|不符)`),
      );
    expect([on.hits, on.misses]).toEqual([1, 2]);
  });

  /** 两个被裁面分别由文件 X / Y 里的谭图面裁（无同政权文件），用于单独改变 id / 几何 / 顺序。 */
  const pairFiles = (
    y: PieceFeature[],
    x: PieceFeature[] = [piece('piece:t', SONG, penta(1, 0.2))],
  ) =>
    new Map([
      [CHGIS_FILE, fc([chgis(1000), chgis(1040)])],
      ['x.geojson', fc(x)],
      ['y.geojson', fc(y)],
    ]);
  const pairClips = (xIds: string[], yIds: string[]): CrossRegimeClip[] => [
    { ...sameRegime(1000), tanFile: 'x.geojson', tanIds: xIds, sameRegimeTanFile: undefined },
    { ...sameRegime(1040), tanFile: 'y.geojson', tanIds: yIds, sameRegimeTanFile: undefined },
  ];
  const run = (files: Map<string, PieceCollection>, cl: CrossRegimeClip[]) => {
    const fixed = reclipChgis(files, cl).files;
    const r = both(fixed, cl);
    expect(r.eOff).toEqual([]);
    expect(r.eOn).toEqual(r.eOff);
    expect(r.on.trace).toStrictEqual(r.off.trace);
    return r.on;
  };

  it('@m1 key = real geometry content: equal content in another object hits, changed content misses', () => {
    const g = penta(1, 0.2);
    const same = run(
      pairFiles([piece('piece:t', SONG, clone(g))]),
      pairClips(['piece:t'], ['piece:t']),
    );
    expect([same.hits, same.misses]).toEqual([1, 1]);
    const moved = clone(g);
    moved.coordinates[0]![2] = [2.1000001, 1.4];
    const diff = run(
      pairFiles([piece('piece:t', SONG, moved)]),
      pairClips(['piece:t'], ['piece:t']),
    );
    expect([diff.hits, diff.misses]).toEqual([0, 2]);
    expect(diff.trace![1]!.union).not.toBe(diff.trace![0]!.union);
  });

  it('@m1 key covers ids: same geometry under another id misses', () => {
    const s = run(
      pairFiles([piece('piece:u', SONG, penta(1, 0.2))]),
      pairClips(['piece:t'], ['piece:u']),
    );
    expect([s.hits, s.misses]).toEqual([0, 2]);
  });

  it('@m1 key covers order: the same two pieces in reverse order miss', () => {
    const two = [
      piece('piece:t', SONG, penta(1, 0.2)),
      piece('piece:v', SONG, rect(1.5, 0.6, 2, 1)),
    ];
    const s = run(pairFiles(two, two), pairClips(['piece:t', 'piece:v'], ['piece:v', 'piece:t']));
    expect([s.hits, s.misses]).toEqual([0, 2]);
    const same = run(
      pairFiles(two, two),
      pairClips(['piece:t', 'piece:v'], ['piece:t', 'piece:v']),
    );
    expect([same.hits, same.misses]).toEqual([1, 1]);
  });

  it(`@m1 holds at most ${CONSISTENCY_UNION_CACHE_MAX} unions (oldest evicted)`, () => {
    expect(CONSISTENCY_UNION_CACHE_MAX).toBe(2);
    const a = piece('piece:a', SONG, rect(0, 0, 1, 1));
    const b = piece('piece:b', SONG, rect(2, 0, 1, 1));
    const c = piece('piece:c', SONG, rect(4, 0, 1, 1));
    const years = [1000, 1040, 1080, 1100];
    const files = new Map([
      [CHGIS_FILE, fc(years.map((y) => chgis(y)))],
      ['t.geojson', fc([a, b, c])],
    ]);
    const mk = (ids: string[][]): CrossRegimeClip[] =>
      ids.map((tanIds, i) => ({
        ...sameRegime(years[i]!),
        tanFile: 't.geojson',
        tanIds,
        sameRegimeTanFile: undefined,
      }));
    const evicted = run(files, mk([['piece:a'], ['piece:b'], ['piece:c'], ['piece:a']]));
    expect([evicted.hits, evicted.misses, evicted.maxEntries]).toEqual([0, 4, 2]);
    const kept = run(files, mk([['piece:a'], ['piece:b'], ['piece:a'], ['piece:b']]));
    expect([kept.hits, kept.misses, kept.maxEntries]).toEqual([2, 2, 2]);
  });

  it('@m1 eps / rounding parameters still apply after a cache hit (guards trip identically)', () => {
    const { files } = reclipChgis(fixture(), clips);
    const eps = both(files, clips, { epsDeg: 0.05 });
    expect(eps.eOff.join('\n')).toMatch(/外扩前后减去面积差/);
    expect(eps.eOn).toEqual(eps.eOff);
    expect(eps.on.trace).toStrictEqual(eps.off.trace);
    expect(eps.on.hits).toBe(1);
    const round = both(files, clips, { roundDigits: 3 });
    expect(round.eOff.join('\n')).toMatch(/舍入漂移/);
    expect(round.eOn).toEqual(round.eOff);
    expect(round.on.trace).toStrictEqual(round.off.trace);
  });
});
