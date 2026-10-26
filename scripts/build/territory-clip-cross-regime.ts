/**
 * 跨政权「谭图优先」裁切（TR-33，牵头方 2026-10-26 ④）：用谭图主值面裁掉别的政权
 * CHGIS 面上与之重叠的部分；裁前 CHGIS 几何移入 claims 文件（沿用 TR-32 claims 机制），
 * 被裁 piece 以 `claims[]` 引用它。只处理 {@link CROSS_REGIME_CLIPS} 显式列出的对。
 *
 * TR-36（北方门禁）追加两组：谭图辽五道（fid 84–88）裁 CHGIS 北宋 1111（fid 19，易州 / 蔚州 /
 * 应州一带，ADR 0007 谭图优先）；CHGIS 义武 920 裁 CHGIS 成德 920（同源，按 CHGIS 原面归属，
 * 理由见 {@link CHENGDE_YIWU_920_REASON}）。北宋 fid 19 须在 `territory:clip-chgis-by-tan`
 * 之后再跑本脚本（同政权谭图先裁、辽后裁）；若北宋谭图面有变、需先删掉 fid 19 的裁前 claim
 * 再重跑两脚本，否则会从旧的裁前几何重裁。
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
  CLIP_EPS_DEG,
  normalizePolygonal,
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
  /** 裁前几何写入的 claims 文件（须在 data-src/regimes/territory/upstream/ 下）。 */
  claimsFile: string;
  /**
   * claim note 的前半句（不含「已减去…」）；缺省为 TR-33 吴越写法
   * 「谭图优先裁切前：CHGIS 裁前几何；谭图优先」。
   */
  reason?: string;
  /** note 末尾的 TR 编号，缺省 TR-33。 */
  tr?: string;
}

const WUDAI_CHGIS = 'data-src/regimes/territory/pieces-chgis-wudai.geojson';
const WUDAI_TAN = 'data-src/regimes/territory/pieces-tan-wudai.geojson';
export const WUDAI_CLAIMS =
  'data-src/regimes/territory/upstream/chgis-v6/claims/pieces-chgis-wudai-claims.geojson';

const SONG_CHGIS = 'data-src/regimes/territory/pieces-chgis-northern-song.geojson';
const LIAO_TAN = 'data-src/regimes/territory/pieces-tan-liao.geojson';
export const SONG_CLAIMS =
  'data-src/regimes/territory/upstream/chgis-v6/claims/pieces-chgis-northern-song-claims.geojson';

/** 辽五道 1111 谭图面（fid 84–88）。 */
export const LIAO_1111_TAN_IDS: readonly string[] = [
  'piece:khitan-liao-tan-m0516-zhongjing-1111',
  'piece:khitan-liao-tan-m051b-nanjing-1111',
  'piece:khitan-liao-tan-m051b-xijing-1111',
  'piece:khitan-liao-tan-m0519-dongjing-1111',
  'piece:khitan-liao-tan-m0517-shangjing-1111',
];

export const SONG_LIAO_1111_REASON =
  '谭图优先裁切前：CHGIS V6 北宋 1111 裁前几何（含易州 / 蔚州 / 应州一带，谭图第六册属辽）；按 ADR 0007 谭图（tan-atlas）优先于 CHGIS，以谭图辽五道面裁去';

export const CHENGDE_YIWU_920_REASON =
  '同源裁切前：CHGIS V6 成德 920 裁前几何。成德（镇州等）与义武（定州）同为 CHGIS V6 面，原始 CHGIS 镇州 220214 / 深州 220191 与定州 220081 互不重叠，约 85 km² 重叠是 dissolve 时 mapshaper 分别简化公共边界造成的漂移；其中约 63 km²（74%）落在 CHGIS 原定州面内，故按 CHGIS 原面归属保留义武、裁成德（无谭图可依，史实上该线即镇、定二州州界）';

export const CROSS_REGIME_CLIPS: readonly CrossRegimeClip[] = [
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
  {
    targetFile: SONG_CHGIS,
    targetId: 'piece:northern-song-chgis-1111',
    tanFile: LIAO_TAN,
    tanIds: [...LIAO_1111_TAN_IDS],
    claimsFile: SONG_CLAIMS,
    reason: SONG_LIAO_1111_REASON,
    tr: 'TR-36',
  },
];

