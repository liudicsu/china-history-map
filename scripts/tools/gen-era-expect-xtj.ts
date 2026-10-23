import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as OpenCC from 'opencc-js';
import { parse as parseYaml } from 'yaml';
import { createEraIndex, selfNameAt, type EraRegime, type ErasData } from '../../src/lib/era';
import { parseOrdinalCn } from '../../src/lib/era/year';
import { isMain } from '../lib/cli';
import { ROOT_DIR } from '../lib/io';

const converter = OpenCC.Converter({ from: 'tw', to: 'cn' });

function restoreQian(source: string, converted: string): string {
  if (!source.includes('乾')) return converted;
  const sourceChars = [...source];
  const targetChars = [...converted];
  if (sourceChars.length === targetChars.length) {
    return targetChars
      .map((character, index) => (sourceChars[index] === '乾' ? '乾' : character))
      .join('');
  }
  return sourceChars
    .map((character) => (character === '乾' ? '乾' : converter(character)))
    .join('');
}

export function simplify(text: string): string {
  return restoreQian(text, converter(text)).replace(/甯/g, '宁');
}

const STEMS = '甲乙丙丁戊己庚辛壬癸';
const BRANCHES = '子丑寅卯辰巳午未申酉戌亥';

const SUIYANG = [
  ['阏逢', '焉逢', '阙逢'],
  ['旃蒙'],
  ['柔兆'],
  ['强圉', '彊圉'],
  ['著雍', '着雍'],
  ['屠维'],
  ['上章'],
  ['重光'],
  ['玄黓', '玄默'],
  ['昭阳'],
];

const SUIYIN = [
  ['困敦'],
  ['赤奋若', '赤备若', '赤奋苦'],
  ['摄提格'],
  ['单阏'],
  ['执徐'],
  ['大荒落'],
  ['敦牂'],
  ['协洽'],
  ['涒滩'],
  ['作噩', '作鄂'],
  ['阉茂', '淹茂', '掩茂'],
  ['大渊献'],
];

function alternation(groups: string[][]): string {
  return groups
    .flat()
    .sort((a, b) => b.length - a.length)
    .join('|');
}

const SUIYANG_PATTERN = alternation(SUIYANG);
const SUIYIN_PATTERN = alternation(SUIYIN);

interface SkipCaseIssue {
  page: string;
  heading: string;
  action: 'skip-case';
  reason: string;
}

interface DropAnnotationIssue {
  page: string;
  heading: string;
  action: 'drop-annotation';
  label: string;
  reason: string;
}

interface VariantIssue {
  action: 'variant';
  regime: string;
  textEra: string;
  dataEra: string;
  reason: string;
}

export type TextIssue = SkipCaseIssue | DropAnnotationIssue | VariantIssue;

// Known errors or variants in the wikisource text, reported in the PR. Every entry must match
// at least once while generating; otherwise the script exits 1 so the list cannot rot.
export const TEXT_ISSUES: readonly TextIssue[] = [
  {
    page: '卷033',
    heading: '真宗膺符稽古神功讓德文明武定章聖元孝皇帝大中祥符八年〈（遼開泰五年）〉',
    action: 'skip-case',
    reason:
      '卷首「起柔兆執徐七月」為丙辰（1016），括注遼開泰五年亦為1016，而標題作大中祥符八年（1015），文本自相矛盾，不收',
  },
  {
    page: '卷113',
    heading: '高宗受命中興全功至德聖神武文昭仁憲孝皇帝紹興四年〈（金天會十一年）〉',
    action: 'drop-annotation',
    label: '金天會十一年',
    reason: '紹興三年、四年括注都作金天會十一年，四年一條與卷首干支不合，不收該括注',
  },
  {
    action: 'variant',
    regime: '遼',
    textEra: '太康',
    dataEra: '大康',
    reason: '續通鑑括注作遼太康，DDBC 作大康',
  },
];

