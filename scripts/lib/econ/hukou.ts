/**
 * Parse Northern Song hukou cross-sections from frozen wikisource.
 * - 1080: 《元豐九域志》卷001 only (only volume frozen) — 主/客户 by prefecture.
 * - 1102: 《宋史·地理志》崇甯戸/口 by prefecture under 路 headings (卷085–089).
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Observation } from '../../../schema/types';
import { parseCnInt } from '../cnnum';

const YUANFENG_HU =
  /户。主([一二三四五六七八九十百千萬零〇两兩]+)，客([一二三四五六七八九十百千萬零〇两兩]+)/;
const CHONGNING_HU =
  /崇甯戸([一二三四五六七八九十百千萬零〇两兩]+)，口([一二三四五六七八九十百千萬零〇两兩]+)/;
const PREF_HEAD = /^(?:[東西南北]?京，)?([^，。\s]{2,12}(?:府|州|軍|监|監))[，。]/;
const LU_HEAD = /^([\u4e00-\u9fff]{2,12}路)$/;

const SONGSHI_DILI_TEXT_BASIS: Record<string, string> = {
  卷085: 'wikisource@2618630',
  卷086: 'wikisource@2057390',
  卷087: 'wikisource@2599839',
  卷088: 'wikisource@1873924',
  卷089: 'wikisource@1875817',
  卷090: 'wikisource@2619985',
};

function resolveWikisourceDir(rootDir: string, book: string): string {
  const rawDir = join(rootDir, 'data-raw/wikisource', book);
  if (existsSync(rawDir)) return rawDir;
  return join(rootDir, 'data-src/wikisource-frozen', book);
}

function resolveWikisourceVol(rootDir: string, book: string, vol: string): string {
  const rawPath = join(rootDir, 'data-raw/wikisource', book, `${vol}.txt`);
  if (existsSync(rawPath)) return rawPath;
  return join(rootDir, 'data-src/wikisource-frozen', book, `${vol}.txt`);
}

export type HukouParseReport = {
  observations: Observation[];
  residuals: string[];
  counts: { yuanfengPrefs: number; chongningPrefs: number; circuits: number };
};

function obsBase(
  partial: Omit<Observation, 'confidence' | 'redistributable'> &
    Partial<Pick<Observation, 'confidence' | 'redistributable'>>,
): Observation {
  return {
    confidence: 'medium',
    redistributable: true,
    ...partial,
  };
}

export function parseYuanfeng1080(rootDir: string): {
  observations: Observation[];
  residuals: string[];
} {
  const path = resolveWikisourceVol(rootDir, '元丰九域志', '卷001');
  const residuals: string[] = [];
  const observations: Observation[] = [];
  if (!existsSync(path)) {
    residuals.push('元丰九域志/卷001.txt missing');
    return { observations, residuals };
  }
  const yfDir = resolveWikisourceDir(rootDir, '元丰九域志');
  const vols = existsSync(yfDir) ? readdirSync(yfDir).filter((f) => f.endsWith('.txt')) : [];
  if (vols.length < 2) {
    residuals.push(
      `元丰九域志 only frozen volume(s): ${vols.join(',') || 'none'} — 1080 路断面仅能解析已冻卷，不补缺卷`,
    );
  }

  const lines = readFileSync(path, 'utf8').split(/\r?\n/);
  let currentLu = '未分路';
  let currentPref: string | null = null;
  const byLu = new Map<string, { zhuhu: number; kehu: number; prefs: number }>();

  for (const line of lines) {
    const t = line.trim();
    if (!t) continue;
    if (LU_HEAD.test(t) && !t.includes('户')) {
      currentLu = t;
      continue;
    }
    // 京東路 / 東路西路 TOC noise — require 路 as full line-ish
    if (/路$/.test(t) && t.length <= 12 && !t.includes('户') && !t.includes('至')) {
      currentLu = t;
    }
    const pref = t.match(PREF_HEAD);
    if (pref) currentPref = pref[1]!;

    const m = t.match(YUANFENG_HU);
    if (!m || !currentPref) {
      if (t.startsWith('户。') && !m) {
        residuals.push(`yuanfeng skip unparseable hu line near ${currentPref}: ${t.slice(0, 40)}`);
      }
      continue;
    }
    const zhuhu = parseCnInt(m[1]!);
    const kehu = parseCnInt(m[2]!);
    if (zhuhu === null || kehu === null) {
      residuals.push(`yuanfeng cnnum fail ${currentPref}: ${t.slice(0, 40)}`);
      continue;
    }
    const loc = `元丰九域志/卷001 ${currentPref} 主${m[1]}客${m[2]}`;
    const common = {
      time: { y: 1080 as const, precision: 'year' as const },
      source: {
        id: 'yuanfeng-jiuyu-zhi',
        license: 'LicenseRef-citation-only',
        kind: 'primary' as const,
        locator: loc,
        textBasis: 'wikisource@1343455',
        pageVerified: false,
      },
      confidence: 'medium' as const,
      redistributable: true,
    };
    observations.push(
      obsBase({
        dataset: 'song-hukou-yuanfeng-1080',
        value: { raw: zhuhu, unit: '户', kind: 'registered' },
        valueMetric: {
          lo: zhuhu,
          hi: zhuhu,
          unit: '户',
          method: 'wikisource-yuanfeng-parse',
        },
        definition: 'zhuhu',
        coverage: `元丰九域志（仅卷001）主户；路=${currentLu}；府州=${currentPref}`,
        ...common,
      }),
    );
    observations.push(
      obsBase({
        dataset: 'song-hukou-yuanfeng-1080',
        value: { raw: kehu, unit: '户', kind: 'registered' },
        valueMetric: {
          lo: kehu,
          hi: kehu,
          unit: '户',
          method: 'wikisource-yuanfeng-parse',
        },
        definition: 'kehu',
        coverage: `元丰九域志（仅卷001）客户；路=${currentLu}；府州=${currentPref}`,
        ...common,
      }),
    );
    const agg = byLu.get(currentLu) ?? { zhuhu: 0, kehu: 0, prefs: 0 };
    agg.zhuhu += zhuhu;
    agg.kehu += kehu;
    agg.prefs += 1;
    byLu.set(currentLu, agg);
    currentPref = null;
  }

  for (const [lu, agg] of byLu) {
    if (agg.prefs === 0) continue;
    observations.push(
      obsBase({
        dataset: 'song-hukou-yuanfeng-1080',
        time: { y: 1080, precision: 'year' },
        value: { raw: agg.zhuhu + agg.kehu, unit: '户', kind: 'registered' },
        valueMetric: {
          lo: agg.zhuhu + agg.kehu,
          hi: agg.zhuhu + agg.kehu,
          unit: '户',
          method: 'sum-parsed-prefectures-in-frozen-vol',
        },
        definition: 'registered',
        coverage: `路级合计（主+客）由卷001已解析府州加总；非志文原刊路总额；路=${lu}；nPrefs=${agg.prefs}`,
        source: {
          id: 'yuanfeng-jiuyu-zhi',
          license: 'LicenseRef-citation-only',
          kind: 'primary',
          locator: `元丰九域志/卷001 derived circuit sum ${lu}`,
          textBasis: 'wikisource@1343455',
          pageVerified: false,
        },
      }),
    );
  }

  return { observations, residuals };
}

export function parseChongning1102(rootDir: string): {
  observations: Observation[];
  residuals: string[];
} {
  const residuals: string[] = [];
  const observations: Observation[] = [];
  const byLu = new Map<
    string,
    { hu: number; kou: number; prefs: number; vol: string; textBasis: string }
  >();
  let currentLu = '未分路';

  for (const vol of ['卷085', '卷086', '卷087', '卷088', '卷089', '卷090']) {
    const path = resolveWikisourceVol(rootDir, '宋史', vol);
    if (!existsSync(path)) {
      residuals.push(`missing 宋史/${vol}.txt`);
      continue;
    }
    const textBasis = SONGSHI_DILI_TEXT_BASIS[vol];
    const lines = readFileSync(path, 'utf8').split(/\r?\n/);
    for (const line of lines) {
      const t = line.trim();
      if (!t) continue;

      // National 崇甯元年 totals (once)
      if (t.includes('崇甯元年') && t.includes('戸') && t.includes('口')) {
        const nat = t.match(
          /崇甯元年，戸([一二三四五六七八九十百千萬零〇]+)，口([一二三四五六七八九十百千萬零〇]+)/,
        );
        if (nat) {
          const hu = parseCnInt(nat[1]!);
          const kou = parseCnInt(nat[2]!);
          if (hu !== null && kou !== null) {
            observations.push(
              obsBase({
                dataset: 'song-hukou-chongning-1102',
                time: { y: 1102, precision: 'year' },
                value: { raw: hu, unit: '户', kind: 'registered' },
                valueMetric: {
                  lo: hu,
                  hi: hu,
                  unit: '户',
                  method: 'wikisource-songshi-dili-parse',
                },
                definition: 'registered',
                coverage:
                  '崇甯元年全国户；志文「崇甯」异体；志云「各府、州下户口与总数少异，姑两存之」；口数偏低/男口说见 OPEN_ISSUES，不改正',
                source: {
                  id: 'songshi-wikisource',
                  license: 'LicenseRef-citation-only',
                  kind: 'primary',
                  locator: `宋史/${vol} 崇甯元年全国户`,
                  textBasis,
                  pageVerified: false,
                },
              }),
            );
            observations.push(
              obsBase({
                dataset: 'song-hukou-chongning-1102',
                time: { y: 1102, precision: 'year' },
                value: { raw: kou, unit: '口', kind: 'registered' },
                valueMetric: {
                  lo: kou,
                  hi: kou,
                  unit: '口',
                  method: 'wikisource-songshi-dili-parse',
                },
                definition: 'kou',
                coverage:
                  '崇甯元年全国口；志文口数相对户偏低（男口说等），如实收录，不发明校正系数',
                source: {
                  id: 'songshi-wikisource',
                  license: 'LicenseRef-citation-only',
                  kind: 'primary',
                  locator: `宋史/${vol} 崇甯元年全国口`,
                  textBasis,
                  pageVerified: false,
                },
              }),
            );
          }
        }
      }

      if (
        /路$/.test(t) &&
        t.length <= 14 &&
        !t.includes('戸') &&
        !t.includes('户') &&
        !t.includes('至') &&
        !t.includes('以')
      ) {
        currentLu = t;
      }

      const m = t.match(CHONGNING_HU);
      if (!m) continue;
      const prefMatch = t.match(/^([^\s，。]{2,12}(?:府|州|軍|监|監))/);
      const pref = prefMatch?.[1] ?? '未知';
      const hu = parseCnInt(m[1]!);
      const kou = parseCnInt(m[2]!);
      if (hu === null || kou === null) {
        residuals.push(`chongning cnnum fail ${vol} ${t.slice(0, 48)}`);
        continue;
      }
      const loc = `宋史/${vol} ${pref} 崇甯戸${m[1]}口${m[2]}`;
      observations.push(
        obsBase({
          dataset: 'song-hukou-chongning-1102',
          time: { y: 1102, precision: 'year' },
          value: { raw: hu, unit: '户', kind: 'registered' },
          valueMetric: {
            lo: hu,
            hi: hu,
            unit: '户',
            method: 'wikisource-songshi-dili-parse',
          },
          definition: 'registered',
          coverage: `崇甯（志文作崇甯）府州户；路=${currentLu}；口偏低问题见 coverage 全国条；不插值`,
          source: {
            id: 'songshi-wikisource',
            license: 'LicenseRef-citation-only',
            kind: 'primary',
            locator: loc,
            textBasis,
            pageVerified: false,
          },
        }),
      );
      observations.push(
        obsBase({
          dataset: 'song-hukou-chongning-1102',
          time: { y: 1102, precision: 'year' },
          value: { raw: kou, unit: '口', kind: 'registered' },
          valueMetric: {
            lo: kou,
            hi: kou,
            unit: '口',
            method: 'wikisource-songshi-dili-parse',
          },
          definition: 'kou',
          coverage: `崇甯府州口；路=${currentLu}；不校正男口说`,
          source: {
            id: 'songshi-wikisource',
            license: 'LicenseRef-citation-only',
            kind: 'primary',
            locator: loc,
            textBasis,
            pageVerified: false,
          },
        }),
      );
      const agg = byLu.get(currentLu) ?? {
        hu: 0,
        kou: 0,
        prefs: 0,
        vol,
        textBasis: textBasis ?? 'wikisource@2618630',
      };
      agg.hu += hu;
      agg.kou += kou;
      agg.prefs += 1;
      byLu.set(currentLu, agg);
    }
  }

  for (const [lu, agg] of byLu) {
    observations.push(
      obsBase({
        dataset: 'song-hukou-chongning-1102',
        time: { y: 1102, precision: 'year' },
        value: { raw: agg.hu, unit: '户', kind: 'registered' },
        valueMetric: {
          lo: agg.hu,
          hi: agg.hu,
          unit: '户',
          method: 'sum-parsed-prefectures-by-circuit-heading',
        },
        definition: 'registered',
        coverage: `路级户=下属已解析府州崇甯户之和（非志文逐路刊总额）；路=${lu}；nPrefs=${agg.prefs}`,
        source: {
          id: 'songshi-wikisource',
          license: 'LicenseRef-citation-only',
          kind: 'primary',
          locator: `宋史/${agg.vol} derived circuit sum ${lu}`,
          textBasis: agg.textBasis,
          pageVerified: false,
        },
      }),
    );
  }

  return { observations, residuals };
}
