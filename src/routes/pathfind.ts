/**
 * Route pathfinding (Dijkstra / A*) for DATA §8.
 * Pure TS — used by accept tests and route.worker.
 */
import type { RouteEdge, RouteNode } from '../../schema/types';
import type { BorderRule } from './types';

export type Traveler = 'official' | 'courier' | 'merchant' | 'grain-barge' | 'army';

export type RouteQuery = {
  from: string;
  to: string;
  year: number;
  traveler?: Traveler;
  borderRules?: boolean;
  /** Node ids to remove (ORBIS-style), e.g. block 剑门关. */
  blockedNodes?: string[];
  algorithm?: 'dijkstra' | 'astar';
};

export type RouteSegment = {
  edgeId: string;
  from: string;
  to: string;
  mode: RouteEdge['mode'];
  lengthKm: number;
  cost: number;
  confidence: RouteEdge['confidence'];
  crossing?: { ruleId: string; regimes: [string, string] };
};

export type RouteResult = {
  ok: boolean;
  nodes: string[];
  segments: RouteSegment[];
  lengthKm: number;
  cost: number;
  confidence: RouteEdge['confidence'];
  crossings: { nodeId: string; ruleId: string }[];
  edgeIds: string[];
  message?: string;
};

export type GraphData = {
  nodes: RouteNode[];
  edges: RouteEdge[];
  borderRules: BorderRule[];
};

function edgeValidAt(edge: RouteEdge, year: number): boolean {
  return edge.valid.some(([a, b]) => year >= a && year < b);
}

function nodeVersionAt(node: RouteNode, year: number) {
  return node.versions.find((v) => year >= v.from && year < v.to) ?? null;
}

