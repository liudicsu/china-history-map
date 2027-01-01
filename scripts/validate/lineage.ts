/**
 * M2 2.10 — lineage gate: 无环；同一 lineage 同一通名版本不重叠；
 * 父版本覆盖子链接区间；每个 unit ≥ 1 source。
 *
 * Default: same-name overlap + parent coverage on units-expect seeds (+ 附郭回归).
 * Sources: when unit-versions.json is present, every version is checked (≥ 1 source).
 * Pass `--all` to also scan full-corpus same-name overlap + parent coverage
 * (current TGAZ-derived index has known debt: 1776 issues = 1444 errors + 332 warns;
 * errors mix same-name overlaps and parent coverage; do not invent 析置/省并).
 * Missing unit-index / unit-versions → warn + skip those checks (like tiles).
 */
import { join } from 'node:path';
import { isMain } from '../lib/cli';
import { ROOT_DIR } from '../lib/io';
import { collectPuaWarningsFromJsonFile } from '../lib/pua-chars';
import { reportIssues } from '../lib/issues';
import { validateLineage } from '../lib/lineage-validate';

export function main(argv: string[] = process.argv.slice(2)): void {
  const all = argv.includes('--all');
  const result = validateLineage({ rootDir: ROOT_DIR, all });
  if (result.skipped) {
    console.log(
      `lineage: skipped (${result.skipReason}); versions=${result.stats.versions} index=${result.stats.indexUnits}`,
    );
  } else {
    console.log(
      `lineage: versions=${result.stats.versions} indexUnits=${result.stats.indexUnits} expectSeeds=${result.stats.expectSeeds} mode=${all ? 'all' : 'expect'}`,
    );
  }
  // TR-228 P2-4：政区名称中的 Unicode 私用区字符仅告警（warning），不阻断。
  const puaIssues = [
    'public/data/admin/unit-index.json',
    'data-build/admin/units/unit-versions.json',
  ].flatMap((rel) => collectPuaWarningsFromJsonFile(join(ROOT_DIR, rel), rel));
  reportIssues('lineage', [...result.issues, ...puaIssues]);
}

if (isMain(import.meta.url)) main();
