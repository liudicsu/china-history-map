/**
 * M2 2.3 chgis-compare.ts — post-hoc IoU of publishable admin units vs local CHGIS faces.
 *
 * CHGIS faces are LOCAL COMPARISON ONLY. Never write CHGIS geometry into public/
 * or core/admin product geometry. Do not download CHGIS from the network here.
 *
 * Without a local CHGIS unpack, this script skips clearly and writes a stub
 * report explaining the skip (exit 0). Use --require-chgis to fail instead.
 */

import fs from 'node:fs';
import path from 'node:path';
import { isMain } from '../lib/cli';

const DEFAULT_CHGIS_CANDIDATES = [
  path.join('data-raw', 'chgis-v6'),
  path.join('data-src', 'fetch-frozen', 'chgis-v6'),
  path.join('data-raw', 'chgis'),
];

export interface ChgisCompareResult {
  status: 'compared' | 'skipped' | 'failed';
  reason: string;
  reportPath: string;
  iouRows: { unitId: string; iou: number }[];
}

function findLocalChgisRoot(candidates: string[] = DEFAULT_CHGIS_CANDIDATES): string | null {
  for (const dir of candidates) {
    if (!fs.existsSync(dir)) continue;
    // Look for any .shp under the tree (shallow)
    const entries = fs.readdirSync(dir);
    if (entries.some((e) => e.endsWith('.shp') || e.endsWith('.geojson') || e.endsWith('.json'))) {
      return dir;
    }
    // one level deeper
    for (const e of entries) {
      const sub = path.join(dir, e);
      if (!fs.statSync(sub).isDirectory()) continue;
      const subEntries = fs.readdirSync(sub);
      if (subEntries.some((x) => x.endsWith('.shp') || x.endsWith('.geojson'))) {
        return dir;
      }
    }
  }
  return null;
}

export function runChgisCompare(options: {
  outPath?: string;
  requireChgis?: boolean;
  candidates?: string[];
  /** Path to unit-versions.json (unused when skipping). */
  unitsPath?: string;
}): ChgisCompareResult {
  const outPath = options.outPath ?? path.join('reports', 'chgis-compare.html');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const root = findLocalChgisRoot(options.candidates);

  if (!root) {
    const reason =
      '未找到本地 CHGIS 面（data-raw/chgis-v6 或 fetch-frozen）。跳过 IoU；不会联网下载，也不会把 CHGIS 面写入 public/ 或 git。';
    const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head><meta charset="utf-8"/><title>CHGIS compare — skipped</title></head>
<body>
<h1>CHGIS IoU 对照 — 已跳过</h1>
<p>${reason}</p>
<p>本报告为本地产物；reports/* 已 gitignore（仅保留 .gitkeep）。CHGIS 仅用于对照，不得进入产品几何。</p>
</body>
</html>
`;
    fs.writeFileSync(outPath, html, 'utf8');
    if (options.requireChgis) {
      return { status: 'failed', reason, reportPath: outPath, iouRows: [] };
    }
    return { status: 'skipped', reason, reportPath: outPath, iouRows: [] };
  }

  // Local CHGIS present: still do not implement full IoU in this ticket without
  // product dissolve faces (2.5). Record presence and leave a placeholder table.
  const reason = `检测到本地 CHGIS 根目录 ${root}；完整 IoU 需 2.5 dissolve 产物，本票仅确认对照入口可用，未写入产品几何。`;
  const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head><meta charset="utf-8"/><title>CHGIS compare — placeholder</title></head>
<body>
<h1>CHGIS IoU 对照</h1>
<p>${reason}</p>
<table border="1"><thead><tr><th>unitId</th><th>IoU</th></tr></thead>
<tbody><tr><td colspan="2">（等待 territory-units / units.pmtiles）</td></tr></tbody>
</table>
</body>
</html>
`;
  fs.writeFileSync(outPath, html, 'utf8');
  return { status: 'compared', reason, reportPath: outPath, iouRows: [] };
}

export function main(argv: string[] = process.argv.slice(2)): void {
  const requireChgis = argv.includes('--require-chgis');
  const outPath = argv.find((a) => a.startsWith('--out='))?.slice('--out='.length);
  const result = runChgisCompare({ requireChgis, outPath });
  console.log(`chgis-compare: ${result.status} — ${result.reason}`);
  console.log(`chgis-compare: report → ${result.reportPath}`);
  if (result.status === 'failed') process.exitCode = 2;
}

if (isMain(import.meta.url)) {
  main();
}
