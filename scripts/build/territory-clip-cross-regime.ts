/**
 * 跨政权「谭图优先」裁切（TR-33，牵头方 2026-10-26 ④）：用谭图主值面裁掉别的政权
 * CHGIS 面上与之重叠的部分；裁前 CHGIS 几何移入 claims 文件（沿用 TR-32 claims 机制），
 * 被裁 piece 以 `claims[]` 引用它。只处理 {@link CROSS_REGIME_CLIPS} 显式列出的对。
 *
 * TR-36（北方门禁）追加两组：谭图辽五道（fid 84–88）裁 CHGIS 北宋 1111（fid 19，易州 / 蔚州 /
 * 应州一带，ADR 0007 谭图优先）；CHGIS 义武 920 裁 CHGIS 成德 920（同源，按 CHGIS 原面归属，
 * 理由见 {@link CHENGDE_YIWU_920_REASON}）。
 *
 * TR-37：北宋 CHGIS 六个年片都列入；1100 / 1126 同样用辽 1111 五道面裁易蔚应（1126 留空待金，
 * 不画成辽，门禁 checkSong1126NotLiao）；`sameRegimeTanFile` 让同政权谭图北宋面（川峡 CCTS、
 * 陕西 / 河东 ikcest）也并入减去区并记入裁前面 `clippedBy`。可传 `preGeometry` 指定裁前几何。
 * 北宋这几片必须经 `npm run territory:reclip-chgis`（territory-reclip-chgis.ts）按固定顺序重裁：
 * 删旧裁前 claim → clip-chgis-by-tan → 本脚本；次序错由 checkCrossRegimeClipConsistency 报错。
 *
 * 幂等：若 piece 已带裁前 claim，则从 claims 文件里的裁前几何重新裁（不在已裁结果上再裁）；
 * 两遍运行字节一致。`territory:dissolve-wudai` 重新 dissolve 后会调用本脚本。
 * 外扩 / 舍入沿用 territory-clip-chgis-by-tan（CLIP_EPS_DEG、7 位小数）。
 */

