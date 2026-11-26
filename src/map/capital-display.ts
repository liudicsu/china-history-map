/**
 * 都城点阅读层。
 * TR-95 起 capitals.yaml 的 name 即当时称呼（正史出处见各条 sources；今市县名只在 note / modernName），
 * 显示层不再按 id / 今名做覆盖映射，直接用数据 name。
 * TR-96：窗跨改名的按时称拆成两条（辽皇都 / 上京临潢府、楚潭州 / 长沙府），仍直接用数据 name。
 * 同一年如何取舍：
 *   - 同城换代当年只画变动后政权的点（960 后周开封 → 北宋），见 territory.ts SAME_CITY_HANDOVER_HIDDEN；
 *   - 同政权迁都 / 改称交接年（两窗只在 from/to 相接的那一年重叠）只画变动后的一条，见
 *     territory.ts sameRegimeSupersededCapitalIds。依据 DESIGN「该年显示变动后状态」。
 *   - TR-111：同一政权长期并存的都城（两窗交叉多年）同时画出，不再只留起始较晚的一条。
 *   - TR-120：都城 yaml 起止仍按史源闭合登记；若该年都城仍在显示窗内，但所在已绘陆面
 *     已全部改属其他政权（陆面入境年表半开 [from, to)），则该年不画该点。缺面不因此隐藏。
 * 悬停 / 点击都城点显示「今址近似」与今地名（capitalHoverLines）。
 * TR-127：1211–1213 年金中都点仍画出时，悬停补一行说明路级首次失守改画面不等于本城已陷。
 *
 * 辽上京：yaml to=938 来自 Wikidata Q4958 P36 限定 P582=938，与《辽史·地理志》上京为都不合。
 * 牵头方要求按史籍把显示窗收到 1120 年城降；改 yaml 的 to 会与文件头「按 Wikidata P580/P582 对年」
 * 的规则冲突，且须同步 907-1279.yaml 登记窗、places.yaml 名称时段，故不改 yaml。
 * 依据（仓库已冻结页，牵头方补纳此条都城显示窗，非新编引文）：
 *   《辽史》卷37 地理志一（wikisource@1520316）：「太宗以皇都為上京」；
 *   「上京臨潢府……神冊三年城之，名曰皇都。天顯十三年，更名上京，府曰臨潢。」
 *   《金史》卷2 太祖纪（wikisource@7906448）天辅四年：「克其外城，留守撻不野以城降」。
 * 显示：918–937「皇都」（capital:khitan-liao-huangdu，yaml 原窗），938–1119「上京临潢府」，
 * 1120 年及以后不画。坐标、低置信仍用 yaml。
 */
import {
  LATER_ZHOU_KAIFENG_ID,
  LIAO_SHANGJING_DISPLAY_FROM,
  LIAO_SHANGJING_DISPLAY_UNTIL,
  LIAO_SHANGJING_ID,
  capitalDisplayAlive,
  hiddenCapitalIds,
  type TerritoryIndex,
} from './territory';

export { LATER_ZHOU_KAIFENG_ID, LIAO_SHANGJING_ID };
export { LIAO_SHANGJING_DISPLAY_FROM, LIAO_SHANGJING_DISPLAY_UNTIL };

export interface CapitalRecord {
  id: string;
  regimeId: string;
  name: string;
  from: number;
  to: number;
  lng?: number;
  lat?: number;
  modernName?: string;
}

/** 显示名即数据 name（TR-95：capitals.yaml 已是时称）。 */
export function displayCapitalName(capital: Pick<CapitalRecord, 'id' | 'name'>): string {
  return capital.name;
}

/**
 * 本年是否画该都城点。先看显示窗（capitalDisplayAlive，含辽上京显示覆盖），
 * 再经 hiddenCapitalIds：同城换代、同政权交接年旧点，以及 TR-120
 * 「所在已绘陆面已改属」表 CAPITALS_HIDDEN_WHEN_SITE_REPAINTED。
 * peers 为全表，用于判定同政权同年多点；不传或为空时，交接年旧点无法判定，
 * 但换代隐藏与陆面改属表仍然适用（不是「不传 peers 就只按显示窗与同城换代判断」）。
 */
export function isCapitalShownInYear(
  capital: CapitalRecord,
  year: number,
  peers: readonly CapitalRecord[] = [],
): boolean {
  if (!capitalDisplayAlive(capital, year)) return false;
  const all = peers.some((peer) => peer.id === capital.id) ? peers : [...peers, capital];
  return !hiddenCapitalIds(year, all).includes(capital.id);
}

export interface VisibleCapital {
  id: string;
  regimeId: string;
  name: string;
  lng: number;
  lat: number;
  modernName?: string;
}

/** 本年应画出的都城点（已滤同城换代与迁都/改称交接年的旧点；长期并存都保留）；无坐标的不进地图注记。 */
export function visibleCapitals(index: TerritoryIndex, year: number): VisibleCapital[] {
  const hidden = new Set(hiddenCapitalIds(year, index.capitals));
  const out: VisibleCapital[] = [];
  for (const capital of index.capitals) {
    if (!capitalDisplayAlive(capital, year)) continue;
    if (hidden.has(capital.id)) continue;
    if (typeof capital.lng !== 'number' || typeof capital.lat !== 'number') continue;
    const item: VisibleCapital = {
      id: capital.id,
      regimeId: capital.regimeId,
      name: displayCapitalName(capital),
      lng: capital.lng,
      lat: capital.lat,
    };
    if (typeof capital.modernName === 'string') item.modernName = capital.modernName;
    out.push(item);
  }
  return out;
}

/** 坐标精度说明：都城点坐标一律为今址近似（confidence low，非当时城址实测）。 */
export const CAPITAL_COORD_NOTE = '今址近似';

/** 金中都 1211–1213：点下南京道借面已按路级首次失守改属，不代表本城已陷。 */
export const JIN_ZHONGDU_CIRCUIT_FACE_NOTE = '点下的南京道借面已按首次失守改属，不代表中都本城已陷';

export const JIN_ZHONGDU_CIRCUIT_FACE_NOTE_YEARS: readonly number[] = [1211, 1212, 1213];

/** 悬停 / 点击都城点时的说明行：时称、「今址近似」、今地名备注（有则显示）。 */
export function capitalHoverLines(
  capital: Pick<CapitalRecord, 'name' | 'modernName'> & { id?: string },
  year?: number,
): string[] {
  const lines = [capital.name];
  const modern = capital.modernName?.trim();
  lines.push(
    modern !== undefined && modern.length > 0
      ? `${CAPITAL_COORD_NOTE}（${modern}）`
      : CAPITAL_COORD_NOTE,
  );
  if (
    'id' in capital &&
    capital.id === 'capital:jin-zhongdu' &&
    year !== undefined &&
    JIN_ZHONGDU_CIRCUIT_FACE_NOTE_YEARS.includes(year)
  ) {
    lines.push(JIN_ZHONGDU_CIRCUIT_FACE_NOTE);
  }
  return lines;
}
