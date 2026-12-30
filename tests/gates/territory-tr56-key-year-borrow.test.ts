import { bbox, featureCollection, intersect } from '@turf/turf';
import { beforeAll, describe, expect, it } from 'vitest';
import { MVP_RANGE } from '../../src/config';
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
import {
  allBorrowRules,
  isBorrowableChgisPiece,
  isBorrowableTanPiece,
} from '../../scripts/lib/territory-borrow';
import { checkKeyYearBorrows } from '../../scripts/validate/territory';
import {
  borrowedRegimes,
  type TerritoryIndex as ClientTerritoryIndex,
} from '../../src/map/territory';

/**
 * TR-56（负责人裁定 2026-11-10）+ TR-57（1101–1110 年段，2026-11-12）：
 * 北宋关键邻年 1000 / 1040 / 1080 / 1100 / 1126 的宋腹地曾因 TR-28 邻年裁切只剩约 7–8 万 km²
 * CHGIS 边角而整片空白。现借 1111 谭图北宋 / 辽 / 西夏面在这五个离散年以及 TR-57 窗 1101–1110
 * 显示（独立 borrow 图层，标「邻年近似、借 1111 谭图」）。本门禁锁定：上述年份宋面回到 1111
 * 谭图主体量级；1111 本身不变、无借面。
 * TR-58（2026-11-12）：再借 1112–1119（宋、西夏）与 1112–1114（辽；1115 金兴起不借辽面，仍缺）。
 * TR-59（2026-11-12）：北宋腹地 979–1099（避开 1000/1040/1080 关键年，分四段），故 1001 / 1039
 * 不再空。
 * TR-60（2026-11-12）：1120–1125 宋、西夏借 1111（辽不借，燕山府路不画），1126 接关键年。27 个开边、纳土晚入宋的沿边府州军按 borrow-entry-years.yaml（《宋史·地理志》
 * 置年 / 收复年）逐年显示，关键年与年段同用该表：置年前一年无、当年有，相邻年不闪。
 * TR-60 B（2026-11-12）：960–978 宋初统一窗，入宋年表扩至 195 行（荆南湖南 963、后蜀 965、南汉 971、
 * 南唐 975、漳泉吴越 978、北汉 979、晋宁军东面 1099），北宋 960–1126 除 1111 外不再标 missing。
 * TR-61（2026-11-12）：南宋 1127–1141 跨政权借 1111 谭图北宋面，只借入境年表里南宋白名单 155 面
 * （两浙、江南、福建、广南、荆湖、川峡未陷之地，1127 起），标「近似、借 1111 谭图北宋面（南宋存地）」；
 * 两淮、京西、陕西、京东、河北、河东及洞庭三州等不画；金仍缺。
 * TR-62（2026-11-12）：南宋 1142–1160 绍兴和议窗，第二条跨政权规则，同表白名单再加 28 面（1142 起：
 * 淮水以南两淮 15、襄随郢均房金 6、阶成岷凤 4、鼎澧岳 3），共 183 面；跨淮泗寿、淮北亳宿海涟水、割金唐邓、
 * 割半商秦、光化信阳等不画；1161 起南宋仍缺。
 * TR-63（2026-11-12）：金 1142–1160 第三条跨政权规则，同表金白名单 119 面（《金史·地理志》卷24–26 逐面，
 * 1142 起），标「近似、借 1111 谭图北宋面（金地）」；与南宋白名单不相交、同年几何重叠只余舍入；
 * 割半商秦、只割南四十里的邓、跨淮泗寿、宋金冲突的海州、入夏 / 吐蕃及无金史条的沿边面、麟府面、辽故地不画；
 * 金 missing 拆为 1115–1141 与 1161–1234。
 * TR-64（2026-11-12）：隆兴和议（《宋史》卷033「地界如紹興之時」、《金史》卷87「歸海、泗、唐、鄧州所侵地」）后
 * 1165–1205（窗 [1165, 1206)）南宋、金各加一条跨政权规则，沿用各自白名单（183 / 119 面），只延长显示窗；1161–1164 战时两边留缺，
 * 1206 开禧北伐开战起留缺（从严）；missing 南宋拆为 1161–1164、1206–1279，金拆为 1115–1141、1161–1164、1206–1234。
 * TR-65（2026-11-12）：嘉定和议（《金史》卷98「自盱眙至唐、鄧畫界仍舊」）后南宋 1209–1216、金 1209–1210 沿用各自白名单；
 * 1206–1208 两边留缺；南宋 1217 宋金再战起缺，金 1211 蒙古来侵起缺。
 * TR-66（2026-11-12）：西夏 1127–1204 借本政权 1111 谭图面（单面，核心地带；此后所得西安州、定边军、府州等不画），
 * 1205 蒙古始攻夏起缺；与同年南宋 / 金借面不重叠。
 * TR-73（2026-11-13）：西夏 1205–1206 续借同一单面（另一段），1207「克斡羅孩城」夏面首次失城起留缺至 1227。
 * TR-75（2026-11-13）：南宋 / 金 1161–1164（完颜亮南侵至隆兴和议前）与 1206–1208（开禧北伐至嘉定和议交割）各加一条跨政权规则，
 * 只画整窗都在本朝手的面（pieceIds：南宋 171 / 170、金 95 面；金 1206–1208 白名单内无失守，画满 119 面），这两段不再标 missing。
 * TR-68（2026-11-13）：南宋 1225–1233（金正大元年「更不南伐」后至端平入洛前）沿用南宋白名单 183 面，
 * 24 面按入境年表 to 在窗内逐面退出（光州、楚州 1225；关外四州与沔州、兴元府 1227；泰州 1230；
 * 利州路诸州、果州与金房均 1231；德安府、随州 1233）；1217–1224 宋金再战仍缺。
 * TR-70（2026-11-13）：南宋 1234–1235（金亡后至宋蒙战争全面展开前）沿用同一白名单，TR-68 已退出的 24 面不画，
 * 襄州、郢州 1235 起退出（《元史》卷002 曲出「遂徇襄、鄧，入郢」）。
 * TR-71（2026-11-13）：南宋 1236–1274、1275–1277 只画核心区 89 面（pieceIds：两浙、江东西、福建、广东西、湖南），
 * 按入境年表 to 逐面退出（邕州 1258；兀良合台过境 16 面 1259；衢州 1264 守臣弃城；1275 起 22 面、1276 起 38 面、1277 起 4 面、1278 起末 7 面）；
 * 1278–1279 无面可画，留缺。
 * TR-72（2026-11-13）：金 1211–1233 沿用金白名单 119 面，116 面按入境年表 to 逐面首次失守（州城被攻破、降附或弃守）退出
 * （1211 起 8 面、1213 起 46 面……1233 起开封府 3 面与唐州、1234 起末面蔡州），归德、宿、单 3 面画至 1233，1234 留缺；
 * 南宋 1217–1224 只画整窗在宋手的 168 面（pieceIds，白名单减去窗内易手 15 面，含守臣弃城的巴州）。
 * TR-74（2026-11-13）：辽 1115–1121 借本政权 1111 谭图 7 面，按入境年表 to 逐面首次失守退出（东京道 2 面 1114，同时截去 TR-58 的 1114；
 * 中京道 1116；上京道 2 面 1117；西京道、南京道 1122）：1114 画 5 面、1115 画 5 面、1116 画 4 面、1117–1121 画 2 面，1122–1125 留缺。
 * TR-94（2026-11-16）：辽 907–1099 同政权借同一 7 面，按 TR-74 入辽年晚入，避开 1000/1040/1080 关键年分四段（911–999、1001–1039、1041–1079、1081–1099）；
 * 907–910 仍缺，911 起 1 面、918 起 3 面、928 起 5 面、938 起七面；1122–1125 仍缺。
 * TR-76（2026-11-13）：伪齐 1130–1137 跨政权借 1111 北宋面白名单 21 面（京东东路 9、京东西路 9、开封府 3），整窗不变，不再标 missing；
 * 京西北、河北、宿亳、陕西不画。与同年南宋（TR-61）、西夏（TR-66）借面不重叠。
 * TR-82（2026-11-13）：金 1116–1141 跨政权借 1111 谭图辽面 5 面（捐面辽），逐面入金：东京道 2 面 1116、上京道 m0518 面 1120、
 * 中京道 1122、南京道 1126；上京道 m0517 面、西京道不画；北宋、伪齐故地不画；金 missing 1115–1141 缩为 1115。
 * 金入境年表 TR-82 行不属金史地理志白名单（下列白名单用例按 tr 排除）。
 * TR-83（2026-11-13）：5 个借辽面接进金 1142–1213 各窗（与 TR-63 / TR-75 / TR-64 / TR-75 / TR-65 / TR-72 对齐），
 * 按首次失守逐面退出：东京道 m0518 面 1161、东京道 m0519 面 / 上京道 m0518 面 / 南京道面 1211、中京道面 1214。
 * 金北宋面白名单用例只看北宋面（`notLiao`）。
 */
/** TR-69：构建与图例统一的借图标注（逐字）。 */
const BORROW_1111 = '借 1111 谭图（非本年实测）';
const SONG = 'regime:northern-song';
const LIAO = 'regime:khitan-liao';
const XIA = 'regime:western-xia';
const SS = 'regime:southern-song';
const JIN = 'regime:jin';
const QI = 'regime:liu-qi';
const MON = 'regime:mongol-yuan';
const DALI = 'regime:later-dali';
const BORROW_1142 = '借 1142 谭图（非本年实测）';
const BORROW_1208 = '借 1208 谭图（非本年实测）';
/** TR-100：南唐同政权借本政权 955 / 960 谭图面。 */
const BORROW_955 = '借 955 谭图（非本年实测）';
const BORROW_960 = '借 960 谭图（非本年实测）';
const ST = 'regime:southern-tang';
const KEY_YEARS = [1000, 1040, 1080, 1100, 1126];
/** 1111 谭图北宋面主体约 254.8 万 km²；残片约 7.3–8.0 万 km²。 */
const SONG_TAN_BODY_MIN_KM2 = 2_400_000;
/** 入宋年表扣去晚入宋府州后，1000 / 1040 腹地借面约 236 万 km²（仍远大于残片）。 */
const SONG_HINTERLAND_MIN_KM2 = 2_300_000;
const SONG_RESIDUAL_MAX_KM2 = 100_000;

let input: TerritoryBuildInput;
let layers: TerritoryLayers;
let index: TerritoryIndex;
const borrows = allBorrowRules(ROOT_DIR).rules;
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

/** TR-83：金借辽面另计，金北宋面白名单用例只看北宋面。 */
function notLiao(features: TerritoryLayers['piece']) {
  return features.filter((f) => !String(f.properties?.id).startsWith('piece:khitan-liao-'));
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
  layers = buildTerritoryLayers(input, MVP_RANGE, borrows);
  index = buildTerritoryIndex(input, layers, MVP_RANGE, borrows);
}, 120_000);

