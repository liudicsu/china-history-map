/**
 * TR-198 (P1-3): 从 review/*.json 只读提取 status === 'doubt' 条目，
 * 生成轻量公开索引 public/data/core/review-doubt.json，供前端 UI 与静态摘要页
 * 显示「待复核 / 存疑」标识与客观缺口说明。
 *
 * 红线：
 * - 绝不修改 review/*.json；
 * - 绝不编造或删改 rationale；
 * - 输出按 entityId 确定性排序，体积控制在几 KB 内。
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { isMain } from '../lib/cli';
import { ROOT_DIR } from '../lib/io';

export interface ReviewDoubtItem {
  entityId: string;
  type: string;
  rationale: string;
  /** 面向普通读者的自然中文存疑说明（不含内部字段名、脚本名或工单号）。 */
  userNote?: string;
}

/**
 * 将 review/*.json 的内部审查 rationale 映射为面向普通读者的自然中文说明。
 * 红线：绝不修改 review/*.json；仅在派生索引中补充可读说明。
 */
export function formatUserDoubtNote(input: {
  entityId: string;
  type: string;
  rationale: string;
}): string {
  const { entityId, type, rationale } = input;
  if (entityId === 'pass:yanmen') {
    return '坐标取自公开资料并经代县地名核对，暂无一手古籍引文，战例待补。';
  }
  if (type === 'pass' || entityId.startsWith('pass:')) {
    return '坐标取自公开地图并经官方地名核对，暂无一手古籍引文，战例待补。';
  }
  if (type === 'territory-piece' || entityId.startsWith('piece:')) {
    return '疆域切片依据历史地理数据集绘制，暂无一手古籍原文引文。';
  }
  if (
    type === 'story-chapter' ||
    (entityId.startsWith('story:') && entityId.split(':').length >= 3)
  ) {
    return '本节目前为综合整理说明，暂无一手古籍原文引文。';
  }
  if (type === 'wall' || entityId.startsWith('wall:jin-jiehao-')) {
    return '金界壕走向据公开地理与长城资料推算，尚待逐段复核，始建年缺一手引文。';
  }
  if (entityId === 'work:bian-he') {
    return '部分史料引文或卷页定位尚待进一步核校，暂标待复核。';
  }
  if (rationale.includes('无可核验的冻结原文引文') || rationale.includes('无可用冻结原文引文')) {
    return '暂无可逐字核验的一手古籍原文引文，暂标待复核。';
  }
  return '部分史料引文、坐标或年代尚待进一步核校，暂标待复核。';
}

export interface ReviewDoubtBundle {
  version: 1;
  count: number;
  items: ReviewDoubtItem[];
}

interface RawReviewRecord {
  entityId?: unknown;
  type?: unknown;
  status?: unknown;
  rationale?: unknown;
}

/**
 * 从 <rootDir>/review/*.json 提取全部 status === 'doubt' 条目（只读）。
 */
export function buildReviewDoubtBundle(rootDir: string = ROOT_DIR): ReviewDoubtBundle {
  const reviewDir = join(rootDir, 'review');
  if (!existsSync(reviewDir)) {
    return { version: 1, count: 0, items: [] };
  }

  const files = readdirSync(reviewDir)
    .filter((name) => name.endsWith('.json'))
    .sort((a, b) => a.localeCompare(b));

  const items: ReviewDoubtItem[] = [];
  for (const name of files) {
    const filePath = join(reviewDir, name);
    let parsed: RawReviewRecord;
    try {
      parsed = JSON.parse(readFileSync(filePath, 'utf8')) as RawReviewRecord;
    } catch {
      continue;
    }
    if (parsed.status !== 'doubt') continue;
    const entityId =
      typeof parsed.entityId === 'string' && parsed.entityId.trim() !== ''
        ? parsed.entityId.trim()
        : name.replace(/\.json$/, '');
    const type =
      typeof parsed.type === 'string' && parsed.type.trim() !== ''
        ? parsed.type.trim()
        : (entityId.split(':')[0] ?? 'unknown');
    const rationale =
      typeof parsed.rationale === 'string' && parsed.rationale.trim() !== ''
        ? parsed.rationale.trim()
        : '该条目尚待进一步史料核验。';

    const userNote = formatUserDoubtNote({ entityId, type, rationale });
    items.push({ entityId, type, rationale, userNote });
  }

  items.sort((a, b) => a.entityId.localeCompare(b.entityId));
  return {
    version: 1,
    count: items.length,
    items,
  };
}

export const REVIEW_DOUBT_BUNDLE = 'public/data/core/review-doubt.json';

export function runReviewDoubtBuild(rootDir: string = ROOT_DIR): ReviewDoubtBundle {
  const bundle = buildReviewDoubtBundle(rootDir);
  const outPath = join(rootDir, 'public/data/core/review-doubt.json');
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, `${JSON.stringify(bundle, null, 2)}\n`, 'utf8');
  console.log(`[review-doubt] 已写入 ${REVIEW_DOUBT_BUNDLE} (${bundle.count} 条 doubt)`);
  return bundle;
}

if (isMain(import.meta.url)) {
  runReviewDoubtBuild();
}