function stemBranchOfSuiyangSuiyin(suiyang: string, suiyin: string): string | null {
  const yangIndex = SUIYANG.findIndex((variants) => variants.includes(suiyang));
  const yinIndex = SUIYIN.findIndex((variants) => variants.includes(suiyin));
  if (yangIndex < 0 || yinIndex < 0) return null;
  return `${STEMS[yangIndex]}${BRANCHES[yinIndex]}`;
}

export function parseSuiyangSuiyin(text: string): string | null {
  const simple = simplify(text);
  const match = new RegExp(`(${SUIYANG_PATTERN})\\s*(${SUIYIN_PATTERN})`, 'u').exec(simple);
  if (!match) return null;
  return stemBranchOfSuiyangSuiyin(match[1] ?? '', match[2] ?? '');
}

const VOLUME_MARKER = /(?:宋|元)[紀纪]/u;

function parseHeaderLine(line: string): VolumeHeader | null {
  const jin = line.indexOf('盡');
  const beforeJin = jin >= 0 ? line.slice(0, jin) : line;
  const marker = VOLUME_MARKER.exec(beforeJin);
  let rest: string;
  if (marker) {
    rest = beforeJin.slice(marker.index + marker[0].length);
    const bracket = Math.max(rest.lastIndexOf('】'), rest.lastIndexOf('〈'));
    if (bracket >= 0) rest = rest.slice(bracket + 1);
  } else if (beforeJin.trimStart().startsWith('起')) {
    rest = beforeJin.trimStart();
  } else {
    return null;
  }
  const cleaned = rest.replace(/^[\s\u3000]+/u, '');
  const comma = cleaned.indexOf('，');
  const quote = (comma >= 0 ? cleaned.slice(0, comma) : cleaned).trim();
  const ganzhi = parseSuiyangSuiyin(quote);
  if (!ganzhi) return null;
  const section = marker ? (marker[0].startsWith('元') ? '元' : '宋') : undefined;
  return { ganzhi, quote, section };
}

export function ganzhiOfYear(year: number): string {
  const offset = year - 4;
  return `${STEMS[((offset % 10) + 10) % 10]}${BRANCHES[((offset % 12) + 12) % 12]}`;
}

function yearForGanzhi(ganzhi: string, lowerBound: number): number {
  let year = lowerBound;
  while (ganzhiOfYear(year) !== ganzhi) year += 1;
  return year;
}

export function resolveVolumeStart(ganzhi: string, lowerBound: number): number {
  return yearForGanzhi(ganzhi, lowerBound);
}

export interface AnnotationLabel {
  era: string;
  label: string;
  regime: string;
}

export interface ParsedHeading {
  era: string;
  ordinal: number;
  label: string;
  annotation: AnnotationLabel[];
}

export interface OpeningEraYear {
  era: string;
  ordinal: number;
  label: string;
}

interface HeadingParseError {
  reason: 'unparsed heading' | 'unknown era name';
}

function isHeadingParseError(value: ParsedHeading | HeadingParseError): value is HeadingParseError {
  return 'reason' in value;
}

function longestEraSuffix(text: string, eraNames: ReadonlySet<string>): string | null {
  let best: string | null = null;
  for (const name of eraNames) {
    if (name.length === 0) continue;
    if (text.endsWith(name) && (best === null || name.length > best.length)) best = name;
  }
  return best;
}

function parseNumber(text: string): number | null {
  return text === '元' ? 1 : parseOrdinalCn(text);
}

