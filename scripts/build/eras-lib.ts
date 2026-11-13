import * as OpenCC from 'opencc-js';
import type { EraSpan, EraYear } from '../../schema/types';
import { jdnToDate } from '../../src/lib/era/calendar';
import type { EraNameRecord, EraRegime, EraRuler } from '../../src/lib/era';
import { fromAstro, ganzhi, ordinalCn } from '../../src/lib/era/year';

export { ordinalCn };

export interface EraMonthRow {
  monthId: number;
  eraId: number;
  /** Full era id string for rows that do not follow the `era:ddbc-<n>` convention (local add-era). */
  eraIdText?: string;
  eraName: string;
  eraAltNames?: string[];
  emperorId: number;
  emperorName: string;
  emperorAltNames?: string[];
  dynastyId: number;
  dynastyName: string;
  year: number;
  month: number;
  leap: boolean;
  monthNameTrad: string;
  first: number;
  last: number;
  ganzhi: string;
  startFrom: number;
  status: string;
}

export interface EraTables {
  regimes: EraRegime[];
  rulers: EraRuler[];
  eras: EraSpan[];
  eraYears: EraYear[];
  eraNames: Record<string, EraNameRecord>;
  droppedProlepsis: number;
  anchorGanzhiMismatch: number;
  warnings: string[];
  errors?: string[];
  /** DDBC dynasty ids that actually contributed rows, before snapshot metadata fills gaps. */
  presentDdbcDynastyIds?: Map<string, number[]>;
}

export interface BuildEraTablesOptions {
  simplify?: (nameTrad: string) => string;
  regimeIdForDynasty?: (dynastyId: number) => string;
  regimeMeta?: (
    regimeId: string,
  ) => { selfName?: EraRegime['selfName']; ddbcDynastyIds?: number[] } | undefined;
}

export interface AnchorResult {
  year: number;
  mismatch: boolean;
  usedGanzhiFallback: boolean;
  /** 实际用来比对的年干支：有正月取正月行，否则取首月行（一个纪年年跨两个干支年时二者可能不同）。 */
  ganzhi: string;
}

const defaultConverter = OpenCC.Converter({ from: 'tw', to: 'cn' });

export function restoreQian(
  nameTrad: string,
  converted: string,
  converter: (text: string) => string = defaultConverter,
): string {
  const source = [...nameTrad];
  const target = [...converted];
  const hasQian = source.includes('乾');
  if (!hasQian) return converted;

  if (source.length === target.length) {
    return target.map((character, index) => (source[index] === '乾' ? '乾' : character)).join('');
  }

  return source.map((character) => (character === '乾' ? '乾' : converter(character))).join('');
}

export function toSimplified(
  nameTrad: string,
  converter: (text: string) => string = defaultConverter,
): string {
  return restoreQian(nameTrad, converter(nameTrad), converter);
}

function simplifyFactory(options: BuildEraTablesOptions): (name: string) => string {
  const converter = defaultConverter;
  const cache = new Map<string, string>();
  return (name) => {
    const cached = cache.get(name);
    if (cached !== undefined) return cached;
    const converted = options.simplify ? options.simplify(name) : converter(name);
    const value = restoreQian(name, converted, options.simplify ?? converter);
    cache.set(name, value);
    return value;
  };
}

function byFirst(a: EraMonthRow, b: EraMonthRow): number {
  return (
    a.first - b.first || a.last - b.last || a.month - b.month || Number(a.leap) - Number(b.leap)
  );
}

function byLast(a: EraMonthRow, b: EraMonthRow): number {
  return (
    a.last - b.last || a.first - b.first || a.month - b.month || Number(a.leap) - Number(b.leap)
  );
}

export function dropProlepsis(rows: EraMonthRow[]): {
  rows: EraMonthRow[];
  dropped: number;
} {
  const live = rows.filter((row) => row.status !== 'P');
  return { rows: live, dropped: rows.length - live.length };
}

