/**
 * TR-122：907–1368 都城点「所在已绘陆面已改属则隐藏」空间审计。
 * 独立根据 yaml 显示窗、借面规则与 piece 几何计算应藏集合，再扣除
 * SITE_REPAINT_HIDE_EXCEPTIONS，最后与 CAPITALS_HIDDEN_WHEN_SITE_REPAINTED
 * 比对（漏藏 / 误藏）。不把 hiddenCapitalIds 或常量表当作应藏来源。
 */
import { booleanPointInPolygon, point } from '@turf/turf';
import { CAPITALS_HIDDEN_WHEN_SITE_REPAINTED, capitalDisplayAlive } from '../../src/map/territory';
import { ROOT_DIR } from './io';
import type { Issue } from './issues';
import {
  aliveIn,
  loadCapitals,
  loadRegimes,
  loadTerritoryPieces,
  type CapitalPoint,
  type PieceRecord,
} from './regimes';
import {
  allBorrowRules,
  borrowDonors,
  borrowScheduleByRegime,
  donorShownIn,
  regimeLives,
} from './territory-borrow';

export const AUDIT_YEAR_FROM = 907;
export const AUDIT_YEAR_TO = 1368;
export const HANGZHOU_PIECE_ID = 'piece:northern-song-tan-lz-hangzhou-1111';
export const LINAN_CAPITAL_ID = 'capital:southern-song-linan';
export const XIA_YINCHUAN_ID = 'capital:western-xia-yinchuan';
export const JIN_ZHONGDU_ID = 'capital:jin-zhongdu';
export const NANJING_CIRCUIT_PIECE_ID = 'piece:khitan-liao-tan-m051b-nanjing-1111';

/**
 * TR-127：路级首次失守、都城本城仍持的例外。
 * 审计仍先按 yaml 显示窗 + 借面规则 + piece 几何独立推出应藏年，再扣除本表。
 * 金中都 1211–1213：点下整块南京道借面 piece:khitan-liao-tan-m051b-nanjing-1111
 * 已按首次失守改属（金 to=1211 半开退出，元 from=1211），不等于中都本城已陷；
 * 本城至贞祐三年五月庚申（1215）才陷，冻结引文 jin14-fall / yuan1-fall。
 * 1214 南迁后同年只显示南京（开封府），几何规则仍应藏，不在此例外。
 */
export const SITE_REPAINT_HIDE_EXCEPTIONS: Readonly<Record<string, readonly number[]>> = {
  [JIN_ZHONGDU_ID]: [1211, 1212, 1213],
};

export function isSiteRepaintHideException(capitalId: string, year: number): boolean {
  return (SITE_REPAINT_HIDE_EXCEPTIONS[capitalId] ?? []).includes(year);
}

type Geom = GeoJSON.Polygon | GeoJSON.MultiPolygon;

export interface SiteOwner {
  pieceId: string;
  regimes: string[];
}

export interface HideCase {
  capitalId: string;
  name: string;
  regimeId: string;
  year: number;
  yamlFrom: number;
  yamlTo: number;
  siteOwners: SiteOwner[];
  siteRegimes: string[];
}

export interface UnexpectedHide extends HideCase {
  reason: 'not-display-alive' | 'site-unpainted' | 'site-has-self';
}

export interface YearFaceCheck {
  year: number;
  displayAlive: boolean;
  hangzhouOwners: string[];
  siteRegimes: string[];
  expectedHidden: boolean;
}

export interface ZhongduYearCheck {
  year: number;
  displayAlive: boolean;
  siteRegimes: string[];
  geometricHidden: boolean;
  expectedHidden: boolean;
}

export interface CapitalSiteRepaintAudit {
  yearFrom: number;
  yearTo: number;
  capitalCount: number;
  expected: HideCase[];
  missed: HideCase[];
  unexpected: UnexpectedHide[];
  tableCount: number;
  linan: Record<number, YearFaceCheck>;
  xia1226: {
    displayAlive: boolean;
    siteRegimes: string[];
    expectedHidden: boolean;
  };
  zhongdu: Record<number, ZhongduYearCheck>;
}

function windowApplies(
  sch: { years: number[]; windows: { from: number; to: number }[] },
  year: number,
): boolean {
  return sch.years.includes(year) || sch.windows.some((w) => w.from <= year && year <= w.to);
}

