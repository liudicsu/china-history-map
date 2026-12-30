import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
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
  attachEntryYears,
  buildBorrowFeatures,
  checkBorrowPieceIds,
  loadBorrowEntryYears,
  loadBorrowWindows,
  isBorrowableChgisPiece,
  isBorrowablePiece,
  isBorrowableTanPiece,
  regimeLives,
  type BorrowEntryYear,
  type KeyYearBorrow,
} from '../../scripts/lib/territory-borrow';
import {
  checkBorrowEntryYears,
  checkKeyYearBorrows,
  checkTerritory,
  loadFrozenWikisourcePages,
} from '../../scripts/validate/territory';
import { ROOT_DIR } from '../../scripts/lib/io';
import { loadMissingMarks, loadTerritoryPieces } from '../../scripts/lib/regimes';
import { borrowedRegimes, territoryLayers, type TerritoryIndex } from '../../src/map/territory';
import { borrowDisplayLabel } from '../../src/map/borrow-label';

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

/** TR-69：构建与图例统一的借图标注（逐字）。 */
const BORROW_1111 = '借 1111 谭图（非本年实测）';
const SONG = 'regime:northern-song';
const LIAO = 'regime:khitan-liao';
const XIA = 'regime:western-xia';
const REGIMES = [
  { id: SONG, name: '北宋', start: 960, end: 1127 },
  { id: LIAO, name: '辽', start: 907, end: 1125 },
  { id: XIA, name: '西夏', start: 1038, end: 1227 },
];
const RANGE = [907, 1280] as const;

/**
 * TR-68：南宋 1225–1233 窗内按入境年表 to 逐面退出的 24 面（短 id → 出年）。
 * 出处见 borrow-entry-years.yaml 各行 toCite（《宋史》卷040 / 卷041、《金史》卷17）。
 */
const TR68_EXITS: Readonly<Record<string, number>> = {
  'hn-guangzhou-huainan': 1225,
  'hn-chuzhou-chu': 1225,
  'm0526-jiezhou': 1227,
  'm0526-chengzhou': 1227,
  'm0526-fengzhou': 1227,
  'm0526-minzhou': 1227,
  'sc9-xingzhou-shunzheng': 1227,
  'sc8-xingyuanfu-nanzheng': 1227,
  'hn-taizhou-huainan': 1230,
  'sc-lizhou': 1231,
  'sc2-langzhou': 1231,
  'sc2-guozhou': 1231,
  'sc9-sanquanxian': 1231,
  'sc8-yangzhou-xingdao': 1231,
  'sc2-jianzhou': 1231,
  'sc8-bazhou-huacheng': 1231,
  'sc8-wenzhou-qushui': 1231,
  'sc8-longzhou-jiangyou': 1231,
  'sc5-pengzhou-peng': 1231,
  'jxn-jinzhou': 1231,
  'jxn-fangzhou': 1231,
  'jxn-junzhou': 1231,
  'jh-anzhou': 1233,
  'jxn-suizhou': 1233,
};
/**
 * TR-70：南宋 1234–1235 窗内 1235 起退出的 2 面（《元史》卷002 太宗七年冬十月曲出「遂徇襄、鄧，入郢」）。
 */
/** TR-80：南宋 TR-62 行按《宋史》本纪明确收复 / 归附年提前 from（此后至绍兴和议无再失守）。 */
const TR80_FROM: Record<string, number> = {
  'm0526-jiezhou': 1131,
  'm0526-chengzhou': 1131, // 负责人 20:00：据在宋手记载推定
  'm0526-fengzhou': 1131, // 同上
  'hn-shuzhou': 1131, // 负责人 20:00
  'jxn-jinzhou': 1133,
  'jxn-junzhou': 1133,
  'jxn-fangzhou': 1133,
  'jxn-xiangzhou': 1134,
  'jxn-yingzhou-jingxi': 1134,
  'jh-dingzhou': 1135,
  'jh-yuezhou': 1135,
  'jh-lizhou': 1136,
  'hn-taizhou-huainan': 1131, // TR-81 负责人 20:16：《要录》卷043，据金军退走、宋除知州推定
};

const TR70_EXITS: Readonly<Record<string, number>> = {
  'jxn-xiangzhou': 1235,
  'jxn-yingzhou-jingxi': 1235,
};
/**
 * TR-71：南宋 1236–1277 核心区 89 面（两浙、江东西、福建、广东西、湖南）的出年（被兵 / 入元年，见 borrow-entry-years.yaml）。
 * 池州不在核心区子集内（嘉熙四年「援安慶、池州」，1236–1240 已被兵）。
 */
const TR71_EXITS: Readonly<Record<string, number>> = {
  'lz-hangzhou': 1276,
  'lz-suzhou-liangzhe': 1275,
  'lz-runzhou': 1275,
  'lz-huzhou': 1275,
  'lz-changzhou': 1275,
  'lz-xiuzhou': 1276,
  'lz-yuezhou': 1275,
  'lz-mingzhou': 1275,
  'lz-wuzhou': 1276,
  'lz-muzhou': 1276,
  'lz-taizhou-liangzhe': 1276,
  'lz-wenzhou': 1276,
  'lz-chuzhou-liangzhe': 1276,
  'lz-quzhou': 1264,
  'jn-jiangning': 1275,
  'jn-xuanzhou': 1275,
  'jn-shezhou': 1275,
  'jn-raozhou': 1275,
  'jn-xinzhou-jiangdong': 1275,
  'jn-taiping': 1275,
  'jn-guangde': 1275,
  'jn-nankang': 1259,
  'jn-jiangzhou': 1259,
  'jn-hongzhou': 1259,
  'jn-qianzhou': 1276,
  'jn-jizhou-jiangxi': 1276,
  'jn-yuanzhou': 1276,
  'jn-fuzhou-jiangxi': 1259,
  'jn-yunzhou': 1259,
  'jn-nanan': 1276,
  'jn-linjiang': 1259,
  'jn-jianchang': 1275,
  'jn-xingguo': 1259,
  'jh-tanzhou': 1259,
  'jh-hengzhou': 1259,
  'jh-daozhou': 1275,
  'jh-yongzhou': 1259,
  'jh-chenzhou': 1275,
  'jh-shaozhou': 1275,
  'jh-guiyang': 1275,
  'jh-wugang': 1275,
  'jh-quanzhou': 1259,
  'fj-fuzhou-fujian': 1276,
  'fj-jianzhou': 1276,
  'fj-quanzhou-fujian': 1276,
  'fj-nanjian': 1276,
  'fj-zhangzhou': 1276,
  'fj-tingzhou': 1277,
  'fj-shaowu': 1276,
  'fj-xinghua': 1276,
  'gn-guang': 1276,
  'gn-shao': 1276,
  'gn-xun': 1276,
  'gn-chao': 1277,
  'gn-lian': 1276,
  'gn-mei': 1276,
  'gn-nanxiong': 1276,
  'gn-ying': 1276,
  'gn-feng': 1276,
  'gn-duan': 1277,
  'gn-xin': 1276,
  'gn-kang': 1277,
  'gn-nanen': 1276,
  'gn-hui': 1276,
  'gn-he': 1276,
  'gn-gui': 1259,
  'gn-rong': 1276,
  'gn-yong': 1258,
  'gn-rongz': 1275,
  'gn-xiang': 1259,
  'gn-zhao': 1276,
  'gn-wu': 1276,
  'gn-teng': 1276,
  'gn-xunz': 1276,
  'gn-liu': 1259,
  'gn-guiz': 1259,
  'gn-yi': 1275,
  'gn-bin': 1259,
  'gn-heng': 1276,
  'gn-hua': 1278,
  'gn-gao': 1278,
  'gn-lei': 1278,
  'gn-qin': 1275,
  'gn-yulin': 1276,
  'gn-lianz': 1276,
  'gn-qiong': 1278,
  'gn-changhua': 1278,
  'gn-wanan': 1278,
  'gn-zhuya': 1278,
};
/**
 * TR-72：金 1211–1233 窗内 116 面按入境年表 to 逐面退出（首次失守年：州城被攻破、降附或弃守，短 id → 出年；出处见各行 toCite）。
 */
