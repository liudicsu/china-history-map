/**
 * TR-84 阅读层：都城显示用时称，不改 capitals.yaml 的坐标、窗口或几何。
 * 数据里已是时称的（汴梁、会宁府、临安府等）原样使用；只有今名的在此映射。
 * 960 年开封：后周与北宋各一点，显示层只留北宋（后周同年结束）。
 */
import { LATER_ZHOU_KAIFENG_ID, aliveInYear, type TerritoryIndex } from './territory';

export { LATER_ZHOU_KAIFENG_ID };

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