function paintedOwnership(
  year: number,
  pieces: readonly PieceRecord[],
  rules: ReturnType<typeof allBorrowRules>['rules'],
  lives: ReturnType<typeof regimeLives>,
): Map<string, string[]> {
  const owners = new Map<string, string[]>();
  const add = (pieceId: string, regimeId: string) => {
    const list = owners.get(pieceId);
    if (list) {
      if (!list.includes(regimeId)) list.push(regimeId);
    } else owners.set(pieceId, [regimeId]);
  };
  for (const piece of pieces) {
    const vf = piece.props.vf;
    const vt = piece.props.vt;
    if (typeof vf === 'number' && typeof vt === 'number' && aliveIn(vf, vt, year)) {
      add(String(piece.props.id), String(piece.props.regimeId));
    }
  }
  for (const rule of rules) {
    const active =
      (rule.years ?? []).includes(year) ||
      (rule.windows ?? []).some((w) => w.from <= year && year <= w.to);
    if (!active) continue;
    for (const [rid, sch] of borrowScheduleByRegime(rule, pieces, lives, [907, 1369])) {
      if (!windowApplies(sch, year)) continue;
      for (const donor of borrowDonors(pieces, rid, rule)) {
        if (donorShownIn(rule, donor, year)) add(String(donor.props.id), rid);
      }
    }
  }
  return owners;
}

function sitePiecesForCapitals(capitals: readonly CapitalPoint[], pieces: readonly PieceRecord[]) {
  const sitePieces: Record<string, string[]> = {};
  for (const capital of capitals) {
    if (typeof capital.lng !== 'number' || typeof capital.lat !== 'number') {
      sitePieces[capital.id] = [];
      continue;
    }
    const pt = point([capital.lng, capital.lat]);
    const hits: string[] = [];
    for (const piece of pieces) {
      const geom = piece.geometry as Geom | undefined;
      if (!geom || (geom.type !== 'Polygon' && geom.type !== 'MultiPolygon')) continue;
      try {
        if (booleanPointInPolygon(pt, geom as GeoJSON.Feature<Geom> | Geom)) {
          hits.push(String(piece.props.id));
        }
      } catch {
        /* 个别无效几何忽略，不把它当成已绘面 */
      }
    }
    sitePieces[capital.id] = hits;
  }
  return sitePieces;
}

function tableEntries(): { capitalId: string; year: number }[] {
  const out: { capitalId: string; year: number }[] = [];
  for (const [capitalId, years] of Object.entries(CAPITALS_HIDDEN_WHEN_SITE_REPAINTED)) {
    for (const year of years) out.push({ capitalId, year });
  }
  return out;
}

function caseKey(capitalId: string, year: number): string {
  return `${capitalId}|${year}`;
}

function siteView(
  capital: CapitalPoint,
  year: number,
  owners: Map<string, string[]>,
  sitePieces: Record<string, string[]>,
): Pick<HideCase, 'siteOwners' | 'siteRegimes'> {
  const siteOwners = (sitePieces[capital.id] ?? [])
    .map((pieceId) => ({ pieceId, regimes: owners.get(pieceId) ?? [] }))
    .filter((item) => item.regimes.length > 0);
  const siteRegimes = [...new Set(siteOwners.flatMap((item) => item.regimes))].sort();
  return { siteOwners, siteRegimes };
}

function toCase(
  capital: CapitalPoint,
  year: number,
  site: Pick<HideCase, 'siteOwners' | 'siteRegimes'>,
): HideCase {
  return {
    capitalId: capital.id,
    name: capital.name,
    regimeId: capital.regimeId,
    year,
    yamlFrom: capital.from,
    yamlTo: capital.to,
    siteOwners: site.siteOwners,
    siteRegimes: site.siteRegimes,
  };
}