function haversineKm(a: [number, number], b: [number, number]): number {
  const R = 6371;
  const toR = (d: number) => (d * Math.PI) / 180;
  const dLat = toR(b[1] - a[1]);
  const dLng = toR(b[0] - a[0]);
  const x =
    Math.sin(dLat / 2) ** 2 + Math.cos(toR(a[1])) * Math.cos(toR(b[1])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

/** Mode multipliers by traveler; grain-barge strongly prefers canal/river. */
function modeMultiplier(mode: RouteEdge['mode'], traveler: Traveler): number {
  if (traveler === 'grain-barge') {
    if (mode === 'canal' || mode === 'river-down') return 0.85;
    if (mode === 'river-up') return 1.1;
    if (mode === 'ferry' || mode === 'portage') return 1.3;
    return 8; // avoid roads for grain barge when canal exists
  }
  if (mode === 'offroad') return 2.4;
  if (mode === 'mountain-trail') return 1.6;
  if (mode === 'post' || mode === 'road') return 1;
  if (mode === 'canal') return 1.05;
  return 1.1;
}

function edgeBaseCost(edge: RouteEdge, traveler: Traveler): number {
  const slope = edge.climbM && edge.lengthKm > 0 ? edge.climbM / (edge.lengthKm * 1000) : 0;
  // Tobler-inspired slope penalty fallback (DATA §8)
  const slopeFactor = 1 + 3.5 * Math.abs(slope + 0.05);
  return edge.lengthKm * modeMultiplier(edge.mode, traveler) * slopeFactor;
}

function worseConfidence(
  a: RouteEdge['confidence'],
  b: RouteEdge['confidence'],
): RouteEdge['confidence'] {
  const order = ['high', 'medium', 'low', 'none'] as const;
  return order[Math.max(order.indexOf(a), order.indexOf(b))]!;
}

function activeBorderRules(rules: BorderRule[], year: number): BorderRule[] {
  return rules.filter((r) => year >= r.valid[0] && year < r.valid[1]);
}

function polityAt(nodesById: Map<string, RouteNode>, nodeId: string, year: number): string | null {
  const n = nodesById.get(nodeId);
  if (!n) return null;
  return nodeVersionAt(n, year)?.polity ?? null;
}

function isAllowedCrossing(rule: BorderRule, a: string, b: string): boolean {
  const set = new Set(rule.crossings);
  return set.has(a) && set.has(b);
}

function regimesMatchRule(rule: BorderRule, pa: string, pb: string): boolean {
  const [r0, r1] = rule.regimes;
  return (pa === r0 && pb === r1) || (pa === r1 && pb === r0);
}

export function findRoute(graph: GraphData, query: RouteQuery): RouteResult {
  const traveler = query.traveler ?? 'official';
  const useBorder = query.borderRules !== false;
  const blocked = new Set(query.blockedNodes ?? []);
  const algorithm = query.algorithm ?? 'dijkstra';

  const nodesById = new Map(graph.nodes.map((n) => [n.id, n]));
  if (!nodesById.has(query.from) || !nodesById.has(query.to)) {
    return {
      ok: false,
      nodes: [],
      segments: [],
      lengthKm: 0,
      cost: Infinity,
      confidence: 'none',
      crossings: [],
      edgeIds: [],
      message: 'unknown node',
    };
  }
  if (blocked.has(query.from) || blocked.has(query.to)) {
    return {
      ok: false,
      nodes: [],
      segments: [],
      lengthKm: 0,
      cost: Infinity,
      confidence: 'none',
      crossings: [],
      edgeIds: [],
      message: 'endpoint blocked',
    };
  }

  const rules = useBorder ? activeBorderRules(graph.borderRules, query.year) : [];

  type Link = {
    to: string;
    edge: RouteEdge;
    cost: number;
    crossing?: { ruleId: string; regimes: [string, string] };
  };

  const adj = new Map<string, Link[]>();
  const add = (from: string, link: Link) => {
    const list = adj.get(from) ?? [];
    list.push(link);
    adj.set(from, list);
  };

  for (const edge of graph.edges) {
    if (!edgeValidAt(edge, query.year)) continue;
    if (blocked.has(edge.a) || blocked.has(edge.b)) continue;

    const pa = polityAt(nodesById, edge.a, query.year);
    const pb = polityAt(nodesById, edge.b, query.year);
    let crossing: Link['crossing'];
    let infinite = false;

    if (pa && pb && pa !== pb) {
      const matched = rules.filter((r) => regimesMatchRule(r, pa, pb));
      if (matched.length > 0) {
        const allowed = matched.some((r) => isAllowedCrossing(r, edge.a, edge.b));
        if (!allowed) {
          infinite = true;
        } else {
          const rule = matched.find((r) => isAllowedCrossing(r, edge.a, edge.b))!;
          crossing = { ruleId: rule.id, regimes: rule.regimes };
        }
      }
    }

    if (infinite) continue;
    const cost = edgeBaseCost(edge, traveler);
    add(edge.a, { to: edge.b, edge, cost, crossing });
    add(edge.b, { to: edge.a, edge, cost, crossing });
  }

  const goal = nodesById.get(query.to)!;
  const goalVer = nodeVersionAt(goal, query.year);
  const goalLL: [number, number] | null = goalVer ? [goalVer.lng, goalVer.lat] : null;

  const heuristic = (nodeId: string): number => {
    if (algorithm !== 'astar' || !goalLL) return 0;
    const n = nodesById.get(nodeId);
    const v = n ? nodeVersionAt(n, query.year) : null;
    if (!v) return 0;
    // optimistic: great-circle / max speed factor
    return haversineKm([v.lng, v.lat], goalLL) / 8;
  };

  const dist = new Map<string, number>();
  const prev = new Map<string, { from: string; link: Link }>();
  const open = new Set<string>([query.from]);
  dist.set(query.from, 0);

  while (open.size > 0) {
    let u: string | null = null;
    let best = Infinity;
    for (const id of open) {
      const f = (dist.get(id) ?? Infinity) + heuristic(id);
      if (f < best) {
        best = f;
        u = id;
      }
    }
    if (u === null) break;
    open.delete(u);
    if (u === query.to) break;
    for (const link of adj.get(u) ?? []) {
      const alt = (dist.get(u) ?? Infinity) + link.cost;
      if (alt < (dist.get(link.to) ?? Infinity)) {
        dist.set(link.to, alt);
        prev.set(link.to, { from: u, link });
        open.add(link.to);
      }
    }
  }

  if (!prev.has(query.to) && query.from !== query.to) {
    return {
      ok: false,
      nodes: [],
      segments: [],
      lengthKm: 0,
      cost: Infinity,
      confidence: 'none',
      crossings: [],
      edgeIds: [],
      message: 'no path',
    };
  }

  const nodes: string[] = [query.to];
  const segmentsRev: RouteSegment[] = [];
  let cur = query.to;
  while (cur !== query.from) {
    const step = prev.get(cur);
    if (!step) break;
    const { from, link } = step;
    segmentsRev.push({
      edgeId: link.edge.id,
      from,
      to: cur,
      mode: link.edge.mode,
      lengthKm: link.edge.lengthKm,
      cost: link.cost,
      confidence: link.edge.confidence,
      crossing: link.crossing,
    });
    nodes.push(from);
    cur = from;
  }
  nodes.reverse();
  const segments = segmentsRev.reverse();
  const lengthKm = segments.reduce((s, x) => s + x.lengthKm, 0);
  const cost = dist.get(query.to) ?? 0;
  let confidence: RouteEdge['confidence'] = 'high';
  for (const s of segments) confidence = worseConfidence(confidence, s.confidence);

  const crossings: { nodeId: string; ruleId: string }[] = [];
  for (const s of segments) {
    if (s.crossing) {
      // mark the entering border node (to-side)
      crossings.push({ nodeId: s.to, ruleId: s.crossing.ruleId });
    }
  }

  return {
    ok: true,
    nodes,
    segments,
    lengthKm,
    cost,
    confidence,
    crossings,
    edgeIds: segments.map((s) => s.edgeId),
  };
}
