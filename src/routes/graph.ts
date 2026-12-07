import type { RouteGraphBundle } from './types';

const DEFAULT_URL = `${import.meta.env.BASE_URL}data/core/route-graph.json`;

export async function loadRouteGraph(url: string = DEFAULT_URL): Promise<RouteGraphBundle> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`route-graph fetch ${res.status}`);
  return (await res.json()) as RouteGraphBundle;
}

/** Resolve Chinese place labels used in accept cases to stable node ids. */
export const PLACE_ALIASES: Record<string, string> = {
  开封: 'node:kaifeng',
  杭州: 'node:hangzhou',
  临安: 'node:linan',
  中都: 'node:zhongdu',
  泗州: 'node:sizhou',
  盱眙: 'node:xuyi',
  扬州: 'node:yangzhou',
  京口: 'node:jingkou',
  长安: 'node:changan',
  京兆府: 'node:changan',
  成都: 'node:chengdu',
  剑门关: 'node:jianmen',
  'node:kaifeng': 'node:kaifeng',
  'node:hangzhou': 'node:hangzhou',
  'node:linan': 'node:linan',
  'node:zhongdu': 'node:zhongdu',
  'node:sizhou': 'node:sizhou',
  'node:xuyi': 'node:xuyi',
  'node:yangzhou': 'node:yangzhou',
  'node:jingkou': 'node:jingkou',
  'node:changan': 'node:changan',
  'node:chengdu': 'node:chengdu',
  'node:jianmen': 'node:jianmen',
};

export function resolvePlace(input: string): string {
  const t = input.trim();
  return PLACE_ALIASES[t] ?? t;
}
