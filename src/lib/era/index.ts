import type { Claim, Confidence, EraSpan, EraYear, YearLabel } from '../../../schema/types';
import { formatJdn } from './calendar';
import { formatYear, ganzhi, parseOrdinalCn } from './year';

export interface EraRegime {
  id: string;
  name: string;
  nameTrad: string;
  ddbcDynastyId: number | null;
  /** All mapped DDBC dynasty ids when several merge into one regime. */
  ddbcDynastyIds?: number[];
  selfName?: { name: string; from: number; to: number }[];
}

export interface EraRuler {
  id: string;
  regimeId: string;
  name: string;
  nameTrad: string;
  altNames: string[];
  ddbcEmperorId: number | null;
}

export interface EraNameRecord {
  nameTrad: string;
  altNames: string[];
}

export interface EraYearClaims {
  eraId: string;
  ordinal: number;
  y: number;
  claims: Claim[];
}

export interface ErasData {
  version: number;
  builtAt: string;
  source: { id: string; commit: string; sha256: string };
  regimes: EraRegime[];
  rulers: EraRuler[];
  eras: EraSpan[];
  eraNames: Record<string, EraNameRecord>;
  eraYears: EraYear[];
  eraYearClaims?: EraYearClaims[];
  eraAliases?: Record<string, string>;
}

export interface EraRef {
  eraId: string;
  regimeId: string;
  regime: string;
  name: string;
  ordinal: number;
}

export interface YearLabelOptions {
  focusRegimeId?: string;
  policy?: 'tongjian' | 'shiji' | 'all';
  policyMain?: string[];
}

export interface TraditionalMatch {
  y: number;
  era: EraRef;
}

export type ParseYearInputResult = { y: number; candidates?: EraRef[] } | { error: string };

export interface EraIndex {
  getEra(eraId: string): EraSpan | undefined;
  getYearLabels(y: number, opts?: YearLabelOptions): YearLabel;
  getEraYearClaims(eraId: string, ordinal: number): Claim[];
  parseTraditional(s: string): TraditionalMatch[];
  parseYearInput(s: string): ParseYearInputResult;
}

function wrapYear(year: number): year is number {
  return Number.isInteger(year) && year !== 0;
}

function unique(values: string[]): string[] {
  return [...new Set(values.filter((value) => value.length > 0))];
}

export function selfNameAt(regime: EraRegime, year: number | undefined): string | undefined {
  if (year === undefined || !regime.selfName) return undefined;
  for (let index = 0; index < regime.selfName.length; index += 1) {
    const segment = regime.selfName[index]!;
    if (year < segment.from) continue;
    // Only the last segment's end year is included; earlier segments yield to the next one.
    const within = index === regime.selfName.length - 1 ? year <= segment.to : year < segment.to;
    if (within) return segment.name;
  }
  return undefined;
}

function eraSourceId(eraId: string): string {
  for (const prefix of ['era:local-', 'era:x-']) {
    if (eraId.startsWith(prefix)) return eraId.slice(prefix.length);
  }
  return 'ddbc-time';
}

function monthsStart(months: string): string {
  const index = months.indexOf('–');
  return index === -1 ? months : months.slice(0, index);
}

function monthsEnd(months: string): string {
  const index = months.lastIndexOf('–');
  return index === -1 ? months : months.slice(index + 1);
}

function dedupeMonthsRange(months: string): string {
  const start = monthsStart(months);
  const end = monthsEnd(months);
  return start === end ? start : months;
}

interface MergedRange {
  startJdn: number;
  endJdn: number;
  firstMonths?: string;
  lastMonths?: string;
  sources: number;
}

