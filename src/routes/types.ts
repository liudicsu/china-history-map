import type { SourceRef } from '../../schema/types';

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
  slices: { id: string; label: string; yearHint: number; note: string }[];
  nodes: import('../../schema/types').RouteNode[];
  edges: import('../../schema/types').RouteEdge[];
  borderRules: BorderRule[];
  residuals: string[];
};