export function monthName(month: number, leap = false): string {
  const names = ['正', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二'];
  return `${leap ? '闰' : ''}${names[month - 1] ?? String(month)}月`;
}

const EARTHLY_BRANCHES = new Set([...'子丑寅卯辰巳午未申酉戌亥']);

export function monthLabel(row: Pick<EraMonthRow, 'month' | 'leap' | 'monthNameTrad'>): string {
  const name = (row.monthNameTrad ?? '').trim();
  if (name.length === 0) return monthName(row.month, row.leap);
  if (EARTHLY_BRANCHES.has(name)) return `建${name}月`;
  return `${toSimplified(name)}月`;
}

export function anchorYearForRows(rows: EraMonthRow[]): AnchorResult {
  const sorted = [...rows].sort(byFirst);
  const zheng = sorted.find((row) => row.month === 1 && !row.leap);

  if (zheng) {
    const year = fromAstro(jdnToDate(zheng.first).year);
    if (ganzhi(year) === zheng.ganzhi) {
      return { year, mismatch: false, usedGanzhiFallback: false, ganzhi: zheng.ganzhi };
    }
    // 正月 rule (DATA §5.1) and the DDBC year ganzhi disagree. In DDBC this only happens where
    // 正月 is not the 寅 month (王莽 丑正, 武周 and 唐肃宗 上元二年 子正): their 正月 begins in the
    // previous Julian year, while the conventional year number follows the ganzhi. Prefer the
    // adjacent year that matches the ganzhi and count the case so the build report lists it.
    const adjacent = [year - 1, year + 1].filter(
      (candidate) => candidate !== 0 && ganzhi(candidate) === zheng.ganzhi,
    );
    return {
      year: adjacent.length === 1 ? adjacent[0]! : year,
      mismatch: true,
      usedGanzhiFallback: adjacent.length === 1,
      ganzhi: zheng.ganzhi,
    };
  }

  const earliest = sorted[0];
  if (!earliest) throw new Error('空纪年行无法锚定');

  const base = fromAstro(jdnToDate(earliest.first).year);
  const candidates = [base - 1, base, base + 1].filter((year) => year !== 0);
  const matching = candidates.filter((year) => ganzhi(year) === earliest.ganzhi);

  if (matching.length === 1) {
    return {
      year: matching[0]!,
      mismatch: false,
      usedGanzhiFallback: true,
      ganzhi: earliest.ganzhi,
    };
  }

  return { year: base, mismatch: true, usedGanzhiFallback: true, ganzhi: earliest.ganzhi };
}

function dedupeMonthsRange(label: string): string {
  const index = label.lastIndexOf('–');
  if (index === -1) return label;
  const start = label.slice(0, label.indexOf('–'));
  const end = label.slice(index + 1);
  return start === end ? start : label;
}

export function monthsLabelForRows(rows: EraMonthRow[]): string | undefined {
  const sorted = [...rows].sort(byFirst);
  const first = sorted[0];
  const last = [...rows].sort(byLast).at(-1);
  if (!first || !last) return undefined;

  const allLongEnough = rows.every((row) => row.last - row.first + 1 >= 29);
  const nonLeapNames = new Set(
    rows
      .filter((row) => !row.leap)
      .map((row) => row.monthNameTrad || monthName(row.month, row.leap)),
  );
  const complete = first.startFrom === 1 && allLongEnough && nonLeapNames.size >= 12;

  if (complete) return undefined;
  return `${monthLabel(first)}–${monthLabel(last)}`;
}

function eraLabel(name: string, ordinal: number): string {
  return `${name}${ordinalCn(ordinal)}年`;
}

const eraYearLabelSuffixes = new WeakMap<EraYear, string>();

export function setEraYearLabelSuffix(eraYear: EraYear, suffix: string): void {
  eraYearLabelSuffixes.set(eraYear, suffix);
}

function trailingLabelSuffix(label: string): string | undefined {
  if (!label.endsWith('）')) return undefined;
  let depth = 0;
  for (let index = label.length - 1; index >= 0; index -= 1) {
    const char = label[index];
    if (char === '）') depth += 1;
    else if (char === '（') {
      depth -= 1;
      if (depth === 0) return label.slice(index + 1, -1);
    }
  }
  return undefined;
}

function regimeOrder(regimeId: string, ddbcOrder?: Map<string, number>): number {
  const ordered = ddbcOrder?.get(regimeId);
  if (ordered !== undefined) return ordered;
  const match = /^regime:ddbc-(\d+)$/.exec(regimeId);
  return match ? Number(match[1]) : 0;
}

export function recomputeEraYearLabels(eraYears: EraYear[], eras: EraSpan[]): void {
  const byId = new Map(eras.map((era) => [era.id, era]));
  for (const eraYear of eraYears) {
    const era = byId.get(eraYear.eraId);
    if (!era) continue;
    const suffix = eraYearLabelSuffixes.get(eraYear) ?? trailingLabelSuffix(eraYear.label);
    eraYear.label =
      suffix === undefined
        ? eraLabel(era.name, eraYear.ordinal)
        : `${eraLabel(era.name, eraYear.ordinal)}（${suffix}）`;
    if (eraYear.monthsLabel) eraYear.monthsLabel = dedupeMonthsRange(eraYear.monthsLabel);
  }
}

export function recomputePrimary(eraYears: EraYear[], eras: EraSpan[]): void {
  for (const eraYear of eraYears) eraYear.primary = false;

  // Group by the era's (possibly overridden) regime, not by displayOrder: a patch-era override
  // may move an era to another regime (e.g. DATA §5.1 殷 天德 out of 閩).
  const regimeOf = new Map(eras.map((era) => [era.id, era.regimeId]));
  const groups = new Map<string, EraYear[]>();
  for (const eraYear of eraYears) {
    const key = `${regimeOf.get(eraYear.eraId) ?? eraYear.eraId}:${eraYear.y}`;
    const group = groups.get(key) ?? [];
    group.push(eraYear);
    groups.set(key, group);
  }

  for (const group of groups.values()) {
    group.sort((a, b) => a.startJdn - b.startJdn || a.eraId.localeCompare(b.eraId));
    const winner = group.at(-1);
    if (winner) winner.primary = true;
  }
}

function spansOverlap(a: EraSpan, b: EraSpan): boolean {
  return a.startJdn <= b.endJdn && b.startJdn <= a.endJdn;
}

export function recomputeFollows(eras: EraSpan[], ddbcOrder?: Map<string, number>): void {
  for (const era of eras) delete era.followsEraOf;

  const groups = new Map<string, EraSpan[]>();
  for (const era of eras) {
    const group = groups.get(era.name) ?? [];
    group.push(era);
    groups.set(era.name, group);
  }

  for (const group of groups.values()) {
    const sorted = [...group].sort(
      (a, b) =>
        a.startJdn - b.startJdn ||
        regimeOrder(a.regimeId, ddbcOrder) - regimeOrder(b.regimeId, ddbcOrder) ||
        a.id.localeCompare(b.id),
    );
    const origin = sorted[0];
    if (!origin) continue;

    for (const era of sorted) {
      if (era.regimeId === origin.regimeId) continue;
      const candidates = sorted
        .filter(
          (candidate) =>
            candidate.id !== era.id &&
            candidate.regimeId !== era.regimeId &&
            candidate.startJdn <= era.startJdn &&
            spansOverlap(candidate, era),
        )
        .sort(
          (a, b) =>
            a.startJdn - b.startJdn ||
            regimeOrder(a.regimeId, ddbcOrder) - regimeOrder(b.regimeId, ddbcOrder) ||
            a.id.localeCompare(b.id),
        );
      const followerOf = candidates[0];
      if (followerOf) era.followsEraOf = followerOf.id;
    }
  }
}

export function buildEraTables(
  allRows: EraMonthRow[],
  options: BuildEraTablesOptions = {},
): EraTables {
  const { rows, dropped } = dropProlepsis(allRows);
  const simplify = simplifyFactory(options);
  const regimeIdForDynasty =
    options.regimeIdForDynasty ?? ((dynastyId: number) => `regime:ddbc-${dynastyId}`);

  const regimes = new Map<string, EraRegime>();
  const regimeDynastyIds = new Map<string, number[]>();
  const dynastyNames = new Map<number, string>();
  const rulers = new Map<number, EraRuler>();
  const eraAltNames = new Map<number, Set<string>>();
  const emperorAltNames = new Map<number, Set<string>>();
  const groups = new Map<number, EraMonthRow[]>();
  const warnings: string[] = [];
  const errors: string[] = [];
  const presentDdbcDynastyIds = new Map<string, number[]>();

  for (const row of rows) {
    const group = groups.get(row.eraId) ?? [];
    group.push(row);
    groups.set(row.eraId, group);

    const nameTrad = row.dynastyName;
    const name = simplify(nameTrad);
    const regimeId = regimeIdForDynasty(row.dynastyId);
    if (!dynastyNames.has(row.dynastyId)) dynastyNames.set(row.dynastyId, nameTrad);
    const dynastyIds = regimeDynastyIds.get(regimeId) ?? [];
    if (!dynastyIds.includes(row.dynastyId)) dynastyIds.push(row.dynastyId);
    regimeDynastyIds.set(regimeId, dynastyIds);
    if (!regimes.has(regimeId)) {
      regimes.set(regimeId, {
        id: regimeId,
        name,
        nameTrad,
        ddbcDynastyId: row.dynastyId,
      });
    }

    const emperorName = simplify(row.emperorName);
    const ruler = rulers.get(row.emperorId);
    if (!ruler) {
      rulers.set(row.emperorId, {
        id: `ruler:ddbc-${row.emperorId}`,
        regimeId: regimeIdForDynasty(row.dynastyId),
        name: emperorName,
        nameTrad: row.emperorName,
        altNames: [],
        ddbcEmperorId: row.emperorId,
      });
    }

    const altEraSet = eraAltNames.get(row.eraId) ?? new Set<string>();
    for (const alt of row.eraAltNames ?? []) {
      if (alt) altEraSet.add(simplify(alt));
    }
    eraAltNames.set(row.eraId, altEraSet);

    const altEmperorSet = emperorAltNames.get(row.emperorId) ?? new Set<string>();
    for (const alt of row.emperorAltNames ?? []) {
      if (alt) altEmperorSet.add(simplify(alt));
    }
    emperorAltNames.set(row.emperorId, altEmperorSet);
  }

  for (const [emperorId, altNames] of emperorAltNames) {
    const ruler = rulers.get(emperorId);
    if (ruler) ruler.altNames = [...altNames];
  }

  for (const [regimeId, regime] of regimes) {
    const meta = options.regimeMeta?.(regimeId);
    const snapshotIds = meta?.ddbcDynastyIds;
    const presentIds = regimeDynastyIds.get(regimeId) ?? [];
    presentDdbcDynastyIds.set(regimeId, [...presentIds]);
    const dynastyIds = snapshotIds ?? presentIds;
    if (dynastyIds.length > 1) regime.ddbcDynastyIds = [...dynastyIds];
    if (snapshotIds !== undefined && snapshotIds.length > 0) {
      // The snapshot order defines the primary dynasty, regardless of which era/dynasty row is
      // encountered first while folding several DDBC dynasties into one regime.
      const primary = snapshotIds[0]!;
      const primaryNameTrad = dynastyNames.get(primary);
      if (primaryNameTrad !== undefined) {
        regime.ddbcDynastyId = primary;
        regime.nameTrad = primaryNameTrad;
        regime.name = simplify(primaryNameTrad);
      } else {
        errors.push(
          `政权 ${regimeId} 的主 DDBC 政权 ${primary} 在构建结果中无月行（当前名称 ${regime.nameTrad}）`,
        );
      }
    }
    if (meta?.selfName !== undefined) regime.selfName = meta.selfName;
  }

  const eras: EraSpan[] = [];
  const eraYears: EraYear[] = [];
  const eraNames: Record<string, EraNameRecord> = {};
  let anchorGanzhiMismatch = 0;

  for (const [eraId, group] of groups) {
    const sorted = [...group].sort(byFirst);
    const first = sorted[0];
    if (!first) continue;

    const kind = first.eraName === '（無年號）' ? 'regnal' : 'nianhao';
    const eraNameTrad = first.eraName;
    const name = kind === 'regnal' ? simplify(first.emperorName) : simplify(eraNameTrad);
    const regimeId = regimeIdForDynasty(first.dynastyId);
    const rulerId = `ruler:ddbc-${first.emperorId}`;
    const id = `era:ddbc-${eraId}`;

    eraNames[id] = {
      nameTrad: eraNameTrad,
      altNames: [...(eraAltNames.get(eraId) ?? [])].filter((alt) => alt !== name),
    };

    const byYear = new Map<number, EraMonthRow[]>();
    for (const row of sorted) {
      const yearRows = byYear.get(row.year) ?? [];
      yearRows.push(row);
      byYear.set(row.year, yearRows);
    }

    let minAnchor: number | undefined;
    let maxAnchor: number | undefined;

    for (const [ordinal, yearRows] of byYear) {
      const anchor = anchorYearForRows(yearRows);
      if (anchor.mismatch) {
        anchorGanzhiMismatch += 1;
        // 打印实际比对的干支（正月行），不是该年首行：唐肃宗元年经 renumber-year 并入上元二年末的建戌、建亥月（辛丑），
        // 正月（建子月）行为壬寅，旧写法会误报「辛丑…取 762」。
        warnings.push(
          `${id} ${ordinal}年: 正月锚定与 DDBC 年干支 ${anchor.ganzhi} 不符，${
            anchor.usedGanzhiFallback ? `按干支取 ${anchor.year}` : `保留 ${anchor.year}`
          }`,
        );
      }

      minAnchor = minAnchor === undefined ? anchor.year : Math.min(minAnchor, anchor.year);
      maxAnchor = maxAnchor === undefined ? anchor.year : Math.max(maxAnchor, anchor.year);

      const earliest = [...yearRows].sort(byFirst)[0]!;
      const latest = [...yearRows].sort(byLast).at(-1)!;
      const monthsLabel = monthsLabelForRows(yearRows);

      eraYears.push({
        y: anchor.year,
        eraId: id,
        ordinal,
        label: eraLabel(name, ordinal),
        firstMonth: earliest.month,
        lastMonth: latest.month,
        ...(monthsLabel ? { monthsLabel } : {}),
        startJdn: earliest.first,
        endJdn: latest.last,
        primary: false,
        displayOrder: first.dynastyId,
      });
    }

    const earliest = sorted[0]!;
    const latest = [...sorted].sort(byLast).at(-1)!;

    eras.push({
      id,
      regimeId,
      rulerId,
      kind,
      name,
      startJdn: earliest.first,
      endJdn: latest.last,
      startYear: minAnchor ?? fromAstro(jdnToDate(earliest.first).year),
      startMonth: earliest.month,
      ...(earliest.leap ? { startLeap: true } : {}),
      endYear: maxAnchor ?? fromAstro(jdnToDate(latest.last).year),
      endMonth: latest.month,
      firstYearNumber: earliest.year,
      confidence: 'high',
      sources: [],
    });
  }

  recomputeEraYearLabels(eraYears, eras);
  const ddbcOrder = new Map<string, number>(
    [...regimes.values()].map((regime): [string, number] => [regime.id, regime.ddbcDynastyId ?? 0]),
  );
  recomputeFollows(eras, ddbcOrder);
  recomputePrimary(eraYears, eras);

  return {
    regimes: [...regimes.values()].sort((a, b) => (a.ddbcDynastyId ?? 0) - (b.ddbcDynastyId ?? 0)),
    rulers: [...rulers.values()].sort((a, b) => (a.ddbcEmperorId ?? 0) - (b.ddbcEmperorId ?? 0)),
    eras,
    eraYears,
    eraNames,
    droppedProlepsis: dropped,
    anchorGanzhiMismatch,
    warnings,
    errors,
    presentDdbcDynastyIds,
  };
}