function parseAnnotation(text: string, eraNames: ReadonlySet<string>): AnnotationLabel[] {
  const cleaned = simplify(text).replace(/[〈〉（）()]/gu, '');
  const labels: AnnotationLabel[] = [];
  for (const rawPart of cleaned.split('，')) {
    const part = rawPart.trim();
    if (part.length === 0 || part.startsWith('蒙古')) continue;
    const match = /^(西辽|辽|金|元|宋|夏)(.*?)(元|[一二三四五六七八九十]+)年/u.exec(part);
    if (!match) continue;
    const prefix = match[1] ?? '';
    const body = match[2] ?? '';
    const numberText = match[3] ?? '';
    const era = longestEraSuffix(body, eraNames);
    if (!era) continue;
    const ordinal = parseNumber(numberText);
    if (ordinal === null) continue;
    labels.push({
      era,
      label: `${era}${numberText}年`,
      regime: prefix === '夏' ? '西夏' : prefix,
    });
  }
  return labels;
}

function parseHeadingDetail(
  line: string,
  eraNames: ReadonlySet<string>,
): ParsedHeading | HeadingParseError {
  const trimmed = line.trim();
  let main = trimmed;
  let annotation = '';
  if (trimmed.endsWith('〉')) {
    const start = trimmed.lastIndexOf('〈');
    if (start >= 0) {
      main = trimmed.slice(0, start);
      annotation = trimmed.slice(start + 1, -1);
    }
  }
  const simpleMain = simplify(main);
  if (!simpleMain.endsWith('年')) return { reason: 'unparsed heading' };
  const match = /^(.*?)(元|[一二三四五六七八九十]+)年$/u.exec(simpleMain);
  if (!match) return { reason: 'unparsed heading' };
  const body = match[1] ?? '';
  const numberText = match[2] ?? '';
  const ordinal = parseNumber(numberText);
  if (ordinal === null) return { reason: 'unparsed heading' };
  const era = longestEraSuffix(body, eraNames);
  if (!era) return { reason: 'unknown era name' };
  return {
    era,
    ordinal,
    label: `${era}${numberText}年`,
    annotation: parseAnnotation(annotation, eraNames),
  };
}

export function parseHeading(line: string, eraNames: ReadonlySet<string>): ParsedHeading | null {
  const result = parseHeadingDetail(line, eraNames);
  return isHeadingParseError(result) ? null : result;
}

export function parseOpeningEraYear(
  lines: readonly string[],
  eraNames: ReadonlySet<string>,
): OpeningEraYear | null {
  let headerIndex = -1;
  for (const [index, line] of lines.slice(0, 15).entries()) {
    if (parseHeaderLine(line)) {
      headerIndex = index;
      break;
    }
  }
  if (headerIndex < 0) return null;

  for (const line of lines.slice(headerIndex + 1)) {
    const trimmed = line.trim();
    const bracket = trimmed.indexOf('〈');
    const main = bracket >= 0 ? trimmed.slice(0, bracket) : trimmed;
    if (!main.endsWith('年')) continue;
    const match = /^(.*?)(元|[一二三四五六七八九十]+)年$/u.exec(simplify(main));
    if (!match) continue;
    const numberText = match[2] ?? '';
    const ordinal = parseNumber(numberText);
    if (ordinal === null) continue;
    const era = longestEraSuffix(match[1] ?? '', eraNames);
    if (!era) continue;
    return { era, ordinal, label: `${era}${numberText}年` };
  }
  return null;
}

const SONG_REGIMES = new Set(['北宋', '南宋', '宋']);

export const OPENING_MISMATCH_REASON = '卷首宋年号与干支推算年份不符';

export function matchesSongLabels(
  opening: OpeningEraYear,
  entries: readonly { regime: string; era: string | null; ordinal: number }[],
): boolean {
  return entries.some(
    (entry) =>
      SONG_REGIMES.has(entry.regime) &&
      entry.era !== null &&
      simplify(entry.era) === opening.era &&
      entry.ordinal === opening.ordinal,
  );
}

export type OpeningCheck =
  { status: 'match' } | { status: 'mismatch'; reason: string } | { status: 'unparsed' };

export function checkOpeningEraYear(
  opening: OpeningEraYear | null,
  entries: readonly { regime: string; era: string | null; ordinal: number }[],
): OpeningCheck {
  if (!opening) return { status: 'unparsed' };
  if (matchesSongLabels(opening, entries)) return { status: 'match' };
  return { status: 'mismatch', reason: OPENING_MISMATCH_REASON };
}

