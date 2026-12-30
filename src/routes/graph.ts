import type { RouteGraphBundle } from './types';

const DEFAULT_URL = `${import.meta.env.BASE_URL}data/core/route-graph.json`;

export async function loadRouteGraph(url: string = DEFAULT_URL): Promise<RouteGraphBundle> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`route-graph fetch ${res.status}`);
  return (await res.json()) as RouteGraphBundle;
}

/** Resolve Chinese place labels & URL slugs (DESIGN §3.9) used in accept cases to stable node ids. */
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
  kaifeng: 'node:kaifeng',
  hangzhou: 'node:hangzhou',
  linan: 'node:linan',
  zhongdu: 'node:zhongdu',
  sizhou: 'node:sizhou',
  xuyi: 'node:xuyi',
  yangzhou: 'node:yangzhou',
  jingkou: 'node:jingkou',
  changan: 'node:changan',
  chengdu: 'node:chengdu',
  jianmen: 'node:jianmen',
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

export const NODE_LABELS: Record<string, string> = {
  'node:kaifeng': '开封',
  'node:hangzhou': '杭州',
  'node:linan': '临安',
  'node:zhongdu': '中都',
  'node:sizhou': '泗州',
  'node:xuyi': '盱眙',
  'node:yangzhou': '扬州',
  'node:jingkou': '京口',
  'node:changan': '京兆府',
  'node:chengdu': '成都',
  'node:jianmen': '剑门关',
};

export function resolvePlace(input: string): string {
  const t = input.trim();
  return PLACE_ALIASES[t] ?? PLACE_ALIASES[t.toLowerCase()] ?? t;
}

export function formatPlaceLabel(input: string): string {
  const nodeId = resolvePlace(input);
  return NODE_LABELS[nodeId] ?? input.trim();
}
