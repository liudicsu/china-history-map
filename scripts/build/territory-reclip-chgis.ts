/**
 * TR-37（d）：CHGIS 谭图优先裁切的固定顺序编排。谭图面（同政权或跨政权）有增改时，只跑
 * `territory:clip-chgis-by-tan` 会让被裁面与裁前 claim 的 note（km²）对不上；只跑
 * `territory:clip-cross-regime` 几何虽从 claims 文件里的裁前面重裁、但不写 clippedByTanYear。
 * 本脚本按序：
 *
 * 1. 删受影响 piece（{@link CROSS_REGIME_CLIPS} 列出的被裁 piece）的旧裁前 claim：
 *    先把裁前几何记下（有 claim 用 claims 文件里的裁前面，无 claim 用当前几何），
 *    把 piece 几何恢复成裁前面，删掉 `claims[]` 条目与 claims 文件里的裁前面；
 * 2. 跑 clip-chgis-by-tan（同政权谭图北宋面裁 CHGIS 北宋，写 clippedByTanYear）；
 * 3. 跑 clip-cross-regime（以第 1 步记下的裁前几何为准，重新生成裁前 claim 与 note）。
 *
 * 次序错了由门禁 {@link checkCrossRegimeClipConsistency}（validate:territory 调用）报错。
 * 幂等：重跑字节一致。
 */

import { isMain } from '../lib/cli';
import { ROOT_DIR, isRecord } from '../lib/io';
import jsts from 'jsts';
import {
  CLIP_BUFFER_GROWTH_MAX_KM2,
  CLIP_ROUNDING_DRIFT_MAX_KM2,
  CLIP_NEIGHBOR_CHGIS_YEARS,
  CHGIS_FILE,
  clipSourceByTanUnion,
  exactSphericalAreaKm2,
  TAN_FILE,
  clipChgisByTan,
  tanAppliesToChgisYear,
  type PieceCollection,
  type PieceGeometry,
} from './territory-clip-chgis-by-tan';
import {
  CROSS_REGIME_CLIPS,
  PRECLIP_SUFFIX,
  claimIdFor,
  clipCrossRegime,
  patternTanIds,
  loadCrossRegimeFiles,
  logCrossClipReport,
  writeCrossRegimeFiles,
  type CrossClipReport,
  type CrossRegimeClip,
} from './territory-clip-cross-regime';

export interface ReclipResult {
  files: Map<string, PieceCollection>;
  report: CrossClipReport[];
  /** 第 1 步删掉的旧裁前 claim（targetId）。 */
  removedClaims: string[];
}

/** 第 1 步：记下裁前几何、恢复几何、删掉旧裁前 claim 与 claims 文件里的裁前面。 */
export function dropPreclipClaims(
  files: Map<string, PieceCollection>,
  clips: readonly CrossRegimeClip[] = CROSS_REGIME_CLIPS,
): { files: Map<string, PieceCollection>; pre: Map<string, PieceGeometry>; removed: string[] } {
  const out = new Map<string, PieceCollection>();
  for (const [k, v] of files) out.set(k, { ...v, features: [...v.features] });
  const pre = new Map<string, PieceGeometry>();
  const removed: string[] = [];
  for (const clip of clips) {
    const target = out.get(clip.targetFile);
    if (!target) throw new Error(`缺少文件 ${clip.targetFile}`);
    const tIndex = target.features.findIndex((f) => f.properties?.id === clip.targetId);
    if (tIndex < 0) throw new Error(`找不到被裁 piece ${clip.targetId}`);
    const feature = target.features[tIndex]!;
    const props = { ...feature.properties };
    const claimId = claimIdFor(clip.targetId);
    const claims = Array.isArray(props.claims) ? (props.claims as unknown[]) : [];
    const hasClaim = claims.some((c) => isRecord(c) && c.id === claimId);
    const preId = `${clip.targetId}${PRECLIP_SUFFIX}`;
    const claimsFc = out.get(clip.claimsFile);
    const preIndex = claimsFc ? claimsFc.features.findIndex((f) => f.properties?.id === preId) : -1;
    if (hasClaim && preIndex < 0)
      throw new Error(`${clip.targetId} 带裁前 claim，但 ${clip.claimsFile} 里没有 ${preId}`);
    if (!hasClaim) {
      if (preIndex >= 0)
        throw new Error(`${clip.claimsFile} 里有 ${preId}，但 ${clip.targetId} 没有对应 claim`);
      pre.set(clip.targetId, feature.geometry);
      continue;
    }
    const geometry = claimsFc!.features[preIndex]!.geometry;
    pre.set(clip.targetId, geometry);
    const rest = claims.filter((c) => !(isRecord(c) && c.id === claimId));
    if (rest.length > 0) props.claims = rest;
    else delete props.claims;
    target.features[tIndex] = { type: 'Feature', properties: props, geometry };
    out.set(clip.claimsFile, {
      ...claimsFc!,
      features: claimsFc!.features.filter((_, i) => i !== preIndex),
    });
    removed.push(clip.targetId);
  }
  return { files: out, pre, removed };
}

