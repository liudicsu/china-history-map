/**
 * TR-122 门禁：907–1368 都城点所在已绘陆面改属隐藏表，须与空间审计一致。
 * 发现漏藏或误藏时只报告，不改常量表或陆面出入年。
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { isMain } from '../lib/cli';
import { auditCapitalSiteRepaint, auditIssues } from '../lib/capital-site-repaint-audit';
import { ROOT_DIR } from '../lib/io';
import { reportIssues } from '../lib/issues';

/**
 * 只在设置了 VALIDATE_ROOT 的最小夹具场景（无 data-src/regimes 目录）跳过整道门；
 * 真实数据根（VALIDATE_ROOT 未设置）不允许静默跳过。
 */
export function shouldSkip(root: string = ROOT_DIR, env: NodeJS.ProcessEnv = process.env): boolean {
  if (existsSync(join(root, 'data-src', 'regimes'))) return false;
  return Boolean(env.VALIDATE_ROOT);
}

export function main(): void {
  if (shouldSkip()) {
    console.log('capital-site-repaint: 无政权源目录（缺少 data-src/regimes），跳过');
    reportIssues('capital-site-repaint', []);
    return;
  }
  const result = auditCapitalSiteRepaint();
  console.log(
    `capital-site-repaint: ${result.yearFrom}–${result.yearTo}, ${result.capitalCount} capital(s), expected ${result.expected.length}, table ${result.tableCount}, missed ${result.missed.length}, unexpected ${result.unexpected.length}`,
  );
  const linan1275 = result.linan[1275];
  const linan1276 = result.linan[1276];
  console.log(
    `capital-site-repaint: linan 1275 hidden=${linan1275?.expectedHidden} owners=${(linan1275?.hangzhouOwners ?? []).join('|')}; 1276 hidden=${linan1276?.expectedHidden} owners=${(linan1276?.hangzhouOwners ?? []).join('|')}`,
  );
  reportIssues('capital-site-repaint', auditIssues(result));
}

if (isMain(import.meta.url)) main();
