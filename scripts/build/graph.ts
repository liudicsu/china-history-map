/**
 * TR-177：路网构建。nodes + Work.status→canal + hand edges + border rules
 * → public/data/core/route-graph.json
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { isMain } from '../lib/cli';
import { ROOT_DIR } from '../lib/io';
import { upsertBundleSourcesRecord } from '../lib/sources-json';
import { buildRouteGraphBundle } from '../lib/routes/load';

export const ROUTE_GRAPH_BUNDLE = 'public/data/core/route-graph.json';

export function runGraphBuild(rootDir: string = ROOT_DIR): void {
  const bundle = buildRouteGraphBundle(rootDir);
  const out = join(rootDir, ROUTE_GRAPH_BUNDLE);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, `${JSON.stringify(bundle, null, 2)}\n`, 'utf8');
  upsertBundleSourcesRecord(
    join(dirname(out), 'SOURCES.json'),
    'core/route-graph.json',
    bundle,
    'scripts/build/graph.ts',
  );
  console.log(
    `graph: ${bundle.nodes.length} nodes, ${bundle.edges.length} edges, ${bundle.borderRules.length} border rules → ${ROUTE_GRAPH_BUNDLE}`,
  );
  for (const r of bundle.residuals) console.log(`  residual: ${r}`);
}

if (isMain(import.meta.url)) {
  runGraphBuild();
}
