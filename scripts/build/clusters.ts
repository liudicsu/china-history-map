/**
 * M2 2.3 clusters.ts — LineageCluster from TGAZ prec_by + near-duplicate seats.
 * Clusters may include members outside MVP_RANGE as lineage context; product
 * UnitVersion rows remain MVP-clipped (units.ts).
 */

import fs from 'node:fs';
import path from 'node:path';
import type { LineageCluster, UnitVersion } from '../../schema/types';
import {
  clipToMvpRange,
  clusterIdFromSlug,
  haversineMeters,
  tgazClosedToHalfOpen,
  unitIdFromTgaz,
} from './units-lib';
import type { TgazPlaceRecord, TgazPrecByEdge } from './units';

const COORD_MERGE_METERS = 500;

class UnionFind {
  private parent = new Map<string, string>();

  find(x: string): string {
    const p = this.parent.get(x) ?? x;
    if (p !== x) {
      const root = this.find(p);
      this.parent.set(x, root);
      return root;
    }
    this.parent.set(x, x);
    return x;
  }

  union(a: string, b: string): void {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) this.parent.set(ra, rb);
  }
}

function yearsAbutOrOverlap(aBeg: number, aEnd: number, bBeg: number, bEnd: number): boolean {
  if (aBeg <= bEnd && bBeg <= aEnd) return true;
  if (aEnd + 1 === bBeg || bEnd + 1 === aBeg) return true;
  return false;
}

function slugifyName(name: string, fallback: string): string {
  const safeFallback = `n-${fallback.replace(/^hvd_/, '').replace(/[^a-z0-9]/gi, '') || 'x'}`;
  const base = name.replace(/(县|州|府|路|军|监|郡|省|厅|卫)$/u, '');
  const ascii = base
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();
  if (ascii.length >= 2 && /^[a-z0-9-]+$/.test(ascii)) return ascii.slice(0, 32);
  return safeFallback;
}

export interface ClustersBuildResult {
  clusters: LineageCluster[];
  clusterIdBySysId: Map<string, string>;
}

/**
 * Build lineage clusters. Seed = MVP-intersecting places; pull in prec_by
 * predecessors/successors and coordinate-near neighbours as context.
 */
export function buildLineageClusters(
  placesBySysId: Map<string, TgazPlaceRecord>,
  precBy: TgazPrecByEdge[],
  mvpSysIds: Set<string>,
): ClustersBuildResult {
  const uf = new UnionFind();
  const relevant = new Set<string>(mvpSysIds);

  // Index prec_by both ways
  const succ = new Map<string, string[]>(); // prec → later[]
  const pred = new Map<string, string[]>(); // later → prec[]
  for (const edge of precBy) {
    if (!placesBySysId.has(edge.fromSysId) || !placesBySysId.has(edge.precSysId)) continue;
    (succ.get(edge.precSysId) ?? (succ.set(edge.precSysId, []), succ.get(edge.precSysId)!)).push(
      edge.fromSysId,
    );
    (pred.get(edge.fromSysId) ?? (pred.set(edge.fromSysId, []), pred.get(edge.fromSysId)!)).push(
      edge.precSysId,
    );
  }

  // BFS expand one hop (and chain) from MVP seeds along prec_by
  const queue = [...mvpSysIds];
  while (queue.length > 0) {
    const id = queue.pop()!;
    for (const n of [...(succ.get(id) ?? []), ...(pred.get(id) ?? [])]) {
      if (relevant.has(n)) continue;
      if (!placesBySysId.has(n)) continue;
      relevant.add(n);
      queue.push(n);
    }
  }

  for (const id of relevant) uf.find(id);
  for (const edge of precBy) {
    if (!relevant.has(edge.fromSysId) || !relevant.has(edge.precSysId)) continue;
    uf.union(edge.fromSysId, edge.precSysId);
  }

  // Coordinate merge only within relevant set
  const withCoords = [...relevant]
    .map((id) => placesBySysId.get(id)!)
    .filter((p) => p.lng != null && p.lat != null);
  const buckets = new Map<string, TgazPlaceRecord[]>();
  for (const p of withCoords) {
    const key = `${Math.floor((p.lng as number) * 100)}:${Math.floor((p.lat as number) * 100)}`;
    const list = buckets.get(key) ?? [];
    list.push(p);
    buckets.set(key, list);
  }
  for (const list of buckets.values()) {
    for (let i = 0; i < list.length; i += 1) {
      for (let j = i + 1; j < list.length; j += 1) {
        const a = list[i]!;
        const b = list[j]!;
        const d = haversineMeters(
          a.lng as number,
          a.lat as number,
          b.lng as number,
          b.lat as number,
        );
        if (d > COORD_MERGE_METERS) continue;
        if (!yearsAbutOrOverlap(a.begYr, a.endYr, b.begYr, b.endYr)) continue;
        uf.union(a.sysId, b.sysId);
      }
    }
  }

  const membersByRoot = new Map<string, string[]>();
  for (const sysId of relevant) {
    const root = uf.find(sysId);
    const list = membersByRoot.get(root) ?? [];
    list.push(sysId);
    membersByRoot.set(root, list);
  }

  const clusters: LineageCluster[] = [];
  const clusterIdBySysId = new Map<string, string>();
  let seq = 0;

  for (const [, members] of membersByRoot) {
    const touchesMvp = members.some((m) => mvpSysIds.has(m));
    if (!touchesMvp) continue;
    members.sort();
    let display = placesBySysId.get(members[0]!)!.name;
    for (const m of members) {
      if (!mvpSysIds.has(m)) continue;
      const place = placesBySysId.get(m)!;
      display = place.name;
      if (place.generic === '县') break;
    }
    const slug = `${slugifyName(display, members[0]!)}-${seq}`;
    seq += 1;
    const id = clusterIdFromSlug(slug);
    const modernPlaceIds: string[] = [];
    for (const m of members) {
      const present = placesBySysId.get(m)?.presentText;
      if (present && !modernPlaceIds.includes(present)) modernPlaceIds.push(present);
    }
    clusters.push({
      id,
      displayName: display,
      members: members.map((m) => unitIdFromTgaz(m)),
      modernPlaceIds,
    });
    for (const m of members) clusterIdBySysId.set(m, id);
  }

  return { clusters, clusterIdBySysId };
}

export function applyClusterIds(
  versions: UnitVersion[],
  clusterIdBySysId: Map<string, string>,
): void {
  for (const v of versions) {
    if (!v.tgazId) continue;
    const cid = clusterIdBySysId.get(v.tgazId);
    if (cid) v.clusterId = cid;
  }
}

export function writeClustersJson(outDir: string, clusters: LineageCluster[]): string {
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, 'lineage-clusters.json');
  fs.writeFileSync(outPath, `${JSON.stringify(clusters, null, 2)}\n`, 'utf8');
  return outPath;
}

/** Helper exported for tests: whether a closed TGAZ span intersects MVP after +1. */
export function placeTouchesMvp(begYr: number, endYr: number): boolean {
  const { from, to } = tgazClosedToHalfOpen(begYr, endYr);
  return clipToMvpRange(from, to) != null;
}