export function auditCapitalSiteRepaint(rootDir: string = ROOT_DIR): CapitalSiteRepaintAudit {
  const pieces = loadTerritoryPieces(rootDir).items.map((item) => item.value);
  const rules = allBorrowRules(rootDir).rules;
  const lives = regimeLives(loadRegimes(rootDir).items.map((item) => item.value));
  const capitals = loadCapitals(rootDir).items.map((item) => item.value);
  const byId = new Map(capitals.map((capital) => [capital.id, capital]));
  const sitePieces = sitePiecesForCapitals(capitals, pieces);
  const ownershipByYear = new Map<number, Map<string, string[]>>();

  const geometric: HideCase[] = [];
  for (let year = AUDIT_YEAR_FROM; year <= AUDIT_YEAR_TO; year++) {
    const owners = paintedOwnership(year, pieces, rules, lives);
    ownershipByYear.set(year, owners);
    for (const capital of capitals) {
      if (!capitalDisplayAlive(capital, year)) continue;
      const site = siteView(capital, year, owners, sitePieces);
      const siteHasSelf = site.siteRegimes.includes(capital.regimeId);
      const siteHasOther = site.siteRegimes.some((regimeId) => regimeId !== capital.regimeId);
      if (siteHasOther && !siteHasSelf) geometric.push(toCase(capital, year, site));
    }
  }

  const geometricKeys = new Set(geometric.map((item) => caseKey(item.capitalId, item.year)));
  const expected = geometric.filter(
    (item) => !isSiteRepaintHideException(item.capitalId, item.year),
  );
  const expectedKeys = new Set(expected.map((item) => caseKey(item.capitalId, item.year)));
  const missed = expected.filter(
    (item) => !(CAPITALS_HIDDEN_WHEN_SITE_REPAINTED[item.capitalId] ?? []).includes(item.year),
  );
  const unexpected: UnexpectedHide[] = [];
  for (const { capitalId, year } of tableEntries()) {
    if (expectedKeys.has(caseKey(capitalId, year))) continue;
    const capital = byId.get(capitalId);
    const owners = ownershipByYear.get(year) ?? new Map();
    if (!capital) {
      unexpected.push({
        capitalId,
        name: '',
        regimeId: '',
        year,
        yamlFrom: 0,
        yamlTo: 0,
        siteOwners: [],
        siteRegimes: [],
        reason: 'not-display-alive',
      });
      continue;
    }
    const site = siteView(capital, year, owners, sitePieces);
    const reason: UnexpectedHide['reason'] = !capitalDisplayAlive(capital, year)
      ? 'not-display-alive'
      : site.siteRegimes.length === 0
        ? 'site-unpainted'
        : 'site-has-self';
    unexpected.push({ ...toCase(capital, year, site), reason });
  }

  const linanCapital = byId.get(LINAN_CAPITAL_ID);
  const linan: Record<number, YearFaceCheck> = {};
  for (const year of [1275, 1276, 1277]) {
    const owners = ownershipByYear.get(year) ?? new Map();
    const site = linanCapital
      ? siteView(linanCapital, year, owners, sitePieces)
      : { siteOwners: [], siteRegimes: [] };
    linan[year] = {
      year,
      displayAlive: linanCapital ? capitalDisplayAlive(linanCapital, year) : false,
      hangzhouOwners: owners.get(HANGZHOU_PIECE_ID) ?? [],
      siteRegimes: site.siteRegimes,
      expectedHidden: expectedKeys.has(caseKey(LINAN_CAPITAL_ID, year)),
    };
  }

  const xia = byId.get(XIA_YINCHUAN_ID);
  const owners1226 = ownershipByYear.get(1226) ?? new Map();
  const xiaSite = xia
    ? siteView(xia, 1226, owners1226, sitePieces)
    : { siteOwners: [], siteRegimes: [] };

  const zhongduCapital = byId.get(JIN_ZHONGDU_ID);
  const zhongdu: Record<number, ZhongduYearCheck> = {};
  for (const year of [1210, 1211, 1212, 1213, 1214]) {
    const owners = ownershipByYear.get(year) ?? new Map();
    const site = zhongduCapital
      ? siteView(zhongduCapital, year, owners, sitePieces)
      : { siteOwners: [], siteRegimes: [] };
    zhongdu[year] = {
      year,
      displayAlive: zhongduCapital ? capitalDisplayAlive(zhongduCapital, year) : false,
      siteRegimes: site.siteRegimes,
      geometricHidden: geometricKeys.has(caseKey(JIN_ZHONGDU_ID, year)),
      expectedHidden: expectedKeys.has(caseKey(JIN_ZHONGDU_ID, year)),
    };
  }

  return {
    yearFrom: AUDIT_YEAR_FROM,
    yearTo: AUDIT_YEAR_TO,
    capitalCount: capitals.length,
    expected,
    missed,
    unexpected,
    tableCount: tableEntries().length,
    linan,
    xia1226: {
      displayAlive: xia ? capitalDisplayAlive(xia, 1226) : false,
      siteRegimes: xiaSite.siteRegimes,
      expectedHidden: expectedKeys.has(caseKey(XIA_YINCHUAN_ID, 1226)),
    },
    zhongdu,
  };
}

function formatOwners(siteOwners: SiteOwner[]): string {
  if (siteOwners.length === 0) return '所在无绘面';
  return siteOwners.map((item) => `${item.pieceId}→${item.regimes.join('|')}`).join('; ');
}

export function auditIssues(result: CapitalSiteRepaintAudit): Issue[] {
  const issues: Issue[] = [];
  for (const item of result.missed) {
    issues.push({
      level: 'error',
      file: 'src/map/territory.ts',
      path: `CAPITALS_HIDDEN_WHEN_SITE_REPAINTED.${item.capitalId}`,
      message: `漏藏：${item.capitalId}（${item.name}）${item.year} 年所在已绘陆面已改属（${formatOwners(item.siteOwners)}），表中无该年`,
    });
  }
  for (const item of result.unexpected) {
    issues.push({
      level: 'error',
      file: 'src/map/territory.ts',
      path: `CAPITALS_HIDDEN_WHEN_SITE_REPAINTED.${item.capitalId}`,
      message: `误藏：${item.capitalId}${item.name ? `（${item.name}）` : ''} ${item.year} 年表中有，但按规则不应藏（${item.reason}；${formatOwners(item.siteOwners)}）`,
    });
  }
  return issues;
}