function mergeEntries(
  entries: { eraYear: EraYear; entry: YearLabel['entries'][number] }[],
): YearLabel['entries'] {
  const merged: YearLabel['entries'] = [];
  const positions = new Map<string, number>();
  const rulers = new Map<number, string[]>();
  const ranges = new Map<number, MergedRange>();

  for (const { eraYear, entry } of entries) {
    const key = `${entry.regimeId}\u0000${entry.label}`;
    const existing = positions.get(key);
    if (existing === undefined) {
      const position = merged.length;
      positions.set(key, position);
      merged.push({ ...entry });
      rulers.set(position, entry.ruler ? [entry.ruler] : []);
      ranges.set(position, {
        startJdn: eraYear.startJdn,
        endJdn: eraYear.endJdn,
        firstMonths: entry.months,
        lastMonths: entry.months,
        sources: 1,
      });
      continue;
    }

    const target = merged[existing]!;
    const range = ranges.get(existing)!;
    range.sources += 1;
    range.startJdn = Math.min(range.startJdn, eraYear.startJdn);
    range.endJdn = Math.max(range.endJdn, eraYear.endJdn);
    range.lastMonths = entry.months;
    if (entry.ruler) {
      const list = rulers.get(existing) ?? [];
      list.push(entry.ruler);
      rulers.set(existing, list);
    }
    target.primary = target.primary || entry.primary;
  }

  for (let position = 0; position < merged.length; position += 1) {
    const entry = merged[position]!;
    const range = ranges.get(position)!;
    if (range.sources < 2) continue;

    const names = unique(rulers.get(position) ?? []);
    if (names.length > 0) entry.ruler = names.join('、');
    else delete entry.ruler;

    entry.startDate = formatJdn(range.startJdn);
    entry.endDate = formatJdn(range.endJdn);
    if (range.firstMonths !== undefined && range.lastMonths !== undefined) {
      const months = dedupeMonthsRange(
        `${monthsStart(range.firstMonths)}–${monthsEnd(range.lastMonths)}`,
      );
      if (months === '正月–十二月') delete entry.months;
      else entry.months = months;
    } else {
      delete entry.months;
    }
  }

  return merged;
}