/** 纯函数：按固定顺序（删旧 claim → clip-chgis-by-tan → clip-cross-regime）重裁。 */
export function reclipChgis(
  files: Map<string, PieceCollection>,
  clips: readonly CrossRegimeClip[] = CROSS_REGIME_CLIPS,
): ReclipResult {
  const step1 = dropPreclipClaims(files, clips);
  const chgis = step1.files.get(CHGIS_FILE);
  const tan = step1.files.get(TAN_FILE);
  if (chgis && tan) step1.files.set(CHGIS_FILE, clipChgisByTan(chgis, tan).collection);
  const step3 = clipCrossRegime(step1.files, clips, { preGeometry: step1.pre });
  return { files: step3.files, report: step3.report, removedClaims: step1.removed };
}

/** TR-38（f）：用邻年谭图面裁 CHGIS 时，裁前 claim note 必须带的字样。 */
export const NEIGHBOR_YEAR_NOTE = '邻年近似，借 1111 谭图';

/** 门禁容差：裁前面积 − 当前面积 与 note 所记减去面积之差（km²）。 */
export const RECLIP_AREA_TOLERANCE_KM2 = 0.5;

/** TR-49：consistency 单次调用内 union 复用的上限（实际不同有序输入只有 [北宋谭图] 与 [辽 1111, 北宋谭图] 两种）。 */
export const CONSISTENCY_UNION_CACHE_MAX = 2;
/** 进入缓存键的运算标记：默认 GeoJSONReader 读入、按参与顺序 Geometry.union 左折叠（无数值参数；eps / 舍入在其后）。 */
export const CONSISTENCY_UNION_OP = 'jsts:GeoJSONReader(default)|Geometry.union left-fold|v1';

/** 测试 / 诊断用：缓存命中计数与逐 clip 结果。 */
export interface ConsistencyUnionCacheStats {
  hits: number;
  misses: number;
  maxEntries: number;
  /** 为真时 trace 记录 union 的 GeoJSON 串（只用于小 fixture 逐位比对）。 */
  traceUnion?: boolean;
  trace?: {
    targetId: string;
    union: string | null;
    preKm2: number;
    clippedRawKm2: number | null;
    clippedRoundedKm2: number | null;
    removedKm2: number | null;
    removedRawKm2: number | null;
    removedTurfKm2: number | null;
    bufferGrowthKm2: number | null;
    roundingDriftKm2: number | null;
  }[];
}

/**
 * TR-49：`disabled` 关闭复用（逐位等价对照用）；`stats` 记命中。缓存只存 union 几何，
 * 不存任何门禁判断；不跨调用、不跨文件突变保留（每次调用新建，调用结束即弃）。
 */
export interface ConsistencyUnionCacheOptions {
  disabled?: boolean;
  stats?: ConsistencyUnionCacheStats;
}

/**
 * 门禁（TR-37 d）：对每个 {@link CROSS_REGIME_CLIPS} 被裁 piece，按当前谭图面重算
 * 「裁前 ∩ 谭图并集」的面积，要求：应有裁前 claim 时 claim 在；note 里的「约 X km²」与重算
 * 一致；裁前面积 − 当前面积 ≈ 减去面积。谭图有变却只跑了 clip-chgis-by-tan、或次序颠倒、
 * 或没删旧 claim，至少一条不成立。返回错误信息（空数组 = 一致）。
 */
