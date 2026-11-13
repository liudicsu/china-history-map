/**
 * TR-84 阅读层：都城显示用时称；辽上京临潢府的显示年窗在此覆盖，不改 capitals.yaml。
 * 数据里已是时称的（汴梁、会宁府、临安府等）原样使用；只有今名的在此映射。
 * 960 年开封：后周与北宋各一点，显示层只留北宋（后周同年结束）。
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
  aliveInYear,
  type TerritoryIndex,
} from './territory';

export { LATER_ZHOU_KAIFENG_ID, LIAO_SHANGJING_ID };

/** 按都城 id 的时称。优先于按今名的兜底映射。 */
export const CAPITAL_PERIOD_NAMES: Readonly<Record<string, string>> = {
  'capital:chu-ma-changsha': '潭州',
  'capital:dali-dali': '太和城',
  'capital:former-shu-chengdu': '成都府',
  'capital:jingnan-jiangling': '江陵府',
  'capital:khitan-liao-lindong': '上京临潢府',
  'capital:later-dali-dali': '太和城',
  'capital:later-zhou-kaifeng': '开封府',
  'capital:northern-han-taiyuan': '太原府',
  'capital:southern-han-guangzhou': '兴王府',
  'capital:southern-tang-nanjing': '江宁府',
  'capital:western-xia-yinchuan': '兴庆府',
  'capital:wu-yang-nanjing': '江宁府',
  'capital:wu-yang-yangzhou': '扬州',
  'capital:wuyue-hangzhou': '西府杭州',
};

/** 仅当 id 未列入上表时，按数据里的今名兜底。 */
const MODERN_NAME_TO_PERIOD: Readonly<Record<string, string>> = {
  林东镇: '上京临潢府',
  銀川市: '兴庆府',
  银川市: '兴庆府',
  大理市: '太和城',
  開封市: '开封府',
  开封市: '开封府',
  广州市: '兴王府',
  南京市: '江宁府',
  杭州市: '西府杭州',
  长沙市: '潭州',
  成都市: '成都府',
  太原市: '太原府',
  江陵县: '江陵府',
  扬州市: '扬州',
};

export interface CapitalRecord {
  id: string;
  regimeId: string;
  name: string;
  from: number;
  to: number;
  lng?: number;
  lat?: number;
}

export function displayCapitalName(capital: Pick<CapitalRecord, 'id' | 'name'>): string {
  const byId = CAPITAL_PERIOD_NAMES[capital.id];
  if (byId !== undefined) return byId;
  const byName = MODERN_NAME_TO_PERIOD[capital.name];
  if (byName !== undefined) return byName;
  return capital.name;
}

export function isCapitalShownInYear(capital: CapitalRecord, year: number): boolean {
  if (capital.id === LIAO_SHANGJING_ID) {
    return year >= LIAO_SHANGJING_DISPLAY_FROM && year < LIAO_SHANGJING_DISPLAY_UNTIL;
  }
  if (!aliveInYear(capital.from, capital.to, year)) return false;
  if (year === 960 && capital.id === LATER_ZHOU_KAIFENG_ID) return false;
  return true;
}

export interface VisibleCapital {
  id: string;
  regimeId: string;
  name: string;
  lng: number;
  lat: number;
}

/** 本年应画出的都城点（已滤 960 后周开封）；无坐标的不进地图注记。 */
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
