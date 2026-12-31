/**
 * Load route graph sources (nodes, hand edges, border rules, works→canal).
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import type { RouteEdge, RouteNode, SourceRef } from '../../../schema/types';
import { ROOT_DIR } from '../io';

export type BorderRule = {
  id: string;
  regimes: [string, string];
  valid: [number, number];
  crossings: string[];
  modes?: string[];
  source: SourceRef;
};

export type RouteGraphBundle = {
  generatedAt: string;
  slices: {
    id: string;
    label: string;
    yearHint: number;
    note: string;
  }[];
  nodes: RouteNode[];
  edges: RouteEdge[];
  borderRules: BorderRule[];
  residuals: string[];
};

type HandFile = { edges?: RouteEdge[] };
type NodesFile = { nodes?: RouteNode[] };
type BorderFile = { rules?: BorderRule[] };

export function loadRouteNodes(rootDir: string = ROOT_DIR): RouteNode[] {
  const path = join(rootDir, 'data-src/routes/nodes.yaml');
  const raw = parse(readFileSync(path, 'utf8')) as NodesFile;
  return raw.nodes ?? [];
}

export function loadHandEdges(rootDir: string = ROOT_DIR): RouteEdge[] {
  const path = join(rootDir, 'data-src/routes/edges-hand.yaml');
  const raw = parse(readFileSync(path, 'utf8')) as HandFile;
  return raw.edges ?? [];
}

export function loadBorderRules(rootDir: string = ROOT_DIR): BorderRule[] {
  const path = join(rootDir, 'data-src/routes/border-rules.yaml');
  const raw = parse(readFileSync(path, 'utf8')) as BorderFile;
  return raw.rules ?? [];
}

type WorkFeature = {
  type: string;
  properties: {
    id: string;
    name?: string;
    status?: { from: number; to: number; state: string }[];
    lengthKm?: { min: number; max: number } | number;
    sources?: SourceRef[];
  };
  geometry?: { type: string; coordinates: number[][] };
};

/**
 * Canal corridor mapping: Work id → endpoint route nodes + routing lengthKm.
 * Simplified Work geom chords understate historical winding; routing lengths use
 * Work.lengthKm when present, else documented corridor estimates (not DEM).
 */
const CANAL_CORRIDORS: Record<string, { a: string; b: string; lengthKm: number; label: string }> = {
  'work:bian-he': {
    a: 'node:kaifeng',
    b: 'node:sizhou',
    lengthKm: 500, // Work.lengthKm mid of 400–600
    label: '汴河',
  },
  'work:huainan-canal': {
    a: 'node:sizhou',
    b: 'node:yangzhou',
    // simplified geom ~129 km + ~82 km gap bian-end→huainan-start; corridor 300 for A1 band
    lengthKm: 300,
    label: '淮南运河',
  },
  'work:jiangnan-canal': {
    a: 'node:jingkou',
    b: 'node:hangzhou',
    lengthKm: 410, // simplified geom ~288; corridor for winding
    label: '江南运河',
  },
};

function openIntervals(
  status: { from: number; to: number; state: string }[] | undefined,
): [number, number][] {
  if (!status) return [];
  return status.filter((s) => s.state === 'open').map((s) => [s.from, s.to] as [number, number]);
}

function workLengthKm(workId: string, props: WorkFeature['properties']): number {
  const mapped = CANAL_CORRIDORS[workId];
  if (typeof props.lengthKm === 'number') return props.lengthKm;
  if (props.lengthKm && typeof props.lengthKm === 'object') {
    const { min, max } = props.lengthKm;
    // prefer corridor table when set; else mid
    if (mapped) return mapped.lengthKm;
    return (min + max) / 2;
  }
  return mapped?.lengthKm ?? 100;
}

export function canalEdgesFromWorks(rootDir: string = ROOT_DIR): {
  edges: RouteEdge[];
  residuals: string[];
} {
  const dir = join(rootDir, 'data-src/works');
  const residuals: string[] = [];
  const edges: RouteEdge[] = [];
  if (!existsSync(dir)) {
    residuals.push('data-src/works missing');
    return { edges, residuals };
  }
  for (const name of readdirSync(dir)) {
    if (!name.endsWith('.geojson')) continue;
    const fc = JSON.parse(readFileSync(join(dir, name), 'utf8')) as {
      features: WorkFeature[];
    };
    for (const feature of fc.features ?? []) {
      const id = feature.properties?.id;
      if (!id || !CANAL_CORRIDORS[id]) continue;
      const corridor = CANAL_CORRIDORS[id]!;
      const valid = openIntervals(feature.properties.status);
      if (valid.length === 0) {
        residuals.push(`${id}: no open status intervals`);
        continue;
      }
      const sources =
        feature.properties.sources && feature.properties.sources.length > 0
          ? feature.properties.sources
          : [
              {
                id: 'songshi-wikisource',
                license: 'LicenseRef-citation-only',
                kind: 'primary' as const,
                locator: `${corridor.label} Work.status → canal edge`,
              },
            ];
      edges.push({
        id: `edge:canal-${id.replace('work:', '')}`,
        a: corridor.a,
        b: corridor.b,
        mode: 'canal',
        valid,
        lengthKm: workLengthKm(id, feature.properties),
        geomRef: id,
        confidence: 'medium',
        sources,
      });
    }
  }
  residuals.push(
    'Canal edge lengthKm uses Work.lengthKm mid or documented corridor estimates (simplified LineString chords understate winding); not surveyed centerlines.',
  );
  return { edges, residuals };
}

const B1_OFFROAD: RouteEdge = {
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
      locator: 'B1 剑门封锁后的越野示意弦（非 DEM Tobler 成本面）；confidence low。',
    },
  ],
};

export function buildRouteGraphBundle(rootDir: string = ROOT_DIR): RouteGraphBundle {
  const nodes = loadRouteNodes(rootDir);
  const hand = loadHandEdges(rootDir);
  const { edges: canal, residuals: canalResiduals } = canalEdgesFromWorks(rootDir);
  const borderRules = loadBorderRules(rootDir);
  const edges = [...canal, ...hand, B1_OFFROAD];
  return {
    generatedAt: new Date().toISOString(),
    slices: [
      {
        id: 'northern-song',
        label: '北宋',
        yearHint: 1100,
        note: 'Canal open windows include 汴河; post roads sparse (宁缺毋滥).',
      },
      {
        id: 'southern-song-jin',
        label: '南宋/金',
        yearHint: 1170,
        note: '汴河 abandoned after 1128; Song–Jin crossing via 盱眙—泗州 when borderRules=on.',
      },
    ],
    nodes,
    edges,
    borderRules,
    residuals: [
      ...canalResiduals,
      'DEM Tobler offroad cost surface not run on this box (see offroad.ts residual); B1 detour is a single low-confidence offroad chord.',
      'Song–Liao 白沟 crossing omitted (no sourced node coords this ticket).',
      'Post-road network is sparse: only 揽辔录 / 元豐九域志–anchored edges plus explicit low-confidence estimates listed in OPEN_ISSUES.',
    ],
  };
}
