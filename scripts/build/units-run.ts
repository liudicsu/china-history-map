/**
 * M2 2.3 orchestrator: units → clusters → assign → reports → chgis-compare.
 * Invoked via `pnpm data:build -- --only=units`.
 */

import path from 'node:path';
import { assignUnits, loadPatches, writeAssignOutputs } from './assign';
import { runChgisCompare } from './chgis-compare';
import { applyClusterIds, buildLineageClusters, writeClustersJson } from './clusters';
import { buildUnitsFromDb, loadTgazSqlite, writeUnitsJson } from './units';
import { writeCoverageHtml, writeReviewQueueCsv } from './units-reports';
import { isMain } from '../lib/cli';

export function runUnitsBuild(
  options: {
    dbPath?: string;
    outDir?: string;
    patchesDir?: string;
    reportsDir?: string;
  } = {},
): void {
  const outDir = options.outDir ?? path.join('data-build', 'admin', 'units');
  const reportsDir = options.reportsDir ?? 'reports';
  const db = loadTgazSqlite(options.dbPath);
  try {
    const built = buildUnitsFromDb(db);
    const mvpSysIds = new Set(
      built.versions.map((v) => v.tgazId).filter((x): x is string => Boolean(x)),
    );
    const { clusters, clusterIdBySysId } = buildLineageClusters(
      built.placesBySysId,
      built.precBy,
      mvpSysIds,
    );
    applyClusterIds(built.versions, clusterIdBySysId);
    writeUnitsJson(outDir, built.versions, built.changes);
    writeClustersJson(outDir, clusters);

    const patches = loadPatches(options.patchesDir);
    const assigned = assignUnits({
      versions: built.versions,
      changes: built.changes,
      partOf: built.partOf,
      placesBySysId: built.placesBySysId,
      patches,
    });
    writeAssignOutputs(outDir, assigned);
    writeReviewQueueCsv(assigned.reviewQueue, path.join(reportsDir, 'review-queue.csv'));
    writeCoverageHtml(
      {
        versions: assigned.versions,
        segments: assigned.segments,
        reviewCount: assigned.reviewQueue.length,
        skippedOutsideMvp: built.skippedOutsideMvp,
        patchCount: patches.length,
      },
      path.join(reportsDir, 'coverage.html'),
    );
    const compare = runChgisCompare({
      outPath: path.join(reportsDir, 'chgis-compare.html'),
    });
    console.log(
      `units-run: versions=${assigned.versions.length} clusters=${clusters.length} segments=${assigned.segments.length} review=${assigned.reviewQueue.length} patches=${patches.length} chgis=${compare.status}`,
    );
  } finally {
    db.close();
  }
}

export function main(): void {
  runUnitsBuild();
}

if (isMain(import.meta.url)) {
  main();
}