export function assignYears(
  headings: readonly { era: string; ordinal: number }[],
  yStart: number,
): number[] {
  const years: number[] = [];
  let previousEra: string | undefined;
  let previousOrdinal = 0;
  let previousYear = 0;
  for (const [index, heading] of headings.entries()) {
    let year: number;
    if (index === 0) {
      year = yStart;
    } else if (heading.era === previousEra) {
      year = previousYear + (heading.ordinal - previousOrdinal);
    } else {
      year = previousYear + 1;
    }
    years.push(year);
    previousEra = heading.era;
    previousOrdinal = heading.ordinal;
    previousYear = year;
  }
  return years;
}

interface WikisourcePage {
  name: string;
  wikisourceTitle: string;
  revid: number;
}

interface WikisourceBook {
  title: string;
  wikisourceTitle: string;
  pages: WikisourcePage[];
}

export interface EraLookup {
  names: Set<string>;
  eras: ErasData['eras'];
  regimes: Map<string, EraRegime>;
}

export function loadEraLookup(data: ErasData): EraLookup {
  const names = new Set<string>();
  for (const era of data.eras) names.add(simplify(era.name));
  const regimes = new Map<string, EraRegime>();
  for (const regime of data.regimes) regimes.set(regime.id, regime);
  return { names, eras: data.eras, regimes };
}

function regimeNames(regime: EraRegime): string[] {
  return [
    regime.name,
    regime.nameTrad,
    ...(regime.selfName ?? []).map((segment) => segment.name),
  ].map(simplify);
}

export function resolveRegime(
  prefix: string,
  eraName: string,
  year: number,
  lookup: EraLookup,
): string {
  const wanted = simplify(prefix);
  for (const era of lookup.eras) {
    if (simplify(era.name) !== eraName) continue;
    const regime = lookup.regimes.get(era.regimeId);
    if (!regime) continue;
    const names = regimeNames(regime);
    const matched =
      wanted === '宋'
        ? names.some((name) => name === '宋' || name === '北宋' || name === '南宋')
        : names.includes(wanted);
    if (!matched) continue;
    return selfNameAt(regime, year) ?? regime.name;
  }
  return prefix;
}

interface DerivedCase {
  id: string;
  y: number;
  auto: true;
  expect: {
    includes: (string | { label: string; regime: string })[];
    ganzhi?: string;
  };
  derivation: string;
  sources: {
    work: string;
    wikisourceTitle: string;
    textBasis: string;
    quote: string;
    bibliographyId: string;
  }[];
}

interface HeadingRow {
  page: WikisourcePage;
  y: number;
  ganzhi: string;
  labels: string[];
  passed: boolean;
}

interface SkippedRow {
  page?: WikisourcePage;
  quote: string;
  reason: string;
}

const DERIVATION =
  '续资治通鉴卷首「起…」岁阳岁阴给出起始年干支，按卷序定公元年；年标题给出年号年次（括注为辽/金/宋/元年号年次）；标签取简体（生成脚本 scripts/tools/gen-era-expect-xtj.ts）';

function pageOrder(name: string): number {
  const match = /(\d+)/u.exec(name);
  return match ? Number(match[1]) : Number.MAX_SAFE_INTEGER;
}

function readBook(): WikisourceBook {
  const path = resolve(ROOT_DIR, 'data-src/wikisource-books.yaml');
  const parsed = parseYaml(readFileSync(path, 'utf8')) as unknown;
  if (!Array.isArray(parsed)) throw new Error('wikisource-books.yaml 格式无效');
  const book = parsed.find(
    (item): item is WikisourceBook =>
      typeof item === 'object' &&
      item !== null &&
      (item as { title?: unknown }).title === '续资治通鉴',
  );
  if (!book) throw new Error('wikisource-books.yaml 缺少 续资治通鉴');
  return book;
}