export function checkCrossRegimeClipConsistency(
  files: ReadonlyMap<string, PieceCollection>,
  clips: readonly CrossRegimeClip[] = CROSS_REGIME_CLIPS,
  opts: { epsDeg?: number; roundDigits?: number } = {},
  unionCache: ConsistencyUnionCacheOptions = {},
): string[] {
  const errors: string[] = [];
  const reader = new jsts.io.GeoJSONReader();
  const stats = unionCache.stats;
  // TR-49：仅本次调用内有效；键 = 运算标记 + 实际参与并集的有序 [id, 几何] 的 JSON 串（严格字符串相等，无哈希碰撞）。
  const cache = new Map<string, ReturnType<typeof reader.read>>();
  const hint = '（按固定顺序重跑 npm run territory:reclip-chgis）';
  for (const clip of clips) {
    const target = files.get(clip.targetFile);
    const feature = target?.features.find((f) => f.properties?.id === clip.targetId);
    if (!feature) {
      errors.push(`找不到被裁 piece ${clip.targetId}`);
      continue;
    }
    const props = feature.properties;
    const claimId = claimIdFor(clip.targetId);
    const claim = (Array.isArray(props.claims) ? (props.claims as unknown[]) : []).find(
      (c): c is Record<string, unknown> => isRecord(c) && c.id === claimId,
    );
    const preId = `${clip.targetId}${PRECLIP_SUFFIX}`;
    const preFeature = files.get(clip.claimsFile)?.features.find((f) => f.properties?.id === preId);
    if (claim && !preFeature) {
      errors.push(
        `${clip.targetId}: claim ${claimId} 指向的裁前面 ${preId} 不在 ${clip.claimsFile}`,
      );
      continue;
    }
    const preGeometry = claim ? preFeature!.geometry : feature.geometry;
    const source = reader.read(preGeometry);
    const sourceEnv = source.getEnvelopeInternal();
    let union: ReturnType<typeof reader.read> | undefined;
    // 只并与裁前面外包框相交的谭图面：source ∩ ∪tan 与不相交者无关，结果不变，省去全国范围的逐个 union。
    // 先按原顺序收集参与者，再按同一顺序、同一算子左折叠求并（或取本次调用内完全相同有序输入的结果）。
    const parts: { id: string; geometry: unknown }[] = [];
    const add = (id: string, g: unknown) => {
      const r = reader.read(g);
      if (!sourceEnv.intersects(r.getEnvelopeInternal())) return;
      parts.push({ id, geometry: g });
    };
    let neighborYear = false;
    let patternIds: string[];
    try {
      patternIds = patternTanIds(files.get(clip.tanFile), clip, props);
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error));
      continue;
    }
    for (const tanId of [...clip.tanIds, ...patternIds]) {
      const tan = files.get(clip.tanFile)?.features.find((f) => f.properties?.id === tanId);
      if (!tan) errors.push(`${clip.targetId}: 找不到谭图 piece ${tanId}`);
      else add(tanId, tan.geometry);
    }
    if (clip.sameRegimeTanFile) {
      for (const tan of files.get(clip.sameRegimeTanFile)?.features ?? []) {
        const tp = tan.properties ?? {};
        if (tp.regimeId !== props.regimeId) continue;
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
        if ((tp.vf as number) > (props.vt as number) || (tp.vt as number) < (props.vf as number))
          neighborYear = true;
        add(String(tp.id), tan.geometry);
      }
    }
    if (parts.length > 0) {
      const key = unionCache.disabled
        ? undefined
        : JSON.stringify([CONSISTENCY_UNION_OP, parts.map((p) => [p.id, p.geometry])]);
      const hit = key === undefined ? undefined : cache.get(key);
      if (hit) {
        union = hit;
        if (stats) stats.hits++;
      } else {
        for (const p of parts) {
          const r = reader.read(p.geometry);
          union = union ? union.union(r) : r;
        }
        if (stats) stats.misses++;
        if (key !== undefined) {
          if (cache.size >= CONSISTENCY_UNION_CACHE_MAX) cache.delete(cache.keys().next().value!);
          cache.set(key, union!);
          if (stats) stats.maxEntries = Math.max(stats.maxEntries, cache.size);
        }
      }
    }
    // TR-43：用与裁切同一 helper 从裁前原始输入重算未舍入的裁后几何与应减面积（校验只读到写出的
    // 已舍入文件，故在此重算）；所有比对面积均取舍入前的值。
    const same = union ? clipSourceByTanUnion(source, union, clip.targetId, opts) : undefined;
    if (stats?.trace)
      stats.trace.push({
        targetId: clip.targetId,
        union:
          union && stats.traceUnion
            ? JSON.stringify(new jsts.io.GeoJSONWriter().write(union))
            : null,
        preKm2: exactSphericalAreaKm2(preGeometry),
        clippedRawKm2: same?.clippedRawKm2 ?? null,
        clippedRoundedKm2: same?.clippedRoundedKm2 ?? null,
        removedKm2: same?.removedKm2 ?? null,
        removedRawKm2: same?.removedRawKm2 ?? null,
        removedTurfKm2: same?.removedTurfKm2 ?? null,
        bufferGrowthKm2: same?.bufferGrowthKm2 ?? null,
        roundingDriftKm2: same?.roundingDriftKm2 ?? null,
      });
    const removedKm2 = same ? same.removedKm2 : 0;
    if (same && same.bufferGrowthKm2 > CLIP_BUFFER_GROWTH_MAX_KM2)
      errors.push(
        `${clip.targetId}: 谭图并集外扩前后减去面积差 ${same.bufferGrowthKm2.toFixed(3)} km² 超过保护上限 ${CLIP_BUFFER_GROWTH_MAX_KM2} km²（CLIP_EPS_DEG 异常？）`,
      );
    if (same && Math.abs(same.roundingDriftKm2) > CLIP_ROUNDING_DRIFT_MAX_KM2)
      errors.push(
        `${clip.targetId}: 裁后几何舍入漂移 ${same.roundingDriftKm2.toFixed(3)} km² 超过保护上限 ${CLIP_ROUNDING_DRIFT_MAX_KM2} km²（舍入位数异常？）`,
      );
    if (!claim) {
      if (removedKm2 > RECLIP_AREA_TOLERANCE_KM2)
        errors.push(
          `${clip.targetId}: 与谭图面重叠约 ${removedKm2.toFixed(1)} km²，却没有裁前 claim ${claimId}${hint}`,
        );
      continue;
    }
    const note = typeof claim.note === 'string' ? claim.note : '';
    // reason 里可能另有「约 N km²」（如成德 920），取末尾「重叠部分约 X km²」。
    const m = [...note.matchAll(/重叠部分约 (\d+(?:\.\d+)?) km²/g)].at(-1);
    if (!m) {
      errors.push(`${clip.targetId}: 裁前 claim ${claimId} 的 note 缺「重叠部分约 X km²」${hint}`);
      continue;
    }
    if (neighborYear && !note.includes(NEIGHBOR_YEAR_NOTE))
      errors.push(
        `${clip.targetId}: 用邻年谭图面裁切，裁前 claim ${claimId} 的 note 须写明「${NEIGHBOR_YEAR_NOTE}」（TR-38 f）${hint}`,
      );
    const noted = Number(m[1]);
    // note 记的是 turf 口径（展示用），与 turf 应减比对。
    const removedTurfKm2 = same ? same.removedTurfKm2 : 0;
    if (Math.abs(noted - removedTurfKm2) > Math.max(0.1, removedTurfKm2 * 1e-4))
      errors.push(
        `${clip.targetId}: 裁前 claim note 记减去约 ${noted.toFixed(1)} km²，按当前谭图面重算为 ${removedTurfKm2.toFixed(1)} km²（claim 已过期）${hint}`,
      );
    // 当前文件须就是同一 helper 的舍入输出（否则未重裁 / 次序错）。
    if (
      same &&
      Math.abs(exactSphericalAreaKm2(feature.geometry) - same.clippedRoundedKm2) >
        RECLIP_AREA_TOLERANCE_KM2
    )
      errors.push(
        `${clip.targetId}: 当前面积 ${exactSphericalAreaKm2(feature.geometry).toFixed(1)} km² 与按当前谭图面重裁的 ${same.clippedRoundedKm2.toFixed(1)} km² 不符（裁切次序错或未重裁）${hint}`,
      );
    // TR-43：加减守恒一律用精确球面积分（turf.area 对切分不可加）。
    const diff =
      exactSphericalAreaKm2(preGeometry) -
      (same ? same.clippedRawKm2 : exactSphericalAreaKm2(feature.geometry));
    if (Math.abs(diff - removedKm2) > RECLIP_AREA_TOLERANCE_KM2)
      errors.push(
        `${clip.targetId}: 裁前面积 − 当前面积 = ${diff.toFixed(1)} km²，与应减去的 ${removedKm2.toFixed(1)} km² 不符（裁切次序错或未重裁）${hint}`,
      );
  }
  return errors;
}

export async function runTerritoryReclipChgis(rootDir: string = ROOT_DIR): Promise<void> {
  const files = await loadCrossRegimeFiles(rootDir);
  const { files: result, report, removedClaims } = reclipChgis(files);
  console.log(
    `step 1: 删旧裁前 claim ${removedClaims.length} 个（${removedClaims.join('、') || '无'}）`,
  );
  console.log('step 2: clip-chgis-by-tan；step 3: clip-cross-regime');
  const out = new Set<string>([CHGIS_FILE]);
  for (const c of CROSS_REGIME_CLIPS) {
    out.add(c.targetFile);
    out.add(c.claimsFile);
  }
  await writeCrossRegimeFiles(rootDir, result, out);
  logCrossClipReport(report);
  const errors = checkCrossRegimeClipConsistency(result);
  if (errors.length > 0) throw new Error(errors.join('\n'));
}

if (isMain(import.meta.url)) {
  runTerritoryReclipChgis().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