import { readFile, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { area as turfArea } from '@turf/turf';
import { format, resolveConfig } from 'prettier';
import jsts from 'jsts';
import { isMain } from '../lib/cli';
import { ROOT_DIR, isRecord } from '../lib/io';
import {
  CLIP_NEIGHBOR_CHGIS_YEARS,
  TAN_FILE as SONG_TAN,
  clipSourceByTanUnion,
  exactSphericalAreaKm2,
  tanAppliesToChgisYear,
  type PieceCollection,
  type PieceFeature,
  type PieceGeometry,
} from './territory-clip-chgis-by-tan';

export interface CrossRegimeClip {
  /** 被裁的 CHGIS piece 所在文件（相对仓库根）。 */
  targetFile: string;
  targetId: string;
  /** 优先方主值面所在文件与 id（并集后裁）。TR-33/34 为谭图；TR-36 起也可为同源 CHGIS 的优先方。 */
  tanFile: string;
  tanIds: string[];
  /**
   * TR-38：另按 id 正则从 tanFile 里选优先方面（与被裁 piece 年段相交者），与 tanIds 合并。
   * 用于优先方是一整批谭图面（如北宋 1111 第一批 m0525 / m0526 / m051b）的场合。
   */
  tanIdPattern?: RegExp;
  /** 裁前几何写入的 claims 文件（须在 data-src/regimes/territory/upstream/ 下）。 */
  claimsFile: string;
  /**
   * claim note 的前半句（不含「已减去…」）；缺省为 TR-33 吴越写法
   * 「谭图优先裁切前：CHGIS 裁前几何；谭图优先」。
   */
  reason?: string;
  /** note 末尾的 TR 编号，缺省 TR-33。 */
  tr?: string;
  /**
   * TR-37：同时减去该文件里与被裁 piece 同政权、年份适用（同年相交或 CHGIS 单年落在
   * {@link CLIP_NEIGHBOR_CHGIS_YEARS}，规则同 `territory:clip-chgis-by-tan`）的谭图面。
   * 这样裁前 claim 保存的是「谭图同政权裁切 + 跨政权裁切」之前的 CHGIS 几何，
   * 被谭图北宋面裁掉的部分也留在 claim 里（ADR 0007）。
   */
  sameRegimeTanFile?: string;
}

export interface ClipCrossRegimeOptions {
  /**
   * 指定被裁 piece 的裁前几何（键为 targetId）。`territory:reclip-chgis` 在删旧裁前 claim、
   * 跑 clip-chgis-by-tan 之前先把裁前几何记下来再传进来；缺省时用 claim 里的裁前面，
   * 无 claim 时用当前几何。
   */
  preGeometry?: ReadonlyMap<string, PieceGeometry>;
}

const WUDAI_CHGIS = 'data-src/regimes/territory/pieces-chgis-wudai.geojson';
const WUDAI_TAN = 'data-src/regimes/territory/pieces-tan-wudai.geojson';
export const WUDAI_CLAIMS =
  'data-src/regimes/territory/upstream/chgis-v6/claims/pieces-chgis-wudai-claims.geojson';

const SONG_CHGIS = 'data-src/regimes/territory/pieces-chgis-northern-song.geojson';
const LIAO_TAN = 'data-src/regimes/territory/pieces-tan-liao.geojson';
export const SONG_CLAIMS =
  'data-src/regimes/territory/upstream/chgis-v6/claims/pieces-chgis-northern-song-claims.geojson';

const XIA_TAN = 'data-src/regimes/territory/pieces-tan-western-xia.geojson';
export const XIA_CLAIMS =
  'data-src/regimes/territory/upstream/tan-atlas/claims/pieces-tan-western-xia-claims.geojson';
export const XIA_1111_ID = 'piece:western-xia-tan-m0538-1111';
/** 北宋 1111 第一批 ikcest 谭图面（m0525 永兴军路 / m0526 秦凤路 / m051b 府州·丰州）。 */
export const SONG_1111_IKCEST_TAN_PATTERN = /^piece:northern-song-tan-m05(?:25|26|1b)-/;

export const XIA_SONG_1111_REASON =
  '谭图优先裁切前：西夏 m0538 谭图面（ikcest z9，RMS 4395.1 m）裁前几何；宋夏交界以北宋路幅为准（TR-49 起 m0525 永兴军路 / m0526 秦凤路为 CCTS ad1111 z12，层级高于 ikcest z9；m051b 府州·丰州 ikcest z9 RMS 2622.3 m 低于西夏），重叠处按 ADR 0007 第 7 条让给北宋；TR-49 宋夏接缝 #2–#5 按 CCTS z12 同幅西夏墨线图斑补入裁前面（见 ikcest-m0538 sidecar trace.tr49，原裁前面留 -pre-tr49 claim）';

/** TR-39：北宋 1111 河东路 CCTS ad1111 z12 谭图面（fid 138 起）。 */
export const SONG_1111_HEDONG_CCTS_PATTERN = /^piece:northern-song-tan-hd-[a-z-]+-1111$/;
export const LIAO_XIJING_1111_ID = 'piece:khitan-liao-tan-m051b-xijing-1111';
export const LIAO_CLAIMS =
  'data-src/regimes/territory/upstream/tan-atlas/claims/pieces-tan-liao-claims.geojson';
export const LIAO_XIJING_SONG_HEDONG_REASON =
  '谭图 RMS 低者优先裁切前：辽 m051b 西京道谭图面（RMS 2199.1 m）裁前几何；宋辽河东段以 CCTS ad1111 z12 河东路面（顶点贴墨 RMS 约 21 m，WMTS 瓦片坐标网原生地理参考）为准，重叠处按 ADR 0007 让给北宋；TR-40 起河北西路真定府 / 定州西北段同样以 CCTS ad1111 z12 河北面为准（ADR 0007 第 7 条：CCTS z12 层级高于 ikcest z9）';

/** TR-40：北宋 1111 河北西路 / 东路 CCTS ad1111 z12 谭图面（fid 159 起）。 */
export const SONG_1111_HEBEI_CCTS_PATTERN = /^piece:northern-song-tan-hb-[a-z-]+-1111$/;
/** TR-40：辽西京道 fid 86 由河东（TR-39）与河北（TR-40）两批 CCTS ad1111 z12 面共同反裁。 */
export const SONG_1111_HEDONG_HEBEI_CCTS_PATTERN = /^piece:northern-song-tan-h[db]-[a-z-]+-1111$/;
export const LIAO_NANJING_1111_ID = 'piece:khitan-liao-tan-m051b-nanjing-1111';
export const LIAO_NANJING_SONG_HEBEI_REASON =
  '谭图组装优先级裁切前：辽 m051b 南京道谭图面（ikcest z9，RMS 2199.1 m）裁前几何；宋辽河北段（白沟 / 界河一线）以 CCTS ad1111 z12 河北路面（顶点贴墨，WMTS 瓦片坐标网原生地理参考）为准，按 ADR 0007 第 7 条先比底图层级（CCTS z12 > ikcest z9），重叠处让给北宋';

/** 辽五道 1111 谭图面（fid 84–88）。 */
export const LIAO_1111_TAN_IDS: readonly string[] = [
  'piece:khitan-liao-tan-m0516-zhongjing-1111',
  'piece:khitan-liao-tan-m051b-nanjing-1111',
  'piece:khitan-liao-tan-m051b-xijing-1111',
  'piece:khitan-liao-tan-m0519-dongjing-1111',
  'piece:khitan-liao-tan-m0517-shangjing-1111',
];

/**
 * 同政权谭图北宋面（TR-37）裁 CHGIS 北宋的统一说明，拼在各年 reason 后。
 * TR-40：写明 TR-39 的 CCTS ad1111 河东 21 块也参与裁切（clippedBy / 面积早已含之，此前只是文案未提）；
 * 河北西路 / 东路 CCTS ad1111 z12 面（fid 159 起）入库后同样参与裁切，文案随之补上。
 */
const SONG_TAN_SAME_REGIME =
  '同政权谭图北宋面（川峡 CCTS、陕西 / 河东 ikcest 第一批与 CCTS ad1111 z12 河东 21 块，TR-39；CCTS ad1111 z12 河北路面，TR-40；CCTS ad1111 z12 京东 / 京西路面，TR-41；CCTS ad1111 z12 淮南东 / 西路面，TR-42；CCTS ad1111 z12 两浙路面，TR-43；CCTS ad1111 z12 江南东 / 西路面，TR-44；CCTS ad1111 z12 荆湖南 / 北路面，TR-45；CCTS ad1111 z12 福建路面，TR-46）与 CHGIS 冲突处亦按 ADR 0007 谭图优先裁去';

export function songNeighborReason(year: number): string {
  return `谭图优先裁切前：CHGIS V6 北宋 ${year} 裁前几何；邻年近似，借 1111 谭图北宋面（TR-28），${SONG_TAN_SAME_REGIME}`;
}

export const SONG_LIAO_1100_REASON = `谭图优先裁切前：CHGIS V6 北宋 1100 裁前几何（含易州 / 蔚州 / 应州一带）；宋辽界 1005–1122 稳定，邻年近似，借 1111 谭图辽五道面裁去（ADR 0007 谭图优先）；${SONG_TAN_SAME_REGIME}`;

export const SONG_JIN_1126_REASON = `谭图优先裁切前：CHGIS V6 北宋 1126 裁前几何（含易州 / 蔚州 / 应州一带）；该地 1125 年底已入金，不属北宋，邻年近似，借 1111 谭图辽五道面范围裁去后留空，待金 1200 补，不画成辽；${SONG_TAN_SAME_REGIME}`;

export const SONG_LIAO_1111_REASON = `谭图优先裁切前：CHGIS V6 北宋 1111 裁前几何（含易州 / 蔚州 / 应州一带，谭图第六册属辽）；按 ADR 0007 谭图（tan-atlas）优先于 CHGIS，以谭图辽五道面裁去；${SONG_TAN_SAME_REGIME}`;

export const CHENGDE_YIWU_920_REASON =
  '同源裁切前：CHGIS V6 成德 920 裁前几何。成德（镇州等）与义武（定州）同为 CHGIS V6 面，原始 CHGIS 镇州 220214 / 深州 220191 与定州 220081 互不重叠，约 85 km² 重叠是 dissolve 时 mapshaper 分别简化公共边界造成的漂移；其中约 63 km²（74%）落在 CHGIS 原定州面内，故按 CHGIS 原面归属保留义武、裁成德（无谭图可依，史实上该线即镇、定二州州界）';

export const CROSS_REGIME_CLIPS: readonly CrossRegimeClip[] = [
  // TR-38（a）：宋夏交界以 RMS 较低的北宋路幅为准，北宋 1111 第一批谭图面反裁西夏 fid 91。
  {
    targetFile: XIA_TAN,
    targetId: XIA_1111_ID,
    tanFile: SONG_TAN,
    tanIds: [],
    tanIdPattern: SONG_1111_IKCEST_TAN_PATTERN,
    claimsFile: XIA_CLAIMS,
    reason: XIA_SONG_1111_REASON,
    tr: 'TR-38',
  },
  // TR-39：宋辽河东段以 RMS 较低的 CCTS ad1111 z12 河东路面为准，反裁辽西京道 fid 86；
  // TR-40：河北西路真定府 / 定州（CCTS ad1111 z12，fid 159 起）也参与反裁。
  {
    targetFile: LIAO_TAN,
    targetId: LIAO_XIJING_1111_ID,
    tanFile: SONG_TAN,
    tanIds: [],
    tanIdPattern: SONG_1111_HEDONG_HEBEI_CCTS_PATTERN,
    claimsFile: LIAO_CLAIMS,
    reason: LIAO_XIJING_SONG_HEDONG_REASON,
    tr: 'TR-39 / TR-40',
  },
  // TR-40：宋辽河北段以 CCTS ad1111 z12 河北路面为准（层级高于 ikcest z9），反裁辽南京道 fid 85。
  {
    targetFile: LIAO_TAN,
    targetId: LIAO_NANJING_1111_ID,
    tanFile: SONG_TAN,
    tanIds: [],
    tanIdPattern: SONG_1111_HEBEI_CCTS_PATTERN,
    claimsFile: LIAO_CLAIMS,
    reason: LIAO_NANJING_SONG_HEBEI_REASON,
    tr: 'TR-40',
  },
  ...[955, 960].map((year) => ({
    targetFile: WUDAI_CHGIS,
    targetId: `piece:chgis-wuyue-${year}`,
    tanFile: WUDAI_TAN,
    tanIds: [`piece:southern-tang-tan-m050a-${year}`],
    claimsFile: WUDAI_CLAIMS,
  })),
  {
    targetFile: WUDAI_CHGIS,
    targetId: 'piece:chgis-chengde-920',
    tanFile: WUDAI_CHGIS,
    tanIds: ['piece:chgis-yiwu-920'],
    claimsFile: WUDAI_CLAIMS,
    reason: CHENGDE_YIWU_920_REASON,
    tr: 'TR-36',
  },
  // 北宋 CHGIS 六个年片（TR-37）：同政权谭图北宋面（含陕西 / 河东 第一批）一律按 ADR 0007 裁，
  // 裁前几何留 claim；1100 / 1111 / 1126 另用辽 1111 谭图面裁易州 / 蔚州 / 应州一带。
  ...[1000, 1040, 1080].map((year) => ({
    targetFile: SONG_CHGIS,
    targetId: `piece:northern-song-chgis-${year}`,
    tanFile: SONG_TAN,
    tanIds: [],
    claimsFile: SONG_CLAIMS,
    reason: songNeighborReason(year),
    tr: 'TR-37',
    sameRegimeTanFile: SONG_TAN,
  })),
  {
    targetFile: SONG_CHGIS,
    targetId: 'piece:northern-song-chgis-1100',
    tanFile: LIAO_TAN,
    tanIds: [...LIAO_1111_TAN_IDS],
    claimsFile: SONG_CLAIMS,
    reason: SONG_LIAO_1100_REASON,
    tr: 'TR-37',
    sameRegimeTanFile: SONG_TAN,
  },
  {
    targetFile: SONG_CHGIS,
    targetId: 'piece:northern-song-chgis-1111',
    tanFile: LIAO_TAN,
    tanIds: [...LIAO_1111_TAN_IDS],
    claimsFile: SONG_CLAIMS,
    reason: SONG_LIAO_1111_REASON,
    tr: 'TR-36 / TR-37',
    sameRegimeTanFile: SONG_TAN,
  },
  {
    targetFile: SONG_CHGIS,
    targetId: 'piece:northern-song-chgis-1126',
    tanFile: LIAO_TAN,
    tanIds: [...LIAO_1111_TAN_IDS],
    claimsFile: SONG_CLAIMS,
    reason: SONG_JIN_1126_REASON,
    tr: 'TR-37',
    sameRegimeTanFile: SONG_TAN,
  },
];

export const PRECLIP_SUFFIX = '-preclip';

/** TR-38：按 {@link CrossRegimeClip.tanIdPattern} 从优先方文件选出、年段与被裁 piece 相交的面 id。 */
export function patternTanIds(
  tanFc: PieceCollection | undefined,
  clip: CrossRegimeClip,
  targetProps: Record<string, unknown>,
): string[] {
  const pattern = clip.tanIdPattern;
  if (!pattern || !tanFc) return [];
  const ids: string[] = [];
  for (const f of tanFc.features) {
    const tp = f.properties ?? {};
    if (typeof tp.id !== 'string' || !pattern.test(tp.id) || !f.geometry) continue;
    if (
      (tp.vf as number) > (targetProps.vt as number) ||
      (tp.vt as number) < (targetProps.vf as number)
    )
      continue;
    ids.push(tp.id);
  }
  if (ids.length === 0)
    throw new Error(`${clip.targetId}: tanIdPattern ${String(pattern)} 未选到任何面`);
  return ids;
}

/** 同政权谭图面与裁前几何相交小于此值（deg²，同 PIECE_OVERLAP_TOLERANCE_DEG2）视为不相交。 */
const SAME_REGIME_MIN_DEG2 = 1e-9;

export interface CrossClipReport {
  targetId: string;
  removedKm2: number;
  /** 未外扩口径的减去面积（km²，TR-43 保护断言对照）。 */
  /** TR-43：守恒比对用的精确球面积分面积（km²）。 */
  exact?: {
    beforeKm2: number;
    afterRawKm2: number;
    afterRoundedKm2: number;
    removedKm2: number;
    removedRawKm2: number;
  };
  beforeKm2: number;
  afterKm2: number;
}

function km2(geometry: PieceGeometry): number {
  return turfArea({ type: 'Feature', properties: null, geometry }) / 1e6;
}

/**
 * note 里「已减去 …」的对象：跨政权 id 逐个列出，同政权谭图面只给块数（id 见 claim 面 clippedBy）；
 * 按 tanIdPattern 选出的一整批面也只给块数。
 */
function clippedByLabel(
  tanIds: readonly string[],
  sameIds: readonly string[],
  patternIds: readonly string[] = [],
): string {
  const parts = [...tanIds];
  if (patternIds.length > 0) parts.push(`谭图面 ${patternIds.length} 块（见裁前面 clippedBy）`);
  if (sameIds.length > 0) parts.push(`同政权谭图面 ${sameIds.length} 块（见裁前面 clippedBy）`);
  return parts.join('、');
}

export function claimIdFor(targetId: string): string {
  return `${targetId.replace(/^piece:/, '')}-geometry-preclip`;
}

/**
 * 纯函数：在内存里的三个集合上完成裁切，返回新的集合与报告。
 * `files` 以相对路径为键，值为 FeatureCollection（就地不改，返回新对象）。
 */
export function clipCrossRegime(
  files: Map<string, PieceCollection>,
  clips: readonly CrossRegimeClip[] = CROSS_REGIME_CLIPS,
  options: ClipCrossRegimeOptions = {},
): { files: Map<string, PieceCollection>; report: CrossClipReport[] } {
  const out = new Map<string, PieceCollection>();
  for (const [k, v] of files) out.set(k, { ...v, features: [...v.features] });
  const get = (rel: string): PieceCollection => {
    const fc = out.get(rel);
    if (!fc) throw new Error(`缺少文件 ${rel}`);
    return fc;
  };
  const reader = new jsts.io.GeoJSONReader();
  const report: CrossClipReport[] = [];

  for (const clip of clips) {
    const target = get(clip.targetFile);
    const tIndex = target.features.findIndex((f) => f.properties?.id === clip.targetId);
    if (tIndex < 0) throw new Error(`找不到被裁 piece ${clip.targetId}`);
    const feature = target.features[tIndex] as PieceFeature;
    const props = { ...feature.properties };

    const claimsFc = out.get(clip.claimsFile) ?? {
      type: 'FeatureCollection' as const,
      name: basename(clip.claimsFile).replace(/\.geojson$/, ''),
      features: [],
    };
    out.set(clip.claimsFile, claimsFc);
    const preId = `${clip.targetId}${PRECLIP_SUFFIX}`;
    const claimId = claimIdFor(clip.targetId);
    const existingClaims = Array.isArray(props.claims) ? (props.claims as unknown[]) : [];
    const hasClaim = existingClaims.some((c) => isRecord(c) && c.id === claimId);
    const preIndex = claimsFc.features.findIndex((f) => f.properties?.id === preId);

    // 裁前几何：已有 claim 且 claims 文件里有裁前面 → 用它；否则当前几何即裁前几何。
    const preGeometry =
      options.preGeometry?.get(clip.targetId) ??
      (hasClaim && preIndex >= 0
        ? (claimsFc.features[preIndex]!.geometry as PieceGeometry)
        : feature.geometry);

    const source = reader.read(preGeometry);
    let union: ReturnType<typeof reader.read> | undefined;
    const patternIds = patternTanIds(get(clip.tanFile), clip, props);
    for (const tanId of patternIds) {
      const tan = get(clip.tanFile).features.find((f) => f.properties?.id === tanId)!;
      const g = reader.read(tan.geometry);
      union = union ? union.union(g) : g;
    }
    if (clip.tanIds.length > 0) {
      const tanFc = get(clip.tanFile);
      for (const tanId of clip.tanIds) {
        const tan = tanFc.features.find((f) => f.properties?.id === tanId);
        if (!tan?.geometry) throw new Error(`找不到谭图 piece ${tanId}`);
        const g = reader.read(tan.geometry);
        union = union ? union.union(g) : g;
      }
    }
    // 同政权谭图面（TR-37）：只取与裁前几何真正相交的那些，记入 clippedBy。
    const sameIds: string[] = [];
    if (clip.sameRegimeTanFile) {
      for (const tan of get(clip.sameRegimeTanFile).features) {
        const tp = tan.properties ?? {};
        if (!tan.geometry || tp.regimeId !== props.regimeId) continue;
        if (
          !tanAppliesToChgisYear(
            tp.vf as number,
            tp.vt as number,
            props.vf as number,
            props.vt as number,
            CLIP_NEIGHBOR_CHGIS_YEARS,
          )
        )
          continue;
        const g = reader.read(tan.geometry);
        if (!g.intersects(source) || g.intersection(source).getArea() <= SAME_REGIME_MIN_DEG2)
          continue;
        sameIds.push(String(tp.id));
        union = union ? union.union(g) : g;
      }
    }
    if (!union) {
      if (clip.tanIds.length === 0 && clip.sameRegimeTanFile) {
        // 只有同政权谭图、且与裁前几何不相交：无需裁切，也不需要裁前 claim。
        if (hasClaim)
          throw new Error(
            `${clip.targetId}: 已无谭图重叠却仍带裁前 claim，请跑 territory:reclip-chgis`,
          );
        continue;
      }
      throw new Error(`${clip.targetId}: tanIds 为空`);
    }
    const clippedBy = [...clip.tanIds, ...patternIds, ...sameIds];

    // TR-43：裁切与门禁共用同口径 helper（外扩 eps 后减，减去面积同样按外扩 + 7 位舍入计）。
    const r = clipSourceByTanUnion(source, union, clip.targetId);
    const { clipped } = r;
    const removedKm2 = r.removedTurfKm2;

    // claims 文件：写入 / 更新裁前面（claimOf 回指被裁 piece，不带 geomRef）。
    const { geomRef: _g, claims: _c, ...preProps } = props;
    void _g;
    void _c;
    const preFeature: PieceFeature = {
      type: 'Feature',
      properties: {
        ...preProps,
        id: preId,
        claimOf: clip.targetId,
        clippedBy,
      },
      geometry: preGeometry,
    };
    if (preIndex >= 0) claimsFc.features[preIndex] = preFeature;
    else claimsFc.features.push(preFeature);

    const sources = Array.isArray(props.sources) ? props.sources : [];
    const claim = {
      id: claimId,
      field: 'geometry',
      value: { file: clip.claimsFile, pieceId: preId },
      school: 'source',
      method: 'derived',
      note: `${clip.reason ?? '谭图优先裁切前：CHGIS 裁前几何；谭图优先'}，已减去 ${clippedByLabel(clip.tanIds, sameIds, patternIds)} 重叠部分约 ${removedKm2.toFixed(1)} km²（${clip.tr ?? 'TR-33'}）`,
      sources,
    };
    const claims = [...existingClaims.filter((c) => !(isRecord(c) && c.id === claimId)), claim];
    target.features[tIndex] = {
      type: 'Feature',
      properties: { ...props, claims },
      geometry: clipped,
    };
    report.push({
      targetId: clip.targetId,
      removedKm2,
      exact: {
        beforeKm2: exactSphericalAreaKm2(preGeometry),
        afterRawKm2: r.clippedRawKm2,
        afterRoundedKm2: r.clippedRoundedKm2,
        removedKm2: r.removedKm2,
        removedRawKm2: r.removedRawKm2,
      },
      beforeKm2: km2(preGeometry),
      afterKm2: km2(clipped),
    });
  }
  return { files: out, report };
}

/** 跨政权裁切涉及的全部文件（被裁、谭图、同政权谭图、claims），相对路径。 */
export function crossRegimeFileRels(clips: readonly CrossRegimeClip[] = CROSS_REGIME_CLIPS): {
  rels: Set<string>;
  claimsRels: Set<string>;
} {
  const rels = new Set<string>();
  for (const c of clips) {
    rels.add(c.targetFile);
    rels.add(c.tanFile);
    rels.add(c.claimsFile);
    if (c.sameRegimeTanFile) rels.add(c.sameRegimeTanFile);
  }
  return { rels, claimsRels: new Set(clips.map((c) => c.claimsFile)) };
}

export async function loadCrossRegimeFiles(
  rootDir: string = ROOT_DIR,
  clips: readonly CrossRegimeClip[] = CROSS_REGIME_CLIPS,
): Promise<Map<string, PieceCollection>> {
  const { rels, claimsRels } = crossRegimeFileRels(clips);
  const files = new Map<string, PieceCollection>();
  for (const rel of rels) {
    let text: string;
    try {
      text = await readFile(join(rootDir, rel), 'utf8');
    } catch (error) {
      // 新 claims 文件首次生成时尚不存在，由 clipCrossRegime 新建；其余文件缺失照常报错。
      if (claimsRels.has(rel) && (error as NodeJS.ErrnoException).code === 'ENOENT') continue;
      throw error;
    }
    files.set(rel, JSON.parse(text) as PieceCollection);
  }
  return files;
}

/** 按 prettier 写回 `rels` 中的文件（data-src 下的 geojson 受 prettier --check 管辖）。 */
export async function writeCrossRegimeFiles(
  rootDir: string,
  files: ReadonlyMap<string, PieceCollection>,
  rels: Iterable<string>,
): Promise<void> {
  for (const rel of rels) {
    const fc = files.get(rel);
    if (!fc) continue;
    const path = join(rootDir, rel);
    const config = (await resolveConfig(path)) ?? {};
    const text = await format(JSON.stringify(fc), { ...config, filepath: path, parser: 'json' });
    await writeFile(path, text, 'utf8');
    console.log(`wrote ${rel}`);
  }
}

export function logCrossClipReport(report: readonly CrossClipReport[]): void {
  for (const r of report) {
    console.log(
      `clip ${r.targetId}: ${r.beforeKm2.toFixed(1)} → ${r.afterKm2.toFixed(1)} km²（减去 ${r.removedKm2.toFixed(1)} km²）`,
    );
  }
}

export async function runTerritoryClipCrossRegime(rootDir: string = ROOT_DIR): Promise<void> {
  const files = await loadCrossRegimeFiles(rootDir);
  const { files: result, report } = clipCrossRegime(files);
  const out = new Set<string>();
  for (const c of CROSS_REGIME_CLIPS) {
    out.add(c.targetFile);
    out.add(c.claimsFile);
  }
  await writeCrossRegimeFiles(rootDir, result, out);
  logCrossClipReport(report);
}

if (isMain(import.meta.url)) {
  runTerritoryClipCrossRegime().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