export function createEraIndex(data: ErasData): EraIndex {
  const eras = new Map<string, EraSpan>();
  const regimes = new Map<string, EraRegime>();
  const rulers = new Map<string, EraRuler>();
  const years = new Map<number, EraYear[]>();
  const namesByEra = new Map<string, string[]>();
  const claimsByEraYear = new Map<string, Claim[]>();
  const eraAliases = new Map<string, string>(Object.entries(data.eraAliases ?? {}));

  const resolveEraId = (eraId: string): string => eraAliases.get(eraId) ?? eraId;
  const getEra = (eraId: string): EraSpan | undefined => eras.get(resolveEraId(eraId));

  for (const regime of data.regimes) regimes.set(regime.id, regime);
  for (const ruler of data.rulers) rulers.set(ruler.id, ruler);

  for (const era of data.eras) {
    eras.set(era.id, era);
    const nameRecord = data.eraNames[era.id];
    const names = [era.name, nameRecord?.nameTrad ?? '', ...(nameRecord?.altNames ?? [])];

    if (era.kind === 'regnal') {
      const ruler = rulers.get(era.rulerId);
      if (ruler) names.push(ruler.name, ruler.nameTrad, ...ruler.altNames);
    }

    namesByEra.set(era.id, unique(names));
  }

  for (const [alias, eraId] of eraAliases) {
    const names = namesByEra.get(eraId);
    if (names) namesByEra.set(alias, names);
  }

  for (const eraYear of data.eraYears) {
    const list = years.get(eraYear.y) ?? [];
    list.push(eraYear);
    years.set(eraYear.y, list);
  }

  for (const eraYearClaim of data.eraYearClaims ?? []) {
    const key = `${eraYearClaim.eraId}:${eraYearClaim.ordinal}`;
    const list = claimsByEraYear.get(key) ?? [];
    list.push(...eraYearClaim.claims);
    claimsByEraYear.set(key, list);
  }

  function entryFor(eraYear: EraYear, primaryRegimeId: string | undefined) {
    const era = getEra(eraYear.eraId);
    if (!era) return null;

    const regime = regimes.get(era.regimeId);
    const ruler = rulers.get(era.rulerId);
    const isRegnal = era.kind === 'regnal';

    return {
      regimeId: era.regimeId,
      regime: regime ? (selfNameAt(regime, eraYear.y) ?? regime.name) : era.regimeId,
      ...(ruler ? { ruler: ruler.name } : {}),
      era: isRegnal ? null : era.name,
      ordinal: eraYear.ordinal,
      label: eraYear.label,
      ...(eraYear.monthsLabel ? { months: eraYear.monthsLabel } : {}),
      startDate: formatJdn(eraYear.startJdn),
      endDate: formatJdn(eraYear.endJdn),
      primary: eraYear.primary && era.regimeId === primaryRegimeId,
      ...(era.followsEraOf ? { followsEraOf: era.followsEraOf } : {}),
      ...(era.retroactive !== undefined ? { retroactive: era.retroactive } : {}),
      confidence: era.confidence as Confidence,
      source: eraSourceId(era.id),
    };
  }

  function getYearLabels(year: number, opts: YearLabelOptions = {}): YearLabel {
    if (!wrapYear(year)) throw new Error('历史纪年没有 0 年');
    const candidates = [...(years.get(year) ?? [])];

    const policyOrder = new Map<string, number>();
    if (opts.focusRegimeId) policyOrder.set(opts.focusRegimeId, 0);
    for (const regimeId of opts.policyMain ?? []) {
      if (!policyOrder.has(regimeId)) policyOrder.set(regimeId, policyOrder.size);
    }

    const regimeRank = (eraId: string, displayOrder: number): number => {
      const era = getEra(eraId);
      const policyRank = era ? policyOrder.get(era.regimeId) : undefined;
      if (policyRank !== undefined) return policyRank;
      return 1000 + displayOrder;
    };

    const regimeDisplayOrder = new Map<string, number>();
    for (const eraYear of candidates) {
      const era = getEra(eraYear.eraId);
      if (!era) continue;
      const current = regimeDisplayOrder.get(era.regimeId);
      if (current === undefined || eraYear.displayOrder < current) {
        regimeDisplayOrder.set(era.regimeId, eraYear.displayOrder);
      }
    }

    candidates.sort((a, b) => {
      const eraA = getEra(a.eraId);
      const eraB = getEra(b.eraId);
      const rankA = regimeRank(
        a.eraId,
        eraA ? (regimeDisplayOrder.get(eraA.regimeId) ?? a.displayOrder) : a.displayOrder,
      );
      const rankB = regimeRank(
        b.eraId,
        eraB ? (regimeDisplayOrder.get(eraB.regimeId) ?? b.displayOrder) : b.displayOrder,
      );
      if (rankA !== rankB) return rankA - rankB;

      const regimeA = eraA?.regimeId ?? '';
      const regimeB = eraB?.regimeId ?? '';
      if (regimeA !== regimeB) {
        const orderA = regimeDisplayOrder.get(regimeA) ?? a.displayOrder;
        const orderB = regimeDisplayOrder.get(regimeB) ?? b.displayOrder;
        if (orderA !== orderB) return orderA - orderB;
        return regimeA < regimeB ? -1 : 1;
      }

      if (a.startJdn !== b.startJdn) return a.startJdn - b.startJdn;
      return a.eraId < b.eraId ? -1 : a.eraId > b.eraId ? 1 : 0;
    });

    const first = candidates[0];
    const firstEra = first ? getEra(first.eraId) : undefined;
    const primaryRegimeId = firstEra?.regimeId;

    const entries = candidates
      .map((eraYear) => ({ eraYear, entry: entryFor(eraYear, primaryRegimeId) }))
      .filter(
        (
          item,
        ): item is {
          eraYear: EraYear;
          entry: NonNullable<ReturnType<typeof entryFor>>;
        } => item.entry !== null,
      );

    return {
      y: year,
      yLabel: formatYear(year),
      ganzhi: ganzhi(year),
      approx: year < -841,
      entries: mergeEntries(entries),
    };
  }

  function getEraYearClaims(eraId: string, ordinal: number): Claim[] {
    return [...(claimsByEraYear.get(`${resolveEraId(eraId)}:${ordinal}`) ?? [])];
  }

  function parseInside(body: string, regimeFilter?: string): TraditionalMatch[] {
    const matches: TraditionalMatch[] = [];

    for (const era of data.eras) {
      if (regimeFilter && era.regimeId !== regimeFilter) continue;
      const names = namesByEra.get(era.id) ?? [];
      for (const name of names) {
        if (!body.startsWith(name)) continue;
        const ordinal = parseOrdinalCn(body.slice(name.length));
        if (ordinal === null) continue;
        const matchesForEra = data.eraYears.filter(
          (eraYear) => eraYear.eraId === era.id && eraYear.ordinal === ordinal,
        );
        for (const eraYear of matchesForEra) {
          const regime = regimes.get(era.regimeId);
          matches.push({
            y: eraYear.y,
            era: {
              eraId: era.id,
              regimeId: era.regimeId,
              regime: regime ? (selfNameAt(regime, eraYear.y) ?? regime.name) : era.regimeId,
              name: era.name,
              ordinal,
            },
          });
        }
      }
    }

    return matches;
  }

  function parseTraditional(text: string): TraditionalMatch[] {
    const value = text.trim();
    if (!value.endsWith('年')) return [];
    const withoutYear = value.slice(0, -1);
    if (withoutYear.length === 0) return [];

    const matches: TraditionalMatch[] = [...parseInside(withoutYear)];

    const prefixes = data.regimes
      .flatMap((regime) =>
        [
          regime.name,
          regime.nameTrad,
          ...(regime.selfName ?? []).map((segment) => segment.name),
        ].map((name) => ({ name, regimeId: regime.id })),
      )
      .filter(({ name }) => name.length > 0 && withoutYear.startsWith(name))
      .sort((a, b) => b.name.length - a.name.length);

    for (const prefix of prefixes) {
      matches.push(...parseInside(withoutYear.slice(prefix.name.length), prefix.regimeId));
    }

    const seen = new Set<string>();
    const deduped = matches.filter((match) => {
      const key = `${match.era.eraId}:${match.y}:${match.era.ordinal}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    deduped.sort((a, b) => a.y - b.y || a.era.eraId.localeCompare(b.era.eraId));
    return deduped;
  }

  function parseYearInput(text: string): ParseYearInputResult {
    const value = text.trim();
    if (value.length === 0) return { error: '无法识别的年份' };

    const numeric = /^(公元前|前|BC|bc)?\s*(-?\d+)\s*年?$/.exec(value);
    if (numeric) {
      const prefix = numeric[1];
      const digits = numeric[2] ?? '';
      let year = Number(digits);
      if (!Number.isInteger(year)) return { error: '无法识别的年份' };
      if (prefix) year = -Math.abs(year);
      if (year === 0) return { error: '历史纪年没有 0 年' };
      return { y: year };
    }

    const matches = parseTraditional(value);
    if (matches.length === 0) return { error: '无法识别的年份' };
    if (matches.length === 1) return { y: matches[0]!.y };
    return { y: matches[0]!.y, candidates: matches.map((match) => match.era) };
  }

  return { getEra, getYearLabels, getEraYearClaims, parseTraditional, parseYearInput };
}

let currentIndex: EraIndex | undefined;

export function setEraData(data: ErasData): void {
  currentIndex = createEraIndex(data);
}

function requireIndex(): EraIndex {
  if (!currentIndex) throw new Error('尚未调用 setEraData 加载纪年数据');
  return currentIndex;
}

export function getYearLabels(year: number, opts?: YearLabelOptions): YearLabel {
  return requireIndex().getYearLabels(year, opts);
}

export function getEraYearClaims(eraId: string, ordinal: number): Claim[] {
  return requireIndex().getEraYearClaims(eraId, ordinal);
}

export function parseTraditional(text: string): TraditionalMatch[] {
  return requireIndex().parseTraditional(text);
}

export function parseYearInput(text: string): ParseYearInputResult {
  return requireIndex().parseYearInput(text);
}