function readEras(): ErasData {
  return JSON.parse(
    readFileSync(resolve(ROOT_DIR, 'public/data/eras/eras.json'), 'utf8'),
  ) as ErasData;
}

export interface VolumeHeader {
  ganzhi: string;
  quote: string;
  section?: '宋' | '元';
}

export function parseVolumeHeader(lines: readonly string[]): VolumeHeader | null {
  for (const line of lines.slice(0, 15)) {
    const header = parseHeaderLine(line);
    if (header) return header;
  }
  return null;
}

function isHeadingCandidate(line: string): boolean {
  const trimmed = line.trim();
  if (trimmed.endsWith('年')) return true;
  if (!trimmed.endsWith('〉')) return false;
  const start = trimmed.lastIndexOf('〈');
  return start > 0 && trimmed.slice(0, start).endsWith('年');
}

function checkExpect(testCase: DerivedCase, index: ReturnType<typeof createEraIndex>): boolean {
  const labels = index.getYearLabels(testCase.y);
  if (testCase.expect.ganzhi && labels.ganzhi !== testCase.expect.ganzhi) return false;
  for (const include of testCase.expect.includes) {
    if (typeof include === 'string') {
      if (!labels.entries.some((entry) => entry.label === include)) return false;
    } else if (
      !labels.entries.some(
        (entry) => entry.label === include.label && entry.regime === include.regime,
      )
    ) {
      return false;
    }
  }
  return true;
}

export const MIN_CASE_YEAR = 960;
export const MAX_CASE_YEAR = 1279;

export interface VolumeContext {
  page: string;
  wikisourceTitle: string;
  revid: number;
  header: VolumeHeader;
}

export interface VolumeHeading {
  heading: ParsedHeading;
  quote: string;
}

export interface VolumeCase {
  y: number;
  quote: string;
  testCase: DerivedCase;
}

export interface VolumeResult {
  cases: VolumeCase[];
  skipped: { quote: string; reason: string }[];
  appliedIssues: TextIssue[];
  lastYear?: number;
}

export function buildVolumeCases(
  context: VolumeContext,
  entries: readonly VolumeHeading[],
  yStart: number,
  regimeResolver: (prefix: string, era: string, year: number) => string,
  issues: readonly TextIssue[] = TEXT_ISSUES,
): VolumeResult {
  const years = assignYears(
    entries.map(({ heading }) => heading),
    yStart,
  );
  const cases: VolumeCase[] = [];
  const skipped: { quote: string; reason: string }[] = [];
  const applied = new Set<TextIssue>();

  for (const [position, entry] of entries.entries()) {
    const { heading, quote } = entry;
    const y = years[position] as number;
    const dropLabels = new Map<string, DropAnnotationIssue>();
    let skipCaseReason: string | undefined;
    for (const issue of issues) {
      if (issue.action === 'variant') continue;
      if (issue.page !== context.page || issue.heading !== quote) continue;
      if (issue.action === 'skip-case') {
        applied.add(issue);
        skipCaseReason = issue.reason;
      } else {
        dropLabels.set(simplify(issue.label), issue);
      }
    }
    if (skipCaseReason) {
      skipped.push({ quote, reason: skipCaseReason });
      continue;
    }

    const includes: (string | { label: string; regime: string })[] = [heading.label];
    for (const annotation of heading.annotation) {
      const fullLabel = simplify(`${annotation.regime}${annotation.label}`);
      const dropIssue = dropLabels.get(fullLabel);
      if (dropIssue) {
        applied.add(dropIssue);
        continue;
      }
      let label = annotation.label;
      for (const issue of issues) {
        if (issue.action !== 'variant') continue;
        if (
          simplify(issue.regime) !== annotation.regime ||
          simplify(issue.textEra) !== annotation.era
        ) {
          continue;
        }
        applied.add(issue);
        label = `${simplify(issue.dataEra)}${label.slice(annotation.era.length)}`;
      }
      includes.push({
        label,
        regime: regimeResolver(annotation.regime, annotation.era, y),
      });
    }

    const testCase: DerivedCase = {
      id: `xtj-${y}`,
      y,
      auto: true,
      expect: {
        includes,
        ...(position === 0 ? { ganzhi: context.header.ganzhi } : {}),
      },
      derivation: DERIVATION,
      sources: [
        {
          work: '續資治通鑑',
          wikisourceTitle: context.wikisourceTitle,
          textBasis: `wikisource@${context.revid}`,
          quote,
          bibliographyId: 'xu-zizhi-tongjian',
        },
        {
          work: '續資治通鑑',
          wikisourceTitle: context.wikisourceTitle,
          textBasis: `wikisource@${context.revid}`,
          quote: context.header.quote,
          bibliographyId: 'xu-zizhi-tongjian',
        },
      ],
    };
    cases.push({ y, quote, testCase });
  }

  return {
    cases,
    skipped,
    appliedIssues: [...applied],
    ...(years.length > 0 ? { lastYear: years[years.length - 1] } : {}),
  };
}

