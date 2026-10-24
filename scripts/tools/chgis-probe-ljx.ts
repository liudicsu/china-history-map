/**
 * CHGIS V6 时序府面只读探测（辽/金/西夏空白核查）。
 *
 * 用法：tsx scripts/tools/chgis-probe-ljx.ts
 * 环境变量：CHGIS_PREF_SHP 可覆盖 shapefile 路径（默认 data-cache 下）。
 * 不读取/导入任何几何到 git；shp 缺失时打印 skip 并以 0 退出。
 */

import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { isMain } from '../lib/cli';
import { ROOT_DIR } from '../lib/io';

const DEFAULT_SHP = 'data-cache/chgis-v6/unpacked/v6_time_pref_pgn_utf_wgs84.shp';
const YEARS = [1000, 1111, 1150, 1200];

const NAME_SETS: Record<string, string[]> = {
  liao_five_capitals: [
    '上京',
    '中京',
    '东京',
    '西京',
    '南京',
    '临潢',
    '大定',
    '辽阳',
    '析津',
    '大同',
  ],
  xixia: ['兴庆', '西平', '西凉', '中兴', '夏州', '灵州', '肃州', '甘州', '凉州', '沙州', '瓜州'],
  jin_capitals: ['会宁', '上京', '中都', '大兴', '东京', '西京', '北京', '南京', '开封'],
  song_core_named: ['京兆', '河南', '成都', '开封'],
};

const PYTHON = `
import json, sys
try:
    from osgeo import ogr
except Exception as exc:
    print(json.dumps({"skip": "python3+osgeo unavailable: %s" % exc}, ensure_ascii=False))
    sys.exit(0)
ogr.DontUseExceptions()
shp, cfg = sys.argv[1], json.loads(sys.argv[2])
ds = ogr.Open(shp)
if ds is None:
    print(json.dumps({"skip": "cannot open shapefile"}, ensure_ascii=False))
    sys.exit(0)
rows = []
for feature in ds.GetLayer(0):
    rows.append([
        feature.GetField("NAME_CH"), feature.GetField("BEG_YR"), feature.GetField("END_YR"),
        feature.GetField("SYS_ID"), feature.GetField("TYPE_CH"),
    ])
out = {"total": {}, "sets": {}}
for year in cfg["years"]:
    active = [r for r in rows if r[1] is not None and r[2] is not None and r[1] <= year <= r[2]]
    out["total"][str(year)] = len(active)
    for name, tokens in cfg["sets"].items():
        out["sets"]["%d:%s" % (year, name)] = [
            r for r in active if any(token in (r[0] or "") for token in tokens)
        ]
print(json.dumps(out, ensure_ascii=False))
`;

type ProbeRow = [string | null, number | null, number | null, number | null, string | null];

interface ProbeResult {
  skip?: string;
  total?: Record<string, number>;
  sets?: Record<string, ProbeRow[]>;
}

function probe(shpPath: string): ProbeResult {
  const result = spawnSync(
    'python3',
    ['-c', PYTHON, shpPath, JSON.stringify({ years: YEARS, sets: NAME_SETS })],
    {
      encoding: 'utf8',
    },
  );
  if (result.error || result.status !== 0) {
    return { skip: result.error?.message ?? result.stderr.trim() ?? 'python3 failed' };
  }
  try {
    return JSON.parse(result.stdout) as ProbeResult;
  } catch {
    return { skip: 'cannot parse python3 output' };
  }
}

export function runChgisProbe(): void {
  const shpPath = resolve(process.env.CHGIS_PREF_SHP ?? resolve(ROOT_DIR, DEFAULT_SHP));
  console.log('CHGIS V6 pref_pgn probe (read-only)');
  console.log(`shp ${shpPath}`);
  if (!existsSync(shpPath)) {
    console.log('skip: shapefile not found');
    return;
  }

  const result = probe(shpPath);
  if (result.skip) {
    console.log(`skip: ${result.skip}`);
    return;
  }

  for (const year of YEARS) {
    console.log(`\n== year ${year} ==`);
    for (const name of Object.keys(NAME_SETS)) {
      const matches = result.sets?.[`${year}:${name}`] ?? [];
      console.log(`  ${name}: ${matches.length} faces`);
      for (const [nameCh, beg, end, sysId, typeCh] of matches) {
        console.log(`    (${nameCh}, ${beg}, ${end}, ${sysId}, ${typeCh})`);
      }
    }
    console.log(`total faces @${year}: ${result.total?.[String(year)] ?? 0}`);
  }
}

if (isMain(import.meta.url)) {
  runChgisProbe();
}