describe('@m1 TR-56 key-year borrow on repository data', () => {
  it('@m1 borrow config passes the validator check', () => {
    expect(
      checkKeyYearBorrows(
        loadRegimes(ROOT_DIR).items,
        loadTerritoryPieces(ROOT_DIR).items,
        borrows,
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
      expect({ year, body: borrowed > SONG_HINTERLAND_MIN_KM2 }).toEqual({ year, body: true });
      expect({ year, total: native + borrowed > SONG_HINTERLAND_MIN_KM2 }).toEqual({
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

  it('@m1 TR-57 window 1101–1110 has borrow fill and no missing', () => {
    for (const year of [1105, 1110]) {
      const borrowed = shown(layers.borrow, SONG, year);
      expect({ year, count: borrowed.length > 0 }).toEqual({ year, count: true });
      expect({ year, body: areaOf(borrowed) > SONG_TAN_BODY_MIN_KM2 }).toEqual({
        year,
        body: true,
      });
      expect(shown(layers.piece, SONG, year)).toEqual([]);
      const mark = index.missing.find((m) => m.regimeId === SONG && m.from <= year && m.to >= year);
      expect({ year, missing: mark !== undefined }).toEqual({ year, missing: false });
    }
    const starts = new Set(layers.borrow.map((f) => f.properties?.y0 as number));
    // TR-59 腹地窗 979–1099 与 TR-60 B 宋初窗 960–978 都只借宋面，段起点随入宋年变化，单独核。
    // TR-94 起辽同政权挖洞窗亦落在这些年，1001 / 1041 / 1081 会同时出现辽面。
    const inTr59 = (y: number) => y >= 960 && y <= 1099 && y !== 1000 && y !== 1040 && y !== 1080;
    // TR-57 窗 1101–1110 内的段起点由入境年表推算（TR-59 起关键年与年段共用该表）：
    // 窗首 1101，加上 1111 入境年表中 from 落在 (1101, 1110] 的入宋年（湟州 / 靖州 1103、廓州 / 西宁州 1104、
    // 平州 1105、怀德军 / 积石军 / 洮州 / 溱州 / 纯州 / 珍州 / 播州 / 遵义军 1108、滋州 / 承州 1109，见 borrow-entry-years.yaml）。
    const tr57 = borrows.find((r) => r.tr === 'TR-57')!;
    expect(tr57.windows).toEqual([{ from: 1101, to: 1110 }]);
    const w57 = tr57.windows![0]!;
    const inTr57 = (y: number) => y >= w57.from && y <= w57.to;
    const tr57Rows = allBorrowRules(ROOT_DIR).entries.filter(
      (e) => e.tanYear === tr57.tanYear && (tr57.regimeIds?.includes(e.regimeId) ?? true),
    );
    const tr57Row = new Map(tr57Rows.map((e) => [`${e.regimeId}|${e.pieceId}`, e]));
    const tr57Starts = [
      ...new Set([
        w57.from,
        ...tr57Rows.map((e) => e.from).filter((y) => y > w57.from && inTr57(y)),
      ]),
    ].sort((a, b) => a - b);
    // 锚定入境年表：若表中这些行被删改，此处先失败。
    expect(tr57Starts).toEqual([1101, 1103, 1104, 1105, 1108, 1109]);
    expect([...starts].filter(inTr57).sort((a, b) => a - b)).toEqual(tr57Starts);
    expect([...starts].filter((y) => !inTr59(y) && !inTr57(y)).sort((a, b) => a - b)).toEqual([
      // TR-80：南宋 12 面提前 from，TR-61 窗内加段起点 1131 / 1133 / 1134 / 1135 / 1136。
      // TR-82：金借辽面逐面入金，加段起点 1116 / 1122（1120、1126 已有）。
      // 金 1127–1141 华北：河北 / 河东 from 1128、1129 加段起点。
      // TR-86：蒙古所得故金地逐面入境，加段起点 1213 / 1216 / 1218 / 1219 / 1220 / 1221 /
      // 1222 / 1227 / 1231 / 1232 / 1233（1211、1217 已有；裁定后 1214 无新面）。
      // TR-87：宋地入元首窗逐面入境，加段起点 1253 / 1254 / 1258（1234、1236 已有）。
      // TR-88：宋地入元第二窗逐面入境，加段起点 1273 / 1274 / 1276（1275 已有）。
      // TR-89：TR-87 续窗在 1260 起新段；二王至崖山逐面入境，加段起点 1277 / 1278 / 1279。
      // TR-90：西夏故地兰、会 1226 起画；1280 为已入面续窗新段（TR-93 起 MVP 层含 1280–1368）。
      // TR-91：后理同政权借窗 1143–1253，加段起点 1143（1142 已有；1254 蒙古借后理面与 TR-87 均州同年，不另加）。
      // TR-92：漠北同政权续借 1209–1368，MVP 层段起点 1209（已有）。
      // TR-94：辽按入辽年晚入，加段起点 911 / 918 / 928 / 938（1001 / 1041 / 1081 已在 TR-59 年段内）。
      // TR-100：南唐同政权借 955 面 953–954、960 面 958–959，加段起点 953 / 958。
      // TR-101：十国借本政权 CHGIS 面，加段起点 908（楚）/ 951（北汉、南汉）/ 956（938、958 已有；961 落在 TR-59 年段内）。
      908, 911, 918, 928, 938, 951, 953, 956, 958, 1000, 1040, 1080, 1100, 1112, 1115, 1116, 1120,
      1122, 1126, 1127, 1128, 1129, 1130, 1131, 1133, 1134, 1135, 1136, 1142, 1143, 1161, 1165,
      1205, 1206, 1209, 1211, 1213, 1216, 1217, 1218, 1219, 1220, 1221, 1222, 1225, 1226, 1227,
      1231, 1232, 1233, 1234, 1236, 1253, 1254, 1258, 1260, 1273, 1274, 1275, 1276, 1277, 1278,
      1279, 1280,
    ]);
    for (const y of [960, 963, 965, 971, 975, 978, 979, 1001, 1041, 1081])
      expect(starts.has(y)).toBe(true);
    // TR-101：吴越 961–974、南汉 961–970 借本政权 960 CHGIS 面，段起点 961 亦落在此区间。
    for (const f of layers.borrow.filter((x) => inTr59(x.properties?.y0 as number)))
      expect(
        f.properties?.y0 === 961 && f.properties?.borrowedFrom === 960
          ? ['regime:wuyue', 'regime:southern-han']
          : [SONG, LIAO],
      ).toContain(f.properties?.regimeId);
    // 窗内每个借面（全境借图）：y0 = max(窗首, 该面入境年)，y1 = 1111（谭图年，有出年则取出年）。
    const windowed = layers.borrow.filter((f) => inTr57(f.properties?.y0 as number));
    expect(windowed.length).toBeGreaterThan(0);
    for (const f of windowed) {
      const id = f.properties?.id as string;
      const regimeId = f.properties?.regimeId as string;
      const row = tr57Row.get(`${regimeId}|${id}`) as { from: number; to?: number } | undefined;
      expect({ id, y0: f.properties?.y0, y1: f.properties?.y1 }).toEqual({
        id,
        y0: Math.max(w57.from, row?.from ?? w57.from),
        y1: Math.min(w57.to + 1, row?.to ?? Infinity),
      });
    }
    for (const y of tr57Starts) expect(windowed.some((f) => f.properties?.y0 === y)).toBe(true);
  });

  it('@m1 borrows 辽 / 西夏 only within their lifespans and labels the approximation', () => {
    const byRegime = Object.fromEntries(
      index.borrows.filter((b) => b.tanYear === 1111).map((b) => [b.regimeId, b.years]),
    );
    expect(byRegime).toEqual({
      [SONG]: [1000, 1040, 1080, 1100, 1126],
      [LIAO]: [1000, 1040, 1080, 1100],
      [XIA]: [1040, 1080, 1100, 1126],
      [SS]: [],
      [JIN]: [],
      [QI]: [],
      [MON]: [],
    });
    // TR-69：索引每窗自带标注与 TR 号（同一政权多窗各自标注，不再只留第一条）。
    const B = BORROW_1111;
    const byWindow = Object.fromEntries(
      index.borrows.filter((b) => b.tanYear === 1111).map((b) => [b.regimeId, b.windows]),
    );
    expect(byWindow).toEqual({
      [SONG]: [
        { from: 1101, to: 1110, label: B, tr: 'TR-57' },
        { from: 1112, to: 1119, label: B, tr: 'TR-58' },
        { from: 979, to: 999, label: B, tr: 'TR-59' },
        { from: 1001, to: 1039, label: B, tr: 'TR-59' },
        { from: 1041, to: 1079, label: B, tr: 'TR-59' },
        { from: 1081, to: 1099, label: B, tr: 'TR-59' },
        { from: 1120, to: 1125, label: B, tr: 'TR-60' },
        { from: 960, to: 978, label: B, tr: 'TR-60' },
      ],
      [LIAO]: [
        { from: 1101, to: 1110, label: B, tr: 'TR-57' },
        { from: 1112, to: 1114, label: B, tr: 'TR-58' },
        { from: 911, to: 999, label: B, tr: 'TR-94' },
        { from: 1001, to: 1039, label: B, tr: 'TR-94' },
        { from: 1041, to: 1079, label: B, tr: 'TR-94' },
        { from: 1081, to: 1099, label: B, tr: 'TR-94' },
        { from: 1115, to: 1121, label: B, tr: 'TR-74' },
      ],
      [XIA]: [
        { from: 1101, to: 1110, label: B, tr: 'TR-57' },
        { from: 1112, to: 1119, label: B, tr: 'TR-58' },
        { from: 1120, to: 1125, label: B, tr: 'TR-60' },
        { from: 1127, to: 1204, label: B, tr: 'TR-66' },
        { from: 1205, to: 1206, label: B, tr: 'TR-73' },
      ],
      [SS]: [
        { from: 1127, to: 1141, label: B, tr: 'TR-61' },
        { from: 1142, to: 1160, label: B, tr: 'TR-62' },
        { from: 1161, to: 1164, label: B, tr: 'TR-75' },
        { from: 1165, to: 1205, label: B, tr: 'TR-64' },
        { from: 1206, to: 1208, label: B, tr: 'TR-75' },
        { from: 1209, to: 1216, label: B, tr: 'TR-65' },
        { from: 1225, to: 1233, label: B, tr: 'TR-68' },
        { from: 1234, to: 1235, label: B, tr: 'TR-70' },
        { from: 1236, to: 1274, label: B, tr: 'TR-71' },
        { from: 1275, to: 1277, label: B, tr: 'TR-71' },
        { from: 1217, to: 1224, label: B, tr: 'TR-72' },
      ],
      [JIN]: [
        { from: 1142, to: 1160, label: B, tr: 'TR-63' },
        { from: 1161, to: 1164, label: B, tr: 'TR-75' },
        { from: 1165, to: 1205, label: B, tr: 'TR-64' },
        { from: 1206, to: 1208, label: B, tr: 'TR-75' },
        { from: 1209, to: 1210, label: B, tr: 'TR-65' },
        { from: 1211, to: 1233, label: B, tr: 'TR-72' },
        { from: 1116, to: 1141, label: B, tr: 'TR-82' },
        { from: 1127, to: 1141, label: B, tr: 'TR-85' },
        // TR-83：金借辽面接续窗，与金借北宋面各窗对齐（止 1213）。
        { from: 1142, to: 1160, label: B, tr: 'TR-83' },
        { from: 1161, to: 1164, label: B, tr: 'TR-83' },
        { from: 1165, to: 1205, label: B, tr: 'TR-83' },
        { from: 1206, to: 1208, label: B, tr: 'TR-83' },
        { from: 1209, to: 1210, label: B, tr: 'TR-83' },
        { from: 1211, to: 1213, label: B, tr: 'TR-83' },
      ],
      [QI]: [{ from: 1130, to: 1137, label: B, tr: 'TR-76' }],
      [MON]: [
        // 两则规则（捐面北宋 / 辽）同窗，索引按政权合并后两条窗都保留。
        { from: 1211, to: 1233, label: B, tr: 'TR-86' },
        { from: 1211, to: 1233, label: B, tr: 'TR-86' },
        { from: 1234, to: 1259, label: B, tr: 'TR-87' },
        { from: 1260, to: 1276, label: B, tr: 'TR-88' },
        { from: 1277, to: 1279, label: B, tr: 'TR-89' },
        { from: 1234, to: 1279, label: B, tr: 'TR-89' },
        { from: 1234, to: 1279, label: B, tr: 'TR-89' },
        { from: 1260, to: 1279, label: B, tr: 'TR-89' },
        { from: 1277, to: 1279, label: B, tr: 'TR-89' },
        // TR-93：MVP_RANGE 为 [907, 1369)，1280–1368 续窗进入本索引；西夏故地窗不再裁到 1279。
        { from: 1280, to: 1368, label: B, tr: 'TR-90' },
        { from: 1280, to: 1368, label: B, tr: 'TR-90' },
        { from: 1226, to: 1368, label: B, tr: 'TR-90' },
        { from: 1227, to: 1368, label: B, tr: 'TR-90' },
      ],
    });
    expect(shown(layers.borrow, LIAO, 1126)).toEqual([]);
    expect(shown(layers.borrow, XIA, 1000)).toEqual([]);
    expect(shown(layers.borrow, LIAO, 1105).length).toBeGreaterThan(0);
    expect(shown(layers.borrow, XIA, 1105).length).toBeGreaterThan(0);
    const daliBorrow = index.borrows.find((b) => b.regimeId === DALI && b.tanYear === 1142);
    expect(daliBorrow?.years).toEqual([]);
    expect(daliBorrow?.windows).toEqual([
      { from: 1143, to: 1253, label: BORROW_1142, tr: 'TR-91' },
    ]);
    expect(daliBorrow?.label).toBe(BORROW_1142);
    const mon1142 = index.borrows.find((b) => b.regimeId === MON && b.tanYear === 1142);
    expect(mon1142?.years).toEqual([]);
    expect(mon1142?.windows).toEqual([{ from: 1254, to: 1368, label: BORROW_1142, tr: 'TR-91' }]);
    expect(mon1142?.label).toBe(BORROW_1142);
    const mon1208 = index.borrows.find((b) => b.regimeId === MON && b.tanYear === 1208);
    expect(mon1208?.years).toEqual([]);
    expect(mon1208?.windows).toEqual([{ from: 1209, to: 1368, label: BORROW_1208, tr: 'TR-92' }]);
    expect(mon1208?.label).toBe(BORROW_1208);
    // 配置规则的说明标注不变：TR-61 南宋、TR-63 金跨政权借图另有标注（非邻年），其余政权为「邻年近似」。
    const labelOf = ({
      tanYear,
      regimeIds,
      tr,
      donorRegimeId,
      windows,
      pieceIds,
      source,
    }: {
      tanYear: number;
      regimeIds: readonly string[];
      tr: string;
      donorRegimeId?: string;
      windows?: readonly { from: number; to: number }[];
      pieceIds?: readonly string[];
      source?: string;
    }) =>
      source === 'chgis'
        ? `邻年近似、借 ${tanYear} CHGIS`
        : regimeIds.every((r) => r === ST)
          ? `邻年近似、借 ${tanYear} 谭图`
          : regimeIds.every((r) => r === SS)
            ? tr === 'TR-71'
              ? '近似、借 1111 谭图北宋面（南宋核心区）'
              : '近似、借 1111 谭图北宋面（南宋存地）'
            : regimeIds.every((r) => r === JIN)
              ? tr === 'TR-82' || tr === 'TR-83'
                ? '近似、借 1111 谭图辽面（金地）'
                : '近似、借 1111 谭图北宋面（金地）'
              : regimeIds.every((r) => r === QI)
                ? '近似、借 1111 谭图北宋面（刘豫齐地）'
                : regimeIds.every((r) => r === MON)
                  ? tr === 'TR-92'
                    ? '近似、借 1208 谭图漠北面'
                    : tr === 'TR-91'
                      ? '近似、借 1142 谭图后理面（蒙古所得大理故地）'
                      : tr === 'TR-90'
                        ? donorRegimeId === LIAO
                          ? '近似、借 1111 谭图辽面（蒙古/元已入面延至 1368）'
                          : donorRegimeId === XIA
                            ? '近似、借 1111 谭图西夏面（蒙古所得西夏故地）'
                            : windows?.[0]?.from === 1280
                              ? '近似、借 1111 谭图北宋面（蒙古/元已入面延至 1368）'
                              : '近似、借 1111 谭图北宋面（蒙古所得西夏故地）'
                        : tr === 'TR-89'
                          ? donorRegimeId === LIAO
                            ? '近似、借 1111 谭图辽面（蒙古/元已入面延至 1279）'
                            : windows?.[0]?.from === 1277 && pieceIds?.length === 45
                              ? '近似、借 1111 谭图北宋面（蒙古所得故宋地／二王至崖山）'
                              : '近似、借 1111 谭图北宋面（蒙古/元已入面延至 1279）'
                          : tr === 'TR-88'
                            ? '近似、借 1111 谭图北宋面（蒙古所得故宋地）'
                            : tr === 'TR-87'
                              ? '近似、借 1111 谭图北宋面（蒙古所得故宋地／金末余面）'
                              : donorRegimeId === LIAO
                                ? '近似、借 1111 谭图辽面（蒙古所得故金地）'
                                : '近似、借 1111 谭图北宋面（蒙古所得故金地）'
                  : regimeIds.every((r) => r === DALI)
                    ? '近似、借 1142 谭图后理面'
                    : regimeIds.some((r) => r === SS || r === JIN || r === QI || r === MON)
                      ? 'mixed'
                      : '邻年近似、借 1111 谭图';
    for (const rule of borrows) expect(rule.label).toBe(labelOf(rule));
    // TR-69：构建出的索引与要素统一按窗标「借 1111 谭图（非本年实测）」（西夏 1204 不再显示「邻年近似」）。
    for (const entry of index.borrows) {
      const want =
        entry.source === 'chgis'
          ? `借 ${entry.tanYear} CHGIS（非本年实测）`
          : entry.tanYear === 1142
            ? BORROW_1142
            : entry.tanYear === 1208
              ? BORROW_1208
              : entry.tanYear === 955
                ? BORROW_955
                : entry.tanYear === 960
                  ? BORROW_960
                  : BORROW_1111;
      expect(entry.label).toBe(want);
      expect(entry.windows?.every((w) => w.label === want)).toBe(true);
    }
    for (const f of layers.borrow) {
      const from = f.properties?.borrowedFrom;
      // TR-101：借本政权 CHGIS 面另标「借 YYYY CHGIS（非本年实测）」。
      if ((f.properties?.id as string).startsWith('piece:chgis-')) {
        expect(f.properties?.approx).toBe(`借 ${from} CHGIS（非本年实测）`);
        expect([907, 955, 960]).toContain(from);
        expect(f.properties?.id).toBe(
          `piece:chgis-${(f.properties?.regimeId as string).slice('regime:'.length)}-${from}`,
        );
        continue;
      }
      expect(f.properties?.approx).toBe(
        from === 1142
          ? BORROW_1142
          : from === 1208
            ? BORROW_1208
            : from === 955
              ? BORROW_955
              : from === 960
                ? BORROW_960
                : BORROW_1111,
      );
      expect([955, 960, 1111, 1142, 1208]).toContain(from);
      // TR-100：955 / 960 借面只属南唐。
      if (from === 955 || from === 960) expect(f.properties?.regimeId).toBe(ST);
    }
    const client = { ...index, range: MVP_RANGE } as unknown as ClientTerritoryIndex;
    expect(borrowedRegimes(client, 1204).map((r) => [r.name, r.label, r.window])).toEqual([
      ['金', BORROW_1111, { from: 1165, to: 1205, tr: 'TR-64' }],
      ['大理（后理）', BORROW_1142, { from: 1143, to: 1253, tr: 'TR-91' }],
      ['南宋', BORROW_1111, { from: 1165, to: 1205, tr: 'TR-64' }],
      ['西夏', BORROW_1111, { from: 1127, to: 1204, tr: 'TR-66' }],
    ]);
    // TR-72 起金 1211–1233、南宋 1217–1224 亦借图；1234 金已无面，只剩南宋。
    expect(borrowedRegimes(client, 1230).map((r) => [r.name, r.label, r.window])).toEqual([
      ['金', BORROW_1111, { from: 1211, to: 1233, tr: 'TR-72' }],
      ['大理（后理）', BORROW_1142, { from: 1143, to: 1253, tr: 'TR-91' }],
      ['大蒙古国/元', BORROW_1111, { from: 1211, to: 1233, tr: 'TR-86' }],
      ['南宋', BORROW_1111, { from: 1225, to: 1233, tr: 'TR-68' }],
    ]);
    expect(borrowedRegimes(client, 1220).map((r) => [r.name, r.label, r.window])).toEqual([
      ['金', BORROW_1111, { from: 1211, to: 1233, tr: 'TR-72' }],
      ['大理（后理）', BORROW_1142, { from: 1143, to: 1253, tr: 'TR-91' }],
      ['大蒙古国/元', BORROW_1111, { from: 1211, to: 1233, tr: 'TR-86' }],
      ['南宋', BORROW_1111, { from: 1217, to: 1224, tr: 'TR-72' }],
    ]);
    expect(borrowedRegimes(client, 1233).map((r) => [r.name, r.label, r.window])).toEqual([
      ['金', BORROW_1111, { from: 1211, to: 1233, tr: 'TR-72' }],
      ['大理（后理）', BORROW_1142, { from: 1143, to: 1253, tr: 'TR-91' }],
      ['大蒙古国/元', BORROW_1111, { from: 1211, to: 1233, tr: 'TR-86' }],
      ['南宋', BORROW_1111, { from: 1225, to: 1233, tr: 'TR-68' }],
    ]);
    expect(borrowedRegimes(client, 1234).map((r) => [r.name, r.label, r.window])).toEqual([
      ['大理（后理）', BORROW_1142, { from: 1143, to: 1253, tr: 'TR-91' }],
      ['大蒙古国/元', BORROW_1111, { from: 1234, to: 1259, tr: 'TR-87' }],
      ['南宋', BORROW_1111, { from: 1234, to: 1235, tr: 'TR-70' }],
    ]);
    expect(borrowedRegimes(client, 1250).map((r) => [r.name, r.label, r.window])).toEqual([
      ['大理（后理）', BORROW_1142, { from: 1143, to: 1253, tr: 'TR-91' }],
      ['大蒙古国/元', BORROW_1111, { from: 1234, to: 1259, tr: 'TR-87' }],
      ['南宋', BORROW_1111, { from: 1236, to: 1274, tr: 'TR-71' }],
    ]);
    expect(borrowedRegimes(client, 1260).map((r) => [r.name, r.label, r.window])).toEqual([
      ['大蒙古国/元', BORROW_1111, { from: 1260, to: 1276, tr: 'TR-88' }],
      ['南宋', BORROW_1111, { from: 1236, to: 1274, tr: 'TR-71' }],
    ]);
    expect(borrowedRegimes(client, 1275).map((r) => [r.name, r.label, r.window])).toEqual([
      ['大蒙古国/元', BORROW_1111, { from: 1260, to: 1276, tr: 'TR-88' }],
      ['南宋', BORROW_1111, { from: 1275, to: 1277, tr: 'TR-71' }],
    ]);
    expect(borrowedRegimes(client, 1276).map((r) => [r.name, r.label, r.window])).toEqual([
      ['大蒙古国/元', BORROW_1111, { from: 1260, to: 1276, tr: 'TR-88' }],
      ['南宋', BORROW_1111, { from: 1275, to: 1277, tr: 'TR-71' }],
    ]);
    expect(borrowedRegimes(client, 1277).map((r) => [r.name, r.label, r.window])).toEqual([
      ['大蒙古国/元', BORROW_1111, { from: 1277, to: 1279, tr: 'TR-89' }],
      ['南宋', BORROW_1111, { from: 1275, to: 1277, tr: 'TR-71' }],
    ]);
    expect(borrowedRegimes(client, 1278).map((r) => [r.name, r.label, r.window])).toEqual([
      ['大蒙古国/元', BORROW_1111, { from: 1277, to: 1279, tr: 'TR-89' }],
    ]);
    expect(borrowedRegimes(client, 1279).map((r) => [r.name, r.label, r.window])).toEqual([
      ['大蒙古国/元', BORROW_1111, { from: 1277, to: 1279, tr: 'TR-89' }],
    ]);
    expect(borrowedRegimes(client, 1280).map((r) => [r.name, r.label, r.window])).toEqual([
      ['大蒙古国/元', BORROW_1111, { from: 1280, to: 1368, tr: 'TR-90' }],
    ]);
    expect(borrowedRegimes(client, 1368).map((r) => [r.name, r.label, r.window])).toEqual([
      ['大蒙古国/元', BORROW_1111, { from: 1280, to: 1368, tr: 'TR-90' }],
    ]);
    // TR-75：1161–1164、1206–1208 两边各借子集 / 白名单。
    expect(borrowedRegimes(client, 1162).map((r) => [r.name, r.label, r.window])).toEqual([
      ['金', BORROW_1111, { from: 1161, to: 1164, tr: 'TR-75' }],
      ['大理（后理）', BORROW_1142, { from: 1143, to: 1253, tr: 'TR-91' }],
      ['南宋', BORROW_1111, { from: 1161, to: 1164, tr: 'TR-75' }],
      ['西夏', BORROW_1111, { from: 1127, to: 1204, tr: 'TR-66' }],
    ]);
    expect(borrowedRegimes(client, 1206).map((r) => [r.name, r.label, r.window])).toEqual([
      ['金', BORROW_1111, { from: 1206, to: 1208, tr: 'TR-75' }],
      ['大理（后理）', BORROW_1142, { from: 1143, to: 1253, tr: 'TR-91' }],
      ['南宋', BORROW_1111, { from: 1206, to: 1208, tr: 'TR-75' }],
      ['西夏', BORROW_1111, { from: 1205, to: 1206, tr: 'TR-73' }],
    ]);
    expect(borrowedRegimes(client, 1150).map((r) => [r.name, r.label, r.window])).toEqual([
      ['金', BORROW_1111, { from: 1142, to: 1160, tr: 'TR-63' }],
      ['大理（后理）', BORROW_1142, { from: 1143, to: 1253, tr: 'TR-91' }],
      ['南宋', BORROW_1111, { from: 1142, to: 1160, tr: 'TR-62' }],
      ['西夏', BORROW_1111, { from: 1127, to: 1204, tr: 'TR-66' }],
    ]);
  });

  it('@m1 TR-58 window 1112–1119 (宋/西夏) and 1112–1114 (辽) borrow; 辽 1115 起不属 TR-58（TR-74 另成一段）', () => {
    const missingAt = (regimeId: string, year: number) =>
      index.missing.some((m) => m.regimeId === regimeId && m.from <= year && m.to >= year);
    for (const year of [1112, 1115, 1119]) {
      for (const regimeId of [SONG, XIA]) {
        expect({ regimeId, year, borrow: shown(layers.borrow, regimeId, year).length > 0 }).toEqual(
          {
            regimeId,
            year,
            borrow: true,
          },
        );
        expect({ regimeId, year, missing: missingAt(regimeId, year) }).toEqual({
          regimeId,
          year,
          missing: false,
        });
      }
      expect(areaOf(shown(layers.borrow, SONG, year))).toBeGreaterThan(SONG_TAN_BODY_MIN_KM2);
    }
    for (const year of [1112, 1114]) {
      expect(shown(layers.borrow, LIAO, year).length).toBeGreaterThan(0);
      expect(missingAt(LIAO, year)).toBe(false);
    }
    // TR-74 东京道 2 面 to 1114（金克甯江州）：1112–1113 画 7 面，1114 只画其余 5 面。
    const liaoIds = (year: number) =>
      shown(layers.borrow, LIAO, year)
        .map((f) => String(f.properties?.id))
        .sort();
    expect(liaoIds(1113)).toHaveLength(7);
    expect(liaoIds(1114)).toEqual(liaoIds(1113).filter((id) => !id.includes('dongjing')));
    expect(liaoIds(1114)).toHaveLength(5);
    // TR-74：辽 1115 起为另一段（y0 1115），不再是 TR-58 的延续。
    for (const year of [1115, 1116, 1119])
      for (const f of shown(layers.borrow, LIAO, year)) expect(f.properties?.y0).toBe(1115);
    const w = layers.borrow.filter((f) => f.properties?.y0 === 1112);
    expect(w.length).toBeGreaterThan(0);
    for (const f of w)
      expect(f.properties?.y1).toBe(
        f.properties?.regimeId !== LIAO
          ? 1120
          : String(f.properties?.id).includes('dongjing')
            ? 1114
            : 1115,
      );
    expect(
      layers.borrow.filter(
        (f) =>
          (f.properties?.y0 as number) >= 1113 &&
          (f.properties?.y0 as number) <= 1119 &&
          !(f.properties?.regimeId === LIAO && f.properties?.y0 === 1115) &&
          // TR-82：金东京道 2 面 1116 起另成一段。
          !(f.properties?.regimeId === JIN && f.properties?.y0 === 1116),
      ),
    ).toEqual([]);
  });

  it('@m1 TR-59 / TR-60 B Song 960–1126 borrows by entry year', () => {
    // TR-61 起表内另有南宋白名单行，北宋行仍 195。
    const entries = allBorrowRules(ROOT_DIR).entries.filter((e) => e.regimeId === SONG);
    expect(entries).toHaveLength(195);
    const fromOf = new Map(entries.map((e) => [e.pieceId, e.from]));
    const donorIds = input.pieces
      .filter((p) => isBorrowableTanPiece(p, SONG, 1111))
      .map((p) => p.props.id as string);
    const ids = (year: number) =>
      shown(layers.borrow, SONG, year)
        .map((f) => f.properties?.id as string)
        .sort();
    const missingAt = (year: number) =>
      index.missing.some((m) => m.regimeId === SONG && m.from <= year && m.to >= year);
    for (const year of [979, 999, 1001, 1039, 1041, 1079, 1081, 1099]) {
      expect({ year, missing: missingAt(year) }).toEqual({ year, missing: false });
      const area = areaOf(shown(layers.borrow, SONG, year));
      expect({ year, body: area > SONG_HINTERLAND_MIN_KM2 }).toEqual({ year, body: true });
    }
    // 960–1126 每个借图年：显示的捐面恰为入宋年 ≤ 该年者（关键年与年段同表）。
    const borrowYears = [];
    for (let year = 960; year <= 1126; year++) if (year !== 1111) borrowYears.push(year);
    for (const year of borrowYears) {
      const expected = donorIds.filter((id) => (fromOf.get(id) ?? -Infinity) <= year).sort();
      expect({ year, ids: ids(year) }).toEqual({ year, ids: expected });
    }
    // 置年前一年无借面、置年当年有借面（含跨关键年：兰州 1081 前一年为关键年 1080）。
    for (const entry of entries) {
      expect({ id: entry.pieceId, before: ids(entry.from - 1).includes(entry.pieceId) }).toEqual({
        id: entry.pieceId,
        before: false,
      });
      expect({ id: entry.pieceId, at: ids(entry.from).includes(entry.pieceId) }).toEqual({
        id: entry.pieceId,
        at: true,
      });
    }
    // 不闪：960–1110 借面集合逐年只增不减。
    for (let year = 960; year < 1110; year++) {
      const now = new Set(ids(year));
      const dropped = [...now].filter((id) => !ids(year + 1).includes(id));
      expect({ year, dropped }).toEqual({ year, dropped: [] });
    }
    for (let year = 960; year <= 1126; year++)
      if (year !== 1111)
        expect({ year, missing: missingAt(year) }).toEqual({ year, missing: false });
    // TR-94 起辽在腹地挖洞年亦借图；西夏这些年仍不借。
    for (const year of [979, 1039, 1099]) expect(shown(layers.borrow, XIA, year)).toEqual([]);
  });

  it('@m1 TR-60 B Song 960–978 follows the 《宋史·地理一》 unification order and yields to same-year natives', () => {
    const fromOf = new Map(
      allBorrowRules(ROOT_DIR)
        .entries.filter((e) => e.regimeId === SONG)
        .map((e) => [e.pieceId, e.from]),
    );
    const ids = (year: number) =>
      new Set(shown(layers.borrow, SONG, year).map((f) => f.properties?.id as string));
    const id = (short: string) => `piece:northern-song-tan-${short}-1111`;
    // 荆南/湖南 963、后蜀 965、南汉 971、南唐 975、漳泉/吴越 978、北汉 979：前一年无、当年有。
    const groups: [number, string[]][] = [
      [963, ['jh-jiangling', 'jh-tanzhou', 'jh-guiyang']],
      [965, ['sc-chengdu', 'sc3-quzhou']],
      [971, ['gn-guang']],
      [975, ['jn-jiangning', 'jh-ezhou', 'lz-runzhou', 'fj-jianzhou']],
      [978, ['lz-hangzhou', 'fj-fuzhou-fujian', 'fj-quanzhou-fujian', 'fj-zhangzhou']],
      [979, ['hd-taiyuanfu', 'hd-fenzhou']],
    ];
    for (const [year, shorts] of groups)
      for (const short of shorts) {
        expect({ short, from: fromOf.get(id(short)) }).toEqual({ short, from: year });
        expect({
          short,
          before: ids(year - 1).has(id(short)),
          at: ids(year).has(id(short)),
        }).toEqual({ short, before: false, at: true });
      }
    // 承后周之地 960 即借（不在入宋年表）。
    for (const short of [
      'kaifeng',
      'hb-damingfu',
      'hn-yangzhou',
      'm0525-jingzhaofu',
      'hd-jiangzhou',
    ]) {
      expect(fromOf.has(id(short))).toBe(false);
      expect({ short, at960: ids(960).has(id(short)) }).toEqual({ short, at960: true });
    }
    // 晋宁军东面（含故北汉石州定胡）从严按元符二年起借。
    expect(fromOf.get(id('hd-jinningjun-dongan'))).toBe(1099);
    // 面积逐段增长：960 承后周约 0.91M km²，978 约 2.29M km²，均低于 979 统一后。
    const a = (year: number) => areaOf(shown(layers.borrow, SONG, year));
    expect(a(960)).toBeGreaterThan(850_000);
    expect(a(960)).toBeLessThan(1_000_000);
    for (const [lo, hi] of [
      [962, 963],
      [964, 965],
      [970, 971],
      [974, 975],
      [977, 978],
      [978, 979],
    ])
      expect({ lo, hi, grows: a(hi) > a(lo) }).toEqual({ lo, hi, grows: true });
    // 南唐、吴越、南汉、北汉 960 本有面及北汉 978 面优先：960 借面被裁，961 起无同年他政权面，复原。
    expect(a(961) - a(960)).toBeGreaterThan(500);
    for (const [regimeId, year] of [
      ['regime:southern-tang', 960],
      ['regime:wuyue', 960],
      ['regime:southern-han', 960],
      ['regime:northern-han', 960],
      ['regime:northern-han', 978],
    ] as const)
      expect({ regimeId, year, native: shown(layers.piece, regimeId, year).length > 0 }).toEqual({
        regimeId,
        year,
        native: true,
      });
    // 宋初窗本身只借宋；西夏这些年仍不借。辽 960–978 由 TR-94 同政权窗覆盖，不在本条（TR-60 B）规则内。
    for (const year of [960, 970, 978]) expect(shown(layers.borrow, XIA, year)).toEqual([]);
    for (const year of [960, 970, 978]) expect(shown(layers.borrow, LIAO, year).length).toBe(7);
  });

  it('@m1 TR-60 window 1120–1125 borrows 宋/西夏 1111 in full up to the 1126 key year; 辽 1122 起留缺', () => {
    const missingAt = (regimeId: string, year: number) =>
      index.missing.some((m) => m.regimeId === regimeId && m.from <= year && m.to >= year);
    for (const year of [1120, 1123, 1125]) {
      for (const regimeId of [SONG, XIA]) {
        expect({ regimeId, year, borrow: shown(layers.borrow, regimeId, year).length > 0 }).toEqual(
          { regimeId, year, borrow: true },
        );
        expect({ regimeId, year, missing: missingAt(regimeId, year) }).toEqual({
          regimeId,
          year,
          missing: false,
        });
      }
      expect(areaOf(shown(layers.borrow, SONG, year))).toBeGreaterThan(SONG_TAN_BODY_MIN_KM2);
      // TR-74：辽 1120–1121 只剩西京道、南京道 2 面；1122 起无借面、标缺。
      expect(shown(layers.borrow, LIAO, year).length).toBe(year < 1122 ? 2 : 0);
      expect(missingAt(LIAO, year)).toBe(year >= 1122);
    }
    // TR-82：金上京道 m0518 面 1120 起入金，另成一段（窗 1116–1141），不属本窗。
    const w = layers.borrow.filter(
      (f) => f.properties?.y0 === 1120 && f.properties?.regimeId !== JIN,
    );
    expect(new Set(w.map((f) => f.properties?.regimeId))).toEqual(new Set([SONG, XIA]));
    for (const f of w) expect(f.properties?.y1).toBe(1126);
    // 1126 仍是 TR-56 单年关键年，不并入本窗。
    for (const f of shown(layers.borrow, SONG, 1126)) expect(f.properties?.y0).toBe(1126);
    // 1127 宋末年仍缺；1119 / 1120 宋借面集合相同（入宋年表对本窗无影响）。
    expect(shown(layers.borrow, SONG, 1127)).toEqual([]);
    expect(missingAt(SONG, 1127)).toBe(true);
    const ids = (year: number) =>
      shown(layers.borrow, SONG, year)
        .map((f) => f.properties?.id as string)
        .sort();
    expect(ids(1120)).toEqual(ids(1119));
  });

  it('@m1 TR-61 南宋 1127–1141 borrows only the whitelisted 1111 北宋 faces; 金 stays missing', () => {
    // TR-62 起表内另有 1142 起的 28 行，本窗只取 TR-61 的 155 行。
    const ssEntries = allBorrowRules(ROOT_DIR).entries.filter(
      (e) => e.regimeId === SS && e.tr === 'TR-61',
    );
    expect(ssEntries).toHaveLength(155);
    const whitelist = ssEntries.map((e) => e.pieceId).sort();
    // TR-80：12 条 TR-62 行按《宋史》本纪明确收复 / 归附年（成、凤据在宋手记载推定，负责人 20:00）提前 from，落入本窗（阶、成、凤、舒 1131；金、均、房 1133；襄、郢 1134；鼎、岳 1135；澧 1136）；TR-81：泰州据《要录》卷043 金军退走、宋除知州推定提前到 1131（负责人 20:16）。
    const advanced = allBorrowRules(ROOT_DIR).entries.filter(
      (e) => e.regimeId === SS && e.tr === 'TR-62' && e.from < 1142,
    );
    expect(
      advanced
        .map((e) => [
          e.pieceId.replace('piece:northern-song-tan-', '').replace(/-1111$/, ''),
          e.from,
        ])
        .sort(),
    ).toEqual(
      [
        ['m0526-jiezhou', 1131],
        ['m0526-chengzhou', 1131],
        ['m0526-fengzhou', 1131],
        ['hn-shuzhou', 1131],
        ['hn-taizhou-huainan', 1131],
        ['jxn-jinzhou', 1133],
        ['jxn-junzhou', 1133],
        ['jxn-fangzhou', 1133],
        ['jxn-xiangzhou', 1134],
        ['jxn-yingzhou-jingxi', 1134],
        ['jh-dingzhou', 1135],
        ['jh-yuezhou', 1135],
        ['jh-lizhou', 1136],
      ].sort(),
    );
    const expectedAt = (year: number) =>
      [...whitelist, ...advanced.filter((e) => e.from <= year).map((e) => e.pieceId)].sort();
    const missingAt = (regimeId: string, year: number) =>
      index.missing.some((m) => m.regimeId === regimeId && m.from <= year && m.to >= year);
    const ids = (year: number) =>
      shown(layers.borrow, SS, year)
        .map((f) => f.properties?.id as string)
        .sort();
    // 正例：窗内每年恰为白名单 155 面加已到 from 的 TR-80 提前面（只增不减、不闪），且不标 missing。
    const counts: number[] = [];
    for (let year = 1127; year <= 1141; year++) {
      expect({ year, ids: ids(year) }).toEqual({ year, ids: expectedAt(year) });
      counts.push(ids(year).length);
      expect({ year, missing: missingAt(SS, year) }).toEqual({ year, missing: false });
    }
    expect(counts).toEqual([
      155, 155, 155, 155, 160, 160, 163, 165, 167, 168, 168, 168, 168, 168, 168,
    ]);
    // 每面都是北宋 1111 谭图面、窗为一段 [1127, 1142)；TR-80 提前面为 [from, 1142)。
    const donorIds = new Set(
      input.pieces
        .filter((p) => isBorrowableTanPiece(p, SONG, 1111))
        .map((p) => p.props.id as string),
    );
    const ssFeatures = layers.borrow.filter(
      (f) => f.properties?.regimeId === SS && (f.properties?.y0 as number) < 1142,
    );
    expect(ssFeatures).toHaveLength(168);
    const fromOf = new Map(advanced.map((e) => [e.pieceId, e.from]));
    for (const f of ssFeatures) {
      expect(donorIds.has(f.properties?.id as string)).toBe(true);
      expect([f.properties?.y0, f.properties?.y1]).toEqual([
        fromOf.get(f.properties?.id as string) ?? 1127,
        1142,
      ]);
    }
    // 面积：只画南方未陷之地，1127 约 138 万 km²，远小于 1111 北宋全境（约 255 万）；TR-80/81 后 1136–1141 约 153.6 万。
    const area = areaOf(shown(layers.borrow, SS, 1127));
    expect(area).toBeGreaterThan(1_300_000);
    expect(area).toBeLessThan(1_450_000);
    const area1141 = areaOf(shown(layers.borrow, SS, 1141));
    expect(area1141).toBeGreaterThan(1_460_000);
    expect(area1141).toBeLessThan(1_550_000);
    // 负例：两淮、京西南北、陕西秦凤、京东、河北、河东、开封与洞庭三州、观平二州、宣和废州不画。
    const id = (short: string) => `piece:northern-song-tan-${short}-1111`;
    const drawn = new Set(ids(1134));
    for (const short of [
      'hn-yangzhou',
      'hn-luzhou',
      'jxn-suizhou',
      'jx-henanfu',
      'm0525-jingzhaofu',
      'm0526-minzhou',
      'jd-yingtianfu',
      'hb-damingfu',
      'hd-taiyuanfu',
      'kaifeng',
      'jh-dingzhou',
      'jh-lizhou',
      'jh-yuezhou',
      'gn-guan',
      'gn-ping',
      'sc11-bozhou',
    ])
      expect({ short, drawn: drawn.has(id(short)) }).toEqual({ short, drawn: false });
    for (const short of [
      'lz-hangzhou',
      'jn-jiangning',
      'jh-tanzhou',
      'sc-chengdu',
      'gn-guang',
      'jxn-xiangzhou',
      'm0526-jiezhou',
      'm0526-chengzhou',
      'm0526-fengzhou',
      'hn-shuzhou',
      'hn-taizhou-huainan',
    ])
      expect({ short, drawn: drawn.has(id(short)) }).toEqual({ short, drawn: true });
    // 窗外：1126 南宋未立、1278 起仍缺（1142–1160 见 TR-62、1161–1164 / 1206–1208 见 TR-75、1165–1205 见 TR-64 用例）；北宋 1127 仍缺且不借；金本窗不借、仍缺。
    expect(shown(layers.borrow, SS, 1126)).toEqual([]);
    for (const year of [1278, 1279]) {
      expect(shown(layers.borrow, SS, year)).toEqual([]);
      expect({ year, missing: missingAt(SS, year) }).toEqual({ year, missing: true });
    }
    expect(shown(layers.borrow, SONG, 1127)).toEqual([]);
    expect(missingAt(SONG, 1127)).toBe(true);
    // 金本窗另有辽面 5 面（TR-82）与华北北宋面（TR-85），不再标缺。
    const jinSongN: Record<number, number> = { 1127: 25, 1134: 40, 1141: 40 };
    for (const year of [1127, 1134, 1141]) {
      const jin = shown(layers.borrow, JIN, year).map((f) => String(f.properties?.id));
      const liao = jin.filter((id) => id.startsWith('piece:khitan-liao-'));
      const song = jin.filter((id) => id.startsWith('piece:northern-song-'));
      expect({
        year,
        n: jin.length,
        liao: liao.length,
        song: song.length,
      }).toEqual({
        year,
        n: 5 + jinSongN[year]!,
        liao: 5,
        song: jinSongN[year],
      });
      expect({ year, missing: missingAt(JIN, year) }).toEqual({ year, missing: false });
    }
  });

  it('@m1 TR-62 南宋 1142–1160 adds 28 绍兴和议 faces from 1142; 跨淮 / 淮北 / 割金 / 割半 faces stay out; 1161 起见 TR-75', () => {
    const ssEntries = allBorrowRules(ROOT_DIR).entries.filter((e) => e.regimeId === SS);
    expect(ssEntries).toHaveLength(183);
    const all = ssEntries.map((e) => e.pieceId).sort();
    const added = ssEntries.filter((e) => e.tr === 'TR-62');
    expect(added).toHaveLength(28);
    // TR-80：12 面提前、TR-81：泰州提前（见 TR-61 用例），其余 15 面仍 1142。
    const early = new Set(added.filter((e) => e.from < 1142).map((e) => e.pieceId));
    expect(early.size).toBe(13);
    for (const e of added) expect(e.from === 1142 || early.has(e.pieceId)).toBe(true);
    const missingAt = (regimeId: string, year: number) =>
      index.missing.some((m) => m.regimeId === regimeId && m.from <= year && m.to >= year);
    const ids = (year: number) =>
      shown(layers.borrow, SS, year)
        .map((f) => f.properties?.id as string)
        .sort();
    // 正例：1142–1160 每年恰为 183 面，逐年不变（不闪），不标 missing。
    for (let year = 1142; year <= 1160; year++) {
      expect({ year, ids: ids(year) }).toEqual({ year, ids: all });
      expect({ year, missing: missingAt(SS, year) }).toEqual({ year, missing: false });
    }
    // 1141 → 1142 只增不减：TR-61 的 155 面与 TR-80/81 提前 13 面都在，其余新 15 面 1141 不在、1142 在。
    const before = new Set(ids(1141));
    const after = new Set(ids(1142));
    for (const id of before) expect(after.has(id)).toBe(true);
    for (const e of added) {
      expect({ id: e.pieceId, at1141: before.has(e.pieceId) }).toEqual({
        id: e.pieceId,
        at1141: early.has(e.pieceId),
      });
      expect({ id: e.pieceId, at1142: after.has(e.pieceId) }).toEqual({
        id: e.pieceId,
        at1142: true,
      });
    }
    // 窗为一段 [1142, 1161)（与 TR-61 窗分开输出）。
    const w = layers.borrow.filter(
      (f) => f.properties?.regimeId === SS && f.properties?.y0 === 1142,
    );
    expect(w).toHaveLength(183);
    for (const f of w) expect([f.properties?.y0, f.properties?.y1]).toEqual([1142, 1161]);
    // 面积：约 164.2 万 km²；TR-80/81 后比 1141（约 153.6 万）多约 10.6 万 km²（原比 1127–1141 多约 26.3 万）。
    const area1142 = areaOf(shown(layers.borrow, SS, 1150));
    const area1141 = areaOf(shown(layers.borrow, SS, 1141));
    expect(area1142).toBeGreaterThan(1_580_000);
    expect(area1142).toBeLessThan(1_700_000);
    expect(area1142 - area1141).toBeGreaterThan(100_000);
    expect(area1142 - area1141).toBeLessThan(130_000);
    // 正例代表：淮东、淮西、襄阳、金州、阶成岷凤、洞庭三州。
    const id = (short: string) => `piece:northern-song-tan-${short}-1111`;
    const drawn = new Set(ids(1150));
    for (const short of [
      'hn-yangzhou',
      'hn-chuzhou-chu',
      'hn-luzhou',
      'hn-haozhou',
      'hn-guangzhou-huainan',
      'jxn-xiangzhou',
      'jxn-jinzhou',
      'm0526-jiezhou',
      'm0526-minzhou',
      'jh-dingzhou',
      'jh-yuezhou',
    ])
      expect({ short, drawn: drawn.has(id(short)) }).toEqual({ short, drawn: true });
    // 负例：跨淮泗寿、淮北亳宿海涟水、割金唐邓、割半商秦、光化信阳、陕西京畿等不画。
    for (const short of [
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
      'kaifeng',
      'gn-guan',
      'sc11-bozhou',
    ])
      expect({ short, drawn: drawn.has(id(short)) }).toEqual({ short, drawn: false });
    // 窗外：1161 起不再是整份 183 面（1161–1164 / 1206–1208 见 TR-75、1165–1205 见 TR-64、金 1142–1160 见 TR-63 用例）。
    for (const year of [1161, 1164, 1206, 1207, 1208]) {
      expect(shown(layers.borrow, SS, year).length).toBeLessThan(183);
      expect({ year, missing: missingAt(SS, year) }).toEqual({ year, missing: false });
    }
  });

  it('@m1 TR-63 金 1142–1160 borrows only the 119 金史-whitelisted 1111 北宋 faces; no 南宋 overlap; 1141 missing, 1161 起见 TR-75', () => {
    const entries = allBorrowRules(ROOT_DIR).entries;
    const jinEntries = entries.filter((e) => e.regimeId === JIN && e.tr !== 'TR-82');
    expect(jinEntries).toHaveLength(119);
    for (const e of jinEntries) {
      expect([e.tr, e.cite.book]).toEqual(['TR-63', '金史']);
      expect(e.from <= 1142).toBe(true);
    }
    expect(jinEntries.filter((e) => e.from < 1142)).toHaveLength(40);
    expect(jinEntries.filter((e) => e.from === 1142)).toHaveLength(79);
    const whitelist = jinEntries.map((e) => e.pieceId).sort();
    // 白名单与南宋不相交。
    const ssIds = new Set(entries.filter((e) => e.regimeId === SS).map((e) => e.pieceId));
    expect(whitelist.filter((id) => ssIds.has(id))).toEqual([]);
    const missingAt = (regimeId: string, year: number) =>
      index.missing.some((m) => m.regimeId === regimeId && m.from <= year && m.to >= year);
    const ids = (regimeId: string, year: number) =>
      notLiao(shown(layers.borrow, regimeId, year))
        .map((f) => f.properties?.id as string)
        .sort();
    // 正例：1142–1160 每年恰为白名单 119 面，逐年不变，不标 missing。
    for (let year = 1142; year <= 1160; year++) {
      expect({ year, ids: ids(JIN, year) }).toEqual({ year, ids: whitelist });
      expect({ year, missing: missingAt(JIN, year) }).toEqual({ year, missing: false });
    }
    // 窗为一段 [1142, 1161)，全是北宋 1111 谭图面。
    const donorIds = new Set(
      input.pieces
        .filter((p) => isBorrowableTanPiece(p, SONG, 1111))
        .map((p) => p.props.id as string),
    );
    const w = notLiao(layers.borrow).filter(
      (f) => f.properties?.regimeId === JIN && f.properties?.y0 === 1142,
    );
    expect(w).toHaveLength(119);
    for (const f of w) {
      expect(donorIds.has(f.properties?.id as string)).toBe(true);
      expect([f.properties?.y0, f.properties?.y1]).toEqual([1142, 1161]);
    }
    // 面积：约 72.2 万 km²（北宋北方故地中能逐面对上金史的部分）。
    const area = areaOf(notLiao(shown(layers.borrow, JIN, 1150)));
    expect(area).toBeGreaterThan(700_000);
    expect(area).toBeLessThan(745_000);
    // 同年与南宋借面几何重叠只余舍入（< 1 km²）。
    const ss = shown(layers.borrow, SS, 1150);
    let overlap = 0;
    for (const a of notLiao(shown(layers.borrow, JIN, 1150))) {
      const ba = bbox(a as never);
      for (const b of ss) {
        const bb = bbox(b as never);
        if (ba[0] > bb[2] || bb[0] > ba[2] || ba[1] > bb[3] || bb[1] > ba[3]) continue;
        const x = intersect(featureCollection([a, b] as never));
        if (x) overlap += exactSphericalAreaKm2(x.geometry as never);
      }
    }
    expect(overlap).toBeLessThan(1);
    // 正例代表与负例。
    const id = (short: string) => `piece:northern-song-tan-${short}-1111`;
    const drawn = new Set(ids(JIN, 1150));
    for (const short of [
      'kaifeng',
      'jd-yingtianfu',
      'jx-henanfu',
      'jxn-tangzhou',
      'hn-bozhou-huainan',
      'hn-lianshuijun',
      'hb-damingfu',
      'hd-taiyuanfu',
      'm0525-jingzhaofu',
      'm0526-fengxiangfu',
      'm0526-lanzhou',
    ])
      expect({ short, drawn: drawn.has(id(short)) }).toEqual({ short, drawn: true });
    for (const short of [
      'm0525-shangzhou',
      'm0526-qinzhou',
      'jxn-dengzhou-jingxi',
      'hn-sizhou',
      'hn-shouzhou',
      'hn-haizhou',
      'jx-xinyangjun',
      'm0526-xiningzhou',
      'm0526-xianzhou',
      'm0525-dingbianjun',
      'm0526-huizhou',
      'm0526-jishijun',
      'm0525-linzhou-jinningjun',
      'm051b-fuzhou-fengzhou',
      'hn-yangzhou',
      'm0526-jiezhou',
    ])
      expect({ short, drawn: drawn.has(id(short)) }).toEqual({ short, drawn: false });
    // 窗外：1141 前金只借华北提前的白名单面（TR-85；1127 为 25 面，1129 起 40 面），
    // 其余 79 面（含伪齐故地、陕西）仍不画；1161–1164 见 TR-75、1165–1205 见 TR-64 用例。1115 仍缺。
    const earlyFrom = Object.fromEntries(
      jinEntries.filter((e) => e.from < 1142).map((e) => [e.pieceId, e.from]),
    );
    expect(Object.keys(earlyFrom)).toHaveLength(40);
    const earlyN: Record<number, number> = { 1127: 25, 1134: 40, 1137: 40, 1141: 40 };
    for (const year of [1127, 1134, 1137, 1141]) {
      const drawn = notLiao(shown(layers.borrow, JIN, year))
        .map((f) => String(f.properties?.id))
        .filter((id) => whitelist.includes(id))
        .sort();
      expect({
        year,
        n: drawn.length,
        onlyEarly: drawn.every((id) => (earlyFrom[id] ?? 9999) <= year),
      }).toEqual({
        year,
        n: earlyN[year],
        onlyEarly: true,
      });
      expect({ year, missing: missingAt(JIN, year) }).toEqual({ year, missing: false });
    }
    expect(missingAt(JIN, 1115)).toBe(true);
  });

  it('@m1 TR-64 隆兴和议 1165–1205: 南宋 / 金 keep their 1142–1160 whitelists unchanged; 1161–1164 and 1206–1208 are separate TR-75 segments; no overlap', () => {
    const entries = allBorrowRules(ROOT_DIR).entries;
    const missingAt = (regimeId: string, year: number) =>
      index.missing.some((m) => m.regimeId === regimeId && m.from <= year && m.to >= year);
    const ids = (regimeId: string, year: number) =>
      notLiao(shown(layers.borrow, regimeId, year))
        .map((f) => f.properties?.id as string)
        .sort();
    // 入境年表不加行：南宋 183、金 119，与 1142–1160 相同。
    for (const [regimeId, n] of [
      [SS, 183],
      [JIN, 119],
    ] as const) {
      const whitelist = entries
        .filter((e) => e.regimeId === regimeId && e.tr !== 'TR-82')
        .map((e) => e.pieceId)
        .sort();
      expect(whitelist).toHaveLength(n);
      expect(ids(regimeId, 1150)).toEqual(whitelist);
      // 正例：1165–1205 每年恰为同一白名单（减去入境年表 to ≤ 当年的面：TR-75 起金涟水军 1205 退出），不闪、不标 missing；1200（TR-51 目标年）同。
      const toOf = new Map(
        entries
          .filter((e) => e.regimeId === regimeId && e.tr !== 'TR-82')
          .map((e) => [e.pieceId, e.to ?? Infinity]),
      );
      for (let year = 1165; year <= 1205; year++) {
        expect({ regimeId, year, ids: ids(regimeId, year) }).toEqual({
          regimeId,
          year,
          ids: whitelist.filter((id) => toOf.get(id)! > year),
        });
        expect({ regimeId, year, missing: missingAt(regimeId, year) }).toEqual({
          regimeId,
          year,
          missing: false,
        });
      }
      // 窗为一段 [1165, 1206)，与 1142–1160 段分开输出。
      const w = notLiao(layers.borrow).filter(
        (f) => f.properties?.regimeId === regimeId && f.properties?.y0 === 1165,
      );
      expect(w).toHaveLength(n);
      for (const f of w)
        expect([f.properties?.y0, f.properties?.y1]).toEqual([
          1165,
          Math.min(1206, toOf.get(f.properties?.id as string)!),
        ]);
      expect(
        w.filter((f) => f.properties?.y1 !== 1206).map((f) => f.properties?.id as string),
      ).toEqual(regimeId === JIN ? ['piece:northern-song-tan-hn-lianshuijun-1111'] : []);
      // TR-75 起 1161–1164 战时与 1206–1208 开禧北伐另成段（子集，见 TR-75 用例），不再标 missing；本段不延入这两段。
      for (const year of [1161, 1162, 1163, 1164, 1206, 1207, 1208]) {
        expect({
          regimeId,
          year,
          tr64: notLiao(shown(layers.borrow, regimeId, year)).some(
            (f) => f.properties?.y0 === 1165,
          ),
        }).toEqual({ regimeId, year, tr64: false });
        expect({ regimeId, year, missing: missingAt(regimeId, year) }).toEqual({
          regimeId,
          year,
          missing: false,
        });
      }
    }
    // 面积与 1142–1160 相同（同一几何）。
    expect(
      Math.abs(areaOf(shown(layers.borrow, SS, 1180)) - areaOf(shown(layers.borrow, SS, 1150))),
    ).toBeLessThan(1);
    expect(
      Math.abs(
        areaOf(notLiao(shown(layers.borrow, JIN, 1200))) -
          areaOf(notLiao(shown(layers.borrow, JIN, 1150))),
      ),
    ).toBeLessThan(1);
    // 同年南宋 / 金几何重叠只余舍入（< 1 km²）。
    let overlap = 0;
    const ss = shown(layers.borrow, SS, 1200);
    for (const a of notLiao(shown(layers.borrow, JIN, 1200))) {
      const ba = bbox(a as never);
      for (const b of ss) {
        const bb = bbox(b as never);
        if (ba[0] > bb[2] || bb[0] > ba[2] || ba[1] > bb[3] || bb[1] > ba[3]) continue;
        const x = intersect(featureCollection([a, b] as never));
        if (x) overlap += exactSphericalAreaKm2(x.geometry as never);
      }
    }
    expect(overlap).toBeLessThan(1);
    // 争议州（海泗唐邓商秦）1165–1205 归属同绍兴：唐归金，其余两边都不画。
    const id = (short: string) => `piece:northern-song-tan-${short}-1111`;
    const jin1200 = new Set(ids(JIN, 1200));
    const ss1200 = new Set(ids(SS, 1200));
    expect(jin1200.has(id('jxn-tangzhou'))).toBe(true);
    for (const short of [
      'hn-haizhou',
      'hn-sizhou',
      'jxn-dengzhou-jingxi',
      'm0525-shangzhou',
      'm0526-qinzhou',
    ]) {
      expect({ short, jin: jin1200.has(id(short)), ss: ss1200.has(id(short)) }).toEqual({
        short,
        jin: false,
        ss: false,
      });
    }
  });

  it('@m1 TR-65 嘉定和议: 南宋 1209–1216 and 金 1209–1210 keep their whitelists; 1206–1208 见 TR-75; 金 1234 and 南宋 1278+ missing', () => {
    const entries = allBorrowRules(ROOT_DIR).entries;
    const missingAt = (regimeId: string, year: number) =>
      index.missing.some((m) => m.regimeId === regimeId && m.from <= year && m.to >= year);
    const ids = (regimeId: string, year: number) =>
      notLiao(shown(layers.borrow, regimeId, year))
        .map((f) => f.properties?.id as string)
        .sort();
    for (const [regimeId, n, last, after, gone] of [
      // TR-72 起南宋 1217–1224、金 1211–1233 为借图窗（见 TR-72 用例），TR-70 / TR-71 起南宋 1234–1277 亦然；窗后负例改取南宋 1278、金 1234。
      // TR-75：金涟水军面 1205 起按 to 退出，本窗金画 118 面。
      [SS, 183, 1216, [1278, 1279], []],
      [JIN, 119, 1210, [1234], ['piece:northern-song-tan-hn-lianshuijun-1111']],
    ] as const) {
      const whitelist = entries
        .filter((e) => e.regimeId === regimeId && e.tr !== 'TR-82')
        .map((e) => e.pieceId)
        .sort();
      expect(whitelist).toHaveLength(n);
      // 正例：窗内每年恰为同一白名单（减去已按 to 退出的面），不闪、不标 missing。
      const live = whitelist.filter((id) => !(gone as readonly string[]).includes(id));
      for (let year = 1209; year <= last; year++) {
        expect({ regimeId, year, ids: ids(regimeId, year) }).toEqual({
          regimeId,
          year,
          ids: live,
        });
        expect({ regimeId, year, missing: missingAt(regimeId, year) }).toEqual({
          regimeId,
          year,
          missing: false,
        });
      }
      // 窗为一段 [1209, last + 1)。
      const w = notLiao(layers.borrow).filter(
        (f) => f.properties?.regimeId === regimeId && f.properties?.y0 === 1209,
      );
      expect(w).toHaveLength(n - gone.length);
      for (const f of w) expect([f.properties?.y0, f.properties?.y1]).toEqual([1209, last + 1]);
      // 负例：窗后无借面、标 missing（1206–1208 见 TR-75 用例）。
      for (const year of [...after]) {
        expect({ regimeId, year, n: notLiao(shown(layers.borrow, regimeId, year)).length }).toEqual(
          {
            regimeId,
            year,
            n: 0,
          },
        );
        expect({ regimeId, year, missing: missingAt(regimeId, year) }).toEqual({
          regimeId,
          year,
          missing: true,
        });
      }
    }
    // 面积同 1142–1160（金减去 1205 起退出的涟水军面）；1209 / 1210 两边几何重叠只余舍入（< 1 km²）。
    expect(
      Math.abs(areaOf(shown(layers.borrow, SS, 1215)) - areaOf(shown(layers.borrow, SS, 1150))),
    ).toBeLessThan(1);
    const jin1150Live = notLiao(shown(layers.borrow, JIN, 1150)).filter(
      (f) => f.properties?.id !== 'piece:northern-song-tan-hn-lianshuijun-1111',
    );
    expect(jin1150Live).toHaveLength(118);
    expect(
      Math.abs(areaOf(notLiao(shown(layers.borrow, JIN, 1210))) - areaOf(jin1150Live)),
    ).toBeLessThan(1);
    let overlap = 0;
    const ss = shown(layers.borrow, SS, 1210);
    for (const a of notLiao(shown(layers.borrow, JIN, 1210))) {
      const ba = bbox(a as never);
      for (const b of ss) {
        const bb = bbox(b as never);
        if (ba[0] > bb[2] || bb[0] > ba[2] || ba[1] > bb[3] || bb[1] > ba[3]) continue;
        const x = intersect(featureCollection([a, b] as never));
        if (x) overlap += exactSphericalAreaKm2(x.geometry as never);
      }
    }
    expect(overlap).toBeLessThan(1);
  });

  it('@m1 TR-94 辽 907–1099 borrows its own 1111 faces by TR-74 entry year; 907–910 and 1122–1125 missing; no double draw with 五代 / 北宋', () => {
    const missingAt = (regimeId: string, year: number) =>
      index.missing.some((m) => m.regimeId === regimeId && m.from <= year && m.to >= year);
    const P = (k: string) => `piece:khitan-liao-tan-${k}-1111`;
    const ZHONGJING = [P('m0516-zhongjing')];
    const SHANGJING = [P('m0516-zhongjing'), P('m0517-shangjing'), P('m0518-shangjing')].sort();
    const DONGJING = [
      P('m0516-zhongjing'),
      P('m0517-shangjing'),
      P('m0518-dongjing'),
      P('m0518-shangjing'),
      P('m0519-dongjing'),
    ].sort();
    const SEVEN = [
      P('m0516-zhongjing'),
      P('m0517-shangjing'),
      P('m0518-dongjing'),
      P('m0518-shangjing'),
      P('m0519-dongjing'),
      P('m051b-nanjing'),
      P('m051b-xijing'),
    ].sort();
    const ids = (year: number) =>
      shown(layers.borrow, LIAO, year)
        .map((f) => f.properties?.id as string)
        .sort();
    const r94 = borrows.filter((r) => r.tr === 'TR-94');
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
    // 907–910 不在任何窗内（无已入面），仍标缺；911 起按入辽年晚入。
    for (const year of [907, 908, 909, 910]) {
      expect({ year, n: ids(year).length, missing: missingAt(LIAO, year) }).toEqual({
        year,
        n: 0,
        missing: true,
      });
    }
    for (const year of [911, 915, 917]) {
      expect({ year, ids: ids(year), missing: missingAt(LIAO, year) }).toEqual({
        year,
        ids: ZHONGJING,
        missing: false,
      });
    }
    for (const year of [918, 922, 927]) {
      expect({ year, ids: ids(year), missing: missingAt(LIAO, year) }).toEqual({
        year,
        ids: SHANGJING,
        missing: false,
      });
    }
    for (const year of [928, 933, 937]) {
      expect({ year, ids: ids(year), missing: missingAt(LIAO, year) }).toEqual({
        year,
        ids: DONGJING,
        missing: false,
      });
    }
    for (const year of [938, 960, 979, 999, 1001, 1039, 1041, 1079, 1081, 1099]) {
      expect({ year, ids: ids(year), missing: missingAt(LIAO, year) }).toEqual({
        year,
        ids: SEVEN,
        missing: false,
      });
    }
    // 关键年仍归 TR-56，后窗面数不变。
    for (const year of [1000, 1040, 1080, 1100, 1105, 1110])
      expect({ year, n: ids(year).length, missing: missingAt(LIAO, year) }).toEqual({
        year,
        n: 7,
        missing: false,
      });
    expect(ids(1113)).toEqual(SEVEN);
    expect(ids(1114)).toHaveLength(5);
    expect(ids(1115)).toHaveLength(5);
    expect(ids(1116)).toHaveLength(4);
    expect(ids(1121)).toHaveLength(2);
    for (const year of [1122, 1125]) {
      expect({ year, n: ids(year).length, missing: missingAt(LIAO, year) }).toEqual({
        year,
        n: 0,
        missing: true,
      });
    }
    // 与五代 / 北宋等无同面双边画；几何重叠只余舍入。
    const others = (year: number) => [
      ...layers.piece.filter((f) => {
        const p = f.properties ?? {};
        return p.regimeId !== LIAO && p.y0 <= year && p.y1 > year;
      }),
      ...layers.borrow.filter((f) => {
        const p = f.properties ?? {};
        return p.regimeId !== LIAO && p.y0 <= year && p.y1 > year;
      }),
    ];
    for (const year of [911, 918, 928, 938, 947, 960, 979, 1001, 1081, 1099]) {
      const liao = shown(layers.borrow, LIAO, year);
      const liaoIds = new Set(liao.map((f) => f.properties?.id as string));
      const shared = others(year)
        .map((f) => f.properties?.id as string)
        .filter((id) => liaoIds.has(id));
      expect({ year, shared }).toEqual({ year, shared: [] });
      let overlap = 0;
      for (const l of liao) {
        const bl = bbox(l as never);
        for (const o of others(year)) {
          const bo = bbox(o as never);
          if (bl[0] > bo[2] || bo[0] > bl[2] || bl[1] > bo[3] || bo[1] > bl[3]) continue;
          const x = intersect(featureCollection([l, o] as never));
          if (x) overlap += exactSphericalAreaKm2(x.geometry as never);
        }
      }
      expect({ year, overlapLt1: overlap < 1 }).toEqual({ year, overlapLt1: true });
    }
  });

  it('@m1 TR-74 辽 1115–1121 borrows its own 1111 faces with per-face exits; 1122–1125 missing; no overlap with 宋 / 西夏 borrows', () => {
    const missingAt = (regimeId: string, year: number) =>
      index.missing.some((m) => m.regimeId === regimeId && m.from <= year && m.to >= year);
    const P = (k: string) => `piece:khitan-liao-tan-${k}-1111`;
    const liao1111 = input.pieces
      .filter((p) => p.props.regimeId === LIAO && p.props.vf === 1111 && p.props.vt === 1111)
      .map((p) => p.props.id as string)
      .sort();
    expect(liao1111).toEqual(
      [
        'm0516-zhongjing',
        'm0517-shangjing',
        'm0518-dongjing',
        'm0518-shangjing',
        'm0519-dongjing',
        'm051b-nanjing',
        'm051b-xijing',
      ].map(P),
    );
    // 本窗一段 y0 1115，y1 = 出年；东京道 2 面出年 1114，不入窗。
    const w = layers.borrow.filter(
      (f) => f.properties?.regimeId === LIAO && f.properties?.y0 === 1115,
    );
    expect(w.map((f) => [f.properties?.id, f.properties?.y1]).sort()).toEqual(
      [
        [P('m0516-zhongjing'), 1116],
        [P('m0517-shangjing'), 1117],
        [P('m0518-shangjing'), 1117],
        [P('m051b-nanjing'), 1122],
        [P('m051b-xijing'), 1122],
      ].sort(),
    );
    const five = [
      'm0516-zhongjing',
      'm0517-shangjing',
      'm0518-shangjing',
      'm051b-nanjing',
      'm051b-xijing',
    ].map(P);
    const four = five.filter((id) => !id.includes('zhongjing'));
    const two = ['m051b-nanjing', 'm051b-xijing'].map(P);
    const ids = (year: number) =>
      shown(layers.borrow, LIAO, year)
        .map((f) => f.properties?.id)
        .sort();
    // 1115 画 5 面；1116 中京道（叛将张家奴攻陷高州）出，画 4 面。
    expect(ids(1115)).toEqual(five);
    expect(ids(1116)).toEqual(four);
    for (const year of [1115, 1116])
      expect({ year, missing: missingAt(LIAO, year) }).toEqual({ year, missing: false });
    for (const year of [1117, 1118, 1119, 1120, 1121]) {
      expect({ year, ids: ids(year) }).toEqual({ year, ids: two });
      expect({ year, missing: missingAt(LIAO, year) }).toEqual({ year, missing: false });
    }
    for (const year of [1122, 1123, 1124, 1125]) {
      expect({ year, n: ids(year).length }).toEqual({ year, n: 0 });
      expect({ year, missing: missingAt(LIAO, year) }).toEqual({ year, missing: true });
    }
    // TR-58 段：1114 只余东京道以外 5 面、y0 1112（东京道 to 1114）。
    expect(shown(layers.borrow, LIAO, 1114).map((f) => f.properties?.y0)).toEqual(
      Array(5).fill(1112),
    );
    expect(ids(1114)).toEqual(five);
    // 与同年宋 / 西夏借面几何重叠只余舍入（< 1 km²）。
    for (const year of [1115, 1117, 1121]) {
      let overlap = 0;
      for (const l of shown(layers.borrow, LIAO, year)) {
        const bl = bbox(l as never);
        for (const regimeId of [SONG, XIA]) {
          for (const o of notLiao(shown(layers.borrow, regimeId, year))) {
            const bo = bbox(o as never);
            if (bl[0] > bo[2] || bo[0] > bl[2] || bl[1] > bo[3] || bo[1] > bl[3]) continue;
            const x = intersect(featureCollection([l, o] as never));
            if (x) overlap += exactSphericalAreaKm2(x.geometry as never);
          }
        }
      }
      expect({ year, overlapLt1: overlap < 1 }).toEqual({ year, overlapLt1: true });
    }
  });

  it('@m1 TR-66 / TR-73 西夏 1127–1204 and 1205–1206 borrow its own 1111 face as two segments; 1207 missing; no overlap with 南宋 / 金 borrows', () => {
    const missingAt = (regimeId: string, year: number) =>
      index.missing.some((m) => m.regimeId === regimeId && m.from <= year && m.to >= year);
    const xia1111 = input.pieces
      .filter((p) => p.props.regimeId === XIA && p.props.vf === 1111 && p.props.vt === 1111)
      .map((p) => p.props.id as string);
    expect(xia1111).toEqual(['piece:western-xia-tan-m0538-1111']);
    const w = layers.borrow.filter(
      (f) => f.properties?.regimeId === XIA && f.properties?.y0 === 1127,
    );
    expect(w.map((f) => [f.properties?.id, f.properties?.y1])).toEqual([[xia1111[0], 1205]]);
    for (const year of [1127, 1146, 1170, 1204]) {
      expect({ year, ids: shown(layers.borrow, XIA, year).map((f) => f.properties?.id) }).toEqual({
        year,
        ids: xia1111,
      });
      expect({ year, missing: missingAt(XIA, year) }).toEqual({ year, missing: false });
    }
    // TR-73：1205–1206 同一面另成一段 [1205, 1207)，不标缺。
    const w73 = layers.borrow.filter(
      (f) => f.properties?.regimeId === XIA && f.properties?.y0 === 1205,
    );
    expect(w73.map((f) => [f.properties?.id, f.properties?.y1])).toEqual([[xia1111[0], 1207]]);
    for (const year of [1205, 1206]) {
      expect({ year, ids: shown(layers.borrow, XIA, year).map((f) => f.properties?.id) }).toEqual({
        year,
        ids: xia1111,
      });
      expect({ year, missing: missingAt(XIA, year) }).toEqual({ year, missing: false });
    }
    // 1126 仍为 TR-56 关键年单年段；1207–1227 无借面且标缺。
    expect(shown(layers.borrow, XIA, 1126).map((f) => f.properties?.y0)).toEqual([1126]);
    for (const year of [1207, 1209, 1218, 1226, 1227]) {
      expect({ year, n: shown(layers.borrow, XIA, year).length }).toEqual({ year, n: 0 });
      expect({ year, missing: missingAt(XIA, year) }).toEqual({ year, missing: true });
    }
    // 面积同 1111 夏面；与同年南宋 / 金借面几何重叠只余舍入（< 1 km²）。
    const xiaArea = areaOf(shown(layers.borrow, XIA, 1150));
    expect(Math.abs(xiaArea - areaOf(shown(layers.borrow, XIA, 1126)))).toBeLessThan(1);
    for (const year of [1127, 1150, 1200, 1204, 1205, 1206]) {
      let overlap = 0;
      const [xia] = shown(layers.borrow, XIA, year);
      const bx = bbox(xia as never);
      for (const regimeId of [SS, JIN]) {
        for (const o of notLiao(shown(layers.borrow, regimeId, year))) {
          const bo = bbox(o as never);
          if (bx[0] > bo[2] || bo[0] > bx[2] || bx[1] > bo[3] || bo[1] > bx[3]) continue;
          const x = intersect(featureCollection([xia, o] as never));
          if (x) overlap += exactSphericalAreaKm2(x.geometry as never);
        }
      }
      expect({ year, overlapLt1: overlap < 1 }).toEqual({ year, overlapLt1: true });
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

  it('@m1 1100 and 1126 stay single-year TR-56 features, unchanged by the adjacent window', () => {
    for (const year of [1100, 1126]) {
      const hits = shown(layers.borrow, SONG, year);
      expect(hits.length).toBeGreaterThan(0);
      expect(hits.every((f) => f.properties?.y0 === year && f.properties?.y1 === year + 1)).toBe(
        true,
      );
      expect(areaOf(hits)).toBeGreaterThan(SONG_HINTERLAND_MIN_KM2);
    }
  });

  it('@m1 TR-68 南宋 1225–1233: whitelist minus 24 faces leaving at their exit years; 1278+ missing', () => {
    const missingAt = (year: number) =>
      index.missing.some((m) => m.regimeId === SS && m.from <= year && m.to >= year);
    const rows = allBorrowRules(ROOT_DIR).entries.filter((e) => e.regimeId === SS);
    expect(rows).toHaveLength(183);
    // TR-70 起另有 2 面出年 1235（窗外，不影响本窗）；TR-68 本窗出年恰 24 面。
    const exits = new Map(
      rows.filter((e) => e.to !== undefined && e.to <= 1233).map((e) => [e.pieceId, e.to!]),
    );
    expect(exits.size).toBe(24);
    expect([...new Set(exits.values())].sort()).toEqual([1225, 1227, 1230, 1231, 1233]);
    const ids = (year: number) =>
      shown(layers.borrow, SS, year)
        .map((f) => f.properties?.id as string)
        .sort();
    // 正例：窗内每年恰为「白名单减去 to ≤ 当年的面」，不标 missing。
    for (let year = 1225; year <= 1233; year++) {
      const expected = rows
        .filter((e) => (exits.get(e.pieceId) ?? Infinity) > year)
        .map((e) => e.pieceId)
        .sort();
      expect({ year, ids: ids(year) }).toEqual({ year, ids: expected });
      expect({ year, missing: missingAt(year) }).toEqual({ year, missing: false });
    }
    expect([1225, 1227, 1230, 1231, 1233].map((y) => ids(y).length)).toEqual([
      181, 175, 174, 161, 159,
    ]);
    // 每个窗内借面 y0 = 1225，y1 = min(1234, to)；出年设在 1225 的光州、楚州整窗不画。
    const w = layers.borrow.filter(
      (f) => f.properties?.regimeId === SS && f.properties?.y0 === 1225,
    );
    expect(w).toHaveLength(181);
    for (const f of w) {
      const id = f.properties?.id as string;
      expect({ id, y1: f.properties?.y1 }).toEqual({
        id,
        y1: Math.min(1234, exits.get(id) ?? 1234),
      });
    }
    // 前窗（TR-65 1209–1216）仍为完整 183 面，出年不回溯。
    expect(ids(1216)).toEqual(rows.map((e) => e.pieceId).sort());
    // 负例：1278 起无借面且标 missing（1217–1224 为 TR-72 窗、1234–1235 为 TR-70 窗、1236–1277 为 TR-71 窗，见下）。
    for (const year of [1278, 1279]) {
      expect({ year, n: shown(layers.borrow, SS, year).length }).toEqual({ year, n: 0 });
      expect({ year, missing: missingAt(year) }).toEqual({ year, missing: true });
    }
    // 面积：1225 比 1215 少光州、楚州两面，逐年单调不增。
    const areas = [1215, 1225, 1227, 1230, 1231, 1233].map((y) =>
      areaOf(shown(layers.borrow, SS, y)),
    );
    for (let i = 1; i < areas.length; i++) expect(areas[i]!).toBeLessThan(areas[i - 1]!);
    expect(areas.at(-1)!).toBeGreaterThan(1_400_000);
  });

  it('@m1 TR-70 南宋 1234–1235: whitelist minus TR-68 exits; 襄州 / 郢州 leave in 1235; 1236+ only TR-71 core', () => {
    const missingAt = (year: number) =>
      index.missing.some((m) => m.regimeId === SS && m.from <= year && m.to >= year);
    const rows = allBorrowRules(ROOT_DIR).entries.filter((e) => e.regimeId === SS);
    expect(rows).toHaveLength(183);
    // TR-71 另有核心区 89 面出年 1258–1278（窗外，不影响本窗）；TR-68 + TR-70 恰 26 面。
    const exits = new Map(
      rows.filter((e) => e.to !== undefined && e.to <= 1235).map((e) => [e.pieceId, e.to!]),
    );
    expect(exits.size).toBe(26);
    expect([...exits].filter(([, to]) => to > 1233).sort(([a], [b]) => a.localeCompare(b))).toEqual(
      [
        ['piece:northern-song-tan-jxn-xiangzhou-1111', 1235],
        ['piece:northern-song-tan-jxn-yingzhou-jingxi-1111', 1235],
      ],
    );
    const ids = (year: number) =>
      shown(layers.borrow, SS, year)
        .map((f) => f.properties?.id as string)
        .sort();
    for (let year = 1234; year <= 1235; year++) {
      const expected = rows
        .filter((e) => (exits.get(e.pieceId) ?? Infinity) > year)
        .map((e) => e.pieceId)
        .sort();
      expect({ year, ids: ids(year) }).toEqual({ year, ids: expected });
      expect({ year, missing: missingAt(year) }).toEqual({ year, missing: false });
    }
    expect([1233, 1234, 1235].map((y) => ids(y).length)).toEqual([159, 159, 157]);
    // 1234 与 TR-68 窗末年（1233）同一组面：新窗不回补已退出的面。
    expect(ids(1234)).toEqual(ids(1233));
    // 窗内借面 y0 = 1234，y1 = min(1236, to)：襄、郢 1235，其余 1236。
    const w = layers.borrow.filter(
      (f) => f.properties?.regimeId === SS && f.properties?.y0 === 1234,
    );
    expect(w).toHaveLength(159);
    for (const f of w) {
      const id = f.properties?.id as string;
      expect({ id, y1: f.properties?.y1 }).toEqual({
        id,
        y1: Math.min(1236, exits.get(id) ?? 1236),
      });
    }
    // 1236 起只剩 TR-71 核心区（89 面以内）；非核心面（如襄、郢以外的川蜀、京西、淮南、荆湖北诸面）1236 起不画。
    const core = new Set(
      allBorrowRules(ROOT_DIR).rules.find((r) => r.tr === 'TR-71')!.pieceIds ?? [],
    );
    expect(core.size).toBe(89);
    for (const year of [1236, 1237, 1259, 1276]) {
      expect({ year, outside: ids(year).filter((id) => !core.has(id)) }).toEqual({
        year,
        outside: [],
      });
      expect({ year, missing: missingAt(year) }).toEqual({ year, missing: false });
    }
    for (const year of [1278, 1279]) {
      expect({ year, n: shown(layers.borrow, SS, year).length }).toEqual({ year, n: 0 });
      expect({ year, missing: missingAt(year) }).toEqual({ year, missing: true });
    }
    expect(areaOf(shown(layers.borrow, SS, 1235))).toBeLessThan(
      areaOf(shown(layers.borrow, SS, 1234)),
    );
  });

  it('@m1 TR-71 南宋 1236–1277: only 89 core faces, each leaving at its exit year; 1278–1279 missing', () => {
    const missingAt = (year: number) =>
      index.missing.some((m) => m.regimeId === SS && m.from <= year && m.to >= year);
    const rules = allBorrowRules(ROOT_DIR);
    const r71 = rules.rules.find((r) => r.tr === 'TR-71')!;
    expect(r71.windows).toEqual([
      { from: 1236, to: 1274 },
      { from: 1275, to: 1277 },
    ]);
    const core = [...(r71.pieceIds ?? [])].sort();
    expect(core).toHaveLength(89);
    const rows = rules.entries.filter((e) => e.regimeId === SS && core.includes(e.pieceId));
    expect(rows).toHaveLength(89);
    const exits = new Map(rows.map((e) => [e.pieceId, e.to!]));
    expect([...exits.values()].every((to) => to >= 1258 && to <= 1278)).toBe(true);
    const ids = (year: number) =>
      shown(layers.borrow, SS, year)
        .map((f) => f.properties?.id as string)
        .sort();
    // 正例：窗内每年恰为「核心区减去 to ≤ 当年的面」，不标 missing。
    for (let year = 1236; year <= 1277; year++) {
      const expected = core.filter((id) => exits.get(id)! > year);
      expect({ year, ids: ids(year) }).toEqual({ year, ids: expected });
      expect({ year, missing: missingAt(year) }).toEqual({ year, missing: false });
    }
    expect(
      [1236, 1257, 1258, 1259, 1263, 1264, 1274, 1275, 1276, 1277].map((y) => ids(y).length),
    ).toEqual([89, 89, 88, 72, 72, 71, 71, 49, 11, 7]);
    // 衢州景定五年（1264）守臣弃城即弃守，1264 起不画。
    expect(exits.get('piece:northern-song-tan-lz-quzhou-1111')).toBe(1264);
    // 两窗各自成段：第一窗 y0 = 1236，y1 = min(1275, to)；第二窗 y0 = 1275，y1 = min(1278, to)。
    const w1 = layers.borrow.filter(
      (f) => f.properties?.regimeId === SS && f.properties?.y0 === 1236,
    );
    expect(w1).toHaveLength(89);
    for (const f of w1) {
      const id = f.properties?.id as string;
      expect({ id, y1: f.properties?.y1 }).toEqual({ id, y1: Math.min(1275, exits.get(id)!) });
    }
    const w2 = layers.borrow.filter(
      (f) => f.properties?.regimeId === SS && f.properties?.y0 === 1275,
    );
    expect(w2).toHaveLength(49);
    for (const f of w2) {
      const id = f.properties?.id as string;
      expect({ id, y1: f.properties?.y1 }).toEqual({ id, y1: Math.min(1278, exits.get(id)!) });
    }
    // 负例：1278–1279 无借面且标 missing。
    for (const year of [1278, 1279]) {
      expect({ year, n: shown(layers.borrow, SS, year).length }).toEqual({ year, n: 0 });
      expect({ year, missing: missingAt(year) }).toEqual({ year, missing: true });
    }
    // 面积逐段单调递减。
    const areas = [1235, 1236, 1258, 1259, 1264, 1275, 1276, 1277].map((y) =>
      areaOf(shown(layers.borrow, SS, y)),
    );
    for (let i = 1; i < areas.length; i++) expect(areas[i]!).toBeLessThan(areas[i - 1]!);
  });

  it('@m1 TR-72 金 1211–1233: whitelist minus faces whose first-loss year ≤ year; 1234 missing', () => {
    const missingAt = (year: number) =>
      index.missing.some((m) => m.regimeId === JIN && m.from <= year && m.to >= year);
    const rules = allBorrowRules(ROOT_DIR);
    const r72 = rules.rules.find((r) => r.tr === 'TR-72' && r.regimeIds.includes(JIN))!;
    expect(r72.windows).toEqual([{ from: 1211, to: 1233 }]);
    const rows = rules.entries.filter((e) => e.regimeId === JIN && e.tr !== 'TR-82');
    expect(rows).toHaveLength(119);
    // 未设 to 的 3 面（归德、宿、单）按 1234 计，即画满本窗。
    expect(
      rows
        .filter((e) => e.to === undefined)
        .map((e) => e.pieceId.replace('piece:northern-song-tan-', '').replace(/-1111$/, ''))
        .sort(),
    ).toEqual(['hn-suzhou-huainan', 'jd-shanzhou', 'jd-yingtianfu']);
    const exits = new Map(rows.map((e) => [e.pieceId, e.to ?? 1234]));
    // TR-75：涟水军面首次失守改为 1205（泰和五年「宋人入漣水縣」），其余出年都在 1211–1234。
    expect([...exits.entries()].filter(([, to]) => !(to >= 1211 && to <= 1234))).toEqual([
      ['piece:northern-song-tan-hn-lianshuijun-1111', 1205],
    ]);
    const ids = (year: number) =>
      notLiao(shown(layers.borrow, JIN, year))
        .map((f) => f.properties?.id as string)
        .sort();
    // 正例：窗内每年恰为「白名单减去 to ≤ 当年的面」，不标 missing。
    for (let year = 1211; year <= 1233; year++) {
      const expected = rows
        .filter((e) => exits.get(e.pieceId)! > year)
        .map((e) => e.pieceId)
        .sort();
      expect({ year, ids: ids(year) }).toEqual({ year, ids: expected });
      expect({ year, missing: missingAt(year) }).toEqual({ year, missing: false });
    }
    const YEARS = [
      1210, 1211, 1212, 1213, 1214, 1215, 1216, 1217, 1218, 1219, 1220, 1221, 1222, 1227, 1231,
      1232, 1233,
    ];
    expect(YEARS.map((y) => ids(y).length)).toEqual([
      118, 110, 110, 64, 61, 58, 53, 52, 46, 43, 42, 32, 24, 18, 16, 8, 4,
    ]);
    expect(ids(1233)).toEqual([
      'piece:northern-song-tan-hn-suzhou-huainan-1111',
      'piece:northern-song-tan-jd-shanzhou-1111',
      'piece:northern-song-tan-jd-yingtianfu-1111',
      'piece:northern-song-tan-jx-caizhou-1111',
    ]);
    // 窗内借面 y0 = 1211，y1 = min(1234, to)；出年 1211 的 8 面整窗不画；前窗（TR-65 1209–1210）不变。
    const w = notLiao(layers.borrow).filter(
      (f) => f.properties?.regimeId === JIN && f.properties?.y0 === 1211,
    );
    expect(w).toHaveLength(110);
    for (const f of w) {
      const id = f.properties?.id as string;
      expect({ id, y1: f.properties?.y1 }).toEqual({ id, y1: Math.min(1234, exits.get(id)!) });
    }
    const w65 = notLiao(layers.borrow).filter(
      (f) => f.properties?.regimeId === JIN && f.properties?.y0 === 1209,
    );
    expect(w65).toHaveLength(118);
    for (const f of w65) expect(f.properties?.y1).toBe(1211);
    // 负例：1234 无借面且标 missing。
    expect(notLiao(shown(layers.borrow, JIN, 1234))).toHaveLength(0);
    expect(missingAt(1234)).toBe(true);
    // 面积随出年单调不增，且出面之年严格减小。
    const areas = YEARS.filter((y) => y !== 1212).map((y) =>
      areaOf(notLiao(shown(layers.borrow, JIN, y))),
    );
    for (let i = 1; i < areas.length; i++) expect(areas[i]!).toBeLessThan(areas[i - 1]!);
  });

  it('@m1 TR-72 南宋 1217–1224: exactly the 168 pieceIds faces every year, each one segment; 15 changed-hands faces not drawn', () => {
    const missingAt = (year: number) =>
      index.missing.some((m) => m.regimeId === SS && m.from <= year && m.to >= year);
    const rules = allBorrowRules(ROOT_DIR);
    const r72 = rules.rules.find((r) => r.tr === 'TR-72' && r.regimeIds.includes(SS))!;
    expect(r72.windows).toEqual([{ from: 1217, to: 1224 }]);
    const keep = [...(r72.pieceIds ?? [])].sort();
    expect(keep).toHaveLength(168);
    const all = rules.entries
      .filter((e) => e.regimeId === SS)
      .map((e) => e.pieceId)
      .sort();
    const out = all.filter((id) => !keep.includes(id));
    expect(
      out.map((id) => id.replace('piece:northern-song-tan-', '').replace(/-1111$/, '')),
    ).toEqual([
      'hn-guangzhou-huainan',
      'hn-huangzhou',
      'hn-qizhou-huainan',
      'jxn-junzhou',
      'm0526-chengzhou',
      'm0526-fengzhou',
      'm0526-jiezhou',
      'm0526-minzhou',
      'sc-lizhou',
      'sc2-suizhou',
      'sc5-puzhou',
      'sc8-bazhou-huacheng',
      'sc8-xingyuanfu-nanzheng',
      'sc8-yangzhou-xingdao',
      'sc9-sanquanxian',
    ]);
    const ids = (year: number) =>
      shown(layers.borrow, SS, year)
        .map((f) => f.properties?.id as string)
        .sort();
    for (let year = 1217; year <= 1224; year++) {
      expect({ year, ids: ids(year) }).toEqual({ year, ids: keep });
      expect({ year, missing: missingAt(year) }).toEqual({ year, missing: false });
    }
    // 窗为一段 [1217, 1225)；前窗 1216 仍为完整 183 面，后窗 1225 起 TR-68（181 面）。
    const w = layers.borrow.filter(
      (f) => f.properties?.regimeId === SS && f.properties?.y0 === 1217,
    );
    expect(w).toHaveLength(168);
    for (const f of w) expect(f.properties?.y1).toBe(1225);
    expect(ids(1216)).toEqual(all);
    expect(ids(1225)).toHaveLength(181);
    expect(areaOf(shown(layers.borrow, SS, 1220))).toBeLessThan(
      areaOf(shown(layers.borrow, SS, 1216)),
    );
  });

  it('@m1 TR-75 南宋 / 金 1161–1164 and 1206–1208: whitelist minus changed-hands faces (pieceIds), one segment per window, no missing, no overlap', () => {
    const missingAt = (regimeId: string, year: number) =>
      index.missing.some((m) => m.regimeId === regimeId && m.from <= year && m.to >= year);
    const rules = allBorrowRules(ROOT_DIR);
    const short = (id: string) => id.replace('piece:northern-song-tan-', '').replace(/-1111$/, '');
    const ids = (regimeId: string, year: number) =>
      notLiao(shown(layers.borrow, regimeId, year))
        .map((f) => f.properties?.id as string)
        .sort();
    const whitelist = (regimeId: string) =>
      rules.entries
        .filter((e) => e.regimeId === regimeId && e.tr !== 'TR-82')
        .map((e) => e.pieceId)
        .sort();
    for (const [regimeId, from, to, n, out] of [
      [
        SS,
        1161,
        1164,
        171,
        [
          'gn-teng',
          'hn-chuzhou',
          'hn-chuzhou-chu',
          'hn-guangzhou-huainan',
          'hn-haozhou',
          'hn-hezhou',
          'hn-luzhou',
          'hn-taizhou-huainan',
          'hn-tongzhou-huainan',
          'hn-wuweijun',
          'hn-yangzhou',
          'hn-zhenzhou',
        ],
      ],
      [
        JIN,
        1161,
        1164,
        95,
        [
          'hb-damingfu',
          'hn-suzhou-huainan',
          'jd-shanzhou',
          'jd-yunzhou',
          'jx-caizhou',
          'jx-chenzhou',
          'jx-henanfu',
          'jx-ruzhou',
          'jx-yingzhou',
          'jxn-tangzhou',
          'm0525-guozhou',
          'm0525-huanzhou',
          'm0525-huazhou',
          'm0525-shanzhou',
          'm0526-deshunjun',
          'm0526-gongzhou',
          'm0526-hezhou',
          'm0526-lanzhou',
          'm0526-longzhou',
          'm0526-taozhou',
          'm0526-weizhou',
          'm0526-xizhou',
          'm0526-yuanzhou',
          'm0526-zhenrongjun',
        ],
      ],
      [
        SS,
        1206,
        1208,
        170,
        [
          'hn-chuzhou',
          'hn-haozhou',
          'hn-yangzhou',
          'hn-zhenzhou',
          'jh-jingmen',
          'jxn-suizhou',
          'm0526-chengzhou',
          'm0526-fengzhou',
          'm0526-jiezhou',
          'm0526-minzhou',
          'sc-lizhou',
          'sc9-sanquanxian',
          'sc9-xingzhou-shunzheng',
        ],
      ],
      // 金 1206–1208 不设 pieceIds，画白名单减去已按 to 退出的涟水军（1205）共 118 面。
      [JIN, 1206, 1208, 118, []],
    ] as const) {
      const r = rules.rules.find(
        (x) => x.tr === 'TR-75' && x.regimeIds.includes(regimeId) && x.windows?.[0]?.from === from,
      )!;
      expect(r.windows).toEqual([{ from, to }]);
      const toOf = new Map(
        rules.entries
          .filter((e) => e.regimeId === regimeId && e.tr !== 'TR-82')
          .map((e) => [e.pieceId, e.to ?? Infinity]),
      );
      const all = whitelist(regimeId).filter((id) => toOf.get(id)! > to);
      const keep = (r.pieceIds === undefined ? all : [...r.pieceIds].sort()).filter(
        (id) => toOf.get(id)! > to,
      );
      expect({ regimeId, from, n: keep.length }).toEqual({ regimeId, from, n });
      expect(all.filter((id) => !keep.includes(id)).map(short)).toEqual([...out]);
      // 正例：窗内每年恰为子集，不闪、不标 missing。
      for (let year = from; year <= to; year++) {
        expect({ regimeId, year, ids: ids(regimeId, year) }).toEqual({ regimeId, year, ids: keep });
        expect({ regimeId, year, missing: missingAt(regimeId, year) }).toEqual({
          regimeId,
          year,
          missing: false,
        });
      }
      // 窗为一段 [from, to + 1)，与前后窗分开输出；前后窗仍为整份白名单。
      const w = notLiao(layers.borrow).filter(
        (f) => f.properties?.regimeId === regimeId && f.properties?.y0 === from,
      );
      expect(w).toHaveLength(n);
      for (const f of w) expect(f.properties?.y1).toBe(to + 1);
      expect(ids(regimeId, from - 1)).toEqual(all);
      expect(ids(regimeId, to + 1)).toEqual(all);
    }
    // 同年南宋 / 金几何重叠只余舍入（< 1 km²），易手面两边都不画。
    for (const year of [1162, 1207]) {
      let overlap = 0;
      const ss = shown(layers.borrow, SS, year);
      for (const a of notLiao(shown(layers.borrow, JIN, year))) {
        const ba = bbox(a as never);
        for (const b of ss) {
          const bb = bbox(b as never);
          if (ba[0] > bb[2] || bb[0] > ba[2] || ba[1] > bb[3] || bb[1] > ba[3]) continue;
          const x = intersect(featureCollection([a, b] as never));
          if (x) overlap += exactSphericalAreaKm2(x.geometry as never);
        }
      }
      expect({ year, overlap: overlap < 1 }).toEqual({ year, overlap: true });
    }
    expect(areaOf(shown(layers.borrow, SS, 1162))).toBeLessThan(
      areaOf(shown(layers.borrow, SS, 1160)),
    );
    expect(areaOf(notLiao(shown(layers.borrow, JIN, 1162)))).toBeLessThan(
      areaOf(notLiao(shown(layers.borrow, JIN, 1160))),
    );
  });

  it('@m1 TR-76 伪齐 1130–1137 borrows the 21-face 京东 / 开封 whitelist as one segment; no missing; no overlap with 南宋 / 西夏; 京西北 / 河北 / 宿亳 / 陕西 not drawn', () => {
    const rules = allBorrowRules(ROOT_DIR);
    const r = rules.rules.filter((x) => x.tr === 'TR-76');
    expect(r.map((x) => [x.regimeIds, x.donorRegimeId, x.windows, x.pieceIds])).toEqual([
      [[QI], SONG, [{ from: 1130, to: 1137 }], undefined],
    ]);
    const short = (id: string) => id.replace('piece:northern-song-tan-', '').replace(/-1111$/, '');
    const whitelist = rules.entries
      .filter((e) => e.regimeId === QI)
      .map((e) => e.pieceId)
      .sort();
    expect(whitelist.map(short)).toEqual([
      'jd-guangjijun',
      'jd-jizhou-jingdong',
      'jd-kaifeng-dong',
      'jd-puzhou-jingdong',
      'jd-shanzhou',
      'jd-xingrenfu',
      'jd-xuzhou',
      'jd-yanzhou',
      'jd-yingtianfu',
      'jd-yunzhou',
      'jdd-dengzhou',
      'jdd-huaiyangjun',
      'jdd-laizhou',
      'jdd-mizhou',
      'jdd-qingzhou',
      'jdd-qizhou',
      'jdd-weizhou',
      'jdd-yizhou',
      'jdd-zizhou',
      'jx-kaifeng-xi',
      'kaifeng',
    ]);
    const ids = (year: number) =>
      shown(layers.borrow, QI, year)
        .map((f) => f.properties?.id as string)
        .sort();
    const missingAt = (year: number) =>
      index.missing.some((m) => m.regimeId === QI && m.from <= year && m.to >= year);
    for (let year = 1130; year <= 1137; year++) {
      expect({ year, ids: ids(year) }).toEqual({ year, ids: whitelist });
      expect({ year, missing: missingAt(year) }).toEqual({ year, missing: false });
    }
    const w = layers.borrow.filter((f) => f.properties?.regimeId === QI);
    expect(w).toHaveLength(21);
    for (const f of w) expect([f.properties?.y0, f.properties?.y1]).toEqual([1130, 1138]);
    expect(index.missing.filter((m) => m.regimeId === QI)).toEqual([]);
    // 不画：京西北路、京西南路、河北、宿亳、陕西。
    const drawn = new Set(ids(1134));
    for (const s of [
      'jx-henanfu',
      'jx-yingchangfu',
      'jx-yingzhou',
      'jx-caizhou',
      'jx-ruzhou',
      'jx-chenzhou',
      'jx-zhengzhou',
      'jx-huazhou',
      'jx-mengzhou',
      'jxn-tangzhou',
      'hb-damingfu',
      'hb-kaidefu',
      'hb-binzhou',
      'hb-bozhou',
      'hb-dizhou',
      'hb-dezhou',
      'hb-cangzhou',
      'hn-suzhou-huainan',
      'hn-bozhou-huainan',
      'm0525-jingzhaofu',
    ])
      expect({ s, drawn: drawn.has(`piece:northern-song-tan-${s}-1111`) }).toEqual({
        s,
        drawn: false,
      });
    // 负责人 04:28：1130–1137 每年伪齐面与金、南宋借图（及本年实有 piece）几何重叠恰为 0（turf intersect 无交或面积 0）；西夏抽 1134。
    const overlapKm2 = (a0: typeof layers.borrow, b0: typeof layers.borrow) => {
      let overlap = 0;
      for (const a of a0) {
        const ba = bbox(a as never);
        for (const b of b0) {
          const bb = bbox(b as never);
          if (ba[0] > bb[2] || bb[0] > ba[2] || ba[1] > bb[3] || bb[1] > ba[3]) continue;
          const x = intersect(featureCollection([a, b] as never));
          if (x) overlap += exactSphericalAreaKm2(x.geometry as never);
        }
      }
      return overlap;
    };
    for (let year = 1130; year <= 1137; year++) {
      const qi = shown(layers.borrow, QI, year);
      for (const other of [JIN, SS]) {
        const os = [...shown(layers.borrow, other, year), ...shown(layers.piece, other, year)];
        expect({ year, other, overlap: overlapKm2(qi, os) }).toEqual({ year, other, overlap: 0 });
      }
      // 金 1130–1137：辽面 5 + 华北北宋面 40（伪齐故地与河北七面不画），与伪齐 21 面几何重叠为 0。
      expect({ year, jin: shown(layers.borrow, JIN, year).length }).toEqual({ year, jin: 45 });
      const ssCount: Record<number, number> = {
        1130: 155,
        1131: 160,
        1132: 160,
        1133: 163,
        1134: 165,
        1135: 167,
        1136: 168,
        1137: 168,
      };
      expect({ year, ss: shown(layers.borrow, SS, year).length }).toEqual({
        year,
        ss: ssCount[year],
      });
    }
    expect(overlapKm2(shown(layers.borrow, QI, 1134), shown(layers.borrow, XIA, 1134))).toBe(0);
    // 窗外：1129 未立、1138 已废，不借。
    expect(ids(1129)).toEqual([]);
    expect(ids(1138)).toEqual([]);
  });

  it('@m1 TR-82 金 1116–1141 borrows 5 1111 辽 faces by 入金 year (东京道 1116 / 上京道 m0518 1120 / 中京道 1122 / 南京道 1126); 1115 missing; no overlap with 辽 / 北宋 / 南宋 / 西夏 / 伪齐', () => {
    const missingAt = (regimeId: string, year: number) =>
      index.missing.some((m) => m.regimeId === regimeId && m.from <= year && m.to >= year);
    const short = (id: unknown) =>
      String(id)
        .replace('piece:khitan-liao-tan-', '')
        .replace(/-1111$/, '');
    const ids = (year: number) =>
      shown(layers.borrow, JIN, year)
        .filter((f) => String(f.properties?.id).startsWith('piece:khitan-liao-'))
        .map((f) => short(f.properties?.id))
        .sort();
    const D2 = ['m0518-dongjing', 'm0519-dongjing'];
    const D3 = [...D2, 'm0518-shangjing'].sort();
    const D4 = [...D3, 'm0516-zhongjing'].sort();
    const D5 = [...D4, 'm051b-nanjing'].sort();
    const expected = (year: number) =>
      year < 1116
        ? []
        : year < 1120
          ? D2
          : year < 1122
            ? D3
            : year < 1126
              ? D4
              : year <= 1141
                ? D5
                : [];
    // TR-83 起 1142 以后另见 TR-83 用例。
    for (let year = 1114; year <= 1141; year++) {
      expect({ year, ids: ids(year) }).toEqual({ year, ids: expected(year) });
      if (year >= 1116 && year <= 1141) {
        // 辽面逐面入金；1127 起另有华北北宋面（TR-85），不标缺。
        expect(ids(year).length).toBe(expected(year).length);
        expect({ year, missing: missingAt(JIN, year) }).toEqual({ year, missing: false });
      }
    }
    // 金 1115 已建国但无可画之面，留缺；1142 起辽面由 TR-83 接续（另成各段）。
    expect(missingAt(JIN, 1115)).toBe(true);
    expect(shown(layers.borrow, JIN, 1115)).toEqual([]);
    // 段起点与入金年一致，段止于 1142（窗末 1141 + 1）。
    const segs = layers.borrow
      .filter(
        (f) =>
          f.properties?.regimeId === JIN &&
          String(f.properties?.id).startsWith('piece:khitan-liao-') &&
          (f.properties?.y0 as number) < 1142,
      )
      .map((f) => [short(f.properties?.id), f.properties?.y0, f.properties?.y1])
      .sort((a, b) => String(a[0]).localeCompare(String(b[0])));
    expect(segs).toEqual([
      ['m0516-zhongjing', 1122, 1142],
      ['m0518-dongjing', 1116, 1142],
      ['m0518-shangjing', 1120, 1142],
      ['m0519-dongjing', 1116, 1142],
      ['m051b-nanjing', 1126, 1142],
    ]);
    // 面积：1116 约 186 万 km²，1126–1141 约 218 万 km²。
    const area = (year: number) =>
      areaOf(
        shown(layers.borrow, JIN, year).filter((f) =>
          String(f.properties?.id).startsWith('piece:khitan-liao-'),
        ),
      );
    expect(Math.abs(area(1116) - 1_860_445) / 1_860_445).toBeLessThan(0.01);
    expect(Math.abs(area(1130) - 2_184_651) / 2_184_651).toBeLessThan(0.01);
    const overlapKm2 = (a0: typeof layers.borrow, b0: typeof layers.borrow) => {
      let overlap = 0;
      for (const a of a0) {
        const ba = bbox(a as never);
        for (const b of b0) {
          const bb = bbox(b as never);
          if (ba[0] > bb[2] || bb[0] > ba[2] || ba[1] > bb[3] || bb[1] > ba[3]) continue;
          const x = intersect(featureCollection([a, b] as never));
          if (x) overlap += exactSphericalAreaKm2(x.geometry as never);
        }
      }
      return overlap;
    };
    for (const year of [1116, 1119, 1120, 1121, 1122, 1125, 1126, 1127, 1130, 1137, 1141]) {
      const jin = shown(layers.borrow, JIN, year);
      for (const other of [LIAO, SONG, SS, XIA, QI]) {
        const os = [...shown(layers.borrow, other, year), ...shown(layers.piece, other, year)];
        expect({ year, other, overlap: overlapKm2(jin, os) }).toEqual({ year, other, overlap: 0 });
      }
    }
  });

  it('@m1 TR-83 金 1142–1213 keeps the 5 1111 辽 faces until their first loss (东京道 m0518 1161 / m0519, 上京道 m0518, 南京道 1211 / 中京道 1214); no overlap with 金北宋面 or any other regime', () => {
    const missingAt = (regimeId: string, year: number) =>
      index.missing.some((m) => m.regimeId === regimeId && m.from <= year && m.to >= year);
    const short = (id: unknown) =>
      String(id)
        .replace('piece:khitan-liao-tan-', '')
        .replace(/-1111$/, '');
    const liaoOf = (year: number) =>
      shown(layers.borrow, JIN, year).filter((f) =>
        String(f.properties?.id).startsWith('piece:khitan-liao-'),
      );
    const TO: Record<string, number> = {
      'm0518-dongjing': 1161,
      'm0519-dongjing': 1211,
      'm0518-shangjing': 1211,
      'm051b-nanjing': 1211,
      'm0516-zhongjing': 1214,
    };
    const expected = (year: number) =>
      Object.keys(TO)
        .filter((s) => year < TO[s]!)
        .sort();
    for (let year = 1141; year <= 1235; year++) {
      expect({
        year,
        ids: liaoOf(year)
          .map((f) => short(f.properties?.id))
          .sort(),
      }).toEqual({
        year,
        ids: expected(year),
      });
      if (year <= 1233)
        expect({ year, missing: missingAt(JIN, year) }).toEqual({ year, missing: false });
    }
    // 段：每窗每面一段，止于窗末 + 1 或出年。
    const WINDOWS = [
      [1142, 1160],
      [1161, 1164],
      [1165, 1205],
      [1206, 1208],
      [1209, 1210],
      [1211, 1213],
    ] as const;
    const want = Object.entries(TO)
      .flatMap(([s, to]) =>
        WINDOWS.filter(([from]) => from < to).map(([from, end]) => [
          s,
          from,
          Math.min(end + 1, to),
        ]),
      )
      .sort((a, b) => String(a[0]).localeCompare(String(b[0])) || Number(a[1]) - Number(b[1]));
    const segs = layers.borrow
      .filter(
        (f) =>
          f.properties?.regimeId === JIN &&
          String(f.properties?.id).startsWith('piece:khitan-liao-') &&
          (f.properties?.y0 as number) >= 1142,
      )
      .map((f) => [short(f.properties?.id), f.properties?.y0, f.properties?.y1])
      .sort((a, b) => String(a[0]).localeCompare(String(b[0])) || Number(a[1]) - Number(b[1]));
    expect(segs).toEqual(want);
    // 几何与 TR-82 窗相同（同一 1111 辽面，不被本年 piece 裁）。
    const area = (year: number) => areaOf(liaoOf(year));
    expect(Math.abs(area(1150) - area(1141))).toBeLessThan(1);
    expect(area(1161)).toBeLessThan(area(1160));
    const overlapKm2 = (a0: typeof layers.borrow, b0: typeof layers.borrow) => {
      let overlap = 0;
      for (const a of a0) {
        const ba = bbox(a as never);
        for (const b of b0) {
          const bb = bbox(b as never);
          if (ba[0] > bb[2] || bb[0] > ba[2] || ba[1] > bb[3] || bb[1] > ba[3]) continue;
          const x = intersect(featureCollection([a, b] as never));
          if (x) overlap += exactSphericalAreaKm2(x.geometry as never);
        }
      }
      return overlap;
    };
    for (const year of [
      1142, 1150, 1160, 1161, 1164, 1165, 1200, 1205, 1206, 1209, 1210, 1211, 1213,
    ]) {
      const liao = liaoOf(year);
      const ns = notLiao(shown(layers.borrow, JIN, year));
      expect({ year, self: overlapKm2(liao, ns) }).toEqual({ year, self: 0 });
      const others = [...layers.borrow, ...layers.piece].filter((f) => {
        const p = f.properties ?? {};
        return p.regimeId !== JIN && p.y0 <= year && p.y1 > year;
      });
      expect({ year, others: overlapKm2(liao, others) }).toEqual({ year, others: 0 });
    }
  });

  it('@m1 金 1127–1141 华北：金借北宋面逐年 25 / 32 / 40，另加辽面 5；不与伪齐 / 北宋 / 南宋 / 西夏 / 辽几何重叠', () => {
    const short = (id: unknown) =>
      String(id)
        .replace('piece:northern-song-tan-', '')
        .replace(/-1111$/, '');
    const songOf = (year: number) =>
      shown(layers.borrow, JIN, year).filter((f) =>
        String(f.properties?.id).startsWith('piece:northern-song-'),
      );
    const liaoOf = (year: number) =>
      shown(layers.borrow, JIN, year).filter((f) =>
        String(f.properties?.id).startsWith('piece:khitan-liao-'),
      );
    const wantN: Record<number, number> = {
      1126: 0,
      1127: 25,
      1128: 32,
      1129: 40,
      1130: 40,
      1141: 40,
      1142: 119,
    };
    for (const year of [1126, 1127, 1128, 1129, 1130, 1141, 1142]) {
      expect({ year, song: songOf(year).length, liao: liaoOf(year).length }).toEqual({
        year,
        song: wantN[year],
        liao: year >= 1126 && year <= 1141 ? 5 : year === 1142 ? 5 : year >= 1116 ? 5 : 0,
      });
    }
    // 1126 金尚无北宋面；1142 起回到 TR-63 全份 119。
    expect(songOf(1126)).toEqual([]);
    const ids1141 = songOf(1141)
      .map((f) => short(f.properties?.id))
      .sort();
    expect(ids1141).toHaveLength(40);
    expect(ids1141.every((s) => s.startsWith('hb-') || s.startsWith('hd-'))).toBe(true);
    const overlapKm2 = (a0: typeof layers.borrow, b0: typeof layers.borrow) => {
      let overlap = 0;
      for (const a of a0) {
        const ba = bbox(a as never);
        for (const b of b0) {
          const bb = bbox(b as never);
          if (ba[0] > bb[2] || bb[0] > ba[2] || ba[1] > bb[3] || bb[1] > ba[3]) continue;
          const x = intersect(featureCollection([a, b] as never));
          if (x) overlap += exactSphericalAreaKm2(x.geometry as never);
        }
      }
      return overlap;
    };
    for (const year of [1127, 1128, 1129, 1130, 1137, 1141]) {
      const jin = shown(layers.borrow, JIN, year);
      for (const other of [LIAO, SONG, SS, XIA, QI]) {
        const os = [...shown(layers.borrow, other, year), ...shown(layers.piece, other, year)];
        expect({ year, other, overlap: overlapKm2(jin, os) }).toEqual({ year, other, overlap: 0 });
      }
    }
  });

  it('@m1 TR-86 蒙古/元 1211–1233：97 面按入境年逐面起画，不标缺，与金 / 南宋 / 西夏 / 伪齐 / 辽重叠为 0', () => {
    const missingAt = (year: number) =>
      index.missing.some((m) => m.regimeId === MON && m.from <= year && year <= m.to);
    const want: Record<number, number> = {
      1210: 1,
      1211: 12,
      1212: 12,
      1213: 53,
      1214: 53,
      1215: 53,
      1216: 57,
      1217: 58,
      1218: 65,
      1219: 69,
      1220: 70,
      1221: 79,
      1222: 84,
      1226: 86,
      1227: 94,
      1230: 94,
      1231: 96,
      1232: 103,
      1233: 106,
    };
    for (const year of Object.keys(want).map(Number)) {
      expect({ year, n: shown(layers.borrow, MON, year).length, missing: missingAt(year) }).toEqual(
        {
          year,
          n: want[year],
          missing: year <= 1207,
        },
      );
    }
    for (let year = 1211; year <= 1233; year++) {
      expect({
        year,
        missing: missingAt(year),
        borrowed: shown(layers.borrow, MON, year).length > 0,
      }).toEqual({ year, missing: false, borrowed: true });
    }
    const overlapKm2 = (a0: typeof layers.borrow, b0: typeof layers.borrow) => {
      let overlap = 0;
      for (const a of a0) {
        const ba = bbox(a as never);
        for (const b of b0) {
          const bb = bbox(b as never);
          if (ba[0] > bb[2] || bb[0] > ba[2] || ba[1] > bb[3] || bb[1] > ba[3]) continue;
          const x = intersect(featureCollection([a, b] as never));
          if (x) overlap += exactSphericalAreaKm2(x.geometry as never);
        }
      }
      return overlap;
    };
    for (const year of [1211, 1213, 1220, 1226, 1227, 1232, 1233]) {
      const mon = shown(layers.borrow, MON, year);
      const monIds = new Set(mon.map((f) => String(f.properties?.id)));
      for (const other of [JIN, SS, XIA, QI, LIAO]) {
        const os = [...shown(layers.borrow, other, year), ...shown(layers.piece, other, year)];
        const shared = os.map((f) => String(f.properties?.id)).filter((id) => monIds.has(id));
        // 同年相邻 1111 谭图面只余描图舍入（最大约 0.000027 km²），不得同面双边画；门禁与
        // TR-63/64/65 相同：重叠 < 1 km²。
        expect({ year, other, shared, overlapLt1: overlapKm2(mon, os) < 1 }).toEqual({
          year,
          other,
          shared: [],
          overlapLt1: true,
        });
      }
    }
    expect(shown(layers.borrow, MON, 1206)).toEqual([]);
    expect(missingAt(1206)).toBe(true);
  });

  it('@m1 TR-87 蒙古/元 1234–1259：12 面按入境年逐面起画，不标缺，与金 / 南宋 / 西夏 / 伪齐 / 辽 / TR-86 蒙古窗无同面双边画', () => {
    const missingAt = (year: number) =>
      index.missing.some((m) => m.regimeId === MON && m.from <= year && year <= m.to);
    const want: Record<number, number> = {
      1233: 106,
      1234: 107,
      1235: 107,
      1236: 111,
      1252: 111,
      1253: 112,
      1254: 114,
      1257: 114,
      1258: 119,
      1259: 119,
    };
    for (const year of Object.keys(want).map(Number)) {
      expect({ year, n: shown(layers.borrow, MON, year).length, missing: missingAt(year) }).toEqual(
        {
          year,
          n: want[year],
          missing: false,
        },
      );
    }
    // TR-89：1234 起续显 TR-86 已入 97 面，并加上 TR-87 新面。
    const idsAt = (year: number) =>
      shown(layers.borrow, MON, year)
        .map((f) => String(f.properties?.id))
        .sort();
    expect(idsAt(1233)).not.toContain('piece:northern-song-tan-jx-caizhou-1111');
    expect(idsAt(1234)).toContain('piece:northern-song-tan-jx-caizhou-1111');
    expect(shown(layers.borrow, MON, 1233)).toHaveLength(106);
    expect(shown(layers.borrow, MON, 1234)).toHaveLength(107);
    expect(idsAt(1234).filter((id) => idsAt(1233).includes(id))).toEqual(idsAt(1233));
    for (let year = 1234; year <= 1259; year++) {
      expect({
        year,
        missing: missingAt(year),
        borrowed: shown(layers.borrow, MON, year).length > 0,
      }).toEqual({ year, missing: false, borrowed: true });
    }
    const overlapKm2 = (a0: typeof layers.borrow, b0: typeof layers.borrow) => {
      let overlap = 0;
      for (const a of a0) {
        const ba = bbox(a as never);
        for (const b of b0) {
          const bb = bbox(b as never);
          if (ba[0] > bb[2] || bb[0] > ba[2] || ba[1] > bb[3] || bb[1] > ba[3]) continue;
          const x = intersect(featureCollection([a, b] as never));
          if (x) overlap += exactSphericalAreaKm2(x.geometry as never);
        }
      }
      return overlap;
    };
    const short = (id: string) =>
      String(id)
        .replace(/^piece:(northern-song-tan-|khitan-liao-tan-)/, '')
        .replace(/-1111$/, '');
    const ids87 = (year: number) =>
      shown(layers.borrow, MON, year)
        .map((f) => short(String(f.properties?.id)))
        .sort();
    expect(ids87(1234)).toHaveLength(107);
    expect(ids87(1234)).toContain('jx-caizhou');
    expect(ids87(1236)).toHaveLength(111);
    for (const id of [
      'jx-caizhou',
      'm0526-chengzhou',
      'm0526-fengzhou',
      'm0526-jiezhou',
      'm0526-minzhou',
    ])
      expect(ids87(1236)).toContain(id);
    expect(ids87(1258)).toHaveLength(119);
    for (const id of [
      'jx-caizhou',
      'jxn-junzhou',
      'm0526-chengzhou',
      'm0526-fengzhou',
      'm0526-jiezhou',
      'm0526-minzhou',
      'sc-chengdu',
      'sc-lizhou',
      'sc2-guozhou',
      'sc2-langzhou',
      'sc6-yazhou',
      'sc8-longzhou-jiangyou',
    ])
      expect(ids87(1258)).toContain(id);
    for (const year of [1234, 1236, 1253, 1254, 1258, 1259]) {
      const mon = shown(layers.borrow, MON, year);
      const monIds = new Set(mon.map((f) => String(f.properties?.id)));
      for (const other of [JIN, SS, XIA, QI, LIAO]) {
        const os = [...shown(layers.borrow, other, year), ...shown(layers.piece, other, year)];
        const shared = os.map((f) => String(f.properties?.id)).filter((id) => monIds.has(id));
        expect({ year, other, shared, overlapLt1: overlapKm2(mon, os) < 1 }).toEqual({
          year,
          other,
          shared: [],
          overlapLt1: true,
        });
      }
    }
    expect(missingAt(1259)).toBe(false);
  });

  it('@m1 TR-88 蒙古/元 1260–1276：68 面按入境年逐面起画，不标缺，与金 / 南宋 / 西夏 / 伪齐 / 辽 / TR-86 / TR-87 蒙古窗无同面双边画', () => {
    const missingAt = (year: number) =>
      index.missing.some((m) => m.regimeId === MON && m.from <= year && year <= m.to);
    const want: Record<number, number> = {
      1259: 119,
      1260: 119,
      1272: 119,
      1273: 120,
      1274: 124,
      1275: 157,
      1276: 187,
    };
    for (const year of Object.keys(want).map(Number)) {
      expect({ year, n: shown(layers.borrow, MON, year).length, missing: missingAt(year) }).toEqual(
        {
          year,
          n: want[year],
          missing: false,
        },
      );
    }
    const idsAt = (year: number) =>
      shown(layers.borrow, MON, year)
        .map((f) =>
          String(f.properties?.id)
            .replace(/^piece:(northern-song-tan-|khitan-liao-tan-)/, '')
            .replace(/-1111$/, ''),
        )
        .sort();
    expect(idsAt(1260)).toHaveLength(119);
    expect(idsAt(1260)).toContain('jx-caizhou');
    expect(idsAt(1260)).not.toContain('jxn-xiangzhou');
    expect(idsAt(1273)).toHaveLength(120);
    expect(idsAt(1273)).toContain('jxn-xiangzhou');
    expect(idsAt(1273)).toContain('jx-caizhou');
    expect(idsAt(1276)).toContain('lz-hangzhou');
    expect(idsAt(1276)).toContain('jxn-xiangzhou');
    expect(idsAt(1276)).toContain('jx-caizhou');
    expect(shown(layers.borrow, MON, 1276)).toHaveLength(187);
    const overlapKm2 = (a0: typeof layers.borrow, b0: typeof layers.borrow) => {
      let overlap = 0;
      for (const a of a0) {
        const ba = bbox(a as never);
        for (const b of b0) {
          const bb = bbox(b as never);
          if (ba[0] > bb[2] || bb[0] > ba[2] || ba[1] > bb[3] || bb[1] > ba[3]) continue;
          const x = intersect(featureCollection([a, b] as never));
          if (x) overlap += exactSphericalAreaKm2(x.geometry as never);
        }
      }
      return overlap;
    };
    for (const year of [1260, 1273, 1274, 1275, 1276]) {
      const mon = shown(layers.borrow, MON, year);
      const monIds = new Set(mon.map((f) => String(f.properties?.id)));
      for (const other of [JIN, SS, XIA, QI, LIAO]) {
        const os = [...shown(layers.borrow, other, year), ...shown(layers.piece, other, year)];
        const shared = os.map((f) => String(f.properties?.id)).filter((id) => monIds.has(id));
        expect({ year, other, shared, overlapLt1: overlapKm2(mon, os) < 1 }).toEqual({
          year,
          other,
          shared: [],
          overlapLt1: true,
        });
      }
    }
    expect(missingAt(1276)).toBe(false);
    expect(missingAt(1260)).toBe(false);
    expect(missingAt(1277)).toBe(false);
  });

  it('@m1 TR-89 蒙古/元 1277–1279：已入面续显并新入 45 面，不标缺，与金 / 南宋 / 西夏 / 伪齐 / 辽无同面双边画', () => {
    const missingAt = (year: number) =>
      index.missing.some((m) => m.regimeId === MON && m.from <= year && year <= m.to);
    const want: Record<number, number> = {
      1276: 187,
      1277: 218,
      1278: 231,
      1279: 232,
      1280: 232,
    };
    for (const year of Object.keys(want).map(Number)) {
      expect({ year, n: shown(layers.borrow, MON, year).length, missing: missingAt(year) }).toEqual(
        {
          year,
          n: want[year],
          missing: false,
        },
      );
    }
    const idsAt = (year: number) =>
      shown(layers.borrow, MON, year)
        .map((f) =>
          String(f.properties?.id)
            .replace(/^piece:(northern-song-tan-|khitan-liao-tan-)/, '')
            .replace(/-1111$/, ''),
        )
        .sort();
    expect(idsAt(1277)).toHaveLength(218);
    expect(idsAt(1277)).toContain('jx-caizhou');
    expect(idsAt(1277)).toContain('jxn-xiangzhou');
    expect(idsAt(1277)).toContain('lz-hangzhou');
    expect(idsAt(1277)).toContain('fj-shaowu');
    expect(idsAt(1277)).toContain('sc7-gongzhou-ba');
    expect(idsAt(1277)).not.toContain('sc7-luzhou-luchuan');
    expect(idsAt(1277)).not.toContain('sc3-hezhou');
    expect(idsAt(1278)).toContain('sc7-luzhou-luchuan');
    expect(idsAt(1278)).toContain('gn-guang');
    expect(idsAt(1278)).toContain('gn-qiong');
    expect(idsAt(1278)).not.toContain('sc3-hezhou');
    expect(idsAt(1279)).toContain('sc3-hezhou');
    expect(idsAt(1279)).toContain('lz-hangzhou');
    expect(idsAt(1279)).toHaveLength(232);
    const overlapKm2 = (a0: typeof layers.borrow, b0: typeof layers.borrow) => {
      let overlap = 0;
      for (const a of a0) {
        const ba = bbox(a as never);
        for (const b of b0) {
          const bb = bbox(b as never);
          if (ba[0] > bb[2] || bb[0] > ba[2] || ba[1] > bb[3] || bb[1] > ba[3]) continue;
          const x = intersect(featureCollection([a, b] as never));
          if (x) overlap += exactSphericalAreaKm2(x.geometry as never);
        }
      }
      return overlap;
    };
    for (const year of [1277, 1278, 1279]) {
      const mon = shown(layers.borrow, MON, year);
      const monIds = new Set(mon.map((f) => String(f.properties?.id)));
      for (const other of [JIN, SS, XIA, QI, LIAO]) {
        const os = [...shown(layers.borrow, other, year), ...shown(layers.piece, other, year)];
        const shared = os.map((f) => String(f.properties?.id)).filter((id) => monIds.has(id));
        expect({ year, other, shared, overlapLt1: overlapKm2(mon, os) < 1 }).toEqual({
          year,
          other,
          shared: [],
          overlapLt1: true,
        });
      }
    }
    expect(shown(layers.borrow, MON, 1280)).toHaveLength(232);
    expect(missingAt(1280)).toBe(false);
    expect(missingAt(1279)).toBe(false);
  });

  it('@m1 TR-90 蒙古/元 西夏故地 8 面及已入面数据覆盖至 1368，不标缺，不回填西夏 1207–1226，与金 / 南宋 / 西夏 / 伪齐 / 辽无同面双边画', () => {
    const missingAt = (year: number) =>
      index.missing.some((m) => m.regimeId === MON && m.from <= year && year <= m.to);
    expect(shown(layers.borrow, MON, 1225)).toHaveLength(84);
    expect(shown(layers.borrow, MON, 1226)).toHaveLength(86);
    expect(shown(layers.borrow, MON, 1227)).toHaveLength(94);
    expect(shown(layers.borrow, MON, 1279)).toHaveLength(232);
    expect(missingAt(1226)).toBe(false);
    expect(missingAt(1279)).toBe(false);
    expect(missingAt(1280)).toBe(false);
    expect(missingAt(1368)).toBe(false);
    expect(missingAt(1206)).toBe(true);
    expect(missingAt(1210)).toBe(false);
    const idsAt = (feats: typeof layers.borrow, year: number) =>
      shown(feats, MON, year)
        .map((f) =>
          String(f.properties?.id)
            .replace(/^piece:(northern-song-tan-|khitan-liao-tan-|western-xia-tan-)/, '')
            .replace(/-1111$/, ''),
        )
        .sort();
    expect(idsAt(layers.borrow, 1226)).toContain('m0526-lanzhou');
    expect(idsAt(layers.borrow, 1226)).toContain('m0526-huizhou');
    expect(idsAt(layers.borrow, 1226)).not.toContain('m0526-taozhou');
    expect(idsAt(layers.borrow, 1226)).not.toContain('m0538');
    expect(idsAt(layers.borrow, 1227)).toContain('m0526-taozhou');
    expect(idsAt(layers.borrow, 1227)).toContain('m0526-hezhou');
    expect(idsAt(layers.borrow, 1227)).toContain('m0526-xiningzhou');
    expect(idsAt(layers.borrow, 1227)).toContain('m0526-xizhou');
    expect(idsAt(layers.borrow, 1227)).toContain('m0526-jishijun');
    expect(idsAt(layers.borrow, 1227)).toContain('m0538');
    expect(idsAt(layers.borrow, 1279)).toContain('lz-hangzhou');
    expect(idsAt(layers.borrow, 1279)).toContain('m0538');
    // TR-93：MVP_RANGE 已含 1280–1368，默认可在图层上见到续窗；1369 仍为空。
    expect(shown(layers.borrow, MON, 1279)).toHaveLength(232);
    expect(shown(layers.borrow, MON, 1280)).toHaveLength(232);
    expect(shown(layers.borrow, MON, 1368)).toHaveLength(232);
    expect(shown(layers.borrow, MON, 1369)).toEqual([]);
    expect(idsAt(layers.borrow, 1280)).toContain('jx-caizhou');
    expect(idsAt(layers.borrow, 1280)).toContain('lz-hangzhou');
    expect(idsAt(layers.borrow, 1368)).toContain('m0538');
    const wide = buildTerritoryLayers(input, [907, 1369], borrows);
    expect(shown(wide.borrow, MON, 1280)).toHaveLength(232);
    expect(shown(wide.borrow, MON, 1368)).toHaveLength(232);
    expect(shown(wide.borrow, MON, 1369)).toEqual([]);
    const xiaMissing = (year: number) =>
      index.missing.some((m) => m.regimeId === XIA && m.from <= year && year <= m.to);
    for (const year of [1207, 1226]) {
      expect(shown(layers.borrow, XIA, year)).toEqual([]);
      expect(xiaMissing(year)).toBe(true);
    }
    const overlapKm2 = (a0: typeof layers.borrow, b0: typeof layers.borrow) => {
      let overlap = 0;
      for (const a of a0) {
        const ba = bbox(a as never);
        for (const b of b0) {
          const bb = bbox(b as never);
          if (ba[0] > bb[2] || bb[0] > ba[2] || ba[1] > bb[3] || bb[1] > ba[3]) continue;
          const x = intersect(featureCollection([a, b] as never));
          if (x) overlap += exactSphericalAreaKm2(x.geometry as never);
        }
      }
      return overlap;
    };
    for (const year of [1226, 1227, 1279]) {
      const mon = shown(layers.borrow, MON, year);
      const monIds = new Set(mon.map((f) => String(f.properties?.id)));
      for (const other of [JIN, SS, XIA, QI, LIAO]) {
        const os = [...shown(layers.borrow, other, year), ...shown(layers.piece, other, year)];
        const shared = os.map((f) => String(f.properties?.id)).filter((id) => monIds.has(id));
        expect({ year, other, shared, overlapLt1: overlapKm2(mon, os) < 1 }).toEqual({
          year,
          other,
          shared: [],
          overlapLt1: true,
        });
      }
    }
  });

  it('@m1 TR-91 后理可画面及蒙古所得大理故地：1142–1253 后理整面，1254–1368 入元，不改政权表止年', () => {
    const missingAt = (regimeId: string, year: number) =>
      index.missing.some((m) => m.regimeId === regimeId && m.from <= year && year <= m.to);
    const daliId = 'piece:later-dali-tan-m056a-1142';
    const ids = (regime: string, year: number, feats = layers.borrow) =>
      shown(feats, regime, year).map((f) => String(f.properties?.id));
    // 1096–1141 still missing; 1142 is the measured piece year; 1143–1253 borrowed.
    expect(missingAt(DALI, 1096)).toBe(true);
    expect(missingAt(DALI, 1141)).toBe(true);
    expect(missingAt(DALI, 1142)).toBe(false);
    expect(missingAt(DALI, 1143)).toBe(false);
    expect(missingAt(DALI, 1253)).toBe(false);
    expect(missingAt(DALI, 1254)).toBe(true);
    expect(shown(layers.piece, DALI, 1142).map((f) => String(f.properties?.id))).toEqual([daliId]);
    expect(ids(DALI, 1142)).toEqual([]);
    expect(ids(DALI, 1143)).toEqual([daliId]);
    expect(ids(DALI, 1253)).toEqual([daliId]);
    expect(ids(DALI, 1254)).toEqual([]);
    expect(ids(MON, 1253)).not.toContain(daliId);
    expect(ids(MON, 1254)).toContain(daliId);
    expect(ids(MON, 1279)).toContain(daliId);
    expect(ids(MON, 1280)).toContain(daliId);
    expect(ids(MON, 1368)).toContain(daliId);
    expect(ids(MON, 1369)).not.toContain(daliId);
    const wide = buildTerritoryLayers(input, [907, 1369], borrows);
    expect(ids(MON, 1280, wide.borrow)).toContain(daliId);
    expect(ids(MON, 1368, wide.borrow)).toContain(daliId);
    expect(ids(MON, 1369, wide.borrow)).not.toContain(daliId);
    expect(missingAt(MON, 1206)).toBe(true);
    expect(missingAt(MON, 1254)).toBe(false);
  });

  it('@m1 TR-92 蒙古/元 1208 漠北实测面：1208 本地面，1209–1368 同政权续借，1206–1207 仍缺', () => {
    const missingAt = (year: number) =>
      index.missing.some((m) => m.regimeId === MON && m.from <= year && year <= m.to);
    const PIECE = 'piece:mongol-yuan-tan-m053e-1208';
    expect(shown(layers.piece, MON, 1208).map((f) => String(f.properties?.id))).toEqual([PIECE]);
    expect(shown(layers.borrow, MON, 1208)).toEqual([]);
    expect(shown(layers.piece, MON, 1206)).toEqual([]);
    expect(shown(layers.borrow, MON, 1206)).toEqual([]);
    expect(shown(layers.piece, MON, 1207)).toEqual([]);
    expect(shown(layers.borrow, MON, 1209).map((f) => String(f.properties?.id))).toEqual([PIECE]);
    expect(shown(layers.borrow, MON, 1209)[0]?.properties?.approx).toBe(BORROW_1208);
    expect(shown(layers.borrow, MON, 1210).map((f) => String(f.properties?.id))).toEqual([PIECE]);
    expect(missingAt(1206)).toBe(true);
    expect(missingAt(1207)).toBe(true);
    expect(missingAt(1208)).toBe(false);
    expect(missingAt(1209)).toBe(false);
    expect(missingAt(1210)).toBe(false);
    expect(missingAt(1211)).toBe(false);
    const overlapKm2 = (a0: typeof layers.borrow, b0: typeof layers.borrow) => {
      let overlap = 0;
      for (const a of a0) {
        const ba = bbox(a as never);
        for (const b of b0) {
          const bb = bbox(b as never);
          if (ba[0] > bb[2] || bb[0] > ba[2] || ba[1] > bb[3] || bb[1] > ba[3]) continue;
          const x = intersect(featureCollection([a, b] as never));
          if (x) overlap += exactSphericalAreaKm2(x.geometry as never);
        }
      }
      return overlap;
    };
    const wide = buildTerritoryLayers(input, [907, 1369], borrows);
    expect(shown(layers.borrow, MON, 1211).map((f) => String(f.properties?.id))).toContain(PIECE);
    expect(shown(layers.borrow, MON, 1227).map((f) => String(f.properties?.id))).toContain(PIECE);
    expect(shown(layers.borrow, MON, 1279).map((f) => String(f.properties?.id))).toContain(PIECE);
    expect(shown(layers.borrow, MON, 1280).map((f) => String(f.properties?.id))).toContain(PIECE);
    expect(shown(layers.borrow, MON, 1368).map((f) => String(f.properties?.id))).toContain(PIECE);
    expect(shown(layers.borrow, MON, 1369).map((f) => String(f.properties?.id))).not.toContain(
      PIECE,
    );
    expect(shown(wide.borrow, MON, 1280).map((f) => String(f.properties?.id))).toContain(PIECE);
    expect(shown(wide.borrow, MON, 1368).map((f) => String(f.properties?.id))).toContain(PIECE);
    expect(shown(wide.borrow, MON, 1369).map((f) => String(f.properties?.id))).not.toContain(PIECE);
    for (const year of [1208, 1209, 1211, 1227, 1279]) {
      const mon = [...shown(layers.piece, MON, year), ...shown(layers.borrow, MON, year)];
      const self = mon.filter((f) => String(f.properties?.id) === PIECE);
      const others = mon.filter((f) => String(f.properties?.id) !== PIECE);
      expect({ year, self: self.length, sameRegimeLt1: overlapKm2(self, others) < 1 }).toEqual({
        year,
        self: 1,
        sameRegimeLt1: true,
      });
      for (const other of [JIN, SS, XIA, QI, LIAO]) {
        const os = [...shown(layers.borrow, other, year), ...shown(layers.piece, other, year)];
        expect({ year, other, overlapLt1: overlapKm2(self, os) < 1 }).toEqual({
          year,
          other,
          overlapLt1: true,
        });
      }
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

describe('@m1 TR-100 五代十国早期：南唐同政权借本政权 955 / 960 谭图面', () => {
  const at = (features: TerritoryLayers['piece'], regimeId: string, year: number) =>
    shown(features, regimeId, year);
  const missingAt = (regimeId: string, year: number) =>
    index.missing.some((m) => m.regimeId === regimeId && m.from <= year && m.to >= year);

  it('@m1 南唐 borrows its 955 面 only in 953–954 and its 960 面 only in 958–959; no other 南唐 borrow year', () => {
    const ids = (year: number) =>
      at(layers.borrow, ST, year).map((f) => f.properties?.id as string);
    for (let year = 937; year <= 975; year++) {
      const want =
        year === 953 || year === 954
          ? ['piece:southern-tang-tan-m050a-955']
          : year === 958 || year === 959
            ? ['piece:southern-tang-tan-m050a-960']
            : [];
      expect({ year, ids: ids(year) }).toEqual({ year, ids: want });
    }
    const feats = layers.borrow.filter((f) => f.properties?.regimeId === ST);
    expect(
      feats.map((f) => [
        f.properties?.id,
        f.properties?.y0,
        f.properties?.y1,
        f.properties?.approx,
      ]),
    ).toEqual([
      ['piece:southern-tang-tan-m050a-955', 953, 955, BORROW_955],
      ['piece:southern-tang-tan-m050a-960', 958, 960, BORROW_960],
    ]);
    // 借面几何与被借谭图面逐字相同（不重裁、不插值）。
    for (const f of feats) {
      const src = input.pieces.find((p) => p.props.id === f.properties?.id)!;
      expect(JSON.stringify(f.geometry)).toBe(JSON.stringify(src.geometry));
    }
    const entries = index.borrows.filter((b) => b.regimeId === ST);
    expect(entries.map((b) => [b.tanYear, b.years, b.windows, b.label, b.tr])).toEqual([
      [955, [], [{ from: 953, to: 954, label: BORROW_955, tr: 'TR-100' }], BORROW_955, 'TR-100'],
      [960, [], [{ from: 958, to: 959, label: BORROW_960, tr: 'TR-100' }], BORROW_960, 'TR-100'],
    ]);
  });

  it('@m1 borrowed 南唐 years have no shared face and < 1 km² overlap with every other regime', () => {
    for (const year of [953, 954, 958, 959]) {
      const st = at(layers.borrow, ST, year);
      const others = [...layers.piece, ...layers.borrow].filter((f) => {
        const p = f.properties ?? {};
        return p.regimeId !== ST && p.y0 <= year && p.y1 > year;
      });
      let overlap = 0;
      for (const a of st) {
        const ba = bbox(a as never);
        for (const o of others) {
          const bo = bbox(o as never);
          if (ba[0] > bo[2] || bo[0] > ba[2] || ba[1] > bo[3] || bo[1] > ba[3]) continue;
          const x = intersect(featureCollection([a, o] as never));
          if (x) overlap += exactSphericalAreaKm2(x.geometry as never);
        }
      }
      expect({ year, overlapLt1: overlap < 1 }).toEqual({ year, overlapLt1: true });
    }
  });

  it('@m1 961–974 stay missing because the 960 面 would overlap the same-year 北宋 TR-60 B borrow (> 1 km²)', () => {
    const face = input.pieces.find((p) => p.props.id === 'piece:southern-tang-tan-m050a-960')!;
    const faceFeature = { type: 'Feature', properties: {}, geometry: face.geometry };
    for (const year of [961, 965, 974]) {
      let overlap = 0;
      for (const o of at(layers.borrow, SONG, year)) {
        const x = intersect(featureCollection([faceFeature, o] as never));
        if (x) overlap += exactSphericalAreaKm2(x.geometry as never);
      }
      expect({ year, overlapGt1000: overlap > 1000 }).toEqual({ year, overlapGt1000: true });
      expect({ year, missing: missingAt(ST, year) }).toEqual({ year, missing: true });
    }
  });

  it('@m1 inventory 907–979: every alive year of the ten kingdoms is exactly one of own face / borrowed / missing; 南唐 borrows 谭图, TR-101 regimes borrow CHGIS', () => {
    const regimes = [
      'regime:wuyue',
      'regime:southern-han',
      'regime:chu-ma',
      'regime:min',
      'regime:yin-min',
      ST,
      'regime:wu-yang',
      'regime:former-shu',
      'regime:later-shu',
      'regime:jingnan',
      'regime:northern-han',
    ];
    const borrowedYears: Record<string, number[]> = {};
    for (const regimeId of regimes) {
      const life = input.regimes.find((r) => r.id === regimeId)!;
      const from = Math.max(907, life.start as number);
      const to = Math.min(979, life.end as number);
      for (let year = from; year <= to; year++) {
        const own = at(layers.piece, regimeId, year).length > 0;
        const borrowed = at(layers.borrow, regimeId, year).length > 0;
        const missing = missingAt(regimeId, year);
        expect({ regimeId, year, count: Number(own) + Number(borrowed) + Number(missing) }).toEqual(
          { regimeId, year, count: 1 },
        );
        if (borrowed) (borrowedYears[regimeId] ??= []).push(year);
      }
    }
    const span = (...ranges: [number, number][]) =>
      ranges.flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, i) => a + i));
    expect(borrowedYears).toEqual({
      'regime:wuyue': span([908, 952], [956, 959], [961, 974]),
      'regime:southern-han': span([951, 954], [956, 959], [961, 970]),
      'regime:chu-ma': span([908, 950]),
      [ST]: [953, 954, 958, 959],
      'regime:northern-han': span([951, 954], [956, 959]),
    });
  });
});

describe('@m1 TR-101 十国同政权借本政权 CHGIS 面', () => {
  const WINDOWS: [string, number, [number, number][]][] = [
    ['regime:wuyue', 907, [[908, 952]]],
    ['regime:wuyue', 955, [[956, 957]]],
    [
      'regime:wuyue',
      960,
      [
        [958, 959],
        [961, 974],
      ],
    ],
    ['regime:chu-ma', 907, [[908, 950]]],
    [
      'regime:northern-han',
      955,
      [
        [951, 954],
        [956, 957],
      ],
    ],
    ['regime:northern-han', 960, [[958, 959]]],
    [
      'regime:southern-han',
      955,
      [
        [951, 954],
        [956, 957],
      ],
    ],
    [
      'regime:southern-han',
      960,
      [
        [958, 959],
        [961, 970],
      ],
    ],
  ];
  const overlapWithOthers = (regimeId: string, year: number) => {
    const self = shown(layers.borrow, regimeId, year);
    const others = [...layers.piece, ...layers.borrow].filter((f) => {
      const p = f.properties ?? {};
      return p.regimeId !== regimeId && p.y0 <= year && p.y1 > year;
    });
    let overlap = 0;
    for (const a of self) {
      const ba = bbox(a as never);
      for (const o of others) {
        const bo = bbox(o as never);
        if (ba[0] > bo[2] || bo[0] > ba[2] || ba[1] > bo[3] || bo[1] > ba[3]) continue;
        const x = intersect(featureCollection([a, o] as never));
        if (x) overlap += exactSphericalAreaKm2(x.geometry as never);
      }
    }
    return overlap;
  };

  it('@m1 each window shows exactly the regime’s own CHGIS face of the source year, geometry byte-identical', () => {
    for (const [regimeId, from, ranges] of WINDOWS) {
      const slug = regimeId.slice('regime:'.length);
      const id = `piece:chgis-${slug}-${from}`;
      const src = input.pieces.find((p) => p.props.id === id)!;
      expect(isBorrowableChgisPiece(src, regimeId, from)).toBe(true);
      for (const [a, b] of ranges)
        for (let year = a; year <= b; year++) {
          const feats = shown(layers.borrow, regimeId, year);
          expect({ year, ids: feats.map((f) => f.properties?.id) }).toEqual({ year, ids: [id] });
          expect(feats[0]!.properties?.approx).toBe(`借 ${from} CHGIS（非本年实测）`);
          expect(JSON.stringify(feats[0]!.geometry)).toBe(JSON.stringify(src.geometry));
        }
    }
    const entries = index.borrows.filter((b) => b.source === 'chgis');
    expect(entries.map((b) => [b.regimeId, b.tanYear, b.label, b.tr])).toEqual(
      WINDOWS.map(([r, y]) => [r, y, `借 ${y} CHGIS（非本年实测）`, 'TR-101']).sort((x, y) =>
        `${x[0]}|${x[1]}`.localeCompare(`${y[0]}|${y[1]}`),
      ),
    );
  });

  it('@m1 every borrowed CHGIS year overlaps every other regime (natives and borrows) by < 1 km²', () => {
    for (const [regimeId, , ranges] of WINDOWS)
      for (const [a, b] of ranges)
        for (let year = a; year <= b; year++)
          expect({ regimeId, year, lt1: overlapWithOthers(regimeId, year) < 1 }).toEqual({
            regimeId,
            year,
            lt1: true,
          });
  });

  it('@m1 excluded years stay missing (overlap > 1 km² or regime change)', () => {
    const missingAt = (regimeId: string, year: number) =>
      index.missing.some((m) => m.regimeId === regimeId && m.from <= year && m.to >= year);
    const cases: [string, number[]][] = [
      ['regime:wuyue', [953, 954, 975, 977, 978]],
      ['regime:wu-yang', [908, 937]],
      ['regime:chu-ma', [951]],
      ['regime:northern-han', [961, 977, 979]],
      ['regime:southern-han', [917, 950, 971]],
    ];
    for (const [regimeId, years] of cases)
      for (const year of years) {
        expect({ regimeId, year, borrowed: shown(layers.borrow, regimeId, year).length }).toEqual({
          regimeId,
          year,
          borrowed: 0,
        });
        expect({ regimeId, year, missing: missingAt(regimeId, year) }).toEqual({
          regimeId,
          year,
          missing: true,
        });
      }
  });
});

describe('@m1 TR-102 吴越 908–937 借本政权 907 CHGIS 面', () => {
  it('@m1 907 is own face for both 吴越 and 杨吴; 908–937 only 吴越 borrows, 杨吴 has no face, overlap < 1 km²', () => {
    for (const regimeId of ['regime:wuyue', 'regime:wu-yang']) {
      expect(shown(layers.piece, regimeId, 907).map((f) => f.properties?.id)).toEqual([
        `piece:chgis-${regimeId.slice('regime:'.length)}-907`,
      ]);
      expect(shown(layers.borrow, regimeId, 907)).toEqual([]);
    }
    for (let year = 908; year <= 937; year++) {
      const wu = shown(layers.borrow, 'regime:wuyue', year);
      expect({ year, ids: wu.map((f) => f.properties?.id) }).toEqual({
        year,
        ids: ['piece:chgis-wuyue-907'],
      });
      expect([
        ...shown(layers.piece, 'regime:wu-yang', year),
        ...shown(layers.borrow, 'regime:wu-yang', year),
      ]).toEqual([]);
      const others = [...layers.piece, ...layers.borrow].filter((f) => {
        const p = f.properties ?? {};
        return p.regimeId !== 'regime:wuyue' && p.y0 <= year && p.y1 > year;
      });
      let overlap = 0;
      for (const o of others) {
        const x = intersect(featureCollection([wu[0], o] as never));
        if (x) overlap += exactSphericalAreaKm2(x.geometry as never);
      }
      expect({ year, lt1: overlap < 1 }).toEqual({ year, lt1: true });
    }
    // 两 907 本有面互叠（约 33.8 km²）只在 907 本年，非借窗。
    const face = (id: string) => input.pieces.find((p) => p.props.id === id)!;
    const x = intersect(
      featureCollection([
        { type: 'Feature', properties: {}, geometry: face('piece:chgis-wuyue-907').geometry },
        { type: 'Feature', properties: {}, geometry: face('piece:chgis-wu-yang-907').geometry },
      ] as never),
    );
    const km2 = exactSphericalAreaKm2(x!.geometry as never);
    expect(km2 > 30 && km2 < 40).toBe(true);
  });
});