export type CaseYearRejection = 'out of range' | 'duplicate y';

export function acceptCaseYear(
  y: number,
  seenYears: Set<number>,
): { accepted: true } | { accepted: false; reason: CaseYearRejection } {
  if (y < MIN_CASE_YEAR || y > MAX_CASE_YEAR) return { accepted: false, reason: 'out of range' };
  if (seenYears.has(y)) return { accepted: false, reason: 'duplicate y' };
  seenYears.add(y);
  return { accepted: true };
}

export function unusedIssues(
  applied: ReadonlySet<TextIssue>,
  issues: readonly TextIssue[] = TEXT_ISSUES,
): TextIssue[] {
  return issues.filter((issue) => !applied.has(issue));
}

function main(): void {
  const write = process.argv.includes('--write');
  const data = readEras();
  const lookup = loadEraLookup(data);
  const index = createEraIndex(data);
  const book = readBook();
  const pages = [...book.pages].sort((a, b) => pageOrder(a.name) - pageOrder(b.name));

  const cases: DerivedCase[] = [];
  const rows: HeadingRow[] = [];
  const skipped: SkippedRow[] = [];
  const seenYears = new Set<number>();
  const appliedIssues = new Set<TextIssue>();
  let lowerBound = 950;
  let unparsedOpenings = 0;

  for (const page of pages) {
    const textPath = resolve(ROOT_DIR, 'data-raw/wikisource/续资治通鉴', `${page.name}.txt`);
    if (!existsSync(textPath)) {
      skipped.push({ page, quote: page.name, reason: '缺少文件' });
      continue;
    }
    const text = readFileSync(textPath, 'utf8');
    const lines = text.split(/\r?\n/u);
    const header = parseVolumeHeader(lines);
    if (!header) {
      skipped.push({ page, quote: page.name, reason: '缺少卷首纪年干支' });
      continue;
    }
    const yStart = resolveVolumeStart(header.ganzhi, lowerBound);
    const opening = header.section === '元' ? null : parseOpeningEraYear(lines, lookup.names);
    const openingCheck =
      header.section === '元'
        ? null
        : checkOpeningEraYear(opening, index.getYearLabels(yStart).entries);
    if (openingCheck?.status === 'unparsed') unparsedOpenings += 1;

    const headings: ParsedHeading[] = [];
    const headingLines: string[] = [];
    for (const line of lines) {
      if (!isHeadingCandidate(line)) continue;
      const parsed = parseHeadingDetail(line, lookup.names);
      if (isHeadingParseError(parsed)) {
        skipped.push({ page, quote: line.trim(), reason: parsed.reason });
        continue;
      }
      headings.push(parsed);
      headingLines.push(line.trim());
    }

    const volume = buildVolumeCases(
      {
        page: page.name,
        wikisourceTitle: page.wikisourceTitle,
        revid: page.revid,
        header,
      },
      headings.map((heading, position) => ({
        heading,
        quote: headingLines[position] as string,
      })),
      yStart,
      (prefix, era, year) => resolveRegime(prefix, era, year, lookup),
    );
    for (const issue of volume.appliedIssues) appliedIssues.add(issue);
    if (openingCheck?.status === 'mismatch') {
      skipped.push({
        page,
        quote: opening?.label ?? header.quote,
        reason: openingCheck.reason,
      });
      if (volume.lastYear !== undefined) lowerBound = volume.lastYear;
      continue;
    }
    for (const skip of volume.skipped) skipped.push({ page, ...skip });

    for (const { y, quote, testCase } of volume.cases) {
      const passed = checkExpect(testCase, index);
      rows.push({
        page,
        y,
        ganzhi: ganzhiOfYear(y),
        labels: testCase.expect.includes.map((include) =>
          typeof include === 'string' ? include : `${include.regime}:${include.label}`,
        ),
        passed,
      });
      const acceptance = acceptCaseYear(y, seenYears);
      if (!acceptance.accepted) {
        skipped.push({ page, quote, reason: acceptance.reason });
        continue;
      }
      cases.push(testCase);
    }

    if (volume.lastYear !== undefined) lowerBound = volume.lastYear;
  }

  for (const testCase of cases) {
    for (const source of testCase.sources) {
      const page = pages.find((candidate) => candidate.wikisourceTitle === source.wikisourceTitle);
      if (!page) throw new Error(`找不到页面 ${source.wikisourceTitle}`);
      const text = readFileSync(
        resolve(ROOT_DIR, 'data-raw/wikisource/续资治通鉴', `${page.name}.txt`),
        'utf8',
      );
      if (!text.includes(source.quote)) {
        throw new Error(`xtj-${testCase.y} 引文不在冻结文本中：${source.quote}`);
      }
    }
  }

  for (const row of rows) {
    const status = row.passed ? 'PASS' : 'FAIL';
    console.log(`${row.page.name}\t${row.y}\t${row.ganzhi}\t${row.labels.join('、')}\t${status}`);
  }
  for (const skip of skipped) {
    const prefix = skip.page ? skip.page.name : '';
    console.log(`SKIP\t${prefix}\t${skip.quote}\t${skip.reason}`);
  }
  console.log(
    `xtj cases: ${cases.length}, FAIL: ${rows.filter((row) => !row.passed).length}, 卷首宋年号无法解析: ${unparsedOpenings}`,
  );

  const missingIssues = new Set(unusedIssues(appliedIssues));
  for (const issue of TEXT_ISSUES) {
    const location = issue.action === 'variant' ? issue.action : `${issue.action} ${issue.page}`;
    if (missingIssues.has(issue)) {
      console.error(`ISSUE NOT APPLIED\t${location}\t${issue.reason}`);
    } else {
      console.log(`ISSUE\t${location}\t${issue.reason}`);
    }
  }
  if (missingIssues.size > 0) {
    process.exitCode = 1;
    return;
  }

  if (write) {
    const fixturePath = resolve(ROOT_DIR, 'tests/fixtures/era-expect.json');
    const fixture = JSON.parse(readFileSync(fixturePath, 'utf8')) as {
      cases: { id?: unknown }[];
      [key: string]: unknown;
    };
    const otherCases = fixture.cases.filter(
      (testCase) => typeof testCase.id !== 'string' || !testCase.id.startsWith('xtj-'),
    );
    const ordered = [...cases].sort((a, b) => a.y - b.y);
    fixture.cases = [...otherCases, ...ordered];
    writeFileSync(fixturePath, `${JSON.stringify(fixture, null, 2)}\n`);
  }
}

if (isMain(import.meta.url)) main();