const TR72_JIN_EXITS: Readonly<Record<string, number>> = {
  kaifeng: 1233,
  'jd-kaifeng-dong': 1233,
  'jx-kaifeng-xi': 1233,
  'jd-yanzhou': 1213,
  'jd-xuzhou': 1232,
  'jd-jizhou-jingdong': 1213,
  'jd-puzhou-jingdong': 1213,
  'jd-yunzhou': 1221,
  'jd-xingrenfu': 1216,
  'jd-guangjijun': 1216,
  'jdd-qingzhou': 1213,
  'jdd-mizhou': 1213,
  'jdd-qizhou': 1213,
  'jdd-yizhou': 1213,
  'jdd-dengzhou': 1213,
  'jdd-laizhou': 1213,
  'jdd-weizhou': 1213,
  'jdd-zizhou': 1213,
  'jdd-huaiyangjun': 1216,
  'jx-henanfu': 1231,
  'jx-mengzhou': 1213,
  'jx-zhengzhou': 1232,
  'jx-yingchangfu': 1232,
  'jx-ruzhou': 1216,
  'jx-chenzhou': 1232,
  'jx-caizhou': 1234,
  'jx-yingzhou': 1232,
  'jx-huazhou': 1213,
  'jxn-tangzhou': 1233,
  'hn-bozhou-huainan': 1232,
  'hb-zhendingfu': 1220,
  'hb-xiangzhou': 1213,
  'hb-dingzhou': 1213,
  'hb-xingzhou': 1213,
  'hb-huaizhou': 1213,
  'hb-weizhou': 1213,
  'hb-mingzhou': 1213,
  'hb-shenzhou': 1213,
  'hb-cizhou-hebei': 1213,
  'hb-qizhou': 1213,
  'hb-zhaozhou': 1214,
  'hb-baozhou': 1213,
  'hb-ansujun': 1213,
  'hb-yongningjun': 1213,
  'hb-guangxinjun': 1213,
  'hb-shunanjun': 1213,
  'hb-anlijun': 1213,
  'hb-damingfu': 1217,
  'hb-kaidefu': 1213,
  'hb-cangzhou': 1211,
  'hb-jizhou': 1213,
  'hb-hejianfu': 1213,
  'hb-bozhou': 1213,
  'hb-dizhou': 1213,
  'hb-mozhou': 1213,
  'hb-xiongzhou': 1213,
  'hb-bazhou': 1213,
  'hb-dezhou': 1216,
  'hb-binzhou': 1213,
  'hb-enzhou': 1213,
  'hb-qingzhou-hebei': 1211,
  'hb-yongjingjun': 1213,
  'hb-xinanjun': 1213,
  'hb-baodingjun': 1213,
  'hd-taiyuanfu': 1218,
  'hd-xinzhou': 1211,
  'hd-pingdingjun': 1218,
  'hd-fenzhou': 1213,
  'hd-shizhou-lishi': 1213,
  'hd-jinningjun-dongan': 1213,
  'hd-daizhou': 1211,
  'hd-huoshanjun': 1211,
  'hd-ninghuajun': 1211,
  'hd-lanzhou-yifang': 1213,
  'hd-kelanjun': 1219,
  'hd-baodejun': 1211,
  'hd-xianzhou': 1211,
  'hd-jinzhou-linfen': 1218,
  'hd-xizhou': 1218,
  'hd-cizhou': 1219,
  'hd-jiangzhou': 1219,
  'hd-zezhou': 1218,
  'hd-longdefu': 1218,
  'hd-liaozhou': 1214,
  'hd-weishengjun': 1214,
  'm0525-hezhongfu': 1222,
  'm0525-xiezhou': 1213,
  'm0525-shanzhou': 1232,
  'm0525-guozhou': 1232,
  'm0525-jingzhaofu': 1221,
  'm0525-tongzhou': 1222,
  'm0525-yaozhou': 1221,
  'm0525-huazhou': 1221,
  'm0525-yananfu': 1221,
  'm0525-danzhou': 1221,
  'm0525-baoanjun': 1221,
  'm0525-suidejun': 1221,
  'm0525-fuzhou-luojiao': 1221,
  'm0525-fangzhou': 1221,
  'm0525-qingzhou': 1222,
  'm0525-huanzhou': 1222,
  'm0525-ningzhou': 1222,
  'm0525-binzhou': 1222,
  'm0526-yuanzhou': 1222,
  'm0526-jingzhou': 1222,
  'm0526-weizhou': 1227,
  'm0526-deshunjun': 1227,
  'm0526-zhenrongjun': 1227,
  'm0526-fengxiangfu': 1231,
  'm0526-longzhou': 1227,
  'm0526-xizhou': 1215,
  'm0526-gongzhou': 1215,
  'm0526-hezhou': 1227,
  'm0526-taozhou': 1227,
  'm0526-lanzhou': 1215,
  // TR-75（负责人裁定 04:28）：涟水军首次失守改为泰和五年（1205）「甲申，宋人入漣水縣」。
  'hn-lianshuijun': 1205,
};
/** TR-72：金窗口内无失守实证、不设 to、画至 1233 的 3 面（归德、宿、单）。 */
const TR72_JIN_NO_TO: readonly string[] = ['jd-yingtianfu', 'jd-shanzhou', 'hn-suzhou-huainan'];
/** TR-72：金无本州确年、按该路最早失守实证年退出的 22 面（note 标「TR-72（按路推定）」）。 */
const TR72_JIN_BY_ROAD: readonly string[] = [
  'hb-anlijun',
  'hb-dezhou',
  'hb-zhaozhou',
  'hd-baodejun',
  'hd-huoshanjun',
  'hd-liaozhou',
  'hd-ninghuajun',
  'hd-weishengjun',
  'hd-xianzhou',
  'jdd-huaiyangjun',
  'm0525-huanzhou',
  'm0525-huazhou',
  'm0525-ningzhou',
  'm0525-qingzhou',
  'm0525-xiezhou',
  'm0525-yananfu',
  'm0525-yaozhou',
  'm0526-gongzhou',
  'm0526-lanzhou',
  'm0526-longzhou',
  'm0526-weizhou',
  'm0526-zhenrongjun',
];
/** TR-72：南宋 1217–1224 窗内易手、整窗不画的 15 面（金破 / 陷 / 守臣弃城 11 面，叛军入据州城 3 面，兵乱中守臣弃城 1 面：巴州）。 */
const TR72_SS_OUT: readonly string[] = [
  'm0526-fengzhou',
  'm0526-minzhou',
  'm0526-chengzhou',
  'm0526-jiezhou',
  'jxn-junzhou',
  'hn-guangzhou-huainan',
  'sc8-xingyuanfu-nanzheng',
  'sc9-sanquanxian',
  'sc8-yangzhou-xingdao',
  'hn-huangzhou',
  'hn-qizhou-huainan',
  'sc-lizhou',
  'sc2-suizhou',
  'sc5-puzhou',
  'sc8-bazhou-huacheng',
];
const tr68Exit = (pieceId: string) =>
  TR68_EXITS[pieceId.replace('piece:northern-song-tan-', '').replace(/-1111$/, '')];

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
      expect(f.properties.approx).toBe(BORROW_1111);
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
        { regimeId: LIAO, tanYear: 1111, years: [1000, 1100], label: BORROW_1111 },
        { regimeId: SONG, tanYear: 1111, years: [1000, 1100, 1126], label: BORROW_1111 },
      ],
    } as unknown as TerritoryIndex;
    // TR-69：每政权一行，带政权色与本行标注；离散关键年无窗。
    expect(borrowedRegimes(index, 1100)).toEqual([
      { regimeId: LIAO, name: '辽', tanYear: 1111, label: BORROW_1111, color: '#A08040' },
      { regimeId: SONG, name: '北宋', tanYear: 1111, label: BORROW_1111, color: '#8B5A3C' },
    ]);
    expect(borrowedRegimes(index, 1126)).toEqual([
      { regimeId: SONG, name: '北宋', tanYear: 1111, label: BORROW_1111, color: '#8B5A3C' },
    ]);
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

  it('@m1 cross-rule overlap is keyed by display regime + donor regime (TR-83)', () => {
    // TR-83：同一政权同年可分别借两个捐面政权的面（金 1142 起既借北宋面也借辽面），不算重叠；
    // 同一捐面政权的两条规则同年仍报重叠。
    const w = (donorRegimeId?: string): KeyYearBorrow => ({
      ...base,
      years: [],
      windows: [{ from: 1142, to: 1150 }],
      regimeIds: [SONG],
      ...(donorRegimeId ? { donorRegimeId } : {}),
    });
    const overlaps = (borrows: KeyYearBorrow[]) =>
      checkKeyYearBorrows(regimes, pieces(), borrows)
        .map((i) => i.message)
        .filter((m) => m.includes('与已有'));
    expect(overlaps([w(), w(LIAO)])).toEqual([]);
    expect(overlaps([w(LIAO), w(LIAO)])).toHaveLength(9);
    expect(overlaps([w(), w()])).toHaveLength(9);
  });

  it('@m1 same-donor overlapping years are allowed when pieceIds are disjoint (TR-89)', () => {
    const w = (pieceIds?: readonly string[]): KeyYearBorrow => ({
      ...base,
      years: [],
      windows: [{ from: 1142, to: 1150 }],
      regimeIds: [SONG],
      donorRegimeId: LIAO,
      ...(pieceIds ? { pieceIds } : {}),
    });
    const overlaps = (borrows: KeyYearBorrow[]) =>
      checkKeyYearBorrows(regimes, pieces(), borrows)
        .map((i) => i.message)
        .filter((m) => m.includes('与已有'));
    expect(overlaps([w(['piece:a']), w(['piece:b'])])).toEqual([]);
    expect(overlaps([w(['piece:a']), w(['piece:a', 'piece:b'])])).toHaveLength(9);
    expect(overlaps([w(['piece:a']), w()])).toHaveLength(9);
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
      expect(f.properties.approx).toBe(BORROW_1111);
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
    expect(song.windows).toEqual([{ from: 1101, to: 1110, label: BORROW_1111, tr: 'TR-57' }]);
    expect(song.label).toBe(BORROW_1111);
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
    expect(borrowedRegimes(clientIndex, 1105)).toEqual([
      {
        regimeId: SONG,
        name: '北宋',
        tanYear: 1111,
        label: BORROW_1111,
        window: { from: 1101, to: 1110, tr: 'TR-57' },
        color: '#8B5A3C',
      },
    ]);
    expect(borrowedRegimes(clientIndex, 1100)).toEqual([
      { regimeId: SONG, name: '北宋', tanYear: 1111, label: BORROW_1111, color: '#8B5A3C' },
    ]);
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

describe('@m1 TR-59 borrow entry years (入宋年表)', () => {
  const HINTERLAND: KeyYearBorrow = {
    tanYear: 1111,
    windows: [
      { from: 1001, to: 1039 },
      { from: 1041, to: 1079 },
    ],
    regimeIds: [SONG],
    label: KEY_YEAR_BORROW_LABEL,
    note: 'fixture hinterland',
    tr: 'TR-59',
  };
  const ENTRY: BorrowEntryYear = {
    tanYear: 1111,
    regimeId: SONG,
    pieceId: 'piece:song-tan-b',
    from: 1050,
    tr: 'TR-59',
    cite: { book: '宋史', page: '卷087', revid: 2599839, quote: '熙寧五年收復' },
    note: '',
    path: '$[0]',
  };
  const rules = attachEntryYears([...KEY_YEAR_BORROWS, HINTERLAND], [ENTRY]);
  const songRows = () =>
    buildBorrowFeatures(fixturePieces(), regimeLives(REGIMES), RANGE, rules)
      .filter((f) => f.properties.regimeId === SONG)
      .map((f) => [f.properties.id, f.properties.y0, f.properties.y1]);

  it('@m1 a piece is borrowed from its entry year on, in windows and key years alike', () => {
    const rows = songRows();
    const shownAt = (year: number) =>
      rows
        .filter(([, y0, y1]) => (y0 as number) <= year && year < (y1 as number))
        .map(([id]) => id)
        .sort();
    expect(shownAt(1001)).toEqual(['piece:song-tan-a']);
    // 关键年 1040 与相邻年段同用入宋年表：b 未入宋，不闪。
    expect(shownAt(1039)).toEqual(['piece:song-tan-a']);
    expect(shownAt(1040)).toEqual(['piece:song-tan-a']);
    expect(shownAt(1041)).toEqual(['piece:song-tan-a']);
    // 置年前一年无、置年当年有。
    expect(shownAt(1049)).toEqual(['piece:song-tan-a']);
    expect(shownAt(1050)).toEqual(['piece:song-tan-a', 'piece:song-tan-b']);
    expect(shownAt(1079)).toEqual(['piece:song-tan-a', 'piece:song-tan-b']);
    expect(shownAt(1080)).toEqual(['piece:song-tan-a', 'piece:song-tan-b']);
    expect(rows).toContainEqual(['piece:song-tan-b', 1050, 1080]);
    // 没有入宋年表时，关键年照旧借 b（负对照）。
    const plain = buildBorrowFeatures(fixturePieces(), regimeLives(REGIMES), RANGE, [
      ...KEY_YEAR_BORROWS,
      HINTERLAND,
    ]).filter((f) => f.properties.regimeId === SONG && f.properties.y0 === 1040);
    expect(plain.map((f) => f.properties.id).sort()).toEqual([
      'piece:song-tan-a',
      'piece:song-tan-b',
    ]);
  });

  it('@m1 validator rejects an unknown, duplicated, too-late, or unfrozen entry', () => {
    const loc = <T>(value: T) => ({ value, file: 'fx', path: '$' });
    const pieces = fixturePieces().map(loc);
    const frozen = new Map([['宋史\u0000卷087', 2599839]]);
    const messages = (entries: BorrowEntryYear[]) =>
      checkBorrowEntryYears(pieces, rules, entries, frozen).map((i) => i.message);
    expect(messages([ENTRY])).toEqual([]);
    expect(messages([{ ...ENTRY, pieceId: 'piece:song-tan-x' }])).toEqual([
      '入宋年表 piece:song-tan-x 不是 regime:northern-song 借图规则可借的 1111 谭图面（TR-59）',
    ]);
    // 同政权 CHGIS 1111 不是可借谭图面。
    expect(messages([{ ...ENTRY, pieceId: 'piece:song-chgis-1111' }])).toHaveLength(1);
    expect(messages([ENTRY, ENTRY])).toEqual(['入宋年表 piece:song-tan-b 重复（TR-59）']);
    expect(messages([{ ...ENTRY, from: 1112 }])).toEqual([
      '入宋年表 piece:song-tan-b 的 from 1112 晚于谭图年 1111（TR-59）',
    ]);
    expect(messages([{ ...ENTRY, cite: { ...ENTRY.cite, revid: 1 } }])).toEqual([
      '入宋年表 piece:song-tan-b 的依据 宋史/卷087@1 未在 wikisource-books.yaml 冻结（TR-59）',
    ]);
    expect(messages([{ ...ENTRY, cite: { ...ENTRY.cite, page: '卷999' } }])).toHaveLength(1);
  });

  it('@m1 shipped TR-59 / TR-60 B: 北宋 windows 960–978 and around 1000/1040/1080, 195-piece 北宋 entry table, frozen and valid', () => {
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
    const entries = loadBorrowEntryYears();
    expect(entries.issues).toEqual([]);
    // TR-61 起表内另有南宋跨政权白名单 155 行，TR-62 再加 28 行，TR-63 加金 119 行，TR-74 加辽同政权 7 行；北宋行仍 195。
    expect(entries.items).toHaveLength(761); // TR-82 起另有金借辽面 5 行（tr TR-82）；TR-86 起另有蒙古/元 97 行；TR-87 起另有蒙古/元 12 行；TR-88 起另有蒙古/元 68 行；TR-89 起另有蒙古/元 45 行；TR-90 起另有蒙古/元 8 行；TR-91 起另有蒙古/元 1 行
    expect(entries.items.filter((e) => e.regimeId === SONG)).toHaveLength(195);
    const early = loaded.items.find((r) => r.windows?.some((w) => w.from === 960));
    expect(early?.regimeIds).toEqual([SONG]);
    expect(early?.windows).toEqual([{ from: 960, to: 978 }]);
    const fromOf = (suffix: string) =>
      entries.items.find(
        (e) => e.regimeId === SONG && e.pieceId === `piece:northern-song-tan-${suffix}-1111`,
      )?.from;
    expect(fromOf('m0526-xizhou')).toBe(1072);
    expect(fromOf('m0526-lanzhou')).toBe(1081);
    expect(fromOf('m0526-xiningzhou')).toBe(1104);
    expect(fromOf('jh-yuanzhou-jinghu')).toBe(1074);
    expect(fromOf('jh-jingzhou-jinghu')).toBe(1103);
    expect(fromOf('gn-ping')).toBe(1105);
    // TR-60 B 宋初统一进程（《宋史》卷085 序）。
    expect(fromOf('jh-jiangling')).toBe(963);
    expect(fromOf('sc-chengdu')).toBe(965);
    expect(fromOf('gn-guang')).toBe(971);
    expect(fromOf('jn-jiangning')).toBe(975);
    expect(fromOf('lz-hangzhou')).toBe(978);
    expect(fromOf('hd-taiyuanfu')).toBe(979);
    expect(fromOf('hd-jinningjun-dongan')).toBe(1099);
    expect(fromOf('kaifeng')).toBeUndefined();
    const all = allBorrowRules();
    expect(all.issues).toEqual([]);
    // 关键年规则与 TR-59 年段挂的是同一张表（宋部分）；TR-74 起关键年规则另挂辽 7 行（from ≤ 1000，关键年不变）。
    const keyRule = all.rules.find((r) => r.tr === 'TR-56');
    const hinterland = all.rules.find((r) => r.tr === 'TR-59');
    const isLiao = (id: string) => id.startsWith('piece:khitan-liao-');
    expect(
      Object.fromEntries(Object.entries(keyRule?.entryYears ?? {}).filter(([id]) => !isLiao(id))),
    ).toEqual(hinterland?.entryYears);
    expect(
      Object.entries(keyRule?.entryYears ?? {}).filter(
        ([id]) => isLiao(id) && !(Number(keyRule?.entryYears?.[id]) <= 1000),
      ),
    ).toEqual([]);
    expect(Object.keys(keyRule?.entryYears ?? {}).filter(isLiao)).toHaveLength(7);
    const realPieces = loadTerritoryPieces(ROOT_DIR).items;
    expect(
      checkBorrowEntryYears(realPieces, all.rules, entries.items, loadFrozenWikisourcePages()),
    ).toEqual([]);
  });
});

describe('@m1 TR-61 cross-regime borrow (南宋借 1111 北宋面，白名单)', () => {
  const SS = 'regime:southern-song';
  const SS_REGIMES = [...REGIMES, { id: SS, name: '南宋', start: 1127, end: 1279 }];
  const CROSS: KeyYearBorrow = {
    tanYear: 1111,
    windows: [{ from: 1127, to: 1141 }],
    regimeIds: [SS],
    donorRegimeId: SONG,
    label: '近似、借 1111 谭图北宋面（南宋存地）',
    note: 'fixture cross',
    tr: 'TR-61',
  };
  const ROW: BorrowEntryYear = {
    tanYear: 1111,
    regimeId: SS,
    pieceId: 'piece:song-tan-a',
    from: 1127,
    tr: 'TR-61',
    cite: { book: '宋史', page: '卷085', revid: 2618630, quote: '其所存者' },
    note: '',
    path: '$[0]',
  };
  const LATE: BorrowEntryYear = { ...ROW, pieceId: 'piece:song-tan-b', from: 1135, path: '$[1]' };
  const rows = (rules: KeyYearBorrow[], pieces = fixturePieces()) =>
    buildBorrowFeatures(pieces, regimeLives(SS_REGIMES), RANGE, rules)
      .filter((f) => f.properties.regimeId === SS)
      .map((f) => [f.properties.id, f.properties.y0, f.properties.y1]);

  it('@m1 borrows only whitelisted donor pieces of the donor regime, from their entry year', () => {
    const rules = attachEntryYears([...KEY_YEAR_BORROWS, CROSS], [ROW, LATE]);
    expect(rows(rules)).toEqual([
      ['piece:song-tan-a', 1127, 1142],
      ['piece:song-tan-b', 1135, 1142],
    ]);
    // 正对照：只登记 a 时 b 整窗不借（白名单，未登记即不借，与同政权规则相反）。
    expect(rows(attachEntryYears([CROSS], [ROW]))).toEqual([['piece:song-tan-a', 1127, 1142]]);
    // 负对照：没有任何登记面 → 南宋一面不借（不得把整个北宋 1111 搬过来）。
    expect(rows([CROSS])).toEqual([]);
    // 南宋白名单不影响北宋自己的关键年：1000 年北宋仍借 a、b。
    const song1000 = buildBorrowFeatures(fixturePieces(), regimeLives(SS_REGIMES), RANGE, rules)
      .filter((f) => f.properties.regimeId === SONG && f.properties.y0 === 1000)
      .map((f) => f.properties.id)
      .sort();
    expect(song1000).toEqual(['piece:song-tan-a', 'piece:song-tan-b']);
    // 窗外与政权存续外不借：1126 / 1142 无南宋借面；CHGIS 与他政权谭图面不作捐面。
    const all = rows(rules);
    expect(all.every(([, y0, y1]) => (y0 as number) >= 1127 && (y1 as number) <= 1142)).toBe(true);
    const index = borrowIndexEntries(fixturePieces(), regimeLives(SS_REGIMES), RANGE, rules).find(
      (e) => e.regimeId === SS,
    );
    expect(index?.pieceCount).toBe(2);
    expect(index?.windows).toEqual([{ from: 1127, to: 1141, label: BORROW_1111, tr: 'TR-61' }]);
    // TR-69：索引标注统一为按窗标注；规则 label 仍留在配置里（不进索引）。
    expect(index?.label).toBe(BORROW_1111);
  });

  it('@m1 same-year native pieces of another regime still win over the cross-regime borrow', () => {
    const pieces = [
      ...fixturePieces(),
      piece('piece:jin-1130', 'regime:jin', 1130, 1130, 'chgis', box(0, 0, 5, 10)),
    ];
    const lives = regimeLives([...SS_REGIMES, { id: 'regime:jin', start: 1115, end: 1234 }]);
    const feats = buildBorrowFeatures(pieces, lives, RANGE, attachEntryYears([CROSS], [ROW]));
    expect(feats.map((f) => [f.properties.y0, f.properties.y1])).toEqual([
      [1127, 1130],
      [1130, 1131],
      [1131, 1142],
    ]);
    const clipped = feats.find((f) => f.properties.y0 === 1130)!;
    expect(exactSphericalAreaKm2(clipped.geometry as never)).toBeLessThan(
      exactSphericalAreaKm2(feats[0]!.geometry as never) * 0.6,
    );
  });

  it('@m1 validator: cross rule needs a living donor regime with pieces, a distinct display regime and a whitelist', () => {
    const loc = <T>(value: T) => ({ value, file: 'fx', path: '$' });
    const regimes = SS_REGIMES.map((r) => loc(r as Record<string, unknown>));
    const pieces = fixturePieces().map(loc);
    const ok = attachEntryYears([CROSS], [ROW]);
    expect(checkKeyYearBorrows(regimes, pieces, ok)).toEqual([]);
    const msgs = (rules: KeyYearBorrow[], ps = pieces) =>
      checkKeyYearBorrows(regimes, ps, rules).map((i) => i.message);
    expect(msgs([CROSS])).toEqual([
      '跨政权借图（regime:southern-song 借 regime:northern-song）须在 borrow-entry-years.yaml 逐面登记，现无登记面',
    ]);
    expect(msgs(attachEntryYears([{ ...CROSS, donorRegimeId: 'regime:nope' }], [ROW]))).toEqual([
      '借图捐面政权 regime:nope 不在政权表中',
    ]);
    expect(msgs(attachEntryYears([{ ...CROSS, donorRegimeId: SS }], [ROW]))).toEqual([
      '借图捐面政权 regime:southern-song 在被借年 1111 不存续',
      '借图政权 regime:southern-song 与捐面政权相同，不应设 donorRegimeId',
    ]);
    const noSong = pieces.filter((p) => p.value.props.regimeId !== SONG);
    expect(msgs(ok, noSong)).toEqual([
      '借图捐面政权 regime:northern-song 没有 vf = vt = 1111 且 tracedFrom = tan-atlas 的谭图面可借',
    ]);
    // 显示政权（南宋）不在 1111 存续不是错误：跨政权规则不按显示政权查被借年。
    expect(msgs(ok).some((m) => m.includes('不存续'))).toBe(false);
  });

  it('@m1 validator: cross entries must name a donor-regime piece, be unique per regime, and enter within the window', () => {
    const loc = <T>(value: T) => ({ value, file: 'fx', path: '$' });
    const pieces = fixturePieces().map(loc);
    const frozen = new Map([
      ['宋史\u0000卷085', 2618630],
      ['宋史\u0000卷087', 2599839],
    ]);
    const SONG_ROW: BorrowEntryYear = { ...ROW, regimeId: SONG, from: 1050, tr: 'TR-59' };
    const rules = attachEntryYears([...KEY_YEAR_BORROWS, CROSS], [ROW, SONG_ROW]);
    const messages = (entries: BorrowEntryYear[]) =>
      checkBorrowEntryYears(pieces, rules, entries, frozen).map((i) => i.message);
    // 南宋行 from 1127 晚于 1111 合法；同一面北宋行另计，不算重复。
    expect(messages([ROW, SONG_ROW])).toEqual([]);
    expect(messages([ROW, ROW])).toEqual(['入宋年表 piece:song-tan-a 重复（TR-61）']);
    // 辽谭图面不是南宋规则的捐面（捐面政权为北宋）。
    expect(messages([{ ...ROW, pieceId: 'piece:liao-tan' }])).toEqual([
      '入宋年表 piece:liao-tan 不是 regime:southern-song 借图规则可借的 1111 谭图面（TR-61）',
    ]);
    expect(messages([{ ...ROW, from: 1142 }])).toEqual([
      '入境年表 regime:southern-song piece:song-tan-a 的 from 1142 晚于该政权借图登记的最后一年 1141，永不借（TR-61）',
    ]);
    expect(messages([{ ...ROW, cite: { ...ROW.cite, revid: 1 } }])).toEqual([
      '入宋年表 piece:song-tan-a 的依据 宋史/卷085@1 未在 wikisource-books.yaml 冻结（TR-61）',
    ]);
    // 同政权规则的 from 上限（≤ 谭图年）不因跨政权规则放宽。
    expect(messages([{ ...SONG_ROW, from: 1127 }])).toEqual([
      '入宋年表 piece:song-tan-a 的 from 1127 晚于谭图年 1111（TR-59）',
    ]);
  });

  it('@m1 shipped TR-61: 南宋 1127–1141 borrows a 155-piece whitelist of 1111 北宋 faces, frozen and valid', () => {
    const loaded = loadBorrowWindows();
    expect(loaded.issues).toEqual([]);
    const rule = loaded.items.find((r) => r.tr === 'TR-61');
    expect(rule?.regimeIds).toEqual([SS]);
    expect(rule?.donorRegimeId).toBe(SONG);
    expect(rule?.windows).toEqual([{ from: 1127, to: 1141 }]);
    // TR-62 起表内另有 1142 起的南宋行（tr TR-62），TR-61 行仍 155、全为 1127。
    const entries = loadBorrowEntryYears().items.filter(
      (e) => e.regimeId === SS && e.tr === 'TR-61',
    );
    expect(entries).toHaveLength(155);
    const short = (e: BorrowEntryYear) =>
      e.pieceId.replace('piece:northern-song-tan-', '').replace(/-1111$/, '');
    const shorts = new Set(entries.map(short));
    for (const e of entries) {
      expect(e.from).toBe(1127);
      expect(e.cite).toEqual({
        book: '宋史',
        page: '卷085',
        revid: 2618630,
        quote: '其所存者，兩浙、兩淮、江東西、湖南北、西蜀、福建、廣東、廣西十五路而已',
      });
    }
    // 正例：两浙、江南、福建、广南、荆湖、川峡各取代表面。
    for (const s of ['lz-hangzhou', 'jn-jiangning', 'fj-fuzhou-fujian', 'gn-guang', 'jh-tanzhou'])
      expect({ s, in: shorts.has(s) }).toEqual({ s, in: true });
    for (const s of ['sc-chengdu', 'sc8-xingyuanfu-nanzheng', 'jh-jiangling', 'jh-ezhou'])
      expect({ s, in: shorts.has(s) }).toEqual({ s, in: true });
    // 负例：淮南、京西、陕西秦凤、京东、河北、河东、开封不入白名单；洞庭三州、观平二州、宣和废州亦不入。
    for (const s of [...shorts])
      expect({ s, north: /^(hn|jxn|jx|jd|jdd|hb|hd|m0525|m0526|m051b|kaifeng)-?/.test(s) }).toEqual(
        {
          s,
          north: false,
        },
      );
    for (const s of [
      'hn-yangzhou',
      'jxn-xiangzhou',
      'm0526-jiezhou',
      'jh-dingzhou',
      'jh-lizhou',
      'jh-yuezhou',
      'gn-guan',
      'gn-ping',
      'sc7-qinzhou-qinxi',
      'sc7-chunzhou-jiuzhi',
      'sc7-zizhou-chengliu',
      'sc11-chengzhou',
      'sc11-bozhou',
      'sc11-zunyi',
    ])
      expect({ s, in: shorts.has(s) }).toEqual({ s, in: false });
    const all = allBorrowRules();
    expect(all.issues).toEqual([]);
    const realPieces = loadTerritoryPieces(ROOT_DIR).items;
    expect(
      checkBorrowEntryYears(realPieces, all.rules, all.entries, loadFrozenWikisourcePages()),
    ).toEqual([]);
    // 北宋规则不挂南宋行：TR-59 规则的入宋年表里没有 1127。
    const hinterland = all.rules.find((r) => r.tr === 'TR-59');
    expect(Object.values(hinterland?.entryYears ?? {}).includes(1127)).toBe(false);
  });
});

describe('@m1 TR-62 南宋 1142–1160 绍兴和议窗（第二条跨政权规则，同表白名单）', () => {
  const SS = 'regime:southern-song';
  const SS_REGIMES = [...REGIMES, { id: SS, name: '南宋', start: 1127, end: 1279 }];
  const rule = (tr: string, from: number, to: number): KeyYearBorrow => ({
    tanYear: 1111,
    windows: [{ from, to }],
    regimeIds: [SS],
    donorRegimeId: SONG,
    label: '近似、借 1111 谭图北宋面（南宋存地）',
    note: `fixture ${tr}`,
    tr,
  });
  const R61 = rule('TR-61', 1127, 1141);
  const R62 = rule('TR-62', 1142, 1160);
  const OLD: BorrowEntryYear = {
    tanYear: 1111,
    regimeId: SS,
    pieceId: 'piece:song-tan-a',
    from: 1127,
    tr: 'TR-61',
    cite: { book: '宋史', page: '卷085', revid: 2618630, quote: '其所存者' },
    note: '',
    path: '$[0]',
  };
  const NEW: BorrowEntryYear = {
    ...OLD,
    pieceId: 'piece:song-tan-b',
    from: 1142,
    tr: 'TR-62',
    cite: { book: '宋史', page: '卷029', revid: 2285125, quote: '約以淮水中流畫疆' },
    path: '$[1]',
  };
  const rows = (rules: KeyYearBorrow[]) =>
    buildBorrowFeatures(fixturePieces(), regimeLives(SS_REGIMES), RANGE, rules)
      .filter((f) => f.properties.regimeId === SS)
      .map((f) => [f.properties.id, f.properties.y0, f.properties.y1]);

  it('@m1 1127 rows continue into 1142–1160; 1142 rows start at 1142 only; nothing from 1161', () => {
    const rules = attachEntryYears([R61, R62], [OLD, NEW]);
    expect(rows(rules)).toEqual([
      ['piece:song-tan-a', 1127, 1142],
      ['piece:song-tan-a', 1142, 1161],
      ['piece:song-tan-b', 1142, 1161],
    ]);
    // 负对照：只有 TR-61 规则时 1142 行一面不画（不提前进 1127–1141 窗）。
    expect(rows(attachEntryYears([R61], [OLD, NEW]))).toEqual([['piece:song-tan-a', 1127, 1142]]);
    // 负对照：只有 TR-62 规则时 1127 行也只从 1142 画。
    expect(rows(attachEntryYears([R62], [OLD]))).toEqual([['piece:song-tan-a', 1142, 1161]]);
    const index = borrowIndexEntries(
      fixturePieces(),
      regimeLives(SS_REGIMES),
      RANGE,
      attachEntryYears([R61, R62], [OLD, NEW]),
    ).find((e) => e.regimeId === SS);
    expect(index?.windows).toEqual([
      { from: 1127, to: 1141, label: BORROW_1111, tr: 'TR-61' },
      { from: 1142, to: 1160, label: BORROW_1111, tr: 'TR-62' },
    ]);
    expect(index?.tr).toBe('TR-61, TR-62');
  });

  it('@m1 validator: with both rules the last registered year is 1160; 1161 never shows', () => {
    const loc = <T>(value: T) => ({ value, file: 'fx', path: '$' });
    const pieces = fixturePieces().map(loc);
    const frozen = new Map([
      ['宋史\u0000卷085', 2618630],
      ['宋史\u0000卷029', 2285125],
    ]);
    const rules = attachEntryYears([R61, R62], [OLD, NEW]);
    const messages = (entries: BorrowEntryYear[]) =>
      checkBorrowEntryYears(pieces, rules, entries, frozen).map((i) => i.message);
    expect(messages([OLD, NEW])).toEqual([]);
    expect(messages([{ ...NEW, from: 1161 }])).toEqual([
      '入境年表 regime:southern-song piece:song-tan-b 的 from 1161 晚于该政权借图登记的最后一年 1160，永不借（TR-62）',
    ]);
    expect(messages([{ ...NEW, cite: { ...NEW.cite, revid: 1 } }])).toEqual([
      '入宋年表 piece:song-tan-b 的依据 宋史/卷029@1 未在 wikisource-books.yaml 冻结（TR-62）',
    ]);
    expect(messages([OLD, { ...NEW, pieceId: OLD.pieceId }])).toEqual([
      '入宋年表 piece:song-tan-a 重复（TR-62）',
    ]);
  });

  it('@m1 shipped TR-62: 28 faces (from 1142, 12 advanced by TR-80) with frozen 宋史 cites; 跨淮 / 淮北 / 割金 / 割半 / 无依据 faces not drawn', () => {
    const loaded = loadBorrowWindows();
    expect(loaded.issues).toEqual([]);
    const r = loaded.items.find((x) => x.tr === 'TR-62');
    expect(r?.regimeIds).toEqual([SS]);
    expect(r?.donorRegimeId).toBe(SONG);
    expect(r?.windows).toEqual([{ from: 1142, to: 1160 }]);
    const ss = loadBorrowEntryYears().items.filter((e) => e.regimeId === SS);
    expect(ss).toHaveLength(183);
    const tr62 = ss.filter((e) => e.tr === 'TR-62');
    expect(tr62).toHaveLength(28);
    const short = (e: BorrowEntryYear) =>
      e.pieceId.replace('piece:northern-song-tan-', '').replace(/-1111$/, '');
    const cites = new Map<string, string>();
    for (const e of tr62) {
      // TR-68 起部分 1142 行带出年（1225–1233 窗内退出），TR-70 襄、郢 1235 起退出，其余仍无 to。
      // TR-80：12 面按《宋史》本纪明确收复 / 归附年提前（此后至和议无再失守），落入 TR-61 窗 1127–1141。
      expect({ s: short(e), from: e.from, to: e.to }).toEqual({
        s: short(e),
        from: TR80_FROM[short(e)] ?? 1142,
        to: tr68Exit(e.pieceId) ?? TR70_EXITS[short(e)],
      });
      cites.set(short(e), `${e.cite.page}@${e.cite.revid}`);
    }
    const group = (page: string) =>
      [...cites]
        .filter(([, c]) => c === page)
        .map(([s]) => s)
        .sort();
    expect(group('卷029@2285125')).toEqual(
      [
        'hn-chuzhou',
        'hn-chuzhou-chu',
        'hn-gaoyoujun',
        'hn-guangzhou-huainan',
        'hn-haozhou',
        'hn-hezhou',
        'hn-huangzhou',
        'hn-luzhou',
        'hn-qizhou-huainan',
        'hn-tongzhou-huainan',
        'hn-wuweijun',
        'hn-yangzhou',
        'hn-zhenzhou',
      ].sort(),
    );
    expect(group('卷027@2285123')).toEqual(
      [
        'jxn-fangzhou',
        'jxn-jinzhou',
        'jxn-junzhou',
        'jxn-suizhou',
        'jxn-xiangzhou',
        'jxn-yingzhou-jingxi',
      ].sort(),
    );
    // TR-80：金州改引卷027「王彥復金州」（卷089「惟此一州未沒於金」与卷027 绍兴三年「金人陷金州」不合），阶州改引卷026。
    expect(group('卷089@1875817')).toEqual([]);
    expect(group('卷026@2285122')).toEqual(
      ['hn-shuzhou', 'm0526-chengzhou', 'm0526-fengzhou', 'm0526-jiezhou'].sort(),
    );
    expect(group('卷030@2285126')).toEqual(['m0526-minzhou']);
    const quoteOf = (s: string) => tr62.find((e) => short(e) === s)?.cite.quote;
    expect(quoteOf('jxn-xiangzhou')).toBe('丙寅，李成棄襄陽去，岳飛復取之');
    expect(quoteOf('jxn-yingzhou-jingxi')).toBe('岳飛復郢州，斬偽齊守荊超');
    expect(quoteOf('jxn-jinzhou')).toBe('王彥復金州，金兵棄均、房去');
    expect(quoteOf('jh-lizhou')).toBe('澧州賊徒伍俊殺雷德進，持其首詣鼎州降');
    expect(quoteOf('m0526-jiezhou')).toBe('階州統領杜肇復階州');
    expect(quoteOf('m0526-chengzhou')).toBe('止余階、成、岷、鳳、洮五郡');
    expect(quoteOf('m0526-fengzhou')).toBe('止余階、成、岷、鳳、洮五郡');
    expect(quoteOf('hn-shuzhou')).toBe('乙亥，呂頤浩遣將李鑄復舒州');
    expect(group('卷028@2285124')).toEqual(['jh-dingzhou', 'jh-lizhou', 'jh-yuezhou']);
    // TR-81：泰州改引《要录》卷043（cite.book 为建炎以来系年要录；group 只按卷@revid 分组）。
    expect(group('卷043@2256549')).toEqual(['hn-taizhou-huainan']);
    expect(quoteOf('hn-taizhou-huainan')).toBe('光世大喜，以榮知泰州');
    expect(tr62.find((e) => short(e) === 'hn-taizhou-huainan')?.cite.book).toBe('建炎以来系年要录');
    // 负例：不在南宋任何一行（整面不画）。
    const all = new Set(ss.map(short));
    for (const s of [
      'hn-sizhou',
      'hn-shouzhou',
      'hn-bozhou-huainan',
      'hn-suzhou-huainan',
      'hn-haizhou',
      'hn-lianshuijun',
      'jxn-tangzhou',
      'jxn-dengzhou-jingxi',
      'jxn-guanghuajun',
      'jx-xinyangjun',
      'm0525-shangzhou',
      'm0526-qinzhou',
      'm0526-fengxiangfu',
      'm0525-jingzhaofu',
      'gn-guan',
      'gn-ping',
      'sc11-bozhou',
    ])
      expect({ s, in: all.has(s) }).toEqual({ s, in: false });
    // 依据页已冻结（卷027 / 029 / 030 本批冻结）。
    const frozen = loadFrozenWikisourcePages();
    expect(frozen.get('宋史\u0000卷027')).toBe(2285123);
    expect(frozen.get('宋史\u0000卷029')).toBe(2285125);
    expect(frozen.get('宋史\u0000卷030')).toBe(2285126);
    const rules = allBorrowRules();
    expect(rules.issues).toEqual([]);
    expect(
      checkBorrowEntryYears(
        loadTerritoryPieces(ROOT_DIR).items,
        rules.rules,
        rules.entries,
        frozen,
      ),
    ).toEqual([]);
  });
});

describe('@m1 TR-62B borrow exit years (出年 to，半开 [from, to))', () => {
  const SS = 'regime:southern-song';
  const JIN = 'regime:jin';
  const SS_REGIMES = [
    ...REGIMES,
    { id: SS, name: '南宋', start: 1127, end: 1279 },
    { id: JIN, name: '金', start: 1115, end: 1234 },
  ];
  // 测试内构造的出年依据（不进 shipped 表）：金史卷25 已在 TR-62B 冻结。
  const TO_CITE = { book: '金史', page: '卷25', revid: 2607110, quote: 'fixture exit' };
  const CROSS: KeyYearBorrow = {
    tanYear: 1111,
    windows: [{ from: 1127, to: 1141 }],
    regimeIds: [SS],
    donorRegimeId: SONG,
    label: '近似、借 1111 谭图北宋面（南宋存地）',
    note: 'fixture cross',
    tr: 'TR-62B',
  };
  const A: BorrowEntryYear = {
    tanYear: 1111,
    regimeId: SS,
    pieceId: 'piece:song-tan-a',
    from: 1127,
    to: 1135,
    tr: 'TR-62B',
    cite: { book: '宋史', page: '卷085', revid: 2618630, quote: '其所存者' },
    toCite: TO_CITE,
    note: '',
    path: '$[0]',
  };
  const B: BorrowEntryYear = {
    tanYear: 1111,
    regimeId: SS,
    pieceId: 'piece:song-tan-b',
    from: 1127,
    tr: 'TR-62B',
    cite: A.cite,
    note: '',
    path: '$[1]',
  };
  const lives = regimeLives(SS_REGIMES);
  const ssRows = (rules: KeyYearBorrow[], pieces = fixturePieces()) =>
    buildBorrowFeatures(pieces, lives, RANGE, rules)
      .filter((f) => f.properties.regimeId === SS)
      .map((f) => [f.properties.id, f.properties.y0, f.properties.y1]);
  const shownAt = (rows: unknown[][], year: number) =>
    rows
      .filter(([, y0, y1]) => (y0 as number) <= year && year < (y1 as number))
      .map(([id]) => id)
      .sort();

  it('@m1 a piece is borrowed only while from ≤ year < to; to-1 has it, to does not', () => {
    const rules = attachEntryYears([CROSS], [A, B]);
    expect(rules[0]?.exitYears).toEqual({ 'piece:song-tan-a': 1135 });
    const rows = ssRows(rules);
    expect(rows).toEqual([
      ['piece:song-tan-a', 1127, 1135],
      ['piece:song-tan-b', 1127, 1142],
    ]);
    expect(shownAt(rows, 1127)).toEqual(['piece:song-tan-a', 'piece:song-tan-b']);
    expect(shownAt(rows, 1134)).toEqual(['piece:song-tan-a', 'piece:song-tan-b']);
    expect(shownAt(rows, 1135)).toEqual(['piece:song-tan-b']);
    expect(shownAt(rows, 1141)).toEqual(['piece:song-tan-b']);
    // 出年不改白名单：pieceCount 仍数登记面。
    const index = borrowIndexEntries(fixturePieces(), lives, RANGE, rules).find(
      (e) => e.regimeId === SS,
    );
    expect(index?.pieceCount).toBe(2);
  });

  it('@m1 window runs split at to as well as at native geometry changes', () => {
    const pieces = [
      ...fixturePieces(),
      piece('piece:jin-1130', JIN, 1130, 1130, 'chgis', box(0, 0, 5, 10)),
    ];
    const rows = ssRows(attachEntryYears([CROSS], [A]), pieces);
    // 1130 被金本年面裁小一段；1135 起出年后不再借，不延到窗尾 1142。
    expect(rows).toEqual([
      ['piece:song-tan-a', 1127, 1130],
      ['piece:song-tan-a', 1130, 1131],
      ['piece:song-tan-a', 1131, 1135],
    ]);
    // to 落在窗外（≥ 窗尾 + 1）等于不设 to。
    const late = ssRows(attachEntryYears([CROSS], [{ ...A, to: 1142 }]), pieces);
    const none = ssRows(attachEntryYears([CROSS], [{ ...B, pieceId: A.pieceId }]), pieces);
    expect(late).toEqual(none);
    expect(late.at(-1)).toEqual(['piece:song-tan-a', 1131, 1142]);
  });

  it('@m1 to also applies to discrete key years and same-regime windows', () => {
    const HINTERLAND: KeyYearBorrow = {
      tanYear: 1111,
      windows: [{ from: 1101, to: 1110 }],
      regimeIds: [SONG],
      label: KEY_YEAR_BORROW_LABEL,
      note: 'fixture hinterland',
      tr: 'TR-62B',
    };
    // b 1050 入、1120 出（同政权 to 须晚于谭图年 1111）：1100 关键年与 1101–1110 有，1126 关键年无。
    const row: BorrowEntryYear = {
      ...A,
      regimeId: SONG,
      pieceId: 'piece:song-tan-b',
      from: 1050,
      to: 1120,
    };
    const rules = attachEntryYears([...KEY_YEAR_BORROWS, HINTERLAND], [row]);
    const song = buildBorrowFeatures(fixturePieces(), lives, RANGE, rules)
      .filter((f) => f.properties.regimeId === SONG && f.properties.id === 'piece:song-tan-b')
      .map((f) => [f.properties.y0, f.properties.y1]);
    expect(song).toEqual([
      [1080, 1081],
      [1100, 1101],
      [1101, 1111],
    ]);
  });

  it('@m1 entries without to behave exactly as before (no exitYears, identical features)', () => {
    const plain = attachEntryYears([CROSS], [B]);
    expect(plain[0]).not.toHaveProperty('exitYears');
    const farTo = attachEntryYears([CROSS], [{ ...B, to: 1300, toCite: TO_CITE }]);
    expect(buildBorrowFeatures(fixturePieces(), lives, RANGE, farTo)).toEqual(
      buildBorrowFeatures(fixturePieces(), lives, RANGE, plain),
    );
    // TR-68 前 shipped 表全部不带 to；TR-68 起只有南宋 24 行带 to / toCite（见 TR68_EXITS），
    // 只有南宋的跨政权规则挂 exitYears，且恰为这 24 面；其余政权规则仍不挂。
    const shipped = loadBorrowEntryYears();
    expect(shipped.issues).toEqual([]);
    // TR-74 起辽 7 行也带 to / toCite（同政权，挂在辽的 TR-56/57/58/74/94 规则上），另核见下。
    const liaoTo = shipped.items.filter(
      (e) => e.regimeId === LIAO && (e.to !== undefined || e.toCite !== undefined),
    );
    expect(liaoTo).toHaveLength(7);
    // TR-83 起金借辽面 5 行（tr TR-82）也带 to，另见 TR-83 用例。
    const withTo = shipped.items.filter(
      (e) =>
        e.regimeId !== LIAO && e.tr !== 'TR-82' && (e.to !== undefined || e.toCite !== undefined),
    );
    expect(
      Object.fromEntries(
        withTo.map((e) => [
          e.pieceId.replace('piece:northern-song-tan-', '').replace(/-1111$/, ''),
          e.to,
        ]),
      ),
    ).toEqual({ ...TR68_EXITS, ...TR70_EXITS, ...TR71_EXITS, ...TR72_JIN_EXITS });
    // TR-72 起金 116 行也带 to / toCite（归德、宿、单 3 行不带）；其余带 to 的都是南宋行。
    for (const e of withTo) {
      const s = e.pieceId.replace('piece:northern-song-tan-', '').replace(/-1111$/, '');
      expect([s, e.regimeId, e.toCite !== undefined]).toEqual([
        s,
        TR72_JIN_EXITS[s] === undefined ? SS : 'regime:jin',
        true,
      ]);
    }
    const liaoExitRules = allBorrowRules().rules.filter(
      (r) => r.exitYears !== undefined && r.regimeIds.includes(LIAO),
    );
    expect(liaoExitRules.map((r) => r.tr)).toEqual(['TR-56', 'TR-57', 'TR-58', 'TR-94', 'TR-74']);
    for (const r of liaoExitRules)
      expect(r.exitYears).toEqual(Object.fromEntries(liaoTo.map((e) => [e.pieceId, e.to])));
    const exitRules = allBorrowRules().rules.filter(
      (r) => r.exitYears !== undefined && !r.regimeIds.includes(LIAO),
    );
    expect(exitRules.map((r) => r.tr)).toEqual([
      'TR-61',
      'TR-62',
      'TR-63',
      'TR-75',
      'TR-75',
      'TR-64',
      'TR-64',
      'TR-75',
      'TR-75',
      'TR-65',
      'TR-65',
      'TR-68',
      'TR-70',
      'TR-71',
      'TR-72',
      'TR-72',
      // TR-83 起金借辽面 5 行带 to，TR-82 / TR-83 规则（pieceIds 同为这 5 面）也挂出年。
      // TR-85 有 pieceIds（华北 40 面），也挂这些面的出年。
      'TR-82',
      'TR-85',
      'TR-83',
    ]);
    // 金借北宋面规则（无 pieceIds 者）按（政权）挂入境年表，也挂上这 5 行辽面出年，但 borrowDonors 只取北宋面，几何不变。
    const allTo = shipped.items.filter((e) => e.regimeId !== LIAO && e.to !== undefined);
    for (const r of exitRules) {
      expect(r.regimeIds.length).toBe(1);
      expect([SS, 'regime:jin']).toContain(r.regimeIds[0]);
      // TR-71 / TR-72 南宋规则与 TR-75 南宋、金 1161–1164 规则只挂子集（pieceIds）的出年，其余规则挂本政权全部出年。
      const mine = allTo.filter((e) => e.regimeId === r.regimeIds[0]);
      const own =
        r.pieceIds === undefined ? mine : mine.filter((e) => r.pieceIds!.includes(e.pieceId));
      expect(r.exitYears).toEqual(Object.fromEntries(own.map((e) => [e.pieceId, e.to])));
    }
    expect(
      Object.keys(exitRules.find((r) => r.tr === 'TR-71')!.exitYears!).map((id) =>
        id.replace('piece:northern-song-tan-', '').replace(/-1111$/, ''),
      ),
    ).toEqual(Object.keys(TR71_EXITS));
  });

  it('@m1 validator: to must be later than from, carry its own frozen toCite, and be reachable', () => {
    const loc = <T>(value: T) => ({ value, file: 'fx', path: '$' });
    const pieces = fixturePieces().map(loc);
    const frozen = new Map([
      ['宋史\u0000卷085', 2618630],
      ['金史\u0000卷25', 2607110],
    ]);
    const rules = attachEntryYears([...KEY_YEAR_BORROWS, CROSS], [A]);
    const messages = (entries: BorrowEntryYear[]) =>
      checkBorrowEntryYears(pieces, rules, entries, frozen).map((i) => i.message);
    // 正例：to 带与 from 分开写的冻结依据。
    expect(messages([A, B])).toEqual([]);
    // to ≤ from。
    expect(messages([{ ...A, to: 1127 }])).toEqual([
      '入宋年表 piece:song-tan-a 的 to 1127 须晚于 from 1127（半开 [from, to) 为空）（TR-62B）',
      '入境年表 regime:southern-song piece:song-tan-a 的 to 1127 不晚于该政权借图登记的第一年 1127，永不借（TR-62B）',
    ]);
    expect(messages([{ ...A, from: 1130, to: 1129 }])).toEqual([
      '入宋年表 piece:song-tan-a 的 to 1129 须晚于 from 1130（半开 [from, to) 为空）（TR-62B）',
    ]);
    // 缺 toCite（from 的 cite 不顶替出年依据）。
    const noToCite = { ...A };
    delete noToCite.toCite;
    expect(messages([noToCite])).toEqual([
      '入宋年表 piece:song-tan-a 设了 to 1135 但缺出年依据 toCite（TR-62B）',
    ]);
    // toCite 未冻结。
    expect(messages([{ ...A, toCite: { ...TO_CITE, revid: 1 } }])).toEqual([
      '入宋年表 piece:song-tan-a 的出年依据 金史/卷25@1 未在 wikisource-books.yaml 冻结（TR-62B）',
    ]);
    expect(messages([{ ...A, toCite: { ...TO_CITE, page: '卷99' } }])).toHaveLength(1);
    // 有 toCite 无 to。
    expect(messages([{ ...B, toCite: TO_CITE }])).toEqual([
      '入宋年表 piece:song-tan-b 有 toCite 但未设 to（TR-62B）',
    ]);
    // 同政权规则：to 不晚于谭图年即与谭图矛盾。
    const songRow: BorrowEntryYear = { ...A, regimeId: SONG, from: 1050, to: 1111, tr: 'TR-59' };
    expect(messages([songRow])).toEqual([
      '入宋年表 piece:song-tan-a 的 to 1111 不晚于谭图年 1111，与谭图年该面属 regime:northern-song 矛盾（TR-59）',
    ]);
    expect(messages([{ ...songRow, to: 1112 }])).toEqual([]);
  });

  it('@m1 loader parses optional to / toCite and rejects malformed ones', () => {
    const dir = mkdtempSync(join(tmpdir(), 'chm-tr62b-'));
    try {
      const file = join(dir, 'data-src/regimes/territory/borrow-entry-years.yaml');
      mkdirSync(dirname(file), { recursive: true });
      const row = (extra: string) =>
        [
          '- tanYear: 1111',
          `  regimeId: ${SS}`,
          '  pieceId: piece:song-tan-a',
          '  from: 1127',
          '  tr: TR-62B',
          '  cite: { book: 宋史, page: 卷085, revid: 2618630, quote: 其所存者 }',
          extra,
        ].join('\n');
      writeFileSync(
        file,
        [
          row('  to: 1135\n  toCite: { book: 金史, page: 卷25, revid: 2607110, quote: q }'),
          row('  to: soon'),
          row('  to: 1135\n  toCite: { book: 金史, page: 卷25, revid: 2607110, quote: "" }'),
          row(''),
        ].join('\n'),
      );
      const loaded = loadBorrowEntryYears(dir);
      expect(loaded.issues.map((i) => i.path)).toEqual(['$[1]', '$[2]']);
      expect(loaded.items.map((e) => [e.path, e.to, e.toCite?.page])).toEqual([
        ['$[0]', 1135, '卷25'],
        ['$[3]', undefined, undefined],
      ]);
      expect(loaded.items[1]).not.toHaveProperty('to');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('@m1 shipped TR-62B: 金史地理志卷24–26 frozen; 金 rows only from TR-63, exit years only from TR-72', () => {
    const frozen = loadFrozenWikisourcePages();
    expect(frozen.get('金史\u0000卷24')).toBe(2432662);
    expect(frozen.get('金史\u0000卷25')).toBe(2607110);
    expect(frozen.get('金史\u0000卷26')).toBe(2606540);
    // TR-62B 时金无行无规则；TR-63 起金只有 TR-63 的 1142 起白名单，规则 TR-63（1142–1160）、TR-64（1165–1205）、TR-65（1209–1210），同一白名单。
    const entries = loadBorrowEntryYears().items.filter(
      (e) => e.regimeId === JIN && e.tr !== 'TR-82',
    );
    expect(new Set(entries.map((e) => e.tr))).toEqual(new Set(['TR-63']));
    // TR-72 起金 116 行带 to / toCite（1211–1234），归德、宿、单 3 行不带；出年只来自 TR-72（note 标 TR-72）。
    expect(entries).toHaveLength(119);
    const s62 = (e: BorrowEntryYear) =>
      e.pieceId.replace('piece:northern-song-tan-', '').replace(/-1111$/, '');
    expect(
      entries
        .filter((e) => e.to === undefined)
        .map(s62)
        .sort(),
    ).toEqual([...TR72_JIN_NO_TO].sort());
    for (const e of entries)
      expect([e.pieceId, e.to, e.toCite !== undefined, e.note.includes('TR-72')]).toEqual([
        e.pieceId,
        TR72_JIN_EXITS[s62(e)],
        TR72_JIN_EXITS[s62(e)] !== undefined,
        true,
      ]);
    expect(
      loadBorrowWindows()
        .items.filter((r) => r.regimeIds.includes(JIN))
        .map((r) => r.tr),
    ).toEqual(['TR-63', 'TR-75', 'TR-64', 'TR-75', 'TR-65', 'TR-72', 'TR-82', 'TR-85', 'TR-83']);
  });
});

describe('@m1 TR-63 金 1142–1160 绍兴和议窗（跨政权借 1111 北宋北方府州面，金史白名单）', () => {
  const SS = 'regime:southern-song';
  const JIN = 'regime:jin';
  const LIVES = [
    ...REGIMES,
    { id: SS, name: '南宋', start: 1127, end: 1279 },
    { id: JIN, name: '金', start: 1115, end: 1234 },
  ];
  const rule = (tr: string, regimeId: string, from: number, to: number): KeyYearBorrow => ({
    tanYear: 1111,
    windows: [{ from, to }],
    regimeIds: [regimeId],
    donorRegimeId: SONG,
    label: '近似、借 1111 谭图北宋面',
    note: `fixture ${tr}`,
    tr,
  });
  const R62 = rule('TR-62', SS, 1142, 1160);
  const R63 = rule('TR-63', JIN, 1142, 1160);
  const SS_ROW: BorrowEntryYear = {
    tanYear: 1111,
    regimeId: SS,
    pieceId: 'piece:song-tan-a',
    from: 1142,
    tr: 'TR-62',
    cite: { book: '宋史', page: '卷029', revid: 2285125, quote: '約以淮水中流畫疆' },
    note: '',
    path: '$[0]',
  };
  const JIN_ROW: BorrowEntryYear = {
    tanYear: 1111,
    regimeId: JIN,
    pieceId: 'piece:song-tan-b',
    from: 1142,
    tr: 'TR-63',
    cite: { book: '金史', page: '卷25', revid: 2607110, quote: '唐州，中，刺史。宋准安郡' },
    note: '',
    path: '$[1]',
  };
  const rows = (rules: KeyYearBorrow[], regimeId: string) =>
    buildBorrowFeatures(fixturePieces(), regimeLives(LIVES), RANGE, rules)
      .filter((f) => f.properties.regimeId === regimeId)
      .map((f) => [f.properties.id, f.properties.y0, f.properties.y1]);

  it('@m1 金 rows show 1142–1160 only, each regime only its own whitelist; nothing before 1142 or from 1161', () => {
    const rules = attachEntryYears([R62, R63], [SS_ROW, JIN_ROW]);
    expect(rows(rules, JIN)).toEqual([['piece:song-tan-b', 1142, 1161]]);
    expect(rows(rules, SS)).toEqual([['piece:song-tan-a', 1142, 1161]]);
    // 负对照：无 TR-63 规则时金一面不画；无金行时 TR-63 规则也不画（白名单，未登记不借）。
    expect(rows(attachEntryYears([R62], [SS_ROW, JIN_ROW]), JIN)).toEqual([]);
    expect(rows(attachEntryYears([R62, R63], [SS_ROW]), JIN)).toEqual([]);
    const index = borrowIndexEntries(fixturePieces(), regimeLives(LIVES), RANGE, rules).find(
      (e) => e.regimeId === JIN,
    );
    expect(index?.windows).toEqual([{ from: 1142, to: 1160, label: BORROW_1111, tr: 'TR-63' }]);
    expect(index?.tr).toBe('TR-63');
  });

  it('@m1 validator: 金 row needs a frozen 金史 cite and a from inside the window', () => {
    const loc = <T>(value: T) => ({ value, file: 'fx', path: '$' });
    const pieces = fixturePieces().map(loc);
    const frozen = new Map([
      ['宋史\u0000卷029', 2285125],
      ['金史\u0000卷25', 2607110],
    ]);
    const rules = attachEntryYears([R62, R63], [SS_ROW, JIN_ROW]);
    const messages = (entries: BorrowEntryYear[]) =>
      checkBorrowEntryYears(pieces, rules, entries, frozen).map((i) => i.message);
    expect(messages([SS_ROW, JIN_ROW])).toEqual([]);
    expect(messages([SS_ROW, { ...JIN_ROW, from: 1161 }])).toEqual([
      '入境年表 regime:jin piece:song-tan-b 的 from 1161 晚于该政权借图登记的最后一年 1160，永不借（TR-63）',
    ]);
    expect(messages([SS_ROW, { ...JIN_ROW, cite: { ...JIN_ROW.cite, revid: 1 } }])).toEqual([
      '入宋年表 piece:song-tan-b 的依据 金史/卷25@1 未在 wikisource-books.yaml 冻结（TR-63）',
    ]);
  });

  it('@m1 T5: 金 borrow years collide with a 金 missing mark in release; split marks around 1142–1160 are clean', () => {
    const loc = <T>(value: T, file = 'fx') => ({ value, file, path: '$' });
    const regimes = LIVES.map((r) => loc(r as Record<string, unknown>));
    const pieces = fixturePieces().map((value) => loc(value, 'pieces.geojson'));
    const borrows = attachEntryYears([R62, R63], [SS_ROW, JIN_ROW]);
    const t5 = (missing: { regimeId: string; from: number; to: number }[]) =>
      checkTerritory(
        { regimes, pieces, missing: missing.map((m) => loc(m, 'missing.yaml')) },
        RANGE,
        { buildKind: 'release', borrows },
      )
        .filter((i) => i.level === 'error' && /既有 piece 或借图又标了 missing/.test(i.message))
        .map((i) => i.message);
    // 负例：金借图窗内仍标 missing（如未拆分的 1115–1234）→ release ERROR。
    expect(t5([{ regimeId: JIN, from: 1115, to: 1234 }])).toEqual([
      '政权 regime:jin 在 1142–1160 年既有 piece 或借图又标了 missing',
    ]);
    expect(t5([{ regimeId: JIN, from: 1150, to: 1150 }])).toEqual([
      '政权 regime:jin 在 1150–1150 年既有 piece 或借图又标了 missing',
    ]);
    // 正例：按 TR-63 拆成 1115–1141 与 1161–1234，无双标。
    expect(
      t5([
        { regimeId: JIN, from: 1115, to: 1141 },
        { regimeId: JIN, from: 1161, to: 1234 },
      ]),
    ).toEqual([]);
  });

  it('@m1 shipped TR-63: 119 金 faces from 1142, frozen 金史 卷24–26 cites, disjoint from 南宋; 割半 / 跨淮 / 冲突 / 无金史条 faces not drawn', () => {
    const loaded = loadBorrowWindows();
    expect(loaded.issues).toEqual([]);
    const r = loaded.items.filter((x) => x.tr === 'TR-63');
    expect(r).toHaveLength(1);
    expect(r[0]?.regimeIds).toEqual([JIN]);
    expect(r[0]?.donorRegimeId).toBe(SONG);
    expect(r[0]?.windows).toEqual([{ from: 1142, to: 1160 }]);
    const all = loadBorrowEntryYears().items;
    const jin = all.filter((e) => e.regimeId === JIN && e.tr !== 'TR-82');
    expect(jin).toHaveLength(119);
    const short = (e: BorrowEntryYear) =>
      e.pieceId.replace('piece:northern-song-tan-', '').replace(/-1111$/, '');
    const revs: Record<string, number> = { 卷24: 2432662, 卷25: 2607110, 卷26: 2606540 };
    const revsAll: Record<string, number> = { 卷3: 2432693, ...revs };
    for (const e of jin) {
      expect({ s: short(e), to: e.to, tr: e.tr, book: e.cite.book }).toEqual({
        s: short(e),
        to: TR72_JIN_EXITS[short(e)],
        tr: 'TR-63',
        book: '金史',
      });
      expect(e.from <= 1142).toBe(true);
      expect({ s: short(e), revid: e.cite.revid }).toEqual({
        s: short(e),
        revid: revsAll[e.cite.page],
      });
    }
    expect(jin.filter((e) => e.from < 1142)).toHaveLength(40);
    expect(jin.filter((e) => e.from === 1142)).toHaveLength(79);
    const jinShort = new Set(jin.map(short));
    // 与南宋白名单不相交（同年同面不能两属）。
    const ssShort = new Set(all.filter((e) => e.regimeId === SS).map(short));
    expect([...jinShort].filter((s) => ssShort.has(s))).toEqual([]);
    // 正例：各路代表面。
    for (const s of [
      'kaifeng',
      'jd-yingtianfu',
      'jdd-qingzhou',
      'jx-henanfu',
      'jx-caizhou',
      'jxn-tangzhou',
      'hn-bozhou-huainan',
      'hn-suzhou-huainan',
      'hn-lianshuijun',
      'hb-zhendingfu',
      'hb-damingfu',
      'hd-taiyuanfu',
      'hd-jinningjun-dongan',
      'm0525-jingzhaofu',
      'm0526-fengxiangfu',
      'm0526-xizhou',
      'm0526-lanzhou',
    ])
      expect({ s, in: jinShort.has(s) }).toEqual({ s, in: true });
    const lian = jin.find((e) => short(e) === 'hn-lianshuijun');
    expect(lian?.cite).toEqual({
      book: '金史',
      page: '卷25',
      revid: 2607110,
      quote: '漣水本漣水軍，皇統二年降為縣來屬',
    });
    // 负例：割半、只割南四十里、跨淮、宋金记载冲突、无金史条或入夏/吐蕃、年不确定、麟府面、南宋面。
    for (const s of [
      'm0525-shangzhou',
      'm0526-qinzhou',
      'jxn-dengzhou-jingxi',
      'hn-sizhou',
      'hn-shouzhou',
      'hn-haizhou',
      'jx-xinyangjun',
      'jxn-guanghuajun',
      'm0526-xiningzhou',
      'm0526-huangzhou',
      'm0526-kuozhou',
      'm0526-xianzhou',
      'm0526-huaidejun',
      'm0525-dingbianjun',
      'm0526-huizhou',
      'm0526-jishijun',
      'm0525-linzhou-jinningjun',
      'm051b-fuzhou-fengzhou',
      'm0526-minzhou',
      'jxn-xiangzhou',
      'hn-yangzhou',
      'lz-hangzhou',
    ])
      expect({ s, in: jinShort.has(s) }).toEqual({ s, in: false });
    const rules = allBorrowRules();
    expect(rules.issues).toEqual([]);
    expect(
      checkBorrowEntryYears(
        loadTerritoryPieces(ROOT_DIR).items,
        rules.rules,
        rules.entries,
        loadFrozenWikisourcePages(),
      ),
    ).toEqual([]);
  });
});

describe('@m1 TR-64 隆兴和议 1165–1205（南宋、金沿用各自白名单，只延长显示窗）', () => {
  const SS = 'regime:southern-song';
  const JIN = 'regime:jin';
  const LIVES = [
    ...REGIMES,
    { id: SS, name: '南宋', start: 1127, end: 1279 },
    { id: JIN, name: '金', start: 1115, end: 1234 },
  ];
  const rule = (tr: string, regimeId: string, from: number, to: number): KeyYearBorrow => ({
    tanYear: 1111,
    windows: [{ from, to }],
    regimeIds: [regimeId],
    donorRegimeId: SONG,
    label: '近似、借 1111 谭图北宋面',
    note: `fixture ${tr}`,
    tr,
  });
  const R62 = rule('TR-62', SS, 1142, 1160);
  const R63 = rule('TR-63', JIN, 1142, 1160);
  const R64S = rule('TR-64', SS, 1165, 1205);
  const R64J = rule('TR-64', JIN, 1165, 1205);
  const SS_ROW: BorrowEntryYear = {
    tanYear: 1111,
    regimeId: SS,
    pieceId: 'piece:song-tan-a',
    from: 1142,
    tr: 'TR-62',
    cite: { book: '宋史', page: '卷029', revid: 2285125, quote: '約以淮水中流畫疆' },
    note: '',
    path: '$[0]',
  };
  const JIN_ROW: BorrowEntryYear = {
    ...SS_ROW,
    regimeId: JIN,
    pieceId: 'piece:song-tan-b',
    tr: 'TR-63',
    cite: { book: '金史', page: '卷25', revid: 2607110, quote: '唐州，中，刺史。宋准安郡' },
    path: '$[1]',
  };
  const ALL = () => attachEntryYears([R62, R63, R64S, R64J], [SS_ROW, JIN_ROW]);
  const rows = (rules: KeyYearBorrow[], regimeId: string) =>
    buildBorrowFeatures(fixturePieces(), regimeLives(LIVES), RANGE, rules)
      .filter((f) => f.properties.regimeId === regimeId)
      .map((f) => [f.properties.id, f.properties.y0, f.properties.y1]);

  it('@m1 1142 rows continue into 1165–1205 without new entry rows; 1161–1164 and 1206+ not drawn', () => {
    expect(rows(ALL(), SS)).toEqual([
      ['piece:song-tan-a', 1142, 1161],
      ['piece:song-tan-a', 1165, 1206],
    ]);
    expect(rows(ALL(), JIN)).toEqual([
      ['piece:song-tan-b', 1142, 1161],
      ['piece:song-tan-b', 1165, 1206],
    ]);
    // 负对照：无 TR-64 规则时 1165 起不画；无白名单行时 TR-64 也不画。
    expect(rows(attachEntryYears([R62, R63], [SS_ROW, JIN_ROW]), JIN)).toEqual([
      ['piece:song-tan-b', 1142, 1161],
    ]);
    expect(rows(attachEntryYears([R64S, R64J], [SS_ROW]), JIN)).toEqual([]);
    const index = borrowIndexEntries(fixturePieces(), regimeLives(LIVES), RANGE, ALL());
    expect(index.find((e) => e.regimeId === JIN)?.windows).toEqual([
      { from: 1142, to: 1160, label: BORROW_1111, tr: 'TR-63' },
      { from: 1165, to: 1205, label: BORROW_1111, tr: 'TR-64' },
    ]);
    expect(index.find((e) => e.regimeId === JIN)?.tr).toBe('TR-63, TR-64');
  });

  it('@m1 T5: a 金 / 南宋 missing mark inside 1165–1205 errors in release; marks split at the windows are clean', () => {
    const loc = <T>(value: T, file = 'fx') => ({ value, file, path: '$' });
    const regimes = LIVES.map((r) => loc(r as Record<string, unknown>));
    const pieces = fixturePieces().map((value) => loc(value, 'pieces.geojson'));
    const t5 = (missing: { regimeId: string; from: number; to: number }[]) =>
      checkTerritory(
        { regimes, pieces, missing: missing.map((m) => loc(m, 'missing.yaml')) },
        RANGE,
        { buildKind: 'release', borrows: ALL() },
      )
        .filter((i) => i.level === 'error' && /既有 piece 或借图又标了 missing/.test(i.message))
        .map((i) => i.message);
    expect(
      t5([
        { regimeId: JIN, from: 1115, to: 1141 },
        { regimeId: JIN, from: 1161, to: 1234 },
      ]),
    ).toEqual(['政权 regime:jin 在 1165–1205 年既有 piece 或借图又标了 missing']);
    expect(t5([{ regimeId: SS, from: 1200, to: 1200 }])).toEqual([
      '政权 regime:southern-song 在 1200–1200 年既有 piece 或借图又标了 missing',
    ]);
    expect(
      t5([
        { regimeId: JIN, from: 1115, to: 1141 },
        { regimeId: JIN, from: 1161, to: 1164 },
        { regimeId: JIN, from: 1206, to: 1234 },
        { regimeId: SS, from: 1161, to: 1164 },
        { regimeId: SS, from: 1206, to: 1279 },
      ]),
    ).toEqual([]);
  });

  it('@m1 a native piece of the borrowing regime inside a cross-regime window errors in release, warns otherwise', () => {
    const loc = <T>(value: T, file = 'fx') => ({ value, file, path: '$' });
    const regimes = LIVES.map((r) => loc(r as Record<string, unknown>));
    const jinPiece = piece('piece:jin-1200', JIN, 1200, 1200, 'tan-atlas', box(0, 0, 5, 10));
    const run = (extra: PieceRecord[], buildKind: string, borrows = ALL()) =>
      checkTerritory(
        {
          regimes,
          pieces: [...fixturePieces(), ...extra].map((value) => loc(value, 'pieces.geojson')),
          missing: [],
        },
        RANGE,
        { buildKind, borrows },
      ).filter((i) => /与跨政权借图窗/.test(i.message));
    expect(run([jinPiece], 'release').map((i) => [i.level, i.message])).toEqual([
      ['error', '政权 regime:jin 在 1200–1200 年有本政权 piece，与跨政权借图窗（TR-64）冲突'],
    ]);
    expect(run([jinPiece], 'preview').map((i) => i.level)).toEqual(['warn']);
    // 对照：无金 piece 不报；金 piece 落在窗外（1161–1164 战时缺口）不报；同政权借图规则（北宋）不受此检查。
    expect(run([], 'release')).toEqual([]);
    expect(
      run([piece('piece:jin-1162', JIN, 1162, 1162, 'tan-atlas', box(0, 0, 5, 10))], 'release'),
    ).toEqual([]);
    expect(run([], 'release', [WINDOW])).toEqual([]);
  });

  it('@m1 shipped TR-64: two rules 1165–1205 (南宋 / 金, same labels as TR-62 / TR-63), no new rows, sources frozen', () => {
    const loaded = loadBorrowWindows();
    expect(loaded.issues).toEqual([]);
    const r64 = loaded.items.filter((r) => r.tr === 'TR-64');
    expect(r64.map((r) => [r.regimeIds, r.donorRegimeId, r.windows, r.label])).toEqual([
      [[SS], SONG, [{ from: 1165, to: 1205 }], '近似、借 1111 谭图北宋面（南宋存地）'],
      [[JIN], SONG, [{ from: 1165, to: 1205 }], '近似、借 1111 谭图北宋面（金地）'],
    ]);
    for (const r of r64) {
      expect(r.note).toContain('地界如紹興之時');
      expect(r.note).toContain('歸海、泗、唐、鄧州所侵地');
    }
    const entries = loadBorrowEntryYears().items;
    expect(entries).toHaveLength(761);
    expect(entries.filter((e) => e.tr === 'TR-64')).toEqual([]);
    expect(entries.filter((e) => e.regimeId === SS)).toHaveLength(183);
    expect(entries.filter((e) => e.regimeId === JIN && e.tr !== 'TR-82')).toHaveLength(119);
    const frozen = loadFrozenWikisourcePages();
    expect(frozen.get('宋史\u0000卷033')).toBe(7908408);
    expect(frozen.get('金史\u0000卷87')).toBe(2432690);
    const rules = allBorrowRules();
    expect(rules.issues).toEqual([]);
    expect(
      checkBorrowEntryYears(
        loadTerritoryPieces(ROOT_DIR).items,
        rules.rules,
        rules.entries,
        frozen,
      ),
    ).toEqual([]);
  });
});

describe('@m1 TR-65 嘉定和议（南宋 1209–1216、金 1209–1210，沿用各自白名单）', () => {
  const SS = 'regime:southern-song';
  const JIN = 'regime:jin';

  it('@m1 shipped TR-65: two rules (南宋 1209–1216 / 金 1209–1210), same labels, no new rows, sources frozen', () => {
    const loaded = loadBorrowWindows();
    expect(loaded.issues).toEqual([]);
    const r65 = loaded.items.filter((r) => r.tr === 'TR-65');
    expect(r65.map((r) => [r.regimeIds, r.donorRegimeId, r.windows, r.label])).toEqual([
      [[SS], SONG, [{ from: 1209, to: 1216 }], '近似、借 1111 谭图北宋面（南宋存地）'],
      [[JIN], SONG, [{ from: 1209, to: 1210 }], '近似、借 1111 谭图北宋面（金地）'],
    ]);
    for (const r of r65) expect(r.note).toContain('自盱眙至唐、鄧畫界仍舊');
    expect(r65[0]?.note).toContain('金人犯光州中渡鎮');
    expect(r65[1]?.note).toContain('我大元太祖法天啟運驛武皇帝來征');
    const entries = loadBorrowEntryYears().items;
    expect(entries).toHaveLength(761);
    expect(entries.filter((e) => e.tr === 'TR-65')).toEqual([]);
    const frozen = loadFrozenWikisourcePages();
    expect(frozen.get('宋史\u0000卷039')).toBe(7908412);
    expect(frozen.get('宋史\u0000卷040')).toBe(7908413);
    expect(frozen.get('金史\u0000卷98')).toBe(2432732);
    expect(frozen.get('金史\u0000卷13')).toBe(2432650);
    const rules = allBorrowRules();
    expect(rules.issues).toEqual([]);
    expect(
      checkBorrowEntryYears(
        loadTerritoryPieces(ROOT_DIR).items,
        rules.rules,
        rules.entries,
        frozen,
      ),
    ).toEqual([]);
    // 各政权借图窗按起年排序后两两不重叠（TR-72 南宋 1217–1224 规则排在 TR-71 之后）；TR-75 起 1206–1208 两边由 TR-75 规则覆盖。
    // TR-83 金借辽面窗与金借北宋面窗重合（捐面政权不同、面集不相交），这里只比借北宋面的规则。
    const notLiaoDonor = (r: { donorRegimeId?: string }) => r.donorRegimeId !== LIAO;
    for (const regimeId of [SS, JIN]) {
      const ws = loaded.items
        .filter((r) => r.regimeIds.includes(regimeId) && notLiaoDonor(r))
        .flatMap((r) => r.windows ?? [])
        .map((w) => [w.from, w.to] as const)
        .sort((a, b) => a[0] - b[0]);
      for (let i = 1; i < ws.length; i++) expect(ws[i]![0]).toBeGreaterThan(ws[i - 1]![1]);
      expect(
        loaded.items
          .filter((r) => r.regimeIds.includes(regimeId) && r.tr !== 'TR-75' && notLiaoDonor(r))
          .flatMap((r) => r.windows ?? [])
          .some((w) => w.from <= 1207 && 1207 <= w.to),
      ).toBe(false);
      expect(ws.filter(([f, t]) => f <= 1207 && 1207 <= t)).toEqual([[1206, 1208]]);
    }
  });

  it('@m1 T5 / borrow: a 金 missing mark kept at 1209–1210 or a 南宋 one at 1209–1216 collides in release', () => {
    const loc = <T>(value: T, file = 'fx') => ({ value, file, path: '$' });
    const LIVES = [
      ...REGIMES,
      { id: SS, name: '南宋', start: 1127, end: 1279 },
      { id: JIN, name: '金', start: 1115, end: 1234 },
    ];
    const regimes = LIVES.map((r) => loc(r as Record<string, unknown>));
    const pieces = fixturePieces().map((value) => loc(value, 'pieces.geojson'));
    const rule = (regimeId: string, from: number, to: number): KeyYearBorrow => ({
      tanYear: 1111,
      windows: [{ from, to }],
      regimeIds: [regimeId],
      donorRegimeId: SONG,
      label: 'fx',
      note: 'fx',
      tr: 'TR-65',
    });
    const row = (regimeId: string, pieceId: string): BorrowEntryYear => ({
      tanYear: 1111,
      regimeId,
      pieceId,
      from: 1142,
      tr: 'TR-63',
      cite: { book: '金史', page: '卷25', revid: 2607110, quote: 'fx' },
      note: '',
      path: '$',
    });
    const borrows = attachEntryYears(
      [rule(SS, 1209, 1216), rule(JIN, 1209, 1210)],
      [row(SS, 'piece:song-tan-a'), row(JIN, 'piece:song-tan-b')],
    );
    const t5 = (missing: { regimeId: string; from: number; to: number }[]) =>
      checkTerritory(
        { regimes, pieces, missing: missing.map((m) => loc(m, 'missing.yaml')) },
        RANGE,
        { buildKind: 'release', borrows },
      )
        .filter((i) => i.level === 'error' && /既有 piece 或借图又标了 missing/.test(i.message))
        .map((i) => i.message);
    expect(t5([{ regimeId: JIN, from: 1206, to: 1234 }])).toEqual([
      '政权 regime:jin 在 1209–1210 年既有 piece 或借图又标了 missing',
    ]);
    expect(t5([{ regimeId: SS, from: 1206, to: 1279 }])).toEqual([
      '政权 regime:southern-song 在 1209–1216 年既有 piece 或借图又标了 missing',
    ]);
    expect(
      t5([
        { regimeId: JIN, from: 1206, to: 1208 },
        { regimeId: JIN, from: 1211, to: 1234 },
        { regimeId: SS, from: 1206, to: 1208 },
        { regimeId: SS, from: 1217, to: 1279 },
      ]),
    ).toEqual([]);
  });
});

describe('@m1 TR-66 西夏 1127–1204（借本政权 1111 谭图面，核心地带）', () => {
  it('@m1 shipped TR-66: one same-regime rule 1127–1204, no donor, no entry rows, sources frozen', () => {
    const loaded = loadBorrowWindows();
    expect(loaded.issues).toEqual([]);
    const r66 = loaded.items.filter((r) => r.tr === 'TR-66');
    expect(r66.map((r) => [r.regimeIds, r.donorRegimeId, r.windows, r.label, r.tanYear])).toEqual([
      [[XIA], undefined, [{ from: 1127, to: 1204 }], '邻年近似、借 1111 谭图', 1111],
    ]);
    const note = r66[0]!.note;
    for (const q of [
      '以限楚、夏之封',
      '自天會議和，八十餘年與夏人未嘗有兵革之事。及貞祐之初，小有侵掠',
      '皇統六年，以德威城、西安州、定邊軍等沿邊地賜夏國',
      '歲乙丑，帝征西夏，拔力吉里寨，經落思城，大掠人民及其橐駝而還',
    ])
      expect(note).toContain(q);
    expect(loadBorrowEntryYears().items.filter((e) => e.regimeId === XIA)).toEqual([]);
    const frozen = loadFrozenWikisourcePages();
    expect(frozen.get('金史\u0000卷134')).toBe(2259610);
    expect(frozen.get('金史\u0000卷26')).toBe(2606540);
    expect(frozen.get('宋史\u0000卷486')).toBe(2325721);
    expect(frozen.get('元史\u0000卷001')).toBe(2259382);
    // 西夏各借图窗两两不重叠、按年递增；TR-66 窗止于 1204，TR-73 起最后一窗为续借 1205–1206（1207 夏面首次失城）。
    const ws = loaded.items
      .filter((r) => r.regimeIds.includes(XIA))
      .flatMap((r) => r.windows ?? [])
      .map((w) => [w.from, w.to] as const);
    for (let i = 1; i < ws.length; i++) expect(ws[i]![0]).toBeGreaterThan(ws[i - 1]![1]);
    expect(ws.slice(-2)).toEqual([
      [1127, 1204],
      [1205, 1206],
    ]);
  });

  it('@m1 TR-66 fixture: 西夏 borrows its 1111 face 1127–1204 only; T5 fires if 1127–1204 kept missing', () => {
    const rule: KeyYearBorrow = {
      tanYear: 1111,
      windows: [{ from: 1127, to: 1204 }],
      regimeIds: [XIA],
      label: 'fx',
      note: 'fx',
      tr: 'TR-66',
    };
    const lives = new Map([[XIA, { start: 1038, end: 1227 }]]);
    const fs = buildBorrowFeatures(fixturePieces(), lives, [1100, 1240], [rule]);
    expect(
      fs.map((f) => [f.properties.regimeId, f.properties.id, f.properties.y0, f.properties.y1]),
    ).toEqual([[XIA, 'piece:xia-tan', 1127, 1205]]);
    const loc = <T>(value: T, file = 'fx') => ({ value, file, path: '$' });
    const regimes = REGIMES.map((r) => loc(r as Record<string, unknown>));
    const pieces = fixturePieces().map((value) => loc(value, 'pieces.geojson'));
    const t5 = (missing: { regimeId: string; from: number; to: number }[]) =>
      checkTerritory(
        { regimes, pieces, missing: missing.map((m) => loc(m, 'missing.yaml')) },
        RANGE,
        { buildKind: 'release', borrows: [rule] },
      )
        .filter((i) => i.level === 'error' && /既有 piece 或借图又标了 missing/.test(i.message))
        .map((i) => i.message);
    expect(t5([{ regimeId: XIA, from: 1127, to: 1227 }])).toEqual([
      '政权 regime:western-xia 在 1127–1204 年既有 piece 或借图又标了 missing',
    ]);
    expect(t5([{ regimeId: XIA, from: 1205, to: 1227 }])).toEqual([]);
  });
});

describe('@m1 TR-73 西夏 1205–1206（续借本政权 1111 单面，1207 首次失城起留缺）', () => {
  it('@m1 shipped TR-73: one same-regime rule 1205–1206, no donor, no entry rows, exit evidence frozen', () => {
    const loaded = loadBorrowWindows();
    expect(loaded.issues).toEqual([]);
    const r73 = loaded.items.filter((r) => r.tr === 'TR-73');
    expect(
      r73.map((r) => [r.regimeIds, r.donorRegimeId, r.windows, r.label, r.tanYear, r.pieceIds]),
    ).toEqual([
      [[XIA], undefined, [{ from: 1205, to: 1206 }], '邻年近似、借 1111 谭图', 1111, undefined],
    ]);
    const note = r73[0]!.note;
    for (const q of [
      '歲乙丑，帝征西夏，拔力吉里寨，經落思城，大掠人民及其橐駝而還',
      '開禧二年正月，廢其主純佑自立',
      '仁孝弟仁友子安全，廢純佑自立，再閱月死于廢所',
      '二年丁卯秋，再征西夏，克斡羅孩城',
      '太祖四年，由黑水城北兀剌海西關口入河西',
      '是月，夏主李晛降',
    ])
      expect(note).toContain(q);
    // 单面不拆：不设入境年表行（单面 to 1207 与窗止 1206 等价）。
    expect(loadBorrowEntryYears().items.filter((e) => e.regimeId === XIA)).toEqual([]);
    const frozen = loadFrozenWikisourcePages();
    expect(frozen.get('元史\u0000卷001')).toBe(2259382);
    expect(frozen.get('元史\u0000卷060')).toBe(2258446);
    expect(frozen.get('宋史\u0000卷486')).toBe(2325721);
    expect(frozen.get('金史\u0000卷134')).toBe(2259610);
    // 紧接 TR-66（1127–1204），1207 起不在任何西夏窗。
    const trsAt = (y: number) =>
      loaded.items
        .filter((r) => r.regimeIds.includes(XIA))
        .filter((r) => (r.windows ?? []).some((w) => w.from <= y && y <= w.to))
        .map((r) => r.tr);
    expect([1204, 1205, 1206, 1207, 1227].map(trsAt)).toEqual([
      ['TR-66'],
      ['TR-73'],
      ['TR-73'],
      [],
      [],
    ]);
  });

  it('@m1 TR-73 fixture: 西夏 1111 face continues 1205–1206 as its own segment; T5 fires if 1205–1206 kept missing', () => {
    const rule = (from: number, to: number, tr: string): KeyYearBorrow => ({
      tanYear: 1111,
      windows: [{ from, to }],
      regimeIds: [XIA],
      label: 'fx',
      note: 'fx',
      tr,
    });
    const borrows = [rule(1127, 1204, 'TR-66'), rule(1205, 1206, 'TR-73')];
    const lives = new Map([[XIA, { start: 1038, end: 1227 }]]);
    const fs = buildBorrowFeatures(fixturePieces(), lives, [1100, 1240], borrows);
    expect(
      fs.map((f) => [f.properties.regimeId, f.properties.id, f.properties.y0, f.properties.y1]),
    ).toEqual([
      [XIA, 'piece:xia-tan', 1127, 1205],
      [XIA, 'piece:xia-tan', 1205, 1207],
    ]);
    const loc = <T>(value: T, file = 'fx') => ({ value, file, path: '$' });
    const regimes = REGIMES.map((r) => loc(r as Record<string, unknown>));
    const pieces = fixturePieces().map((value) => loc(value, 'pieces.geojson'));
    const t5 = (missing: { regimeId: string; from: number; to: number }[]) =>
      checkTerritory(
        { regimes, pieces, missing: missing.map((m) => loc(m, 'missing.yaml')) },
        RANGE,
        { buildKind: 'release', borrows },
      )
        .filter((i) => i.level === 'error' && /既有 piece 或借图又标了 missing/.test(i.message))
        .map((i) => i.message);
    // 负例：仍标 1205–1227 缺 → 与 TR-73 窗双标。
    expect(t5([{ regimeId: XIA, from: 1205, to: 1227 }])).toEqual([
      '政权 regime:western-xia 在 1205–1206 年既有 piece 或借图又标了 missing',
    ]);
    // 正例：只留 1207–1227。
    expect(t5([{ regimeId: XIA, from: 1207, to: 1227 }])).toEqual([]);
  });
});

describe('@m1 TR-74 辽 1115–1121（借本政权 1111 谭图 7 面，逐面首次失守出年，1122–1125 留缺）', () => {
  const P = (k: string) => `piece:khitan-liao-tan-${k}-1111`;

  it('@m1 shipped TR-74: one same-regime rule 1115–1121, 7 辽 rows with from ≤ 1000 and frozen to / toCite', () => {
    const loaded = loadBorrowWindows();
    expect(loaded.issues).toEqual([]);
    const r74 = loaded.items.filter((r) => r.tr === 'TR-74');
    expect(
      r74.map((r) => [r.regimeIds, r.donorRegimeId, r.windows, r.label, r.tanYear, r.pieceIds]),
    ).toEqual([
      [[LIAO], undefined, [{ from: 1115, to: 1121 }], '邻年近似、借 1111 谭图', 1111, undefined],
    ]);
    const note = r74[0]!.note;
    for (const q of [
      '十月朔，克其城',
      '張家奴誘饒州渤海及中京賊侯概等萬餘人，攻陷高州',
      '己卯，遼將郭藥師以涿、易二州來降',
      '女直軍攻春州，東北面諸軍不戰自潰，女古、皮室四部及渤海人皆降，復下泰州',
      '己巳，至西京。壬申，西京降',
      '上至燕京，入自南門',
      '遂據有燕、雲、平及上京、遼西六路',
    ])
      expect(note).toContain(q);
    const rows = loadBorrowEntryYears().items.filter((e) => e.regimeId === LIAO);
    expect(
      rows.map((e) => [
        e.pieceId,
        e.tr,
        e.from,
        `${e.cite.book}/${e.cite.page}@${e.cite.revid}`,
        e.to,
        `${e.toCite?.book}/${e.toCite?.page}@${e.toCite?.revid}`,
      ]),
    ).toEqual([
      [P('m0517-shangjing'), 'TR-74', 918, '辽史/卷37@1520316', 1117, '辽史/卷28@1748701'],
      [P('m0518-shangjing'), 'TR-74', 918, '辽史/卷37@1520316', 1117, '辽史/卷28@1748701'],
      [P('m0519-dongjing'), 'TR-74', 928, '辽史/卷38@1769115', 1114, '金史/卷2@7906448'],
      [P('m0518-dongjing'), 'TR-74', 928, '辽史/卷38@1769115', 1114, '金史/卷2@7906448'],
      [P('m0516-zhongjing'), 'TR-74', 911, '辽史/卷1@2325070', 1116, '辽史/卷28@1748701'],
      [P('m051b-xijing'), 'TR-74', 938, '辽史/卷4@2325083', 1122, '金史/卷2@7906448'],
      [P('m051b-nanjing'), 'TR-74', 938, '辽史/卷4@2325083', 1122, '金史/卷2@7906448'],
    ]);
    // from 均早于 1000：关键年 1000/1040/1080/1100 与 TR-57 不受影响；只有东京道 2 面 to 1114（截去 TR-58 的 1114，负责人 03:55 裁定），其余 to 均晚于 TR-58 止年。
    for (const e of rows) {
      expect(e.from).toBeLessThanOrEqual(1000);
      if (e.pieceId.includes('dongjing')) expect(e.to).toBe(1114);
      else expect(e.to).toBeGreaterThan(1114);
    }
    // 出年依据逐句对年。
    expect(Object.fromEntries(rows.map((e) => [e.pieceId, [e.to, e.toCite?.quote]]))).toEqual({
      [P('m0517-shangjing')]: [
        1117,
        '女直軍攻春州，東北面諸軍不戰自潰，女古、皮室四部及渤海人皆降，復下泰州',
      ],
      [P('m0518-shangjing')]: [
        1117,
        '女直軍攻春州，東北面諸軍不戰自潰，女古、皮室四部及渤海人皆降，復下泰州',
      ],
      [P('m0519-dongjing')]: [1114, '十月朔，克其城，獲防禦使大藥師奴'],
      [P('m0518-dongjing')]: [1114, '十月朔，克其城，獲防禦使大藥師奴'],
      [P('m0516-zhongjing')]: [1116, '張家奴誘饒州渤海及中京賊侯概等萬餘人，攻陷高州'],
      [P('m051b-xijing')]: [1122, '己巳，至西京。壬申，西京降'],
      [P('m051b-nanjing')]: [1122, '上至燕京，入自南門'],
    });
    // 按路推定：上京道、东京道各 2 面（失守州城所在面未按点位核）。
    expect(rows.filter((e) => e.note?.includes('TR-74（按路推定）')).map((e) => e.pieceId)).toEqual(
      [P('m0517-shangjing'), P('m0518-shangjing'), P('m0519-dongjing'), P('m0518-dongjing')],
    );
    const frozen = loadFrozenWikisourcePages();
    expect(frozen.get('辽史\u0000卷1')).toBe(2325070);
    expect(frozen.get('辽史\u0000卷4')).toBe(2325083);
    expect(frozen.get('辽史\u0000卷27')).toBe(1748689);
    expect(frozen.get('宋史\u0000卷022')).toBe(2315056);
    expect(frozen.get('辽史\u0000卷28')).toBe(1748701);
    expect(frozen.get('辽史\u0000卷29')).toBe(7906191);
    expect(frozen.get('辽史\u0000卷37')).toBe(1520316);
    expect(frozen.get('辽史\u0000卷38')).toBe(1769115);
    expect(frozen.get('辽史\u0000卷39')).toBe(2471873);
    expect(frozen.get('金史\u0000卷2')).toBe(7906448);
    // 紧接 TR-58（1112–1114），1122 起不在任何辽窗。
    const trsAt = (y: number) =>
      loaded.items
        .filter((r) => r.regimeIds.includes(LIAO))
        .filter((r) => (r.windows ?? []).some((w) => w.from <= y && y <= w.to))
        .map((r) => r.tr);
    expect([1114, 1115, 1121, 1122, 1125].map(trsAt)).toEqual([
      ['TR-58'],
      ['TR-74'],
      ['TR-74'],
      [],
      [],
    ]);
  });

  it('@m1 TR-74 fixture: 辽 face continues 1115 as its own segment up to its exit; T5 fires if 1115–1121 kept missing', () => {
    const rule = (from: number, to: number, tr: string): KeyYearBorrow => ({
      tanYear: 1111,
      windows: [{ from, to }],
      regimeIds: [LIAO],
      label: 'fx',
      note: 'fx',
      tr,
    });
    const borrows = [rule(1112, 1114, 'TR-58'), rule(1115, 1121, 'TR-74')];
    const lives = new Map([[LIAO, { start: 907, end: 1125 }]]);
    const fs = buildBorrowFeatures(fixturePieces(), lives, [1100, 1130], borrows);
    expect(
      fs.map((f) => [f.properties.regimeId, f.properties.id, f.properties.y0, f.properties.y1]),
    ).toEqual([
      [LIAO, 'piece:liao-tan', 1112, 1115],
      [LIAO, 'piece:liao-tan', 1115, 1122],
    ]);
    const loc = <T>(value: T, file = 'fx') => ({ value, file, path: '$' });
    const regimes = REGIMES.map((r) => loc(r as Record<string, unknown>));
    const pieces = fixturePieces().map((value) => loc(value, 'pieces.geojson'));
    const t5 = (missing: { regimeId: string; from: number; to: number }[]) =>
      checkTerritory(
        { regimes, pieces, missing: missing.map((m) => loc(m, 'missing.yaml')) },
        RANGE,
        { buildKind: 'release', borrows },
      )
        .filter((i) => i.level === 'error' && /既有 piece 或借图又标了 missing/.test(i.message))
        .map((i) => i.message);
    // 负例：仍标 1115–1125 缺 → 与 TR-74 窗双标。
    expect(t5([{ regimeId: LIAO, from: 1115, to: 1125 }])).toEqual([
      '政权 regime:khitan-liao 在 1115–1121 年既有 piece 或借图又标了 missing',
    ]);
    // 正例：只留 1122–1125。
    expect(t5([{ regimeId: LIAO, from: 1122, to: 1125 }])).toEqual([]);
  });
});

describe('@m1 TR-94 辽 907–1099（同政权借 1111 谭图七面，挖关键年，按 TR-74 入辽年晚入）', () => {
  const P = (k: string) => `piece:khitan-liao-tan-${k}-1111`;

  it('@m1 shipped TR-94: one same-regime rule with four punched windows, no pieceIds; 7 辽 rows unchanged', () => {
    const loaded = loadBorrowWindows();
    expect(loaded.issues).toEqual([]);
    const r94 = loaded.items.filter((r) => r.tr === 'TR-94');
    expect(
      r94.map((r) => [r.regimeIds, r.donorRegimeId, r.windows, r.label, r.tanYear, r.pieceIds]),
    ).toEqual([
      [
        [LIAO],
        undefined,
        [
          { from: 911, to: 999 },
          { from: 1001, to: 1039 },
          { from: 1041, to: 1079 },
          { from: 1081, to: 1099 },
        ],
        '邻年近似、借 1111 谭图',
        1111,
        undefined,
      ],
    ]);
    const rows = loadBorrowEntryYears().items.filter((e) => e.regimeId === LIAO);
    expect(rows).toHaveLength(7);
    expect(rows.map((e) => [e.pieceId, e.tr, e.from, e.to])).toEqual([
      [P('m0517-shangjing'), 'TR-74', 918, 1117],
      [P('m0518-shangjing'), 'TR-74', 918, 1117],
      [P('m0519-dongjing'), 'TR-74', 928, 1114],
      [P('m0518-dongjing'), 'TR-74', 928, 1114],
      [P('m0516-zhongjing'), 'TR-74', 911, 1116],
      [P('m051b-xijing'), 'TR-74', 938, 1122],
      [P('m051b-nanjing'), 'TR-74', 938, 1122],
    ]);
    expect(loadBorrowEntryYears().items).toHaveLength(761);
    const trsAt = (y: number) =>
      loaded.items
        .filter((r) => r.regimeIds.includes(LIAO))
        .filter((r) => (r.windows ?? []).some((w) => w.from <= y && y <= w.to))
        .map((r) => r.tr);
    expect([907, 910, 911, 999, 1000, 1001, 1099, 1100, 1101, 1114, 1115, 1122].map(trsAt)).toEqual(
      [
        [],
        [],
        ['TR-94'],
        ['TR-94'],
        [],
        ['TR-94'],
        ['TR-94'],
        [],
        ['TR-57'],
        ['TR-58'],
        ['TR-74'],
        [],
      ],
    );
  });
});

describe('@m1 TR-68 南宋 1225–1233（嘉定战后至端平入洛前，白名单 + 逐面出年）', () => {
  const SS = 'regime:southern-song';
  const JIN = 'regime:jin';

  it('@m1 shipped TR-68: one 南宋 rule 1225–1233, no new rows, 24 exit years with frozen toCites', () => {
    const loaded = loadBorrowWindows();
    expect(loaded.issues).toEqual([]);
    const r68 = loaded.items.filter((r) => r.tr === 'TR-68');
    expect(r68.map((r) => [r.regimeIds, r.donorRegimeId, r.windows, r.label, r.tanYear])).toEqual([
      [[SS], SONG, [{ from: 1225, to: 1233 }], '近似、借 1111 谭图北宋面（南宋存地）', 1111],
    ]);
    const note = r68[0]!.note;
    for (const q of [
      '遣樞密判官移剌蒲阿率兵至光州，榜諭宋界軍民更不南伐',
      '是月，金人迫西和州，尋引兵還',
      '史嵩之露佈告金亡',
      '以趙範爲京河關陝宣撫使、知開封府、東京留守',
      '大元兵破關外諸隘，四川制置鄭損棄三關',
      '大元兵破蜀口諸郡',
      '大元進兵嶢峰關，由金州而東',
      '詔德安三關使彭哲，去年十月北兵至，棄關遁',
    ])
      expect(note).toContain(q);
    const entries = loadBorrowEntryYears().items;
    expect(entries).toHaveLength(761);
    expect(entries.filter((e) => e.tr === 'TR-68')).toEqual([]);
    const frozen = loadFrozenWikisourcePages();
    expect(frozen.get('宋史\u0000卷040')).toBe(7908413);
    expect(frozen.get('宋史\u0000卷041')).toBe(2602329);
    expect(frozen.get('金史\u0000卷16')).toBe(2432683);
    expect(frozen.get('金史\u0000卷17')).toBe(2432675);
    // 出年依据：每行 toCite 只引这几句（去 -{x}- 后逐字核过），且页已冻结。
    const quotes = new Map([
      ['金史|卷17|移剌蒲阿及宋人戰於光州，獲馬數千', 1225],
      ['宋史|卷040|京東總管李全自楚州、忠義總轄季先自漣水軍各引兵來援', 1225],
      ['宋史|卷041|大元兵破關外諸隘，四川制置鄭損棄三關', 1227],
      ['宋史|卷041|李全之叛，淮東提刑司檢法吳澄等出泰州城謁賊', 1230],
      ['宋史|卷041|大元兵破蜀口諸郡', 1231],
      ['宋史|卷041|近歲北兵再入利、閬，迫近順慶', 1231],
      ['金史|卷17|大元進兵嶢峰關，由金州而東', 1231],
      ['宋史|卷041|詔德安三關使彭哲，去年十月北兵至，棄關遁', 1233],
    ]);
    // TR-70 另加 2 面（to 1235）、TR-71 另加核心区 89 面（to 1258–1278），见下两个 describe；TR-68 本身恰 24 面。
    // TR-72 另加金 116 行（to 1211–1234，金行，不属本窗；归德、宿、单 3 行不带 to）；TR-74 另加辽 7 行（to 1115–1122）。
    // TR-83 另加金借辽面 5 行（tr TR-82，to 1161–1214）。
    expect(entries.filter((e) => e.to !== undefined)).toHaveLength(243);
    expect(
      entries.filter((e) => e.to !== undefined && e.regimeId === JIN && e.tr !== 'TR-82'),
    ).toHaveLength(116);
    const withTo = entries.filter((e) => e.regimeId === SS && e.to !== undefined && e.to <= 1233);
    expect(withTo).toHaveLength(24);
    for (const e of withTo) {
      const c = e.toCite!;
      expect({ id: e.pieceId, to: quotes.get(`${c.book}|${c.page}|${c.quote}`) }).toEqual({
        id: e.pieceId,
        to: e.to,
      });
      expect(frozen.get(`${c.book}\u0000${c.page}`)).toBe(c.revid);
      expect(e.to! >= 1225 && e.to! <= 1233).toBe(true);
      expect(e.note).toContain('TR-68');
    }
    const rules = allBorrowRules();
    expect(rules.issues).toEqual([]);
    expect(
      checkBorrowEntryYears(
        loadTerritoryPieces(ROOT_DIR).items,
        rules.rules,
        rules.entries,
        frozen,
      ),
    ).toEqual([]);
    // 南宋各窗按起年排序后两两不重叠；1278 起不在任何窗内（1217–1224 只在 TR-72 窗，1234–1235 只在 TR-70 窗，1236–1277 只在 TR-71 窗）。
    const ws = loaded.items
      .filter((r) => r.regimeIds.includes(SS))
      .flatMap((r) => r.windows ?? [])
      .map((w) => [w.from, w.to] as const)
      .sort((a, b) => a[0] - b[0]);
    for (let i = 1; i < ws.length; i++) expect(ws[i]![0]).toBeGreaterThan(ws[i - 1]![1]);
    for (const y of [1217, 1220, 1224])
      expect(
        loaded.items
          .filter((r) => r.regimeIds.includes(SS))
          .filter((r) => (r.windows ?? []).some((w) => w.from <= y && y <= w.to))
          .map((r) => r.tr),
      ).toEqual(['TR-72']);
    for (const y of [1278, 1279])
      expect({ y, inWindow: ws.some(([f, t]) => f <= y && y <= t) }).toEqual({
        y,
        inWindow: false,
      });
    for (const y of [1234, 1235])
      expect(
        loaded.items
          .filter((r) => r.regimeIds.includes(SS))
          .filter((r) => (r.windows ?? []).some((w) => w.from <= y && y <= w.to))
          .map((r) => r.tr),
      ).toEqual(['TR-70']);
    // 金不受 TR-68 影响：金行出年只来自 TR-72（note 标 TR-72），无 TR-68 规则。
    for (const e of entries.filter((x) => x.regimeId === JIN && x.tr !== 'TR-82'))
      expect([e.pieceId, e.note.includes('TR-68'), e.note.includes('TR-72')]).toEqual([
        e.pieceId,
        false,
        true,
      ]);
    expect(r68.some((r) => r.regimeIds.includes(JIN))).toBe(false);
  });

  it('@m1 TR-68 fixture: exit year ends a face inside the window; earlier windows untouched; T5 needs the split', () => {
    const LIVES = [...REGIMES, { id: SS, name: '南宋', start: 1127, end: 1279 }];
    const lives = regimeLives(LIVES as never);
    const rule = (from: number, to: number, tr: string): KeyYearBorrow => ({
      tanYear: 1111,
      windows: [{ from, to }],
      regimeIds: [SS],
      donorRegimeId: SONG,
      label: 'fx',
      note: 'fx',
      tr,
    });
    const cite = { book: '宋史', page: '卷041', revid: 2602329, quote: '大元兵破蜀口諸郡' };
    const row = (pieceId: string, to?: number): BorrowEntryYear => ({
      tanYear: 1111,
      regimeId: SS,
      pieceId,
      from: 1142,
      tr: 'TR-62',
      cite: { book: '宋史', page: '卷029', revid: 1, quote: 'fx' },
      ...(to === undefined ? {} : { to, toCite: cite }),
      note: '',
      path: '$',
    });
    const borrows = attachEntryYears(
      [rule(1209, 1216, 'TR-65'), rule(1225, 1233, 'TR-68')],
      [row('piece:song-tan-a', 1231), row('piece:song-tan-b')],
    );
    const fs = buildBorrowFeatures(fixturePieces(), lives, RANGE, borrows);
    expect(fs.map((f) => [f.properties.id, f.properties.y0, f.properties.y1]).sort()).toEqual([
      ['piece:song-tan-a', 1209, 1217],
      ['piece:song-tan-a', 1225, 1231],
      ['piece:song-tan-b', 1209, 1217],
      ['piece:song-tan-b', 1225, 1234],
    ]);
    // 出年设在窗首：该面整窗不画，前窗不变。
    const atStart = buildBorrowFeatures(
      fixturePieces(),
      lives,
      RANGE,
      attachEntryYears(
        [rule(1209, 1216, 'TR-65'), rule(1225, 1233, 'TR-68')],
        [row('piece:song-tan-a', 1225)],
      ),
    );
    expect(atStart.map((f) => [f.properties.id, f.properties.y0, f.properties.y1])).toEqual([
      ['piece:song-tan-a', 1209, 1217],
    ]);
    const loc = <T>(value: T, file = 'fx') => ({ value, file, path: '$' });
    const regimes = LIVES.map((r) => loc(r as Record<string, unknown>));
    const pieces = fixturePieces().map((value) => loc(value, 'pieces.geojson'));
    const t5 = (missing: { regimeId: string; from: number; to: number }[]) =>
      checkTerritory(
        { regimes, pieces, missing: missing.map((m) => loc(m, 'missing.yaml')) },
        RANGE,
        { buildKind: 'release', borrows },
      )
        .filter((i) => i.level === 'error' && /既有 piece 或借图又标了 missing/.test(i.message))
        .map((i) => i.message);
    expect(t5([{ regimeId: SS, from: 1217, to: 1279 }])).toEqual([
      '政权 regime:southern-song 在 1225–1233 年既有 piece 或借图又标了 missing',
    ]);
    expect(
      t5([
        { regimeId: SS, from: 1217, to: 1224 },
        { regimeId: SS, from: 1234, to: 1279 },
      ]),
    ).toEqual([]);
  });
});

describe('@m1 TR-70 南宋 1234–1235（金亡后至宋蒙战争全面展开前，白名单 + 逐面出年）', () => {
  const SS = 'regime:southern-song';

  it('@m1 shipped TR-70: one 南宋 rule 1234–1235, no new rows, 襄 / 郢 exit 1235 with a frozen toCite', () => {
    const loaded = loadBorrowWindows();
    expect(loaded.issues).toEqual([]);
    const r70 = loaded.items.filter((r) => r.tr === 'TR-70');
    expect(r70.map((r) => [r.regimeIds, r.donorRegimeId, r.windows, r.label, r.tanYear])).toEqual([
      [[SS], SONG, [{ from: 1234, to: 1235 }], '近似、借 1111 谭图北宋面（南宋存地）', 1111],
    ]);
    const note = r70[0]!.note;
    for (const q of [
      '史嵩之露佈告金亡',
      '以趙範爲京河關陝宣撫使、知開封府、東京留守',
      '曲出圍棗陽，拔之，遂徇襄、鄧，入郢，虜人民牛馬數萬而還',
      '大元兵連攻洪山',
      '是月，襄陽北軍主將王旻、李伯淵焚城郭倉庫，相繼降北',
      '闊端率汪世顯等入蜀，取宋關外數州',
      '冬十月，闊端入成都',
    ])
      expect(note).toContain(q);
    const entries = loadBorrowEntryYears().items;
    expect(entries).toHaveLength(761);
    expect(entries.filter((e) => e.tr === 'TR-70')).toEqual([]);
    const frozen = loadFrozenWikisourcePages();
    expect(frozen.get('宋史\u0000卷041')).toBe(2602329);
    expect(frozen.get('宋史\u0000卷042')).toBe(7908414);
    expect(frozen.get('元史\u0000卷002')).toBe(2259384);
    // TR-72 起金蔡州 to 1234 也落在此区间，由 TR-72 用例核；这里只核南宋行。
    const late = entries.filter(
      (e) => e.regimeId === SS && e.to !== undefined && e.to > 1233 && e.to <= 1235,
    );
    expect(late.map((e) => [e.pieceId, e.from, e.to, e.toCite, e.note.includes('TR-70')])).toEqual(
      ['jxn-xiangzhou', 'jxn-yingzhou-jingxi'].map((id) => [
        `piece:northern-song-tan-${id}-1111`,
        1134, // TR-80：绍兴四年岳飞复襄、郢，from 1142 → 1134
        1235,
        {
          book: '元史',
          page: '卷002',
          revid: 2259384,
          quote: '曲出圍棗陽，拔之，遂徇襄、鄧，入郢',
        },
        true,
      ]),
    );
    const rules = allBorrowRules();
    expect(rules.issues).toEqual([]);
    expect(
      checkBorrowEntryYears(
        loadTerritoryPieces(ROOT_DIR).items,
        rules.rules,
        rules.entries,
        frozen,
      ),
    ).toEqual([]);
  });
});

describe('@m1 TR-71 南宋 1236–1277（宋蒙战争期只画核心区 89 面，逐面出年）', () => {
  const SS = 'regime:southern-song';
  const full = (s: string) => `piece:northern-song-tan-${s}-1111`;

  it('@m1 shipped TR-71: one 南宋 rule with 89 core pieceIds, two windows, 89 exit years with frozen toCites', () => {
    const loaded = loadBorrowWindows();
    expect(loaded.issues).toEqual([]);
    const r71 = loaded.items.filter((r) => r.tr === 'TR-71');
    expect(r71.map((r) => [r.regimeIds, r.donorRegimeId, r.windows, r.label, r.tanYear])).toEqual([
      [
        [SS],
        SONG,
        [
          { from: 1236, to: 1274 },
          { from: 1275, to: 1277 },
        ],
        '近似、借 1111 谭图北宋面（南宋核心区）',
        1111,
      ],
    ]);
    expect(r71[0]!.pieceIds).toEqual(Object.keys(TR71_EXITS).map(full));
    // 池州不在子集内；川蜀、京西、淮南、荆湖北诸面一律不在。
    expect(r71[0]!.pieceIds).not.toContain(full('jn-chizhou'));
    expect(r71[0]!.pieceIds!.filter((id) => /-(sc|sc\d|jxn|jxb|hn|hb|jhb)-/.test(id))).toEqual([]);
    const note = r71[0]!.note;
    for (const q of [
      '援安慶、池州有功',
      '詔全、嶽、永、衡、柳、象、瑞、興國、南康、隆興、江州、臨江、潭州諸縣經兵',
      '大元兵破瑞州、臨江軍城，興國、壽昌、洪、撫、全、永、衡諸郡民皆被兵',
      '詔知賓州呂振龍，知象州奚必勝，兵至聞風先遁',
      '兀良合帶略地諸蠻，由交趾歷邕、桂，抵潭州',
      '蹴貴州，蹂象州，入靜江府',
      '廣南劉雄飛奏橫山之功',
    ])
      expect(note).toContain(q);
    const entries = loadBorrowEntryYears().items;
    expect(entries).toHaveLength(761);
    expect(entries.filter((e) => e.tr === 'TR-71')).toEqual([]);
    const frozen = loadFrozenWikisourcePages();
    expect(frozen.get('宋史\u0000卷044')).toBe(2307562);
    expect(frozen.get('宋史\u0000卷045')).toBe(2612807);
    expect(frozen.get('宋史\u0000卷047')).toBe(2642866);
    expect(frozen.get('元史\u0000卷004')).toBe(2201383);
    expect(frozen.get('元史\u0000卷008')).toBe(2307786);
    expect(frozen.get('元史\u0000卷009')).toBe(1812917);
    expect(frozen.get('元史\u0000卷010')).toBe(2307785);
    expect(frozen.get('元史\u0000卷059')).toBe(2027255);
    expect(frozen.get('元史\u0000卷060')).toBe(2258446);
    expect(frozen.get('元史\u0000卷062')).toBe(2024346);
    expect(frozen.get('元史\u0000卷063')).toBe(2482963);
    expect(frozen.get('元史\u0000卷121')).toBe(2190209);
    // 出年依据：每行 toCite 只引这几句（去 -{x}- 后逐字核过），一句只对应一个出年，且页已冻结。
    const quotes = new Map<string, number>([
      ['元史|卷121|戊午，引兵入宋境，其地炎瘴，軍士皆病，遇敵少却', 1258],
      ['元史|卷004|兀良合帶略地諸蠻，由交趾歷邕、桂，抵潭州', 1259],
      ['元史|卷121|蹴貴州，蹂象州，入靜江府', 1259],
      ['宋史|卷044|詔知賓州呂振龍，知象州奚必勝，兵至聞風先遁', 1259],
      ['宋史|卷045|大元兵破瑞州、臨江軍城，興國、壽昌、洪、撫、全、永、衡諸郡民皆被兵', 1259],
      ['宋史|卷045|六月甲辰朔，知衢州謝塈因寇焚掠常山縣棄城遁', 1264],
      ['宋史|卷045|詔全、嶽、永、衡、柳、象、瑞、興國、南康、隆興、江州、臨江、潭州諸縣經兵', 1259],
      [
        '元史|卷008|丙子，宋權融、宜、欽三州總管岑從毅，沿邊巡檢使、廣西節制軍馬李維屏等，詣雲南行中書省降',
        1275,
      ],
      ['元史|卷008|丙寅，阿剌罕軍次安吉州，宋安撫使趙與可以城降', 1275],
      ['元史|卷008|大軍次建康府，宋沿江制置使趙溍南走', 1275],
      [
        '元史|卷008|敕左丞相伯顏率諸將直趨臨安；右丞阿里海牙取湖南；蒙古萬戶宋都帶，漢軍萬戶武秀、張榮實、李恒，兵部尚書呂師夔行都元帥府，取江西',
        1275,
      ],
      ['元史|卷063|宋仍為邵州，又升寶慶府。元至元十二年，立安撫司', 1275],
      ['宋史|卷047|丙戌，知廣德軍令狐概以城降', 1275],
      ['宋史|卷047|將兵入衛臨安，道饒州，復取之', 1275],
      ['宋史|卷047|沿江制置大使趙溍、知鎮江府洪起畏、知寧國府趙與可、知隆興府吳益皆棄城遁', 1275],
      ['宋史|卷047|知常州趙與鑒聞兵至遁，常民錢訔以城降', 1275],
      ['宋史|卷047|知平江府潛說友、通判胡玉、林鏜以城降', 1275],
      ['宋史|卷047|知無爲軍劉權、知太平州孟之縉皆以城降', 1275],
      ['元史|卷009|乙酉，贛、吉、袁、南安四郡內附', 1276],
      ['元史|卷009|瑞安府仍為溫州', 1276],
      ['元史|卷062|宋改南恩州。元至元十三年置南恩路總管府', 1276],
      ['元史|卷062|宋改梅州。元至元十三年歸附', 1276],
      ['元史|卷062|宋為博羅郡。元至元十三年，立總管府', 1276],
      ['元史|卷062|後復為封州。元至元十三年歸附', 1276],
      ['宋史|卷047|大元使者入臨安府，封府庫', 1276],
      ['宋史|卷047|大軍圍韶州，守將劉自立以城降', 1276],
      ['宋史|卷047|己巳，嘉興守劉漢傑以城降', 1276],
      ['宋史|卷047|平章阿里海牙破嚴關，馬暨退保靜江府', 1276],
      ['宋史|卷047|廣東經略使徐直諒遣梁雄飛請降于隆興帥府', 1276],
      ['宋史|卷047|戊子，知建德軍方回、知婺州劉怡、知處州梁椅、知台州楊必大皆降', 1276],
      ['宋史|卷047|戊辰，蒲壽庚及知泉州田真子以城降', 1276],
      ['宋史|卷047|是月，福、興化皆降', 1276],
      ['宋史|卷047|英德守臣淩彌堅、徐夢得等亦降', 1276],
      ['宋史|卷047|趙溍遣曾逢龍就熊飛禦大軍于南雄，逢龍戰死', 1276],
      ['宋史|卷047|阿刺罕兵至建寧府，執守臣趙崇釠，知邵武軍趙時賞、知南劍州王積翁皆棄城去', 1276],
      ['元史|卷009|丙申，廣南東路廣、連、韶、德慶、惠、潮、南雄、英德等郡皆內附', 1277],
      ['元史|卷009|壬寅，廣東肇慶府新封等州皆來降', 1277],
      ['宋史|卷047|戊申，知潮州馬發及其通判戚繼祖降', 1277],
      ['宋史|卷047|正月，大軍破汀關', 1277],
      ['元史|卷010|乙巳，廣南西道宣慰司遣管軍總管崔永、千戶劉潭、王德用招降雷、化、高三州', 1278],
      ['元史|卷010|南寧、吉（瑞）〔陽〕、萬安三郡內附', 1278],
      ['元史|卷063|元至元十五年，平章政事阿里海牙南征海外四州', 1278],
    ]);
    const late = entries.filter((e) => e.to !== undefined && e.to > 1235);
    expect(late).toHaveLength(89);
    expect(
      Object.fromEntries(
        late.map((e) => [
          e.pieceId.replace('piece:northern-song-tan-', '').replace(/-1111$/, ''),
          e.to,
        ]),
      ),
    ).toEqual(TR71_EXITS);
    // 无本州确年、按该路元军最早进入年退出的 22 面，note 标「按路推定」；其余 67 面不标。
    expect(
      late
        .filter((e) => e.note.includes('TR-71（按路推定）：'))
        .map((e) => e.pieceId.replace('piece:northern-song-tan-', '').replace(/-1111$/, ''))
        .sort(),
    ).toEqual(
      [
        'lz-yuezhou',
        'lz-mingzhou',
        'jn-shezhou',
        'jn-xinzhou-jiangdong',
        'jn-jianchang',
        'jh-daozhou',
        'jh-chenzhou',
        'jh-guiyang',
        'jh-wugang',
        'gn-lian',
        'gn-hui',
        'gn-xin',
        'gn-he',
        'gn-rong',
        'gn-zhao',
        'gn-wu',
        'gn-teng',
        'gn-xunz',
        'gn-heng',
        'gn-yulin',
        'gn-lianz',
        'fj-zhangzhou',
      ].sort(),
    );
    expect(late.filter((e) => e.note.includes('按路推定'))).toHaveLength(22);
    for (const e of late) {
      const c = e.toCite!;
      expect({ id: e.pieceId, to: quotes.get(`${c.book}|${c.page}|${c.quote}`) }).toEqual({
        id: e.pieceId,
        to: e.to,
      });
      expect(frozen.get(`${c.book}\u0000${c.page}`)).toBe(c.revid);
      expect([e.regimeId, e.from, e.tr, e.note.includes('TR-71')]).toEqual([
        SS,
        1127,
        'TR-61',
        true,
      ]);
    }
    const rules = allBorrowRules();
    expect(rules.issues).toEqual([]);
    expect(
      checkBorrowEntryYears(
        loadTerritoryPieces(ROOT_DIR).items,
        rules.rules,
        rules.entries,
        frozen,
      ),
    ).toEqual([]);
    // 1236–1277 只在 TR-71 窗；1278–1279 不在任何窗。
    for (const y of [1236, 1258, 1259, 1274, 1275, 1277])
      expect({
        y,
        trs: loaded.items
          .filter((r) => r.regimeIds.includes(SS))
          .filter((r) => (r.windows ?? []).some((w) => w.from <= y && y <= w.to))
          .map((r) => r.tr),
      }).toEqual({ y, trs: ['TR-71'] });
  });

  it('@m1 TR-71 fixture: pieceIds limits one cross-regime rule to a subset; other rules still draw the whole whitelist', () => {
    const LIVES = [...REGIMES, { id: SS, name: '南宋', start: 1127, end: 1279 }];
    const lives = regimeLives(LIVES as never);
    const rule = (from: number, to: number, tr: string, pieceIds?: string[]): KeyYearBorrow => ({
      tanYear: 1111,
      windows: [{ from, to }],
      regimeIds: [SS],
      donorRegimeId: SONG,
      ...(pieceIds === undefined ? {} : { pieceIds }),
      label: 'fx',
      note: 'fx',
      tr,
    });
    const cite = { book: '宋史', page: '卷045', revid: 2612807, quote: 'fx' };
    const row = (pieceId: string, to?: number): BorrowEntryYear => ({
      tanYear: 1111,
      regimeId: SS,
      pieceId,
      from: 1127,
      tr: 'TR-61',
      cite: { book: '宋史', page: '卷085', revid: 1, quote: 'fx' },
      ...(to === undefined ? {} : { to, toCite: cite }),
      note: '',
      path: '$',
    });
    const borrows = attachEntryYears(
      [rule(1234, 1235, 'TR-70'), rule(1236, 1277, 'TR-71', ['piece:song-tan-a'])],
      [row('piece:song-tan-a', 1259), row('piece:song-tan-b')],
    );
    expect(borrows[1]!.entryYears).toEqual({ 'piece:song-tan-a': 1127 });
    expect(borrows[1]!.exitYears).toEqual({ 'piece:song-tan-a': 1259 });
    const fs = buildBorrowFeatures(fixturePieces(), lives, RANGE, borrows);
    expect(fs.map((f) => [f.properties.id, f.properties.y0, f.properties.y1]).sort()).toEqual([
      ['piece:song-tan-a', 1234, 1236],
      ['piece:song-tan-a', 1236, 1259],
      ['piece:song-tan-b', 1234, 1236],
    ]);
    // 子集为空 / 重复 / 未登记 / 同政权规则：校验报错，且不静默放行。
    const bad = [
      rule(1236, 1277, 'TR-71', []),
      rule(1236, 1277, 'TR-71', ['piece:song-tan-a', 'piece:song-tan-a']),
      rule(1236, 1277, 'TR-71', ['piece:song-tan-x']),
      {
        tanYear: 1111,
        windows: [{ from: 1236, to: 1277 }],
        regimeIds: [SS],
        pieceIds: ['piece:song-tan-a'],
        label: 'fx',
        note: 'fx',
        tr: 'TR-71',
      },
    ];
    expect(
      checkBorrowPieceIds(bad, [row('piece:song-tan-a')]).map((i) => [i.path, i.message]),
    ).toEqual([
      ['$[0].pieceIds', 'pieceIds 不得为空列表（TR-71）'],
      ['$[1].pieceIds', 'pieceIds 重复：piece:song-tan-a（TR-71）'],
      ['$[2].pieceIds', 'pieceIds 里的 piece:song-tan-x 未在入境年表为该规则政权登记（TR-71）'],
      ['$[3].pieceIds', 'pieceIds 只用于跨政权规则（须设 donorRegimeId）（TR-71）'],
    ]);
    expect(
      checkBorrowPieceIds(
        [rule(1236, 1277, 'TR-71', ['piece:song-tan-a'])],
        [row('piece:song-tan-a')],
      ),
    ).toEqual([]);
  });

  it('@m1 TR-71 loader: pieceIds must be a list of strings', () => {
    const root = mkdtempSync(join(tmpdir(), 'china-history-map-tr71-'));
    try {
      const file = join(root, 'data-src', 'regimes', 'territory', 'borrow-windows.yaml');
      mkdirSync(dirname(file), { recursive: true });
      const head =
        '- tanYear: 1111\n  label: fx\n  tr: TR-71\n  donorRegimeId: regime:northern-song\n  regimeIds: [regime:southern-song]\n  windows:\n    - { from: 1236, to: 1274 }\n';
      writeFileSync(file, `${head}  pieceIds: [piece:a, piece:b]\n`);
      expect(loadBorrowWindows(root).items.map((r) => r.pieceIds)).toEqual([
        ['piece:a', 'piece:b'],
      ]);
      writeFileSync(file, `${head}  pieceIds: piece:a\n`);
      expect(loadBorrowWindows(root).items).toEqual([]);
      expect(loadBorrowWindows(root).issues).toHaveLength(1);
      writeFileSync(file, `${head}  pieceIds: [1]\n`);
      expect(loadBorrowWindows(root).items).toEqual([]);
      expect(loadBorrowWindows(root).issues).toHaveLength(1);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe('@m1 TR-72 金 1211–1233 逐面首次失守、南宋 1217–1224 只画整窗在宋手之面', () => {
  const SS = 'regime:southern-song';
  const JIN = 'regime:jin';
  const full = (s: string) => `piece:northern-song-tan-${s}-1111`;
  const short = (id: string) => id.replace('piece:northern-song-tan-', '').replace(/-1111$/, '');

  it('@m1 shipped TR-72: 南宋 rule = whitelist minus 14 changed-hands faces (pieceIds) for 1217–1224; 金 rule 1211–1233 with 116 frozen exit years', () => {
    const loaded = loadBorrowWindows();
    expect(loaded.issues).toEqual([]);
    const r72 = loaded.items.filter((r) => r.tr === 'TR-72');
    expect(r72.map((r) => [r.regimeIds, r.donorRegimeId, r.windows, r.label, r.tanYear])).toEqual([
      [[SS], SONG, [{ from: 1217, to: 1224 }], '近似、借 1111 谭图北宋面（南宋存地）', 1111],
      [[JIN], SONG, [{ from: 1211, to: 1233 }], '近似、借 1111 谭图北宋面（金地）', 1111],
    ]);
    expect(r72[1]!.pieceIds).toBeUndefined();
    const entries = loadBorrowEntryYears().items;
    expect(entries).toHaveLength(761);
    expect(entries.filter((e) => e.tr === 'TR-72')).toEqual([]);
    // 南宋子集：白名单 183 面按表序减去 15 面，恰 168 面（巴州守臣弃城即弃守，不画）。
    const ssRows = entries.filter((e) => e.regimeId === SS).map((e) => e.pieceId);
    expect(ssRows).toHaveLength(183);
    expect(TR72_SS_OUT).toHaveLength(15);
    expect(TR72_SS_OUT).toContain('sc8-bazhou-huacheng');
    for (const s of TR72_SS_OUT) expect(ssRows).toContain(full(s));
    expect(r72[0]!.pieceIds).toEqual(ssRows.filter((id) => !TR72_SS_OUT.includes(short(id))));
    expect(r72[0]!.pieceIds).toHaveLength(168);
    // 南宋出年最早 1225（TR-68），本窗内无面退出。
    expect(
      entries.filter((e) => e.regimeId === SS && e.to !== undefined).every((e) => e.to! >= 1225),
    ).toBe(true);
    for (const q of [
      '夏四月丁未朔，金人犯光州中渡鎮，執榷場官盛允升殺之',
      '庚午，迫黃牛堡，統制劉雄棄大散關遁，金人據之',
      '戊申，金人圍隨州、棗陽軍，遊騎至漢上，均州守臣應謙之棄城走',
      '丙申，劉昌祖焚西和州遁，守臣楊克家棄城去',
      '戊戌，金人破西和州',
      '夏四月甲辰，劉昌祖焚成州遁，守臣羅仲甲棄城去',
      '階州守臣侯頤棄城去',
      '甲午，破鳳州，守臣雷雲棄城去，金人夷其城',
      '二月戊戌朔，金人破光山縣',
      '丁未，金人破興元府',
      '辛亥，金人破大安軍，守臣李文子棄城去',
      '金人犯洋州，守臣蔡晉卿遣兵拒之，不克，洋州破',
      '丁亥，金人破黃州，淮西提刑、知州事何大節棄城遁死',
      '己亥，金人陷蘄州，知州事李誠之及其家人、官屬皆死之',
      '乙亥，興元軍士權興等作亂，犯巴州，守臣秦季槱棄城去',
      '夏四月庚午，張福入利州，四川制置使聶子述遁',
      '張福入遂寧府，焚其城',
      '丁丑，張福掠閬州，丁亥，掠果州',
      '戊午，福入普州，守臣張已之棄城遁',
      '金人遂分兵自光州犯黃州之麻城，自濠州犯和州之石磧，自盱眙軍犯滁州之全椒、來安及揚州之天長、真州之六合',
      '是月，金人迫西和州，尋引兵還',
    ])
      expect(r72[0]!.note).toContain(q);
    for (const q of [
      '四月，我大元太祖法天啟運驛武皇帝來征',
      '皆歸大元',
      '復命木華黎攻密州，屠之',
      '六月，夏人犯保安州，殺刺史，犯慶陽府，殺同知府事',
      '是歲，河北郡縣盡拔，唯中都、通、順、真定、清、沃、大名、東平、德、邳、海州十一城不下',
      '時山東、河北諸郡失守，惟真定、清、沃、大名、東平、徐、邳、海數城僅存而已',
      '九月乙亥，下太原府',
      '遂下商、虢、嵩、汝、陝、洛、許、鄭、陳、亳、潁、壽、睢、永等州',
      '遂遣送二相所佩虎符詣速不泬納款',
      '南面守者棄門，大軍入，與城中軍巷戰，城中軍不能禦',
    ])
      expect(r72[1]!.note).toContain(q);
    const frozen = loadFrozenWikisourcePages();
    expect(frozen.get('宋史\u0000卷040')).toBe(7908413);
    expect(frozen.get('元史\u0000卷001')).toBe(2259382);
    expect(frozen.get('金史\u0000卷13')).toBe(2432650);
    expect(frozen.get('金史\u0000卷14')).toBe(2432741);
    expect(frozen.get('金史\u0000卷15')).toBe(2432740);
    expect(frozen.get('金史\u0000卷16')).toBe(2432683);
    expect(frozen.get('金史\u0000卷17')).toBe(2432675);
    expect(frozen.get('金史\u0000卷18')).toBe(2432702);
    expect(frozen.get('金史\u0000卷115')).toBe(2432652);
    expect(frozen.get('元史\u0000卷002')).toBe(2259384);
    // 金出年依据：每行 toCite 只引这几句（去 -{x}- 后逐字核过），一句只对应一个出年，且页已冻结；
    // 只收州城被攻破、降附或弃守之句（兵至、围攻、掠、犯、遇、「抵…而還」不收）。
    const quotes = new Map<string, number>([
      ['金史|卷13|南至清、滄，由臨潢過遼河，西南至忻、代，皆歸大元', 1211],
      [
        '元史|卷001|取保、遂、安肅、安定、邢、洺、磁、相、衞、輝、懷、孟，掠澤、潞、遼、沁、平陽、太原、吉、隰，拔汾、石、嵐、忻、代、武等州而還',
        1213,
      ],
      [
        '元史|卷001|取雄、霸、莫、安、河間、滄、景、獻、深、祁、蠡、冀、恩、濮、開、滑、博、濟、泰安、濟南、濱、棣、益都、淄、濰、登、萊、沂等郡',
        1213,
      ],
      ['元史|卷001|復命木華黎攻密州，屠之', 1213],
      ['金史|卷14|乙未，大元兵徇懷州，沁南軍節度使宋扆死之', 1214],
      ['金史|卷14|辛未，大元兵徇彰德府，知府事黃摑九住死之', 1214],
      ['金史|卷14|丙午，夏人陷臨洮', 1215],
      ['金史|卷14|庚午，大元兵收曹州', 1216],
      ['元史|卷001|拔汝州等郡', 1216],
      ['元史|卷001|冬，克大名府', 1217],
      ['金史|卷15|九月乙亥，下太原府', 1218],
      ['金史|卷15|癸丑，下平陽', 1218],
      ['金史|卷15|大元兵收潞州', 1218],
      ['金史|卷15|戊辰，大元兵收隰州', 1218],
      ['金史|卷15|甲寅，權平定州刺史范鐸以棄城伏誅', 1218],
      ['元史|卷001|木華黎自西京入河東，克太原、平陽及忻、代、澤、潞、汾、霍等州', 1218],
      ['元史|卷001|秋，木華黎克岢、嵐、吉、隰等州', 1219],
      ['元史|卷001|進攻絳州，拔其城，屠之', 1219],
      ['元史|卷001|木華黎徇地至真定，武仙出降', 1220],
      ['元史|卷001|木華黎出河西，克葭、綏德、保安、鄜、坊、丹等州', 1221],
      ['元史|卷001|木華黎出河西，克葭、綏德、保安、鄜、坊、丹等州，進攻延安，不下', 1221],
      ['元史|卷001|金東平行省事忙古棄城遁', 1221],
      ['金史|卷16|十二月辛亥朔，以大元兵下潼關、京兆', 1221],
      ['元史|卷001|冬十月，金河中府來附', 1222],
      ['金史|卷16|十一月丁未，大元兵徇同州，定國軍節度使李復亨、同知定國軍節度使訛可皆自盡', 1222],
      ['元史|卷001|木華黎軍克乾、涇、邠、原等州，攻鳳翔不下', 1222],
      ['金史|卷17|大元兵平德順府', 1227],
      ['元史|卷001|三月，破洮、河、西寧二州', 1227],
      ['金史|卷17|大元兵平鳳翔府', 1231],
      ['元史|卷002|三年辛卯春二月，克鳳翔，攻洛陽、河中諸城，下之', 1231],
      ['金史|卷17|大元兵薄鄭州，與白坡兵合，屯軍元帥馬伯堅以城降', 1232],
      ['元史|卷002|遂下商、虢、嵩、汝、陝、洛、許、鄭、陳、亳、潁、壽、睢、永等州', 1232],
      ['金史|卷17|丁巳，封仙據徐州', 1232],
      ['金史|卷115|遂遣送二相所佩虎符詣速不泬納款', 1233],
      [
        '金史|卷18|乙酉，大元召宋兵攻唐州，元帥右監軍烏古論黑漢死于戰，主帥蒲察某為部曲兵所食',
        1233,
      ],
      ['金史|卷18|南面守者棄門，大軍入，與城中軍巷戰，城中軍不能禦', 1234],
      ['金史|卷12|甲申，宋人入漣水縣', 1205],
    ]);
    const jin = entries.filter((e) => e.regimeId === JIN && e.tr !== 'TR-82');
    expect(jin).toHaveLength(119);
    expect(
      Object.fromEntries(
        jin.filter((e) => e.to !== undefined).map((e) => [short(e.pieceId), e.to]),
      ),
    ).toEqual(TR72_JIN_EXITS);
    // 归德、宿、单：不设 to、不带 toCite，note 写明窗口内无失守实证。
    const noTo = jin.filter((e) => e.to === undefined);
    expect(noTo.map((e) => short(e.pieceId)).sort()).toEqual([...TR72_JIN_NO_TO].sort());
    for (const e of noTo)
      expect([e.pieceId, e.toCite, e.note.includes('TR-72：不设 to，画至窗口末 1233')]).toEqual([
        e.pieceId,
        undefined,
        true,
      ]);
    for (const e of jin.filter((x) => x.to !== undefined)) {
      const c = e.toCite!;
      expect({ id: e.pieceId, to: quotes.get(`${c.book}|${c.page}|${c.quote}`) }).toEqual({
        id: e.pieceId,
        to: e.to,
      });
      expect(frozen.get(`${c.book}\u0000${c.page}`)).toBe(c.revid);
      expect([e.tr, e.note.includes('TR-72')]).toEqual(['TR-63', true]);
      expect(e.from <= 1142).toBe(true);
    }
    // 金 1127–1141 提前了 40 行 from；其余 79 行仍 1142。
    expect(jin.filter((e) => e.from < 1142)).toHaveLength(40);
    expect(jin.filter((e) => e.from === 1142)).toHaveLength(79);
    // 无本州确年、按该路最早失守实证年退出的 22 面，note 标「TR-72（按路推定）」；其余不标此条。
    expect(
      jin
        .filter((e) => e.note.includes('TR-72（按路推定）：'))
        .map((e) => short(e.pieceId))
        .sort(),
    ).toEqual([...TR72_JIN_BY_ROAD].sort());
    expect(jin.filter((e) => e.note.includes('TR-72（按路推定）'))).toHaveLength(22);
    // 逐年面数（未设 to 的 3 面画至窗口末）：1211 起 8 面、1213 起 46 面……1234 起末面蔡州。
    const left = (y: number) => jin.filter((e) => e.to === undefined || e.to > y).length;
    expect(
      [
        1211, 1212, 1213, 1214, 1215, 1216, 1217, 1218, 1219, 1220, 1221, 1222, 1227, 1231, 1232,
        1233, 1234,
      ].map(left),
    ).toEqual([110, 110, 64, 61, 58, 53, 52, 46, 43, 42, 32, 24, 18, 16, 8, 4, 3]);
    expect(
      jin.filter((e) => e.to !== undefined && e.to > 1233).map((e) => short(e.pieceId)),
    ).toEqual(['jx-caizhou']);
    const rules = allBorrowRules();
    expect(rules.issues).toEqual([]);
    expect(
      checkBorrowEntryYears(
        loadTerritoryPieces(ROOT_DIR).items,
        rules.rules,
        rules.entries,
        frozen,
      ),
    ).toEqual([]);
    // 金 1211–1233、南宋 1217–1224 只在 TR-72 窗；金 1234 不在任何窗。
    const trsAt = (regimeId: string, y: number) =>
      loaded.items
        .filter((r) => r.regimeIds.includes(regimeId))
        .filter((r) => (r.windows ?? []).some((w) => w.from <= y && y <= w.to))
        .map((r) => r.tr);
    // TR-83 金借辽面接续窗 1211–1213 与 TR-72 重合（捐面辽）。
    for (const y of [1211, 1213, 1216, 1222, 1232, 1233])
      expect({ y, trs: trsAt(JIN, y) }).toEqual({
        y,
        trs: y <= 1213 ? ['TR-72', 'TR-83'] : ['TR-72'],
      });
    expect({ y: 1234, trs: trsAt(JIN, 1234) }).toEqual({ y: 1234, trs: [] });
    for (const y of [1217, 1220, 1224])
      expect({ y, trs: trsAt(SS, y) }).toEqual({ y, trs: ['TR-72'] });
  });

  it('@m1 TR-72 fixture: 金 exit years end faces inside the window only; earlier windows untouched; T5 needs the split', () => {
    const LIVES = [...REGIMES, { id: JIN, name: '金', start: 1115, end: 1234 }];
    const lives = regimeLives(LIVES as never);
    const rule = (from: number, to: number, tr: string): KeyYearBorrow => ({
      tanYear: 1111,
      windows: [{ from, to }],
      regimeIds: [JIN],
      donorRegimeId: SONG,
      label: 'fx',
      note: 'fx',
      tr,
    });
    const cite = {
      book: '金史',
      page: '卷18',
      revid: 2432702,
      quote: '南面守者棄門，大軍入，與城中軍巷戰，城中軍不能禦',
    };
    const row = (pieceId: string, to: number): BorrowEntryYear => ({
      tanYear: 1111,
      regimeId: JIN,
      pieceId,
      from: 1142,
      tr: 'TR-63',
      cite: { book: '金史', page: '卷25', revid: 2607110, quote: 'fx' },
      to,
      toCite: cite,
      note: '',
      path: '$',
    });
    const borrows = attachEntryYears(
      [rule(1209, 1210, 'TR-65'), rule(1211, 1233, 'TR-72')],
      [row('piece:song-tan-a', 1211), row('piece:song-tan-b', 1234)],
    );
    const fs = buildBorrowFeatures(fixturePieces(), lives, RANGE, borrows);
    // 出年 1211 = 窗首：该面本窗整窗不画，前窗 1209–1210 不变；出年 1234 = 窗末后一年：画满本窗。
    expect(fs.map((f) => [f.properties.id, f.properties.y0, f.properties.y1]).sort()).toEqual([
      ['piece:song-tan-a', 1209, 1211],
      ['piece:song-tan-b', 1209, 1211],
      ['piece:song-tan-b', 1211, 1234],
    ]);
    const loc = <T>(value: T, file = 'fx') => ({ value, file, path: '$' });
    const regimes = LIVES.map((r) => loc(r as Record<string, unknown>));
    const pieces = fixturePieces().map((value) => loc(value, 'pieces.geojson'));
    const t5 = (missing: { regimeId: string; from: number; to: number }[]) =>
      checkTerritory(
        { regimes, pieces, missing: missing.map((m) => loc(m, 'missing.yaml')) },
        RANGE,
        { buildKind: 'release', borrows },
      )
        .filter((i) => i.level === 'error' && /既有 piece 或借图又标了 missing/.test(i.message))
        .map((i) => i.message);
    // 负例：金仍标 1211–1234 缺 → 与 TR-72 窗双标。
    expect(t5([{ regimeId: JIN, from: 1211, to: 1234 }])).toEqual([
      '政权 regime:jin 在 1211–1233 年既有 piece 或借图又标了 missing',
    ]);
    // 负例：金仍标 1233–1234 缺 → 1233 与 TR-72 窗双标。
    expect(t5([{ regimeId: JIN, from: 1233, to: 1234 }])).toEqual([
      '政权 regime:jin 在 1233–1233 年既有 piece 或借图又标了 missing',
    ]);
    // 正例：只留 1234。
    expect(t5([{ regimeId: JIN, from: 1234, to: 1234 }])).toEqual([]);
  });
});

describe('@m1 TR-75 南宋 / 金 1161–1164（完颜亮南侵至隆兴和议前）与 1206–1208（开禧北伐至嘉定和议交割）', () => {
  const SS = 'regime:southern-song';
  const JIN = 'regime:jin';
  const full = (s: string) => `piece:northern-song-tan-${s}-1111`;
  const short = (id: string) => id.replace('piece:northern-song-tan-', '').replace(/-1111$/, '');
  /** 南宋 1161–1164 窗内失守（陷、弃城、叛军破城）的 12 面。 */
  const SS_OUT_A = [
    'hn-guangzhou-huainan',
    'hn-luzhou',
    'hn-chuzhou',
    'hn-zhenzhou',
    'hn-hezhou',
    'hn-yangzhou',
    'hn-tongzhou-huainan',
    'hn-wuweijun',
    'hn-taizhou-huainan',
    'hn-chuzhou-chu',
    'hn-haozhou',
    'gn-teng',
  ];
  /** 金 1161–1164 窗内被宋收复、降宋或被叛军据城的 24 面（渭、郓两面宁少画，待裁定）。 */
  const JIN_OUT_A = [
    'jxn-tangzhou',
    'jx-caizhou',
    'm0525-guozhou',
    'm0525-shanzhou',
    'm0525-huazhou',
    'jx-yingzhou',
    'jx-chenzhou',
    'jx-henanfu',
    'jx-ruzhou',
    'm0526-taozhou',
    'm0526-longzhou',
    'm0526-lanzhou',
    'm0526-hezhou',
    'm0526-zhenrongjun',
    'm0526-yuanzhou',
    'm0526-deshunjun',
    'm0525-huanzhou',
    'm0526-xizhou',
    'm0526-gongzhou',
    'hn-suzhou-huainan',
    'jd-shanzhou',
    'hb-damingfu',
    'jd-yunzhou',
    'm0526-weizhou',
  ];
  /** 南宋 1206–1208 窗内失守（吴曦献地 / 僭位、金军攻破、守臣弃城）的 13 面（利、大安军宁少画，待裁定）。 */
  const SS_OUT_B = [
    'm0526-jiezhou',
    'm0526-chengzhou',
    'm0526-minzhou',
    'm0526-fengzhou',
    'sc9-xingzhou-shunzheng',
    'sc-lizhou',
    'sc9-sanquanxian',
    'jxn-suizhou',
    'hn-haozhou',
    'hn-yangzhou',
    'hn-chuzhou',
    'hn-zhenzhou',
    'jh-jingmen',
  ];

  it('@m1 shipped TR-75: four cross-regime rules; 南宋 171 / 170 and 金 95 faces by pieceIds, 金 1206–1208 full 119; no new rows; sources frozen', () => {
    const loaded = loadBorrowWindows();
    expect(loaded.issues).toEqual([]);
    const r75 = loaded.items.filter((r) => r.tr === 'TR-75');
    expect(r75.map((r) => [r.regimeIds, r.donorRegimeId, r.windows, r.label, r.tanYear])).toEqual([
      [[SS], SONG, [{ from: 1161, to: 1164 }], '近似、借 1111 谭图北宋面（南宋存地）', 1111],
      [[JIN], SONG, [{ from: 1161, to: 1164 }], '近似、借 1111 谭图北宋面（金地）', 1111],
      [[SS], SONG, [{ from: 1206, to: 1208 }], '近似、借 1111 谭图北宋面（南宋存地）', 1111],
      [[JIN], SONG, [{ from: 1206, to: 1208 }], '近似、借 1111 谭图北宋面（金地）', 1111],
    ]);
    const entries = loadBorrowEntryYears().items;
    expect(entries).toHaveLength(761);
    expect(entries.filter((e) => e.tr === 'TR-75')).toEqual([]);
    const ssRows = entries.filter((e) => e.regimeId === SS).map((e) => e.pieceId);
    // TR-82 的 5 行金借辽面另计（捐面辽，不挂到借北宋面的规则上产生几何）。
    const jinRows = entries
      .filter((e) => e.regimeId === JIN && e.tr !== 'TR-82')
      .map((e) => e.pieceId);
    expect([ssRows.length, jinRows.length]).toEqual([183, 119]);
    for (const [out, rows, n] of [
      [SS_OUT_A, ssRows, 12],
      [JIN_OUT_A, jinRows, 24],
      [SS_OUT_B, ssRows, 13],
    ] as const) {
      expect(new Set(out).size).toBe(n);
      for (const s of out) expect(rows).toContain(full(s));
    }
    // 子集 = 白名单按表序减去窗内易手面。
    expect(r75[0]!.pieceIds).toEqual(ssRows.filter((id) => !SS_OUT_A.includes(short(id))));
    expect(r75[1]!.pieceIds).toEqual(jinRows.filter((id) => !JIN_OUT_A.includes(short(id))));
    expect(r75[2]!.pieceIds).toEqual(ssRows.filter((id) => !SS_OUT_B.includes(short(id))));
    expect(r75[3]!.pieceIds).toBeUndefined();
    expect(r75.slice(0, 3).map((r) => r.pieceIds!.length)).toEqual([171, 95, 170]);
    // 白名单出年都在窗后（南宋 ≥ 1225；金除涟水军 1205 外 ≥ 1211），窗内无面按 to 退出。
    expect(
      entries.filter((e) => e.regimeId === SS && e.to !== undefined).every((e) => e.to! >= 1225),
    ).toBe(true);
    // 金涟水军（TR-75，负责人裁定 04:28）1205 起退出：1161–1164 仍画，1206–1208 金画 118 面。
    expect(
      entries
        .filter((e) => e.regimeId === JIN && e.tr !== 'TR-82' && e.to !== undefined && e.to < 1211)
        .map((e) => [short(e.pieceId), e.to, e.toCite?.quote]),
    ).toEqual([['hn-lianshuijun', 1205, '甲申，宋人入漣水縣']]);
    for (const [i, qs] of [
      [
        0,
        [
          '金人陷蔣州',
          '知廬州龔濤聞金兵將至，棄城走',
          '金將蕭琦陷滁州，守臣陸廉棄城走',
          '真州陷',
          '金人陷和州',
          '金人陷揚州，淮東安撫使劉澤棄城奔泰州',
          '通州守臣崔邦弼棄城去',
          '金人游騎至無為軍，守臣韓髦棄城走',
          '乙未，金人陷泰州',
          '劉寶棄楚州遁',
          '知楚州魏勝與金人戰，死之，州遂陷，濠州亦陷',
          '廣西賊王宣破藤州，守臣廖顒棄城遁',
        ],
      ],
      [
        1,
        [
          '吳拱遣將侯俊、郝敦書復唐州',
          '趙撙復蔡州',
          '任天錫復虢州',
          '任天錫復陝州',
          '金州將邢進復華州',
          '復順昌府',
          '淮甯府民陳亨祖執同知完顏耶魯，以其城來歸',
          '杜隱等入河南府',
          '吳拱遣統制牛宏入汝州',
          '吳璘遣將曹㳜復洮州',
          '吳璘遣將彭青復隴州',
          '蘭州漢軍千戶王宏殺其刺史溫敦烏乜來降',
          '興州統領惠逢等復河州',
          '姚仲遣副將趙銓攻下鎮戎軍，金同知渭州秦弼及其子嵩來歸',
          '姚仲遣將復原州',
          '吳璘復德順軍，又遣將嚴忠取環州',
          '吳璘遣將復熙州',
          '權知東平府耿京',
          '興州中軍統制吳挺復鞏州',
          '復宿州',
          '單州賊杜奎據城叛',
          '大名府賊王九據城叛',
          '宋人攻秦州臘家城、德順州，克之',
          '宋人破陝州',
          '宋人攻破宿州',
          '取商、虢、環州，宋所侵一十六州至是皆複',
        ],
      ],
      [
        2,
        [
          '吳曦遣其客姚淮源獻關外四州于金',
          '金人破隨州',
          '金人破西和州',
          '是月，濠州、安豐軍及邊屯皆爲金人所破',
          '金人破成州，守臣辛槱之遁去',
          '倪棄揚州走',
          '金人自淮南退師，留一軍據濠州',
          '金人破階州',
          '吳曦招通判興元府、權大安軍事楊震仲，震仲不屈，死之',
          '甲午，吳曦僭位於興州',
          '斬偽四川都轉運使徐景望於利州',
          '紇石烈子仁克滁州',
          '完顏匡取隨州',
          '蒲察貞克西和州',
          '蒲察貞克成州',
          '紇石烈子仁克真州',
          '兵趣鳳州，城潰入焉',
          '完顏匡克荊門軍',
          '辛未，金人歸濠州',
          '完顏匡攻襄陽，破其外城',
        ],
      ],
      [
        3,
        [
          '宋人入新息、內鄉，又入泗州',
          '宋李爽圍壽州，田俊邁入蘄縣，秦詵攻蔡州',
          '皇甫斌攻唐州，刺史吾古孫兀屯拒之',
          '江州都統王大節引兵攻蔡州，不克',
          '李好義襲秦州，敗還',
        ],
      ],
    ] as const)
      for (const q of qs)
        expect({ i, q, ok: r75[i]!.note.includes(q) }).toEqual({ i, q, ok: true });
    const frozen = loadFrozenWikisourcePages();
    expect(frozen.get('宋史\u0000卷032')).toBe(2315065);
    expect(frozen.get('宋史\u0000卷033')).toBe(7908408);
    expect(frozen.get('宋史\u0000卷038')).toBe(2285218);
    expect(frozen.get('宋史\u0000卷039')).toBe(7908412);
    expect(frozen.get('金史\u0000卷5')).toBe(8738104);
    expect(frozen.get('金史\u0000卷6')).toBe(2432736);
    expect(frozen.get('金史\u0000卷12')).toBe(2432653);
    const rules = allBorrowRules();
    expect(rules.issues).toEqual([]);
    expect(
      checkBorrowEntryYears(
        loadTerritoryPieces(ROOT_DIR).items,
        rules.rules,
        rules.entries,
        frozen,
      ),
    ).toEqual([]);
    // 各政权借图窗两两不重叠，TR-75 两窗恰好填满 TR-62/63 与 TR-64、TR-64 与 TR-65 之间（TR-83 金借辽面窗另计，只比借北宋面规则）。
    for (const regimeId of [SS, JIN]) {
      const ws = loaded.items
        .filter((r) => r.regimeIds.includes(regimeId) && r.donorRegimeId !== LIAO)
        .flatMap((r) => r.windows ?? [])
        .map((w) => [w.from, w.to] as const)
        .sort((a, b) => a[0] - b[0]);
      for (let i = 1; i < ws.length; i++) expect(ws[i]![0]).toBeGreaterThan(ws[i - 1]![1]);
      for (const y of [1160, 1161, 1164, 1165, 1205, 1206, 1208, 1209])
        expect({ regimeId, y, n: ws.filter(([f, t]) => f <= y && y <= t).length }).toEqual({
          regimeId,
          y,
          n: 1,
        });
    }
  });
});

describe('@m1 TR-76 伪齐 1130–1137（跨政权借 1111 北宋京东、开封 21 面）', () => {
  const QI = 'regime:liu-qi';

  it('@m1 shipped TR-76: one cross-regime rule 1130–1137, 21 伪齐 rows from 1130 citing frozen 宋史卷475, no to; 伪齐 no longer missing', () => {
    const loaded = loadBorrowWindows();
    expect(loaded.issues).toEqual([]);
    const r76 = loaded.items.filter((r) => r.tr === 'TR-76');
    expect(
      r76.map((r) => [r.regimeIds, r.donorRegimeId, r.windows, r.label, r.tanYear, r.pieceIds]),
    ).toEqual([
      [
        [QI],
        SONG,
        [{ from: 1130, to: 1137 }],
        '近似、借 1111 谭图北宋面（刘豫齐地）',
        1111,
        undefined,
      ],
    ]);
    for (const q of [
      '九月戊申，豫即偽位',
      '十一月丙午，廢豫爲蜀王',
      '乃徙豫知東平府，充京東西、淮南等路安撫使',
      '界舊河以南，俾豫統之',
      '豫還東平，升爲東京',
      '降南京爲歸德府',
      '王瓊爲汴京留守',
      '馮長寧復順昌府',
      '李橫敗偽齊兵，復汝州',
      '翟琮入西京，禽偽齊留守孟邦雄',
      '甲子，李橫復潁昌府',
      '岳飛及偽齊李成、孔彥舟連戰至蔡州，克之，偽守劉永壽舉城降',
      '以陝西地賜齊',
      '洮、岷之地盡歸豫',
      '節制大名開德府、濮濱博棣德滄等州',
      '傳檄諸軍收復東京',
      '兀朮救淮陽，韓世忠引兵歸楚州',
    ])
      expect({ q, ok: r76[0]!.note.includes(q) }).toEqual({ q, ok: true });
    const entries = loadBorrowEntryYears().items;
    expect(entries).toHaveLength(761);
    const qi = entries.filter((e) => e.regimeId === QI);
    expect(qi).toHaveLength(21);
    expect(entries.filter((e) => e.tr === 'TR-76')).toEqual(qi);
    for (const e of qi) {
      expect([e.from, e.to, e.toCite, e.cite.book, e.cite.page, e.cite.revid]).toEqual([
        1130,
        undefined,
        undefined,
        '宋史',
        '卷475',
        2004646,
      ]);
      expect(e.note.startsWith('TR-76')).toBe(true);
    }
    expect(qi.filter((e) => e.note.startsWith('TR-76（按路推定）'))).toHaveLength(14);
    const quoteOf = (s: string) =>
      qi.find((e) => e.pieceId === `piece:northern-song-tan-${s}-1111`)?.cite.quote;
    expect(quoteOf('jd-yunzhou')).toBe('豫還東平，升爲東京');
    expect(quoteOf('jd-yingtianfu')).toBe('降南京爲歸德府');
    expect(quoteOf('jdd-qizhou')).toBe('子麟爲太中大夫、提領諸路兵馬兼知濟南府');
    for (const s of ['kaifeng', 'jd-kaifeng-dong', 'jx-kaifeng-xi'])
      expect(quoteOf(s)).toBe('王瓊爲汴京留守');
    // 伪齐面与南宋白名单不相交；与金白名单同面（这 21 面仍 1142 起画，与伪齐窗不重叠）。
    const ss = new Set(
      entries.filter((e) => e.regimeId === 'regime:southern-song').map((e) => e.pieceId),
    );
    const jin = new Set(entries.filter((e) => e.regimeId === 'regime:jin').map((e) => e.pieceId));
    for (const e of qi)
      expect([e.pieceId, ss.has(e.pieceId), jin.has(e.pieceId)]).toEqual([e.pieceId, false, true]);
    // 伪齐与金 / 南宋借图不重叠：金 1130–1137 有辽面 5 面（TR-82）与华北北宋面 40 面（TR-85），
    // 均与伪齐 21 面（京东、开封）不是同一批面；南宋同期白名单与伪齐 21 面不相交。
    // 几何上逐年为 0（tr56 门禁 TR-76 用例逐年算面积锁定）。
    const winsOf = (regimeId: string) =>
      loaded.items.filter((r) => r.regimeIds.includes(regimeId)).flatMap((r) => r.windows ?? []);
    expect(winsOf('regime:jin').filter((w) => w.from <= 1137 && w.to >= 1130)).toEqual([
      { from: 1116, to: 1141 },
      { from: 1127, to: 1141 },
    ]);
    expect(
      loaded.items
        .filter(
          (r) =>
            r.regimeIds.includes('regime:jin') &&
            r.windows?.some((w) => w.from <= 1137 && w.to >= 1130),
        )
        .map((r) => [r.tr, r.donorRegimeId]),
    ).toEqual([
      ['TR-82', 'regime:khitan-liao'],
      ['TR-85', 'regime:northern-song'],
    ]);
    expect(winsOf('regime:southern-song').filter((w) => w.from <= 1137 && w.to >= 1130)).toEqual([
      { from: 1127, to: 1141 },
    ]);
    const frozen = loadFrozenWikisourcePages();
    expect(frozen.get('宋史\u0000卷475')).toBe(2004646);
    expect(frozen.get('宋史\u0000卷026')).toBe(2285122);
    expect(frozen.get('宋史\u0000卷027')).toBe(2285123);
    expect(frozen.get('宋史\u0000卷028')).toBe(2285124);
    expect(frozen.get('建炎以来系年要录\u0000卷043')).toBe(2256549);
    expect(frozen.get('金史\u0000卷3')).toBe(2432693);
    const rules = allBorrowRules();
    expect(rules.issues).toEqual([]);
    expect(
      checkBorrowEntryYears(
        loadTerritoryPieces(ROOT_DIR).items,
        rules.rules,
        rules.entries,
        frozen,
      ),
    ).toEqual([]);
  });
});

/** TR-83：金 5 个借辽面的出年（按首次失守）。 */
const TR83_TO: Record<string, number> = {
  'm0518-dongjing': 1161,
  'm0519-dongjing': 1211,
  'm0518-shangjing': 1211,
  'm051b-nanjing': 1211,
  'm0516-zhongjing': 1214,
};

describe('@m1 TR-82 金 1116–1141 跨政权借 1111 谭图辽面（金 1115–1141 第一步，只做辽地）', () => {
  const JIN = 'regime:jin';
  const LIAO_ID = LIAO;
  const liaoShort = (id: string) => id.replace('piece:khitan-liao-tan-', '').replace(/-1111$/, '');
  it('@m1 shipped TR-82: one 金 rule donor 辽 1116–1141 with 5 pieceIds; 5 金 rows from each 道 降金 year, frozen 金史 卷2 / 卷3; 辽 rows unchanged', () => {
    const loaded = allBorrowRules();
    expect(loaded.issues).toEqual([]);
    const rules = loaded.rules.filter((r) => r.tr === 'TR-82');
    expect(rules).toHaveLength(1);
    const rule = rules[0]!;
    expect(rule.regimeIds).toEqual([JIN]);
    expect(rule.donorRegimeId).toBe(LIAO_ID);
    expect(rule.windows).toEqual([{ from: 1116, to: 1141 }]);
    const FROM: Record<string, number> = {
      'm0519-dongjing': 1116,
      'm0518-dongjing': 1116,
      'm0518-shangjing': 1120,
      'm0516-zhongjing': 1122,
      'm051b-nanjing': 1126,
    };
    expect([...(rule.pieceIds ?? [])].map(liaoShort).sort()).toEqual(Object.keys(FROM).sort());
    const rows = loaded.entries.filter((e) => e.tr === 'TR-82');
    expect(rows).toHaveLength(5);
    const QUOTE: Record<string, [string, number, string]> = {
      'm0519-dongjing': ['卷2', 7906448, '東京州縣及南路系遼女直皆降'],
      'm0518-dongjing': ['卷2', 7906448, '東京州縣及南路系遼女直皆降'],
      'm0518-shangjing': ['卷2', 7906448, '留守撻不野以城降'],
      'm0516-zhongjing': ['卷2', 7906448, '乙亥，取中京，遂下澤州'],
      'm051b-nanjing': ['卷3', 2432693, '丙午，郭藥師降，燕山州縣悉平'],
    };
    for (const e of rows) {
      const s = liaoShort(e.pieceId);
      // TR-83 起 5 行带出年 to（见 TR-83 用例），TR-82 窗 1116–1141 内不受影响（to 均 ≥ 1161）。
      expect({ s, regimeId: e.regimeId, from: e.from, to: e.to }).toEqual({
        s,
        regimeId: JIN,
        from: FROM[s],
        to: TR83_TO[s],
      });
      expect(e.to!).toBeGreaterThan(1141);
      const [page, revid, quote] = QUOTE[s]!;
      expect(e.cite).toEqual({ book: '金史', page, revid, quote });
    }
    // 不画：上京道 m0517（漠北、西北路）与西京道（1123–1125 朔州在宋、1124 / 1127 割地与夏）。
    for (const s of ['m0517-shangjing', 'm051b-xijing'])
      expect(rows.some((e) => liaoShort(e.pieceId) === s)).toBe(false);
    // 辽本身 7 行（TR-74）不变：同一面辽行与金行按（政权, 面）分键，辽 to 与金 from 不重叠。
    const liao = loaded.entries.filter((e) => e.regimeId === LIAO_ID);
    expect(liao).toHaveLength(7);
    for (const e of rows) {
      const l = liao.find((x) => x.pieceId === e.pieceId);
      expect(l?.to).toBeDefined();
      expect(e.from).toBeGreaterThanOrEqual(l!.to!);
    }
    // 金借北宋面的规则（TR-63 等）不因金借辽面而多借：捐面政权只有北宋面。
    const frozen = loadFrozenWikisourcePages();
    expect(frozen.get('金史\u0000卷2')).toBe(7906448);
    expect(frozen.get('金史\u0000卷3')).toBe(2432693);
    expect(
      checkBorrowEntryYears(
        loadTerritoryPieces(ROOT_DIR).items,
        loaded.rules,
        loaded.entries,
        frozen,
      ),
    ).toEqual([]);
  });
});

describe('@m1 TR-83 金 1142–1213 接续借 1111 谭图辽面 5 面，逐面按首次失守退出', () => {
  const JIN = 'regime:jin';
  const liaoShort = (id: string) => id.replace('piece:khitan-liao-tan-', '').replace(/-1111$/, '');
  it('@m1 shipped TR-83: one 金 rule donor 辽 mirroring 金 windows 1142–1213, same 5 pieceIds; exits on the TR-82 rows, frozen 金史 卷6 / 卷13 and 元史 卷001', () => {
    const loaded = allBorrowRules();
    expect(loaded.issues).toEqual([]);
    const rules = loaded.rules.filter((r) => r.tr === 'TR-83');
    expect(rules).toHaveLength(1);
    const rule = rules[0]!;
    expect([rule.regimeIds, rule.donorRegimeId, rule.tanYear, rule.label]).toEqual([
      [JIN],
      LIAO,
      1111,
      '近似、借 1111 谭图辽面（金地）',
    ]);
    // 与金借北宋面各窗对齐（TR-63 / TR-75 / TR-64 / TR-75 / TR-65 / TR-72），5 面 1214 起全部失守，末窗止 1213。
    expect(rule.windows).toEqual([
      { from: 1142, to: 1160 },
      { from: 1161, to: 1164 },
      { from: 1165, to: 1205 },
      { from: 1206, to: 1208 },
      { from: 1209, to: 1210 },
      { from: 1211, to: 1213 },
    ]);
    const r82 = loaded.rules.find((r) => r.tr === 'TR-82')!;
    expect([...(rule.pieceIds ?? [])].sort()).toEqual([...(r82.pieceIds ?? [])].sort());
    const jinNs = loaded.rules
      .filter((r) => r.regimeIds.includes(JIN) && r.donorRegimeId === 'regime:northern-song')
      .flatMap((r) => r.windows ?? [])
      .filter((w) => w.from >= 1142 && w.from <= 1213)
      .map((w) => [w.from, Math.min(w.to, 1213)]);
    expect(rule.windows!.map((w) => [w.from, w.to])).toEqual(jinNs.sort((a, b) => a[0]! - b[0]!));
    // 出年记在 TR-82 金行上（行键为（政权, 面）），本规则不另加行。
    expect(loaded.entries.filter((e) => e.tr === 'TR-83')).toEqual([]);
    const TO_CITE: Record<string, [string, string, number, string]> = {
      'm0518-dongjing': ['金史', '卷6', 2432736, '咸平府謀克括裏陷韓州，據咸平'],
      'm0519-dongjing': ['金史', '卷13', 2432650, '由臨潢過遼河，西南至忻、代，皆歸大元'],
      'm0518-shangjing': ['金史', '卷13', 2432650, '由臨潢過遼河，西南至忻、代，皆歸大元'],
      'm051b-nanjing': ['金史', '卷13', 2432650, '東過平、灤，南至清、滄，由臨潢過遼河'],
      'm0516-zhongjing': ['元史', '卷001', 2259382, '錦州張鯨殺其節度使，自立為臨海王'],
    };
    const rows = loaded.entries.filter((e) => e.regimeId === JIN && e.tr === 'TR-82');
    expect(rows).toHaveLength(5);
    for (const e of rows) {
      const s = liaoShort(e.pieceId);
      const [book, page, revid, quote] = TO_CITE[s]!;
      expect({ s, to: e.to, toCite: e.toCite, tr83: e.note.includes('TR-83') }).toEqual({
        s,
        to: TR83_TO[s],
        toCite: { book, page, revid, quote },
        tr83: true,
      });
    }
    const frozen = loadFrozenWikisourcePages();
    expect(frozen.get('金史\u0000卷6')).toBe(2432736);
    expect(frozen.get('金史\u0000卷13')).toBe(2432650);
    expect(frozen.get('元史\u0000卷001')).toBe(2259382);
    expect(
      checkBorrowEntryYears(
        loadTerritoryPieces(ROOT_DIR).items,
        loaded.rules,
        loaded.entries,
        frozen,
      ),
    ).toEqual([]);
  });
});

describe('@m1 金 1127–1141 华北：借 1111 谭图北宋面 40 面（河北 21、河东 19），入境年表 from 提前，陕西与伪齐故地不画', () => {
  const JIN = 'regime:jin';
  const FROM: Record<string, number> = {
    'hb-xingzhou': 1125,
    'hd-daizhou': 1125,
    'hb-zhendingfu': 1126,
    'hb-huaizhou': 1126,
    'hd-taiyuanfu': 1126,
    'hd-pingdingjun': 1126,
    'hd-fenzhou': 1126,
    'hd-liaozhou': 1126,
    'hd-longdefu': 1126,
    'hd-weishengjun': 1126,
    'hd-zezhou': 1126,
    'hb-guangxinjun': 1127,
    'hb-hejianfu': 1127,
    'hb-xiongzhou': 1127,
    'hb-qizhou': 1127,
    'hb-yongningjun': 1127,
    'hb-baozhou': 1127,
    'hb-shunanjun': 1127,
    'hb-zhaozhou': 1127,
    'hd-jiangzhou': 1127,
    'hd-cizhou': 1127,
    'hd-kelanjun': 1127,
    'hd-ninghuajun': 1127,
    'hd-baodejun': 1127,
    'hd-huoshanjun': 1127,
    'hb-enzhou': 1128,
    'hb-cizhou-hebei': 1128,
    'hd-jinzhou-linfen': 1128,
    'hd-xizhou': 1128,
    'hd-lanzhou-yifang': 1128,
    'hd-xinzhou': 1128,
    'hd-xianzhou': 1128,
    'hb-xiangzhou': 1129,
    'hb-dingzhou': 1129,
    'hb-weizhou': 1129,
    'hb-mingzhou': 1129,
    'hb-ansujun': 1129,
    'hb-jizhou': 1129,
    'hb-qingzhou-hebei': 1129,
    'hb-anlijun': 1129,
  };
  const short = (id: string) => id.replace('piece:northern-song-tan-', '').replace(/-1111$/, '');

  it('@m1 shipped TR-85: one 金 rule donor 北宋 1127–1141 with 40 pieceIds; 40 TR-63 rows have earlier from and frozen 金史 cites; 忻州 / 宪州 marked 按路推定', () => {
    const loaded = allBorrowRules();
    expect(loaded.issues).toEqual([]);
    const rules = loaded.rules.filter((r) => r.tr === 'TR-85');
    expect(rules).toHaveLength(1);
    const rule = rules[0]!;
    expect({
      tanYear: rule.tanYear,
      donor: rule.donorRegimeId,
      regimeIds: rule.regimeIds,
      windows: rule.windows,
      n: rule.pieceIds?.length,
    }).toEqual({
      tanYear: 1111,
      donor: 'regime:northern-song',
      regimeIds: [JIN],
      windows: [{ from: 1127, to: 1141 }],
      n: 40,
    });
    expect(rule.pieceIds!.map(short).sort()).toEqual(Object.keys(FROM).sort());
    const rows = loaded.entries.filter(
      (e) => e.regimeId === JIN && e.tr === 'TR-63' && FROM[short(e.pieceId)] !== undefined,
    );
    expect(rows).toHaveLength(40);
    const frozen = loadFrozenWikisourcePages();
    expect(frozen.get('金史\u0000卷3')).toBe(2432693);
    expect(frozen.get('金史\u0000卷24')).toBe(2432662);
    expect(frozen.get('金史\u0000卷25')).toBe(2607110);
    expect(frozen.get('金史\u0000卷26')).toBe(2606540);
    for (const e of rows) {
      const s = short(e.pieceId);
      expect({ id: s, from: e.from, book: e.cite.book }).toEqual({
        id: s,
        from: FROM[s],
        book: '金史',
      });
      expect(frozen.get(`${e.cite.book}\u0000${e.cite.page}`)).toBe(e.cite.revid);
      expect(e.note.includes('金 1127–1141')).toBe(true);
    }
    expect(
      rows
        .filter((e) => e.note.includes('金 1127–1141（按路推定）'))
        .map((e) => short(e.pieceId))
        .sort(),
    ).toEqual(['hd-xianzhou', 'hd-xinzhou']);
    // 未纳入本窗的金史白名单行 from 仍为 1142。
    const rest = loaded.entries.filter(
      (e) => e.regimeId === JIN && e.tr === 'TR-63' && FROM[short(e.pieceId)] === undefined,
    );
    expect(rest).toHaveLength(79);
    for (const e of rest) expect(e.from).toBe(1142);
    expect(
      checkBorrowEntryYears(
        loadTerritoryPieces(ROOT_DIR).items,
        loaded.rules,
        loaded.entries,
        frozen,
      ),
    ).toEqual([]);
  });
});

describe('@m1 TR-86 蒙古/元 1211–1233 北方借面（金亡前蒙古所得故金地）', () => {
  const MON = 'regime:mongol-yuan';
  const JIN = 'regime:jin';
  const short = (id: string) =>
    id.replace(/^piece:(northern-song-tan-|khitan-liao-tan-)/, '').replace(/-1111$/, '');

  it('@m1 shipped TR-86: two rules (donor 北宋 93 / 辽 4) 1211–1233, 97 rows, frozen cites, 7 circuit, 2 late entries, no to', () => {
    const loaded = allBorrowRules();
    expect(loaded.issues).toEqual([]);
    const rules = loaded.rules.filter((r) => r.tr === 'TR-86');
    expect(rules).toHaveLength(2);
    const song = rules.find((r) => r.donorRegimeId === 'regime:northern-song')!;
    const liao = rules.find((r) => r.donorRegimeId === 'regime:khitan-liao')!;
    expect({
      song: { n: song.pieceIds?.length, windows: song.windows, regimeIds: song.regimeIds },
      liao: { n: liao.pieceIds?.length, windows: liao.windows, regimeIds: liao.regimeIds },
    }).toEqual({
      song: { n: 93, windows: [{ from: 1211, to: 1233 }], regimeIds: [MON] },
      liao: { n: 4, windows: [{ from: 1211, to: 1233 }], regimeIds: [MON] },
    });
    const rows = loaded.entries.filter((e) => e.regimeId === MON && e.tr === 'TR-86');
    expect(rows).toHaveLength(97);
    expect(rows.filter((e) => e.to !== undefined || e.toCite !== undefined)).toEqual([]);
    const byFrom: Record<number, number> = {};
    for (const e of rows) byFrom[e.from] = (byFrom[e.from] ?? 0) + 1;
    expect(byFrom).toEqual({
      1211: 11,
      1213: 41,
      1216: 4,
      1217: 1,
      1218: 7,
      1219: 4,
      1220: 1,
      1221: 9,
      1222: 5,
      1227: 2,
      1231: 2,
      1232: 7,
      1233: 3,
    });
    const circuit = rows
      .filter((e) => e.note.includes('TR-86（按路推定）'))
      .map((e) => short(e.pieceId))
      .sort();
    expect(circuit).toEqual(
      [
        'hb-anlijun',
        'hd-baodejun',
        'hd-huoshanjun',
        'hd-ninghuajun',
        'hd-xianzhou',
        'm0525-huazhou',
        'm0525-yaozhou',
      ].sort(),
    );
    const late = rows.filter((e) => e.note.includes('晚入'));
    expect(late.map((e) => [short(e.pieceId), e.from]).sort()).toEqual([
      ['hd-fenzhou', 1218],
      ['hd-lanzhou-yifang', 1219],
    ]);
    const jin = new Map(
      loaded.entries.filter((e) => e.regimeId === JIN).map((e) => [e.pieceId, e]),
    );
    for (const e of rows) {
      const j = jin.get(e.pieceId);
      expect({ id: short(e.pieceId), jin: !!j }).toEqual({ id: short(e.pieceId), jin: true });
      // 中京道裁定 from 1216，晚于金 to 1214，不要求与金出年对齐。
      if (
        !e.note.includes('晚入') &&
        !e.note.includes('TR-86（按路推定）') &&
        short(e.pieceId) !== 'm0516-zhongjing'
      ) {
        expect({ id: short(e.pieceId), from: e.from, jinTo: j?.to }).toEqual({
          id: short(e.pieceId),
          from: e.from,
          jinTo: e.from,
        });
      }
      if (!e.note.includes('晚入')) {
        expect(j?.to === undefined || e.from >= j.to).toBe(true);
      }
    }
    const frozen = loadFrozenWikisourcePages();
    for (const e of rows) {
      expect(frozen.get(`${e.cite.book}\u0000${e.cite.page}`)).toBe(e.cite.revid);
      expect(e.from).toBeGreaterThanOrEqual(1211);
      expect(e.from).toBeLessThanOrEqual(1233);
      expect(song.pieceIds!.includes(e.pieceId) || liao.pieceIds!.includes(e.pieceId)).toBe(true);
    }
    const zhongjing = rows.find((e) => short(e.pieceId) === 'm0516-zhongjing')!;
    expect({
      from: zhongjing.from,
      page: zhongjing.cite.page,
      revid: zhongjing.cite.revid,
      quote: zhongjing.cite.quote,
    }).toEqual({
      from: 1216,
      page: '卷001',
      revid: 2259382,
      quote: '張致陷興中府，木華黎討平之',
    });
    const zhenrong = rows.find((e) => short(e.pieceId) === 'm0526-zhenrongjun')!;
    expect({
      from: zhenrong.from,
      page: zhenrong.cite.page,
      revid: zhenrong.cite.revid,
      quote: zhenrong.cite.quote,
    }).toEqual({
      from: 1227,
      page: '卷121',
      revid: 2190209,
      quote: '丙戌，攻下撒里畏吾特（勒）〔勤〕、赤閔等部，及德順、鎮戎、蘭、會、洮、河諸州',
    });
    const deshun = rows.find((e) => short(e.pieceId) === 'm0526-deshunjun')!;
    expect({ from: deshun.from, page: deshun.cite.page, quote: deshun.cite.quote }).toEqual({
      from: 1227,
      page: '卷17',
      quote: '大元兵平德順府',
    });
    const notDrawn = [
      'hn-lianshuijun',
      'm0526-xizhou',
      'm0526-gongzhou',
      'm0526-lanzhou',
      'jx-caizhou',
      'jd-yingtianfu',
      'jd-shanzhou',
      'hn-suzhou-huainan',
      'm0525-yananfu',
      'm0525-qingzhou',
      'm0525-huanzhou',
      'm0525-ningzhou',
      'jdd-huaiyangjun',
      'hb-dezhou',
      'hb-zhaozhou',
      'm0525-xiezhou',
      'hd-shizhou-lishi',
      'hd-jinningjun-dongan',
      'jd-xuzhou',
      'jxn-tangzhou',
      'm0518-dongjing',
      'hd-liaozhou',
      'hd-weishengjun',
      'm0526-weizhou',
      'm0526-longzhou',
      'm0526-hezhou',
      'm0526-taozhou',
    ];
    const drawn = new Set(rows.map((e) => short(e.pieceId)));
    expect(notDrawn.filter((s) => drawn.has(s))).toEqual([]);
    expect(
      checkBorrowEntryYears(
        loadTerritoryPieces(ROOT_DIR).items,
        loaded.rules,
        loaded.entries,
        frozen,
      ),
    ).toEqual([]);
  });
});

describe('@m1 TR-87 蒙古/元 1234–1259 宋地入元首窗', () => {
  const MON = 'regime:mongol-yuan';
  const short = (id: string) =>
    id.replace(/^piece:(northern-song-tan-|khitan-liao-tan-)/, '').replace(/-1111$/, '');

  it('@m1 shipped TR-87: one rule (donor 北宋 12) 1234–1259, 12 rows, frozen cites, no circuit, late entries, no to', () => {
    const loaded = allBorrowRules();
    expect(loaded.issues).toEqual([]);
    const rules = loaded.rules.filter((r) => r.tr === 'TR-87');
    expect(rules).toHaveLength(1);
    const rule = rules[0]!;
    expect({
      n: rule.pieceIds?.length,
      windows: rule.windows,
      regimeIds: rule.regimeIds,
      donor: rule.donorRegimeId,
    }).toEqual({
      n: 12,
      windows: [{ from: 1234, to: 1259 }],
      regimeIds: [MON],
      donor: 'regime:northern-song',
    });
    const rows = loaded.entries.filter((e) => e.regimeId === MON && e.tr === 'TR-87');
    expect(rows).toHaveLength(12);
    expect(rows.filter((e) => e.to !== undefined || e.toCite !== undefined)).toEqual([]);
    const byFrom: Record<number, number> = {};
    for (const e of rows) byFrom[e.from] = (byFrom[e.from] ?? 0) + 1;
    expect(byFrom).toEqual({ 1234: 1, 1236: 4, 1253: 1, 1254: 1, 1258: 5 });
    expect(rows.filter((e) => e.note.includes('按路推定'))).toEqual([]);
    const late = rows.filter((e) => e.note.includes('晚入'));
    expect(late.map((e) => [short(e.pieceId), e.from]).sort()).toEqual(
      [
        ['jxn-junzhou', 1254],
        ['m0526-chengzhou', 1236],
        ['m0526-fengzhou', 1236],
        ['m0526-jiezhou', 1236],
        ['m0526-minzhou', 1236],
        ['sc-chengdu', 1258],
        ['sc-lizhou', 1253],
        ['sc2-guozhou', 1258],
        ['sc2-langzhou', 1258],
        ['sc8-longzhou-jiangyou', 1258],
      ].sort(),
    );
    const frozen = loadFrozenWikisourcePages();
    const want = [
      ['jx-caizhou', 1234, '卷002', 2259384, '城拔，獲承麟，殺之。宋兵取金主餘骨以歸。金亡。'],
      ['m0526-jiezhou', 1236, '卷002', 2259384, '闊端率汪世顯等入蜀，取宋關外數州，斬蜀將曹友聞。'],
      [
        'm0526-chengzhou',
        1236,
        '卷002',
        2259384,
        '闊端率汪世顯等入蜀，取宋關外數州，斬蜀將曹友聞。',
      ],
      [
        'm0526-fengzhou',
        1236,
        '卷002',
        2259384,
        '闊端率汪世顯等入蜀，取宋關外數州，斬蜀將曹友聞。',
      ],
      ['m0526-minzhou', 1236, '卷002', 2259384, '闊端率汪世顯等入蜀，取宋關外數州，斬蜀將曹友聞。'],
      ['sc-lizhou', 1253, '卷003', 2189694, '汪田哥修治利州，且屯田，蜀人莫敢侵軼。'],
      [
        'jxn-junzhou',
        1254,
        '卷003',
        2189694,
        '均州總管孫嗣遣人齎蠟書降，且乞援，史權以精甲備宋人之要，遂援嗣而來。',
      ],
      ['sc-chengdu', 1258, '卷003', 2189694, '紐隣留密里火者、劉黑馬等守成都'],
      ['sc6-yazhou', 1258, '卷003', 2189694, '攻雅州，拔之。'],
      ['sc8-longzhou-jiangyou', 1258, '卷003', 2189694, '是月，龍州王知府降。'],
      [
        'sc2-langzhou',
        1258,
        '卷003',
        2189694,
        '丙辰，進攻（長）〔大〕獲山，守將〔楊〕大淵降，命大淵為四川侍郎，仍以其兵從。',
      ],
      ['sc2-guozhou', 1258, '卷003', 2189694, '師至青居山，裨將劉淵等殺都統段元鑒降。'],
    ] as const;
    expect(
      rows
        .map((e) => [short(e.pieceId), e.from, e.cite.page, e.cite.revid, e.cite.quote] as const)
        .sort((a, b) => a[0].localeCompare(b[0])),
    ).toEqual([...want].sort((a, b) => a[0].localeCompare(b[0])));
    for (const e of rows) {
      expect(frozen.get(`${e.cite.book}\u0000${e.cite.page}`)).toBe(e.cite.revid);
      expect(e.from).toBeGreaterThanOrEqual(1234);
      expect(e.from).toBeLessThanOrEqual(1259);
      expect(rule.pieceIds!.includes(e.pieceId)).toBe(true);
      expect(e.cite.book).toBe('元史');
    }
    const drawn = new Set(rows.map((e) => short(e.pieceId)));
    const notDrawn = [
      'jxn-xiangzhou',
      'jx-yingzhou',
      'hn-guangzhou',
      'jx-suizhou',
      'hn-qizhou',
      'hn-huangzhou',
      'hn-shouzhou',
      'jd-yingtianfu',
      'hn-suzhou-huainan',
      'jd-shanzhou',
      'jxn-tangzhou',
      'sc3-hezhou',
      'jx-fangzhou',
      'sc5-jianzhou-jian',
      'sc2-jianzhou',
      'hn-yongzhou',
    ];
    expect(notDrawn.filter((s) => drawn.has(s))).toEqual([]);
    const prior = new Set(
      loaded.entries.filter((e) => e.regimeId === MON && e.tr === 'TR-86').map((e) => e.pieceId),
    );
    expect(rows.filter((e) => prior.has(e.pieceId)).map((e) => short(e.pieceId))).toEqual([]);
    expect(
      checkBorrowEntryYears(
        loadTerritoryPieces(ROOT_DIR).items,
        loaded.rules,
        loaded.entries,
        frozen,
      ),
    ).toEqual([]);
  });
});

describe('@m1 TR-88 蒙古/元 1260–1276 宋地入元第二窗', () => {
  const MON = 'regime:mongol-yuan';
  const short = (id: string) =>
    id.replace(/^piece:(northern-song-tan-|khitan-liao-tan-)/, '').replace(/-1111$/, '');

  it('@m1 shipped TR-88: one rule (donor 北宋 68) 1260–1276, 68 rows, frozen cites, 8 circuit, late entries, no to', () => {
    const loaded = allBorrowRules();
    expect(loaded.issues).toEqual([]);
    const rules = loaded.rules.filter((r) => r.tr === 'TR-88');
    expect(rules).toHaveLength(1);
    const rule = rules[0]!;
    expect({
      n: rule.pieceIds?.length,
      windows: rule.windows,
      regimeIds: rule.regimeIds,
      donor: rule.donorRegimeId,
    }).toEqual({
      n: 68,
      windows: [{ from: 1260, to: 1276 }],
      regimeIds: [MON],
      donor: 'regime:northern-song',
    });
    const rows = loaded.entries.filter((e) => e.regimeId === MON && e.tr === 'TR-88');
    expect(rows).toHaveLength(68);
    expect(rows.filter((e) => e.to !== undefined || e.toCite !== undefined)).toEqual([]);
    const byFrom: Record<number, number> = {};
    for (const e of rows) byFrom[e.from] = (byFrom[e.from] ?? 0) + 1;
    expect(byFrom).toEqual({ 1273: 1, 1274: 4, 1275: 33, 1276: 30 });
    const circuit = rows
      .filter((e) => e.note.includes('TR-88（按路推定）'))
      .map((e) => short(e.pieceId))
      .sort();
    expect(circuit).toEqual(
      [
        'jh-chenzhou',
        'jh-daozhou',
        'jh-guiyang',
        'jh-hengzhou',
        'jh-quanzhou',
        'jh-shaozhou',
        'jh-wugang',
        'jh-yongzhou',
      ].sort(),
    );
    const frozen = loadFrozenWikisourcePages();
    const xiang = rows.find((e) => short(e.pieceId) === 'jxn-xiangzhou')!;
    expect({
      from: xiang.from,
      page: xiang.cite.page,
      revid: xiang.cite.revid,
      quote: xiang.cite.quote,
    }).toEqual({
      from: 1273,
      page: '卷008',
      revid: 2307786,
      quote: '宋京西安撫使、知襄陽府呂文煥以城降。',
    });
    const linan = rows.find((e) => short(e.pieceId) === 'lz-hangzhou')!;
    expect({ from: linan.from, page: linan.cite.page, revid: linan.cite.revid }).toEqual({
      from: 1276,
      page: '卷009',
      revid: 1812917,
    });
    expect(linan.cite.quote.includes('以臨安為兩浙大都督府')).toBe(true);
    for (const e of rows) {
      expect(frozen.get(`${e.cite.book}\u0000${e.cite.page}`)).toBe(e.cite.revid);
      expect(e.from).toBeGreaterThanOrEqual(1260);
      expect(e.from).toBeLessThanOrEqual(1276);
      expect(rule.pieceIds!.includes(e.pieceId)).toBe(true);
    }
    const drawn = new Set(rows.map((e) => short(e.pieceId)));
    const notDrawn = [
      'sc7-luzhou-luchuan',
      'jn-raozhou',
      'jh-jingzhou-jinghu',
      'jxn-suizhou',
      'fj-shaowu',
      'fj-xinghua',
      'fj-quanzhou-fujian',
      'fj-zhangzhou',
      'fj-tingzhou',
      'lz-wenzhou',
      'lz-mingzhou',
      'lz-yuezhou',
      'lz-quzhou',
      'hn-haozhou',
      'hn-yangzhou-skip',
      'sc3-hezhou',
      'sc7-gongzhou-ba',
    ];
    expect(notDrawn.filter((s) => drawn.has(s))).toEqual([]);
    expect(drawn.has('hn-yangzhou')).toBe(true);
    const prior = new Set(
      loaded.entries
        .filter((e) => e.regimeId === MON && (e.tr === 'TR-86' || e.tr === 'TR-87'))
        .map((e) => e.pieceId),
    );
    expect(rows.filter((e) => prior.has(e.pieceId)).map((e) => short(e.pieceId))).toEqual([]);
    expect(
      checkBorrowEntryYears(
        loadTerritoryPieces(ROOT_DIR).items,
        loaded.rules,
        loaded.entries,
        frozen,
      ),
    ).toEqual([]);
  });
});

describe('@m1 TR-89 蒙古/元 1277–1279 二王至崖山及已入面延至 1279', () => {
  const MON = 'regime:mongol-yuan';
  const short = (id: string) =>
    id.replace(/^piece:(northern-song-tan-|khitan-liao-tan-)/, '').replace(/-1111$/, '');

  it('@m1 shipped TR-89: new 45-face rule 1277–1279, 4 follow-on windows, 45 rows, frozen cites, no to, no overlap with prior Mongol rows', () => {
    const loaded = allBorrowRules();
    expect(loaded.issues).toEqual([]);
    const rules = loaded.rules.filter((r) => r.tr === 'TR-89');
    expect(rules).toHaveLength(5);
    const neu = rules.find((r) => r.pieceIds?.length === 45)!;
    expect({
      n: neu.pieceIds?.length,
      windows: neu.windows,
      regimeIds: neu.regimeIds,
      donor: neu.donorRegimeId,
    }).toEqual({
      n: 45,
      windows: [{ from: 1277, to: 1279 }],
      regimeIds: [MON],
      donor: 'regime:northern-song',
    });
    expect(
      rules
        .map((r) => [r.donorRegimeId, r.pieceIds?.length, r.windows])
        .sort((a, b) => String(a).localeCompare(String(b))),
    ).toEqual(
      [
        ['regime:khitan-liao', 4, [{ from: 1234, to: 1279 }]],
        ['regime:northern-song', 12, [{ from: 1260, to: 1279 }]],
        ['regime:northern-song', 45, [{ from: 1277, to: 1279 }]],
        ['regime:northern-song', 68, [{ from: 1277, to: 1279 }]],
        ['regime:northern-song', 93, [{ from: 1234, to: 1279 }]],
      ].sort((a, b) => String(a).localeCompare(String(b))),
    );
    const rows = loaded.entries.filter((e) => e.regimeId === MON && e.tr === 'TR-89');
    expect(rows).toHaveLength(45);
    expect(rows.filter((e) => e.to !== undefined || e.toCite !== undefined)).toEqual([]);
    const byFrom: Record<number, number> = {};
    for (const e of rows) byFrom[e.from] = (byFrom[e.from] ?? 0) + 1;
    expect(byFrom).toEqual({ 1277: 31, 1278: 13, 1279: 1 });
    expect(rows.filter((e) => e.note.includes('TR-89（按路推定）'))).toEqual([]);
    const frozen = loadFrozenWikisourcePages();
    const he = rows.find((e) => short(e.pieceId) === 'sc3-hezhou')!;
    expect({
      from: he.from,
      page: he.cite.page,
      revid: he.cite.revid,
      quote: he.cite.quote,
    }).toEqual({
      from: 1279,
      page: '卷010',
      revid: 2307785,
      quote: '合州安撫使王立以城降',
    });
    const lu = rows.find((e) => short(e.pieceId) === 'sc7-luzhou-luchuan')!;
    expect(lu.from).toBe(1278);
    expect(lu.cite.quote.includes('攻克瀘州')).toBe(true);
    expect(rows.find((e) => short(e.pieceId) === 'fj-shaowu')?.from).toBe(1277);
    expect(rows.find((e) => short(e.pieceId) === 'lz-wenzhou')?.from).toBe(1277);
    expect(rows.find((e) => short(e.pieceId) === 'gn-guang')?.from).toBe(1278);
    for (const e of rows) {
      expect(frozen.get(`${e.cite.book}\u0000${e.cite.page}`)).toBe(e.cite.revid);
      expect(e.from).toBeGreaterThanOrEqual(1277);
      expect(e.from).toBeLessThanOrEqual(1279);
      expect(neu.pieceIds!.includes(e.pieceId)).toBe(true);
    }
    const drawn = new Set(rows.map((e) => short(e.pieceId)));
    const notDrawn = [
      'lz-mingzhou',
      'lz-yuezhou',
      'gn-mei',
      'gn-hui',
      'gn-lei',
      'jn-raozhou',
      'jh-jingzhou-jinghu',
    ];
    expect(notDrawn.filter((s) => drawn.has(s))).toEqual([]);
    const prior = new Set(
      loaded.entries
        .filter(
          (e) => e.regimeId === MON && (e.tr === 'TR-86' || e.tr === 'TR-87' || e.tr === 'TR-88'),
        )
        .map((e) => e.pieceId),
    );
    expect(rows.filter((e) => prior.has(e.pieceId)).map((e) => short(e.pieceId))).toEqual([]);
    // original windows unchanged
    expect(loaded.rules.filter((r) => r.tr === 'TR-86').map((r) => r.windows)).toEqual([
      [{ from: 1211, to: 1233 }],
      [{ from: 1211, to: 1233 }],
    ]);
    expect(loaded.rules.filter((r) => r.tr === 'TR-87').map((r) => r.windows)).toEqual([
      [{ from: 1234, to: 1259 }],
    ]);
    expect(loaded.rules.filter((r) => r.tr === 'TR-88').map((r) => r.windows)).toEqual([
      [{ from: 1260, to: 1276 }],
    ]);
    expect(
      checkBorrowEntryYears(
        loadTerritoryPieces(ROOT_DIR).items,
        loaded.rules,
        loaded.entries,
        frozen,
      ),
    ).toEqual([]);
  });
});

describe('@m1 TR-90 蒙古/元 1227年后西夏故地及已入面延至 1368', () => {
  const MON = 'regime:mongol-yuan';
  const short = (id: string) =>
    id
      .replace(/^piece:(northern-song-tan-|khitan-liao-tan-|western-xia-tan-)/, '')
      .replace(/-1111$/, '');

  it('@m1 shipped TR-90: 8 new rows, follow-on 1280–1368, frozen cites, no to, original windows unchanged', () => {
    const loaded = allBorrowRules();
    expect(loaded.issues).toEqual([]);
    const rules = loaded.rules.filter((r) => r.tr === 'TR-90');
    expect(rules).toHaveLength(4);
    expect(
      rules
        .map((r) => [r.donorRegimeId, r.pieceIds?.length, r.windows])
        .sort((a, b) => String(a).localeCompare(String(b))),
    ).toEqual(
      [
        ['regime:khitan-liao', 4, [{ from: 1280, to: 1368 }]],
        ['regime:northern-song', 7, [{ from: 1226, to: 1368 }]],
        ['regime:northern-song', 218, [{ from: 1280, to: 1368 }]],
        ['regime:western-xia', 1, [{ from: 1227, to: 1368 }]],
      ].sort((a, b) => String(a).localeCompare(String(b))),
    );
    const rows = loaded.entries.filter((e) => e.regimeId === MON && e.tr === 'TR-90');
    expect(rows).toHaveLength(8);
    expect(rows.filter((e) => e.to !== undefined || e.toCite !== undefined)).toEqual([]);
    const byFrom: Record<number, number> = {};
    for (const e of rows) byFrom[e.from] = (byFrom[e.from] ?? 0) + 1;
    expect(byFrom).toEqual({ 1226: 2, 1227: 6 });
    expect(rows.filter((e) => e.note.includes('TR-90（按路推定）'))).toEqual([]);
    const frozen = loadFrozenWikisourcePages();
    expect(rows.find((e) => short(e.pieceId) === 'm0526-lanzhou')?.from).toBe(1226);
    expect(rows.find((e) => short(e.pieceId) === 'm0526-huizhou')?.from).toBe(1226);
    expect(rows.find((e) => short(e.pieceId) === 'm0526-taozhou')?.from).toBe(1227);
    expect(rows.find((e) => short(e.pieceId) === 'm0526-hezhou')?.from).toBe(1227);
    expect(rows.find((e) => short(e.pieceId) === 'm0526-xiningzhou')?.from).toBe(1227);
    expect(rows.find((e) => short(e.pieceId) === 'm0526-xizhou')?.from).toBe(1227);
    expect(rows.find((e) => short(e.pieceId) === 'm0526-jishijun')?.from).toBe(1227);
    const xia = rows.find((e) => short(e.pieceId) === 'm0538')!;
    expect({
      from: xia.from,
      page: xia.cite.page,
      revid: xia.cite.revid,
      quote: xia.cite.quote,
    }).toEqual({
      from: 1227,
      page: '卷001',
      revid: 2259382,
      quote: '夏主李晛降',
    });
    for (const e of rows) {
      expect(frozen.get(`${e.cite.book}\u0000${e.cite.page}`)).toBe(e.cite.revid);
      expect(e.from).toBeGreaterThanOrEqual(1226);
      expect(e.from).toBeLessThanOrEqual(1227);
    }
    const drawn = new Set(rows.map((e) => short(e.pieceId)));
    expect(
      [
        'm0526-gongzhou',
        'm0526-huangzhou',
        'm0526-kuozhou',
        'm0526-xianzhou',
        'm0526-huaidejun',
      ].filter((s) => drawn.has(s)),
    ).toEqual([]);
    const prior = new Set(
      loaded.entries.filter((e) => e.regimeId === MON && e.tr !== 'TR-90').map((e) => e.pieceId),
    );
    expect(rows.filter((e) => prior.has(e.pieceId)).map((e) => short(e.pieceId))).toEqual([]);
    expect(loaded.rules.filter((r) => r.tr === 'TR-86').map((r) => r.windows)).toEqual([
      [{ from: 1211, to: 1233 }],
      [{ from: 1211, to: 1233 }],
    ]);
    expect(loaded.rules.filter((r) => r.tr === 'TR-87').map((r) => r.windows)).toEqual([
      [{ from: 1234, to: 1259 }],
    ]);
    expect(loaded.rules.filter((r) => r.tr === 'TR-88').map((r) => r.windows)).toEqual([
      [{ from: 1260, to: 1276 }],
    ]);
    expect(
      loaded.rules.filter((r) => r.tr === 'TR-89').map((r) => [r.pieceIds?.length, r.windows]),
    ).toEqual([
      [45, [{ from: 1277, to: 1279 }]],
      [93, [{ from: 1234, to: 1279 }]],
      [4, [{ from: 1234, to: 1279 }]],
      [12, [{ from: 1260, to: 1279 }]],
      [68, [{ from: 1277, to: 1279 }]],
    ]);
    expect(
      checkBorrowEntryYears(
        loadTerritoryPieces(ROOT_DIR).items,
        loaded.rules,
        loaded.entries,
        frozen,
      ),
    ).toEqual([]);
  });
});

describe('@m1 TR-91 后理可画面及蒙古所得大理故地', () => {
  const MON = 'regime:mongol-yuan';
  const DALI = 'regime:later-dali';
  const PIECE = 'piece:later-dali-tan-m056a-1142';

  it('@m1 shipped TR-91: one later-dali face, Mongol from 1254, frozen cite, no to, prior windows unchanged', () => {
    const loaded = allBorrowRules();
    expect(loaded.issues).toEqual([]);
    const rules = loaded.rules.filter((r) => r.tr === 'TR-91');
    expect(rules).toHaveLength(2);
    expect(
      rules
        .map((r) => [r.regimeIds, r.donorRegimeId, r.tanYear, r.pieceIds, r.windows])
        .sort((a, b) => String(a).localeCompare(String(b))),
    ).toEqual(
      [
        [[DALI], undefined, 1142, undefined, [{ from: 1143, to: 1253 }]],
        [[MON], DALI, 1142, [PIECE], [{ from: 1254, to: 1368 }]],
      ].sort((a, b) => String(a).localeCompare(String(b))),
    );
    const rows = loaded.entries.filter((e) => e.tr === 'TR-91');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      tanYear: 1142,
      regimeId: MON,
      pieceId: PIECE,
      from: 1254,
      tr: 'TR-91',
    });
    expect(rows[0]?.to).toBeUndefined();
    expect(rows[0]?.toCite).toBeUndefined();
    expect({
      page: rows[0]?.cite.page,
      revid: rows[0]?.cite.revid,
      quote: rows[0]?.cite.quote,
    }).toEqual({
      page: '卷121',
      revid: 2190209,
      quote: '至昆澤，擒其國王段（智興）〔興智〕',
    });
    const frozen = loadFrozenWikisourcePages();
    expect(frozen.get('元史\u0000卷121')).toBe(2190209);
    expect(loaded.rules.filter((r) => r.tr === 'TR-86').map((r) => r.windows)).toEqual([
      [{ from: 1211, to: 1233 }],
      [{ from: 1211, to: 1233 }],
    ]);
    expect(loaded.rules.filter((r) => r.tr === 'TR-87').map((r) => r.windows)).toEqual([
      [{ from: 1234, to: 1259 }],
    ]);
    expect(loaded.rules.filter((r) => r.tr === 'TR-88').map((r) => r.windows)).toEqual([
      [{ from: 1260, to: 1276 }],
    ]);
    expect(
      loaded.rules
        .filter((r) => r.tr === 'TR-90')
        .map((r) => [r.donorRegimeId, r.pieceIds?.length, r.windows])
        .sort((a, b) => String(a).localeCompare(String(b))),
    ).toEqual(
      [
        ['regime:khitan-liao', 4, [{ from: 1280, to: 1368 }]],
        ['regime:northern-song', 7, [{ from: 1226, to: 1368 }]],
        ['regime:northern-song', 218, [{ from: 1280, to: 1368 }]],
        ['regime:western-xia', 1, [{ from: 1227, to: 1368 }]],
      ].sort((a, b) => String(a).localeCompare(String(b))),
    );
    expect(
      checkBorrowEntryYears(
        loadTerritoryPieces(ROOT_DIR).items,
        loaded.rules,
        loaded.entries,
        frozen,
      ),
    ).toEqual([]);
  });
});

describe('@m1 TR-92 蒙古/元 1206–1210 漠北', () => {
  const MON = 'regime:mongol-yuan';
  const PIECE = 'piece:mongol-yuan-tan-m053e-1208';

  it('@m1 shipped TR-92: one 1208 measured 漠北 face, same-regime borrow 1209–1368, no entry row, prior windows unchanged', () => {
    const loaded = allBorrowRules();
    expect(loaded.issues).toEqual([]);
    const rules = loaded.rules.filter((r) => r.tr === 'TR-92');
    expect(rules).toHaveLength(1);
    expect(rules[0]).toMatchObject({
      tanYear: 1208,
      regimeIds: [MON],
      windows: [{ from: 1209, to: 1368 }],
      label: '近似、借 1208 谭图漠北面',
    });
    expect(rules[0]?.donorRegimeId).toBeUndefined();
    // 同政权窗不列 pieceIds（后理 1143–1253 同例；校验器：pieceIds 只用于跨政权规则）。
    expect(rules[0]?.pieceIds).toBeUndefined();
    expect(loaded.entries.filter((e) => e.tr === 'TR-92')).toEqual([]);
    expect(loaded.entries).toHaveLength(761);
    const pieces = loadTerritoryPieces(ROOT_DIR).items;
    const face = pieces.find((p) => p.value.props.id === PIECE);
    expect(face?.value.props).toMatchObject({
      id: PIECE,
      regimeId: MON,
      vf: 1208,
      vt: 1208,
    });
    expect((face?.value.props.geomRef as { fid: number } | undefined)?.fid).toBe(360);
    const marks = loadMissingMarks()
      .items.map((x) => x.value)
      .filter((m) => m.regimeId === MON)
      .map((m) => [m.from, m.to]);
    expect(marks).toEqual([[1206, 1207]]);
    expect(loaded.rules.filter((r) => r.tr === 'TR-86').map((r) => r.windows)).toEqual([
      [{ from: 1211, to: 1233 }],
      [{ from: 1211, to: 1233 }],
    ]);
    expect(loaded.rules.filter((r) => r.tr === 'TR-91')).toHaveLength(2);
    expect(
      checkBorrowEntryYears(pieces, loaded.rules, loaded.entries, loadFrozenWikisourcePages()),
    ).toEqual([]);
  });
});

describe('@m1 TR-100 南唐同政权借本政权 955 / 960 谭图面（不跨 951 / 956–958 变动，不与北宋借面重叠）', () => {
  const ST = 'regime:southern-tang';
  const TEN = [
    'regime:wuyue',
    'regime:southern-han',
    'regime:chu-ma',
    'regime:min',
    'regime:yin-min',
    'regime:wu-yang',
    'regime:former-shu',
    'regime:later-shu',
    'regime:jingnan',
    'regime:northern-han',
  ];

  it('@m1 shipped TR-100: two same-regime 南唐 rules, no pieceIds, no donor, windows 953–954 (955 面) and 958–959 (960 面)', () => {
    const loaded = loadBorrowWindows();
    expect(loaded.issues).toEqual([]);
    const r100 = loaded.items.filter((r) => r.tr === 'TR-100');
    expect(
      r100.map((r) => [r.tanYear, r.regimeIds, r.donorRegimeId, r.pieceIds, r.windows, r.label]),
    ).toEqual([
      [955, [ST], undefined, undefined, [{ from: 953, to: 954 }], '邻年近似、借 955 谭图'],
      [960, [ST], undefined, undefined, [{ from: 958, to: 959 }], '邻年近似、借 960 谭图'],
    ]);
    // 十国其余政权没有本政权谭图面（只有 CHGIS 面或无面），不借谭图；TR-101 起另有借本政权 CHGIS 面的规则。
    for (const regimeId of TEN)
      expect(
        loaded.items.filter((r) => r.regimeIds.includes(regimeId) && r.source !== 'chgis'),
      ).toEqual([]);
    // 不另加入境年表行（同政权、每 tanYear 仅一面）。
    expect(loadBorrowEntryYears().items.filter((e) => e.regimeId === ST)).toEqual([]);
    expect(loadBorrowEntryYears().items).toHaveLength(761);
  });

  it('@m1 南唐 missing drops exactly 953–954 and 958–959; 937–952, 956–957, 961–975 stay missing', () => {
    const marks = loadMissingMarks()
      .items.map((x) => x.value)
      .filter((m) => m.regimeId === ST)
      .map((m) => [m.from, m.to]);
    expect(marks).toEqual([
      [937, 952],
      [956, 957],
      [961, 975],
    ]);
    const borrowed = new Set([953, 954, 958, 959]);
    const native = new Set([955, 960]);
    for (let year = 937; year <= 975; year++) {
      const missing = marks.some(([from, to]) => from! <= year && year <= to!);
      expect({ year, missing }).toEqual({
        year,
        missing: !borrowed.has(year) && !native.has(year),
      });
    }
  });

  it('@m1 borrow features: 955 面 [953, 955)、960 面 [958, 960)，标注「借 955/960 谭图（非本年实测）」', () => {
    const pieces = loadTerritoryPieces().items.map((i) => i.value);
    const rules = allBorrowRules().rules.filter((r) => r.tr === 'TR-100');
    const lives = regimeLives([{ id: ST, start: 937, end: 975 }]);
    const features = buildBorrowFeatures(pieces, lives, [907, 980], rules);
    expect(
      features.map((f) => [f.properties.id, f.properties.y0, f.properties.y1, f.properties.approx]),
    ).toEqual([
      ['piece:southern-tang-tan-m050a-955', 953, 955, '借 955 谭图（非本年实测）'],
      ['piece:southern-tang-tan-m050a-960', 958, 960, '借 960 谭图（非本年实测）'],
    ]);
  });
});

describe('@m1 TR-101 十国同政权借本政权 CHGIS 面（「借 YYYY CHGIS（非本年实测）」）', () => {
  const R = (id: string) => `regime:${id}`;

  it('@m1 borrowDisplayLabel keeps 谭图 labels byte-identical and marks CHGIS separately', () => {
    for (const year of [955, 960, 1111, 1142, 1208]) {
      expect(borrowDisplayLabel(year)).toBe(`借 ${year} 谭图（非本年实测）`);
      expect(borrowDisplayLabel(year, 'tan')).toBe(`借 ${year} 谭图（非本年实测）`);
    }
    expect(borrowDisplayLabel(1111)).toBe('借 1111 谭图（非本年实测）');
    expect(borrowDisplayLabel(907, 'chgis')).toBe('借 907 CHGIS（非本年实测）');
  });

  it('@m1 isBorrowableChgisPiece only takes same-regime, vf = vt = year, tracedFrom = chgis faces', () => {
    const pieces = loadTerritoryPieces().items.map((i) => i.value);
    const byId = new Map(pieces.map((p) => [p.props.id as string, p]));
    const wuyue = byId.get('piece:chgis-wuyue-907')!;
    const tang = byId.get('piece:southern-tang-tan-m050a-955')!;
    expect(isBorrowableChgisPiece(wuyue, R('wuyue'), 907)).toBe(true);
    expect(isBorrowableChgisPiece(wuyue, R('wuyue'), 955)).toBe(false);
    expect(isBorrowableChgisPiece(wuyue, R('wu-yang'), 907)).toBe(false);
    expect(isBorrowableChgisPiece(tang, R('southern-tang'), 955)).toBe(false);
    expect(isBorrowableTanPiece(wuyue, R('wuyue'), 907)).toBe(false);
    expect(isBorrowablePiece(tang, R('southern-tang'), 955)).toBe(true);
    expect(isBorrowablePiece(tang, R('southern-tang'), 955, 'chgis')).toBe(false);
    expect(isBorrowablePiece(wuyue, R('wuyue'), 907, 'chgis')).toBe(true);
  });

  it('@m1 shipped TR-101 rules: same-regime CHGIS windows, no donor / pieceIds / entry years', () => {
    const loaded = loadBorrowWindows();
    expect(loaded.issues).toEqual([]);
    const r101 = loaded.items.filter((r) => r.tr === 'TR-101');
    expect(
      r101.map((r) => [
        r.regimeIds,
        r.tanYear,
        r.source,
        r.donorRegimeId,
        r.pieceIds,
        r.windows,
        r.label,
      ]),
    ).toEqual([
      [
        [R('wuyue')],
        907,
        'chgis',
        undefined,
        undefined,
        [{ from: 908, to: 952 }],
        '邻年近似、借 907 CHGIS',
      ],
      [
        [R('wuyue')],
        955,
        'chgis',
        undefined,
        undefined,
        [{ from: 956, to: 957 }],
        '邻年近似、借 955 CHGIS',
      ],
      [
        [R('wuyue')],
        960,
        'chgis',
        undefined,
        undefined,
        [
          { from: 958, to: 959 },
          { from: 961, to: 974 },
        ],
        '邻年近似、借 960 CHGIS',
      ],
      [
        [R('chu-ma')],
        907,
        'chgis',
        undefined,
        undefined,
        [{ from: 908, to: 950 }],
        '邻年近似、借 907 CHGIS',
      ],
      [
        [R('northern-han')],
        955,
        'chgis',
        undefined,
        undefined,
        [
          { from: 951, to: 954 },
          { from: 956, to: 957 },
        ],
        '邻年近似、借 955 CHGIS',
      ],
      [
        [R('northern-han')],
        960,
        'chgis',
        undefined,
        undefined,
        [{ from: 958, to: 959 }],
        '邻年近似、借 960 CHGIS',
      ],
      [
        [R('southern-han')],
        955,
        'chgis',
        undefined,
        undefined,
        [
          { from: 951, to: 954 },
          { from: 956, to: 957 },
        ],
        '邻年近似、借 955 CHGIS',
      ],
      [
        [R('southern-han')],
        960,
        'chgis',
        undefined,
        undefined,
        [
          { from: 958, to: 959 },
          { from: 961, to: 970 },
        ],
        '邻年近似、借 960 CHGIS',
      ],
    ]);
    for (const rule of allBorrowRules().rules.filter((r) => r.tr === 'TR-101')) {
      expect(rule.entryYears).toBeUndefined();
      expect(rule.exitYears).toBeUndefined();
    }
    expect(loadBorrowEntryYears().items).toHaveLength(761);
    // 杨吴、闽、殷、前蜀、后蜀、荆南无借窗。
    for (const id of ['wu-yang', 'min', 'yin-min', 'former-shu', 'later-shu', 'jingnan'])
      expect(loaded.items.filter((r) => r.regimeIds.includes(R(id)))).toEqual([]);
  });

  it('@m1 validator rejects CHGIS rules with donorRegimeId or pieceIds, and a CHGIS year without a face', () => {
    const regimes = [
      { file: 'r.yaml', path: '$', value: { id: R('wuyue'), start: 907, end: 978 } },
    ];
    const pieces = loadTerritoryPieces().items.filter((i) => i.value.props.regimeId === R('wuyue'));
    const base: KeyYearBorrow = {
      tanYear: 907,
      source: 'chgis',
      windows: [{ from: 938, to: 952 }],
      regimeIds: [R('wuyue')],
      label: 'x',
      note: '',
      tr: 'T',
    };
    expect(checkKeyYearBorrows(regimes as never, pieces, [base])).toEqual([]);
    const msgs = (rule: KeyYearBorrow) =>
      checkKeyYearBorrows(regimes as never, pieces, [rule]).map((i) => i.message);
    expect(msgs({ ...base, pieceIds: ['piece:chgis-wuyue-907'] })).toContain(
      '借 CHGIS 面的同政权规则不得列 pieceIds',
    );
    expect(msgs({ ...base, tanYear: 930 })).toContain(
      '借图政权 regime:wuyue 没有 vf = vt = 930 且 tracedFrom = chgis 的 CHGIS 面可借',
    );
    // 不设 source 时仍按谭图口径：吴越没有谭图面。
    expect(msgs({ ...base, source: undefined })).toContain(
      '借图政权 regime:wuyue 没有 vf = vt = 907 且 tracedFrom = tan-atlas 的谭图面可借',
    );
  });

  it('@m1 a source other than chgis is rejected by the loader', () => {
    const root = mkdtempSync(join(tmpdir(), 'tr101-'));
    try {
      const file = join(root, 'data-src/regimes/territory/borrow-windows.yaml');
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(
        file,
        '- tanYear: 907\n  source: hartwell\n  label: x\n  tr: T\n  regimeIds: [regime:wuyue]\n  windows:\n    - { from: 938, to: 952 }\n',
      );
      const loaded = loadBorrowWindows(root);
      expect(loaded.items).toEqual([]);
      expect(loaded.issues).toHaveLength(1);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('@m1 CHGIS borrow features and index entries carry the CHGIS label; geometry is the source face byte for byte', () => {
    const pieces = loadTerritoryPieces().items.map((i) => i.value);
    const rules = allBorrowRules().rules.filter((r) => r.tr === 'TR-101');
    const lives = regimeLives([
      { id: R('wuyue'), start: 907, end: 978 },
      { id: R('chu-ma'), start: 907, end: 951 },
      { id: R('northern-han'), start: 951, end: 979 },
      { id: R('southern-han'), start: 917, end: 971 },
    ]);
    const features = buildBorrowFeatures(pieces, lives, [907, 980], rules);
    const byId = new Map(pieces.map((p) => [p.props.id as string, p]));
    for (const f of features) {
      expect(f.properties.approx).toBe(`借 ${f.properties.borrowedFrom} CHGIS（非本年实测）`);
      expect(JSON.stringify(f.geometry)).toBe(JSON.stringify(byId.get(f.properties.id)!.geometry));
    }
    const entries = borrowIndexEntries(pieces, lives, [907, 980], rules);
    expect(entries.every((e) => e.source === 'chgis')).toBe(true);
    expect(entries.every((e) => e.label === `借 ${e.tanYear} CHGIS（非本年实测）`)).toBe(true);
    // 谭图规则的索引条目不带 source 字段（字节不变）。
    const tanEntries = borrowIndexEntries(
      pieces,
      regimeLives([{ id: 'regime:southern-tang', start: 937, end: 975 }]),
      [907, 980],
      allBorrowRules().rules.filter((r) => r.tr === 'TR-100'),
    );
    expect(tanEntries.map((e) => Object.keys(e).includes('source'))).toEqual([false, false]);
  });
});

describe('@m1 TR-102 吴越 908–937 借本政权 907 CHGIS 面；杨吴仍标缺', () => {
  it('@m1 吴越 907 rule is one window 908–952 and 杨吴 908–937 missing carries the ruling text', () => {
    const rule = loadBorrowWindows().items.find(
      (r) => r.regimeIds.includes('regime:wuyue') && r.tanYear === 907,
    )!;
    expect(rule.source).toBe('chgis');
    expect(rule.windows).toEqual([{ from: 908, to: 952 }]);
    expect(rule.note).toContain('「楊渥將周本、陳章圍蘇州」「淮人以為神，遂大敗之，本等走」');
    const missing = loadMissingMarks().items.map((i) => i.value);
    const wy = missing.filter((m) => m.regimeId === 'regime:wu-yang');
    expect(wy.map((m) => [m.from, m.to])).toEqual([
      [902, 906],
      [908, 937],
    ]);
    expect(wy[1]!.note).toContain('与吴越借面争地（苏常一带），宁少勿多');
    expect(missing.filter((m) => m.regimeId === 'regime:wuyue').map((m) => [m.from, m.to])).toEqual(
      [
        [953, 954],
        [975, 978],
      ],
    );
  });
});
