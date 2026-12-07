/**
 * TR-177 / DATA §8 offroad edges.
 *
 * Full pipeline (DEM resample ~1 km, Tobler + water/marsh + yearly lake mask,
 * connect orphan nodes to nearest 3 graph nodes) is NOT run on this box —
 * DEM cost-surface generation is too heavy / not wired for MVP here.
 *
 * Instead: append a minimal honest low-confidence offroad chord for B1
 * (长安→成都 bypass when 剑门关 blocked). Does not invent fake DEM geometry.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { isMain } from '../lib/cli';
import { ROOT_DIR } from '../lib/io';
import type { RouteEdge } from '../../schema/types';
import type { RouteGraphBundle } from '../lib/routes/load';
import { ROUTE_GRAPH_BUNDLE } from './graph';

const OFFROAD_EDGES: RouteEdge[] = [
  {
    id: 'edge:offroad-changan-chengdu',
    a: 'node:changan',
    b: 'node:chengdu',
    mode: 'offroad',
    valid: [[960, 1127]],
    lengthKm: 720,
    climbM: 2800,
    confidence: 'low',
    sources: [
      {
        id: 'yuanfeng-jiuyu-zhi',
        license: 'LicenseRef-citation-only',
        kind: 'estimate',
        locator:
          'B1 剑门封锁后的越野示意弦（非 DEM Tobler 成本面）；confidence low。完整 offroad.ts DEM 管线见 OPEN_ISSUES。',
      },
    ],
  },
];

export function runOffroadBuild(rootDir: string = ROOT_DIR): void {
  const graphPath = join(rootDir, ROUTE_GRAPH_BUNDLE);
  if (!existsSync(graphPath)) {
    throw new Error(`run graph build first; missing ${ROUTE_GRAPH_BUNDLE}`);
  }
  const bundle = JSON.parse(readFileSync(graphPath, 'utf8')) as RouteGraphBundle;
  const existing = new Set(bundle.edges.map((e) => e.id));
  for (const edge of OFFROAD_EDGES) {
    if (existing.has(edge.id)) continue;
    bundle.edges.push(edge);
  }
  const note =
    'offroad.ts: DEM Tobler cost surface skipped on box; only B1 low-confidence chord appended.';
  if (!bundle.residuals.includes(note)) bundle.residuals.push(note);
  mkdirSync(dirname(graphPath), { recursive: true });
  writeFileSync(graphPath, `${JSON.stringify(bundle, null, 2)}\n`, 'utf8');
  console.log(`offroad: graph now ${bundle.edges.length} edges (${note})`);
}

if (isMain(import.meta.url)) {
  runOffroadBuild();
}
