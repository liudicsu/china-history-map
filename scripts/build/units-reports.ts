/**
 * M2 2.3 coverage.html + review-queue.csv writers.
 * reports/* is gitignored (except .gitkeep); these are local gate artifacts.
 */

import fs from 'node:fs';
import path from 'node:path';
import type { CountyYearSegment, UnitVersion } from '../../schema/types';
import type { ReviewQueueRow } from './units-types';

export function writeReviewQueueCsv(
  rows: ReviewQueueRow[],
  outPath: string = path.join('reports', 'review-queue.csv'),
): string {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const header = 'kind,id,detail,sources\n';
  const body = rows
    .map((r) => {
      const cells = [r.kind, r.id, r.detail, r.sources ?? ''].map((c) => {
        const s = String(c).replace(/"/g, '""');
        return `"${s}"`;
      });
      return cells.join(',');
    })
    .join('\n');
  fs.writeFileSync(outPath, header + body + (body ? '\n' : ''), 'utf8');
  return outPath;
}

export function writeCoverageHtml(
  args: {
    versions: UnitVersion[];
    segments: CountyYearSegment[];
    reviewCount: number;
    skippedOutsideMvp: number;
    patchCount: number;
  },
  outPath: string = path.join('reports', 'coverage.html'),
): string {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const byLevel = new Map<string, number>();
  const byConf = new Map<string, number>();
  for (const v of args.versions) {
    byLevel.set(v.level, (byLevel.get(v.level) ?? 0) + 1);
    byConf.set(v.confidence, (byConf.get(v.confidence) ?? 0) + 1);
  }
  const byRelation = new Map<string, number>();
  for (const s of args.segments) {
    byRelation.set(s.relation, (byRelation.get(s.relation) ?? 0) + 1);
  }
  const levelRows = [...byLevel.entries()]
    .map(([k, n]) => `<tr><td>${k}</td><td>${n}</td></tr>`)
    .join('\n');
  const confRows = [...byConf.entries()]
    .map(([k, n]) => `<tr><td>${k}</td><td>${n}</td></tr>`)
    .join('\n');
  const relRows = [...byRelation.entries()]
    .map(([k, n]) => `<tr><td>${k}</td><td>${n}</td></tr>`)
    .join('\n');

  const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head><meta charset="utf-8"/><title>units coverage (M2 2.3)</title></head>
<body>
<h1>政区单元覆盖率（M2 2.3）</h1>
<p>本地报告；reports/* gitignore。不含 CHGIS 几何。CountyYearSegment 为治所/present_loc 占位，ADM2 dissolve 属 2.4–2.5。</p>
<ul>
<li>UnitVersion：${args.versions.length}</li>
<li>CountyYearSegment：${args.segments.length}</li>
<li>审查队列：${args.reviewCount}</li>
<li>MVP 外跳过：${args.skippedOutsideMvp}</li>
<li>补丁条数：${args.patchCount}</li>
</ul>
<h2>按 level</h2>
<table border="1"><thead><tr><th>level</th><th>n</th></tr></thead><tbody>
${levelRows}
</tbody></table>
<h2>按 confidence</h2>
<table border="1"><thead><tr><th>confidence</th><th>n</th></tr></thead><tbody>
${confRows}
</tbody></table>
<h2>按 segment relation</h2>
<table border="1"><thead><tr><th>relation</th><th>n</th></tr></thead><tbody>
${relRows}
</tbody></table>
</body>
</html>
`;
  fs.writeFileSync(outPath, html, 'utf8');
  return outPath;
}
