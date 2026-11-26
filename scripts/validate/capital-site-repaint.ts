/**
 * TR-122 门禁：907–1368 都城点所在已绘陆面改属隐藏表，须与空间审计一致。
 * 发现漏藏或误藏时只报告，不改常量表或陆面出入年。
 */
import { isMain } from '../lib/cli';
import { auditCapitalSiteRepaint, auditIssues } from '../lib/capital-site-repaint-audit';
import { reportIssues } from '../lib/issues';

export function main(): void {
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
