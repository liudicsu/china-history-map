/**
 * 都城点阅读层。
 * TR-95 起 capitals.yaml 的 name 即当时称呼（正史出处见各条 sources；今市县名只在 note），
 * 显示层不再按 id / 今名做覆盖映射，直接用数据 name。
 * 同城换代当年只画变动后政权的点（960 后周开封 → 北宋、937 杨吴金陵 → 南唐），见 territory.ts
 * SAME_CITY_HANDOVER_HIDDEN。
 *
 * 辽上京：yaml to=938 来自 Wikidata Q4958 P36 限定 P582=938，与《辽史·地理志》上京为都不合。
 * 牵头方要求按史籍把显示窗收到 1120 年城降；改 yaml 的 to 会与文件头「按 Wikidata P580/P582 对年」
 * 的规则冲突，且须同步 907-1279.yaml 登记窗、places.yaml 名称时段，故不改 yaml。
 * 依据（仓库已冻结页，牵头方补纳此条都城显示窗，非新编引文）：
 *   《辽史》卷37 地理志一（wikisource@1520316）：「太宗以皇都為上京」；
 *   「上京臨潢府……神冊三年城之，名曰皇都。天顯十三年，更名上京，府曰臨潢。」
 *   《金史》卷2 太祖纪（wikisource@7906448）天辅四年：「克其外城，留守撻不野以城降」。
 * 显示：918–1119 年画出（时称「上京临潢府」），1120 年及以后不画。坐标、低置信仍用 yaml。
 */
import {
  LATER_ZHOU_KAIFENG_ID,
  LIAO_SHANGJING_DISPLAY_FROM,
  LIAO_SHANGJING_DISPLAY_UNTIL,
  LIAO_SHANGJING_ID,
  WU_YANG_JINLING_ID,
  aliveInYear,
  isCapitalHiddenByHandover,
  type TerritoryIndex,
} from './territory';

export { LATER_ZHOU_KAIFENG_ID, LIAO_SHANGJING_ID, WU_YANG_JINLING_ID };

export interface CapitalRecord {
  id: string;
  regimeId: string;
  name: string;
  from: number;
  to: number;
  lng?: number;
  lat?: number;
}

/** 显示名即数据 name（TR-95：capitals.yaml 已是时称）。 */
export function displayCapitalName(capital: Pick<CapitalRecord, 'id' | 'name'>): string {
  return capital.name;
}

export function isCapitalShownInYear(capital: CapitalRecord, year: number): boolean {
  if (capital.id === LIAO_SHANGJING_ID) {
    return year >= LIAO_SHANGJING_DISPLAY_FROM && year < LIAO_SHANGJING_DISPLAY_UNTIL;
  }
  if (!aliveInYear(capital.from, capital.to, year)) return false;
  if (isCapitalHiddenByHandover(capital.id, year)) return false;
  return true;
}

export interface VisibleCapital {
  id: string;
  regimeId: string;
  name: string;
  lng: number;
  lat: number;
}

/** 本年应画出的都城点（已滤同城换代当年的旧政权点）；无坐标的不进地图注记。 */
export function visibleCapitals(index: TerritoryIndex, year: number): VisibleCapital[] {
  const out: VisibleCapital[] = [];
  for (const capital of index.capitals) {
    if (!isCapitalShownInYear(capital, year)) continue;
    if (typeof capital.lng !== 'number' || typeof capital.lat !== 'number') continue;
    out.push({
      id: capital.id,
      regimeId: capital.regimeId,
      name: displayCapitalName(capital),
      lng: capital.lng,
      lat: capital.lat,
    });
  }
  return out;
}