export const PRECLIP_SUFFIX = '-preclip';

export interface CrossClipReport {
  targetId: string;
  removedKm2: number;
  beforeKm2: number;
  afterKm2: number;
}

function km2(geometry: PieceGeometry): number {
  return turfArea({ type: 'Feature', properties: null, geometry }) / 1e6;
}

function claimIdFor(targetId: string): string {
  return `${targetId.replace(/^piece:/, '')}-geometry-preclip`;
}

/**
 * 纯函数：在内存里的三个集合上完成裁切，返回新的集合与报告。
 * `files` 以相对路径为键，值为 FeatureCollection（就地不改，返回新对象）。
 */
export function clipCrossRegime(
  files: Map<string, PieceCollection>,
  clips: readonly CrossRegimeClip[] = CROSS_REGIME_CLIPS,
): { files: Map<string, PieceCollection>; report: CrossClipReport[] } {
  const out = new Map<string, PieceCollection>();
  for (const [k, v] of files) out.set(k, { ...v, features: [...v.features] });
  const get = (rel: string): PieceCollection => {
    const fc = out.get(rel);
    if (!fc) throw new Error(`缺少文件 ${rel}`);
    return fc;
  };
  const reader = new jsts.io.GeoJSONReader();
  const writer = new jsts.io.GeoJSONWriter();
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
      hasClaim && preIndex >= 0
        ? (claimsFc.features[preIndex]!.geometry as PieceGeometry)
        : feature.geometry;

    const tanFc = get(clip.tanFile);
    let union: ReturnType<typeof reader.read> | undefined;
    for (const tanId of clip.tanIds) {
      const tan = tanFc.features.find((f) => f.properties?.id === tanId);
      if (!tan?.geometry) throw new Error(`找不到谭图 piece ${tanId}`);
      const g = reader.read(tan.geometry);
      union = union ? union.union(g) : g;
    }
    if (!union) throw new Error(`${clip.targetId}: tanIds 为空`);

    const source = reader.read(preGeometry);
    const removed = source.intersection(union);
    const removedKm2 = removed.isEmpty() ? 0 : km2(writer.write(removed) as PieceGeometry);
    const clipped = normalizePolygonal(
      writer.write(source.difference(union.buffer(CLIP_EPS_DEG, 4))) as {
        type: string;
        coordinates?: unknown;
      },
      clip.targetId,
    );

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
        clippedBy: [...clip.tanIds],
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
      note: `${clip.reason ?? '谭图优先裁切前：CHGIS 裁前几何；谭图优先'}，已减去 ${clip.tanIds.join('、')} 重叠部分约 ${removedKm2.toFixed(1)} km²（${clip.tr ?? 'TR-33'}）`,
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
      beforeKm2: km2(preGeometry),
      afterKm2: km2(clipped),
    });
  }
  return { files: out, report };
}

export async function runTerritoryClipCrossRegime(rootDir: string = ROOT_DIR): Promise<void> {
  const rels = new Set<string>();
  for (const c of CROSS_REGIME_CLIPS) {
    rels.add(c.targetFile);
    rels.add(c.tanFile);
    rels.add(c.claimsFile);
  }
  const files = new Map<string, PieceCollection>();
  const claimsRels = new Set(CROSS_REGIME_CLIPS.map((c) => c.claimsFile));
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
  const { files: result, report } = clipCrossRegime(files);
  const written = new Set<string>();
  for (const c of CROSS_REGIME_CLIPS) {
    for (const rel of [c.targetFile, c.claimsFile]) {
      if (written.has(rel)) continue;
      written.add(rel);
      const path = join(rootDir, rel);
      const config = (await resolveConfig(path)) ?? {};
      const text = await format(JSON.stringify(result.get(rel)), {
        ...config,
        filepath: path,
        parser: 'json',
      });
      await writeFile(path, text, 'utf8');
      console.log(`wrote ${rel}`);
    }
  }
  for (const r of report) {
    console.log(
      `clip ${r.targetId}: ${r.beforeKm2.toFixed(1)} → ${r.afterKm2.toFixed(1)} km²（减去 ${r.removedKm2.toFixed(1)} km²）`,
    );
  }
}

if (isMain(import.meta.url)) {
  runTerritoryClipCrossRegime().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
