/**
 * TR-84 图例分组。已发布的 territory-hand.json 政权条目不含 labels.region，
 * 故在阅读层备份 907-1279.yaml 的 region，单测与 yaml 对账。
 * 周边：overseas（日本、高丽）、mobei 漠北部族、xiyu 西域（含喀喇汗等），
 * 以及阅读层例外表中的邻国/边缘政权（交阯/安南、古格）。
 * 蒙古/元虽为 region=mobei，但是中原需要补画的政权，仍留在「本年无疆域数据」。
 * 大理（后理）是计划补画的核心政权，不进「周边」。
 */
import {
  regimesWithoutTerritory,
  type RegimeWithoutTerritory,
  type TerritoryIndex,
} from './territory';

export const NEIGHBOR_LEGEND_REGIONS = ['overseas', 'mobei', 'xiyu'] as const;

/** 虽属 mobei，仍放「本年无疆域数据」。 */
export const NEIGHBOR_LEGEND_EXCLUDED_IDS: ReadonlySet<string> = new Set(['regime:mongol-yuan']);

/** yaml region 不是 overseas/mobei/xiyu，但阅读层改入「周边」：邻国交阯/安南、边缘政权古格。 */
export const NEIGHBOR_LEGEND_INCLUDED_IDS: ReadonlySet<string> = new Set([
  'regime:dai-viet',
  'regime:guge',
]);

export const REGIME_REGION: Readonly<Record<string, string>> = {
  'regime:tang': 'zhongyuan',
  'regime:later-liang': 'zhongyuan',
  'regime:later-tang': 'zhongyuan',
  'regime:later-jin': 'zhongyuan',
  'regime:later-han': 'zhongyuan',
  'regime:later-zhou': 'zhongyuan',
  'regime:wu-yang': 'jiangnan',
  'regime:southern-tang': 'jiangnan',
  'regime:wuyue': 'jiangnan',
  'regime:chu-ma': 'jiangnan',
  'regime:southern-han': 'lingnan',
  'regime:former-shu': 'sichuan',
  'regime:later-shu': 'sichuan',
  'regime:jingnan': 'jiangnan',
  'regime:northern-han': 'zhongyuan',
  'regime:min': 'jiangnan',
  'regime:yin-min': 'jiangnan',
  'regime:jin-hedong': 'zhongyuan',
  'regime:qi-fengxiang': 'zhongyuan',
  'regime:lulong': 'zhongyuan',
  'regime:jie-yan': 'zhongyuan',
  'regime:chengde': 'zhongyuan',
  'regime:yiwu': 'zhongyuan',
  'regime:qinghai': 'lingnan',
  'regime:qianzhou': 'jiangnan',
  'regime:shuofang': 'zhongyuan',
  'regime:dingnan': 'zhongyuan',
  'regime:guiyi-zhang': 'xiyu',
  'regime:jinshan': 'xiyu',
  'regime:guiyi': 'xiyu',
  'regime:qingyuan': 'jiangnan',
  'regime:wuping': 'jiangnan',
  'regime:bohai': 'dongbei',
  'regime:dongdan': 'dongbei',
  'regime:khitan-liao': 'dongbei',
  'regime:northern-liao': 'zhongyuan',
  'regime:xi': 'dongbei',
  'regime:northern-song': 'zhongyuan',
  'regime:southern-song': 'jiangnan',
  'regime:jin': 'dongbei',
  'regime:western-liao': 'xiyu',
  'regime:liu-qi': 'zhongyuan',
  'regime:zhang-chu': 'zhongyuan',
  'regime:wu-xi-shu': 'sichuan',
  'regime:western-xia': 'zhongyuan',
  'regime:guge': 'qingzang',
  'regime:gusiluo': 'qingzang',
  'regime:liugu': 'xiyu',
  'regime:ganzhou-uyghur': 'xiyu',
  'regime:gaochang-uyghur': 'xiyu',
  'regime:khotan': 'xiyu',
  'regime:jinghai': 'lingnan',
  'regime:ngo': 'lingnan',
  'regime:twelve-warlords': 'lingnan',
  'regime:dai-viet': 'lingnan',
  'regime:dachanghe': 'yungui',
  'regime:datianxing': 'yungui',
  'regime:dayining': 'yungui',
  'regime:dali': 'yungui',
  'regime:dazhongguo': 'yungui',
  'regime:later-dali': 'yungui',
  'regime:xingliao': 'dongbei',
  'regime:dabohai': 'dongbei',
  'regime:eastern-liao': 'dongbei',
  'regime:later-liao': 'dongbei',
  'regime:eastern-xia': 'dongbei',
  'regime:tatar': 'mobei',
  'regime:kereit': 'mobei',
  'regime:naiman': 'mobei',
  'regime:merkit': 'mobei',
  'regime:ongud': 'mobei',
  'regime:mongol-yuan': 'mobei',
  'regime:ming': 'zhongyuan',
  'regime:wang-xiaobo-li-shun': 'sichuan',
  'regime:wang-ze': 'zhongyuan',
  'regime:nong-zhigao': 'lingnan',
  'regime:fang-la': 'jiangnan',
  'regime:zhong-xiang': 'jiangnan',
  'regime:goryeo': 'overseas',
  'regime:japan': 'overseas',
  'regime:karakhanid': 'xiyu',
};

export function regimeLegendRegion(regime: {
  id: string;
  labels?: { region?: string };
}): string | undefined {
  return regime.labels?.region ?? REGIME_REGION[regime.id];
}

export function isNeighborLegendRegime(regime: {
  id: string;
  labels?: { region?: string };
}): boolean {
  if (NEIGHBOR_LEGEND_EXCLUDED_IDS.has(regime.id)) return false;
  if (NEIGHBOR_LEGEND_INCLUDED_IDS.has(regime.id)) return true;
  const region = regimeLegendRegion(regime);
  return region === 'overseas' || region === 'mobei' || region === 'xiyu';
}

export function legendWithoutTerritoryGroups(
  index: TerritoryIndex,
  year: number,
  nameOf?: (capital: { id: string; name: string }) => string,
): { neighbors: RegimeWithoutTerritory[]; missing: RegimeWithoutTerritory[] } {
  const without = regimesWithoutTerritory(index, year, nameOf);
  const byId = new Map(index.regimes.map((regime) => [regime.id, regime]));
  const neighbors: RegimeWithoutTerritory[] = [];
  const missing: RegimeWithoutTerritory[] = [];
  for (const item of without) {
    const regime = byId.get(item.regimeId) ?? { id: item.regimeId };
    if (isNeighborLegendRegime(regime)) neighbors.push(item);
    else missing.push(item);
  }
  return { neighbors, missing };
}
