/**
 * M2 2.4 places build — place:cn-<GB> tree + place-crosswalk.csv.
 *
 * Names: MCA 2024 (data-raw/mca-names/2024.txt).
 * Codes: modood 2.7.0 where present; else MCA code with codeSource noted.
 * Bricks: geoBoundaries CHN ADM2 2017 inventory (no dissolve / no OSM).
 * UI notice: 今界为 2017 年近似，名称为 2024 年.
 */

import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { pinyin } from 'pinyin-pro';
import { isMain } from '../lib/cli';
import { ROOT_DIR } from '../lib/io';
import {
  MCA_NAMES_COUNTY_COUNT,
  MCA_NAMES_FILE,
  MCA_NAMES_OUT_DIR,
  MODOOD_OUT_DIR,
} from '../fetch/modood';

/** Exact product disclaimer (TASKS 2.4 / DATA §3.4). */
export const MODERN_ADMIN_BOUNDARY_NOTICE = '今界为 2017 年近似，名称为 2024 年';

export const PLACE_CROSSWALK_PATH = 'data-src/place-crosswalk.csv';
export const PLACES_OUT_DIR = 'data-build/admin/places';
export const ADM2_GEOJSON_CANDIDATES = [
  'data-src/fetch-frozen/geoboundaries/CHN-ADM2/geoBoundaries-CHN-ADM2.geojson',
  'data-raw/geoboundaries/CHN-ADM2/geoBoundaries-CHN-ADM2.geojson',
] as const;

export type PlaceLevel = 'province' | 'prefecture' | 'county';

export interface ModernPlace {
  id: string;
  type: 'place';
  name: string;
  gbCode: string;
  level: PlaceLevel;
  parentId: string | null;
  codeSource: string;
  nameSource: string;
  codeYear: number;
  nameYear: number;
  boundaryYear: number;
  /** geoBoundaries CHN ADM2 shapeID when uniquely matched; else omitted. */
  adm2ShapeId?: string;
  adm2ShapeName?: string;
  aiGenerated: true;
}

export type Adm2MatchReason =
  | 'matched'
  | 'non-county'
  | 'sensitive-skip'
  | 'no-shape-name'
  | 'no-unique-match'
  | 'ambiguous-shape-name'
  | 'ambiguous-modern-pinyin'
  | 'duplicate-shape-id';

export interface Adm2MatchStats {
  matched: number;
  nonCounty: number;
  sensitiveSkip: number;
  noShapeName: number;
  noUniqueMatch: number;
  ambiguous: number;
  /** County names whose tone-less pinyin collides with another county in this input table. */
  ambiguousModernPinyin: number;
  /** Same ADM2 shapeId would have been written to more than one row — all cleared. */
  duplicateShapeId: number;
  /** County rows that received a shape link. */
  countyMatched: number;
  countyTotal: number;
}

export interface CrosswalkRow {
  placeId: string;
  gbCode: string;
  name: string;
  level: PlaceLevel;
  parentCode: string;
  codeSource: string;
  nameSource: string;
  codeYear: number;
  nameYear: number;
  boundaryYear: number;
  adm2ShapeId: string;
  adm2ShapeName: string;
  note: string;
}

export interface Adm2Block {
  shapeId: string;
  shapeName: string;
  boundaryYear: 2017;
  source: 'geoboundaries-chn-adm2';
  license: 'PDDL-1.0';
}

function placeId(gbCode: string): string {
  if (!/^\d{6}$/.test(gbCode)) throw new Error(`非法 GB 代码：${gbCode}`);
  return `place:cn-${gbCode}`;
}

/**
 * Province codes are XX0000 only (digits 3–6 are 0000).
 * Codes like 429000 / 419000 end with 0000 but digit3≠0 — they are
 * province-administered virtual prefecture buckets, not provinces.
 */
export function levelOf(code: string): PlaceLevel {
  if (!/^\d{6}$/.test(code)) throw new Error(`非法 GB 代码：${code}`);
  if (code.slice(2) === '0000') return 'province';
  if (code.endsWith('00')) return 'prefecture';
  return 'county';
}

/** Immediate GB/T 2260 parent code (may be absent from the name table). */
export function immediateParentCode(code: string): string {
  if (!/^\d{6}$/.test(code)) throw new Error(`非法 GB 代码：${code}`);
  if (code.slice(2) === '0000') return '';
  if (code.endsWith('00')) return `${code.slice(0, 2)}0000`;
  return `${code.slice(0, 4)}00`;
}

/**
 * Walk up until a code present in `known` (MCA name table), or empty.
 * 市辖区/省直辖虚拟码不在表中时，区县直接挂直辖市或省。
 */
export function resolveParentCode(code: string, known: { has(code: string): boolean }): string {
  let candidate = immediateParentCode(code);
  while (candidate) {
    if (known.has(candidate)) return candidate;
    candidate = immediateParentCode(candidate);
  }
  return '';
}

/** Pad modood provinces (2-digit) / cities (4-digit) to GB 6-digit form. */
export function padModoodCode(raw: string): string {
  const code = raw.trim();
  if (/^\d{6}$/.test(code)) return code;
  if (/^\d{4}$/.test(code)) return `${code}00`;
  if (/^\d{2}$/.test(code)) return `${code}0000`;
  throw new Error(`无法将 modood 代码补成 6 位：${raw}`);
}

export function collectModoodCodes(rows: Iterable<Record<string, string>>): Set<string> {
  const out = new Set<string>();
  for (const row of rows) {
    const raw = row.code;
    if (!raw) continue;
    out.add(padModoodCode(raw));
  }
  return out;
}

/**
 * Romanize a Chinese place name the way geoBoundaries shapeName is written:
 * tone-less pinyin, lowercase, no separators (东城区 → dongchengqu, 漠河县 → mohexian).
 * ADM2 has no GB code fields — only shapeName / shapeID — so matching is name-only.
 */
export function chineseNameToAdm2Key(name: string): string {
  const syllables = pinyin(name, { toneType: 'none', type: 'array' }) as string[];
  return syllables
    .join('')
    .toLowerCase()
    .replace(/[^a-z]/g, '');
}

/** Taiwan / HK / Macao / Sansha (Xisha·Nansha) — leave unmatched even if a pinyin hits. */
export function isSensitiveGbCode(code: string): boolean {
  return (
    code.startsWith('71') ||
    code.startsWith('81') ||
    code.startsWith('82') ||
    code.startsWith('4603')
  );
}

export interface Adm2NameIndex {
  /** lower(shapeName) → blocks with that exact name */
  byKey: Map<string, Adm2Block[]>;
}

export function buildAdm2NameIndex(blocks: Adm2Block[]): Adm2NameIndex {
  const byKey = new Map<string, Adm2Block[]>();
  for (const b of blocks) {
    if (!b.shapeName) continue;
    const key = b.shapeName.toLowerCase();
    const list = byKey.get(key) ?? [];
    list.push(b);
    byKey.set(key, list);
  }
  return { byKey };
}

/**
 * Tone-less pinyin keys that belong to more than one county-level name in the
 * current modern-place table. All members stay unmatched even if ADM2 has one brick.
 */
export function buildAmbiguousModernPinyinKeys(
  places: Iterable<{ name: string; level: PlaceLevel }>,
): Set<string> {
  const counts = new Map<string, number>();
  for (const p of places) {
    if (p.level !== 'county') continue;
    const key = chineseNameToAdm2Key(p.name);
    if (!key) continue;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const ambiguous = new Set<string>();
  for (const [key, n] of counts) {
    if (n > 1) ambiguous.add(key);
  }
  return ambiguous;
}

/**
 * Exact unique pinyin↔shapeName match only. No fuzzy / substring / invented links.
 * Modern-name pinyin must also be unique in the input county table.
 */
export function matchAdm2Block(
  gbCode: string,
  name: string,
  level: PlaceLevel,
  index: Adm2NameIndex,
  ambiguousModernKeys?: ReadonlySet<string>,
): { block: Adm2Block | null; reason: Adm2MatchReason } {
  if (level !== 'county') return { block: null, reason: 'non-county' };
  if (isSensitiveGbCode(gbCode)) return { block: null, reason: 'sensitive-skip' };
  const key = chineseNameToAdm2Key(name);
  if (!key) return { block: null, reason: 'no-shape-name' };
  if (ambiguousModernKeys?.has(key)) {
    return { block: null, reason: 'ambiguous-modern-pinyin' };
  }
  const hits = index.byKey.get(key);
  if (!hits || hits.length === 0) return { block: null, reason: 'no-unique-match' };
  if (hits.length > 1) return { block: null, reason: 'ambiguous-shape-name' };
  return { block: hits[0]!, reason: 'matched' };
}

function readCsvRecords(path: string): Record<string, string>[] {
  const text = readFileSync(path, 'utf8');
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length === 0) return [];
  const headers = parseCsvLine(lines[0]!);
  const rows: Record<string, string>[] = [];
  for (const line of lines.slice(1)) {
    const cells = parseCsvLine(line);
    const row: Record<string, string> = {};
    for (let i = 0; i < headers.length; i += 1) {
      row[headers[i]!] = cells[i] ?? '';
    }
    rows.push(row);
  }
  return rows;
}

/** Minimal CSV line parser supporting quoted fields. */
function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      out.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

export function parseMcaNames(text: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const sp = trimmed.indexOf(' ');
    if (sp < 0) throw new Error(`MCA 名称行缺少空格：${trimmed}`);
    const code = trimmed.slice(0, sp);
    const name = trimmed.slice(sp + 1).trim();
    if (!/^\d{6}$/.test(code)) throw new Error(`MCA 非法代码：${code}`);
    map.set(code, name);
  }
  return map;
}

export function buildPlacesAndCrosswalk(args: {
  mcaText: string;
  modoodAreas: Record<string, string>[];
  modoodCities: Record<string, string>[];
  modoodProvinces: Record<string, string>[];
  adm2Blocks: Adm2Block[];
  /** Override for synthetic fixtures; default DATA §3.4 / ARCHIVE countyCount. */
  expectedCountyCount?: number;
}): {
  places: ModernPlace[];
  crosswalk: CrosswalkRow[];
  tree: Record<string, unknown>;
  adm2MatchStats: Adm2MatchStats;
} {
  const mca = parseMcaNames(args.mcaText);
  const expectedCount = args.expectedCountyCount ?? MCA_NAMES_COUNTY_COUNT;
  const countyCodes = [...mca.keys()].filter((c) => levelOf(c) === 'county');
  if (countyCodes.length !== expectedCount) {
    throw new Error(`MCA 县级 ${countyCodes.length}，期望 ${expectedCount}`);
  }

  const modoodCodes = collectModoodCodes([
    ...args.modoodProvinces,
    ...args.modoodCities,
    ...args.modoodAreas,
  ]);

  const places: ModernPlace[] = [];
  const crosswalk: CrosswalkRow[] = [];
  const adm2Index = buildAdm2NameIndex(args.adm2Blocks);
  const sortedEntries = [...mca.entries()].sort(([a], [b]) => a.localeCompare(b));
  const ambiguousModernKeys = buildAmbiguousModernPinyinKeys(
    sortedEntries.map(([code, name]) => ({ name, level: levelOf(code) })),
  );
  const pending: {
    code: string;
    name: string;
    level: PlaceLevel;
    parentCode: string;
    inModood: boolean;
    codeSource: string;
    codeYear: number;
    nameSource: string;
    nameYear: number;
    id: string;
    parentIdFinal: string | null;
    match: { block: Adm2Block | null; reason: Adm2MatchReason };
  }[] = [];

  for (const [code, name] of sortedEntries) {
    const level = levelOf(code);
    const parentCode = resolveParentCode(code, mca);
    const inModood = modoodCodes.has(code);
    const codeSource = inModood ? 'modood@2.7.0' : 'mca-2024';
    const codeYear = inModood ? 2023 : 2024;
    const nameSource = 'mca-2024';
    const nameYear = 2024;
    const id = placeId(code);
    const parentIdFinal = parentCode ? placeId(parentCode) : null;
    const match = matchAdm2Block(code, name, level, adm2Index, ambiguousModernKeys);
    pending.push({
      code,
      name,
      level,
      parentCode,
      inModood,
      codeSource,
      codeYear,
      nameSource,
      nameYear,
      id,
      parentIdFinal,
      match,
    });
  }

  // Safety net: if the same shapeId would be written to more than one row, clear all of them.
  const shapeIdCounts = new Map<string, number>();
  for (const row of pending) {
    const shapeId = row.match.block?.shapeId;
    if (!shapeId) continue;
    shapeIdCounts.set(shapeId, (shapeIdCounts.get(shapeId) ?? 0) + 1);
  }
  for (const row of pending) {
    const shapeId = row.match.block?.shapeId;
    if (shapeId && (shapeIdCounts.get(shapeId) ?? 0) > 1) {
      row.match = { block: null, reason: 'duplicate-shape-id' };
    }
  }

  const adm2MatchStats: Adm2MatchStats = {
    matched: 0,
    nonCounty: 0,
    sensitiveSkip: 0,
    noShapeName: 0,
    noUniqueMatch: 0,
    ambiguous: 0,
    ambiguousModernPinyin: 0,
    duplicateShapeId: 0,
    countyMatched: 0,
    countyTotal: 0,
  };

  for (const row of pending) {
    const {
      code,
      name,
      level,
      parentCode,
      inModood,
      codeSource,
      codeYear,
      nameSource,
      nameYear,
      id,
      parentIdFinal,
    } = row;
    const { block: adm2, reason: adm2Reason } = row.match;
    if (level === 'county') adm2MatchStats.countyTotal += 1;
    switch (adm2Reason) {
      case 'matched':
        adm2MatchStats.matched += 1;
        adm2MatchStats.countyMatched += 1;
        break;
      case 'non-county':
        adm2MatchStats.nonCounty += 1;
        break;
      case 'sensitive-skip':
        adm2MatchStats.sensitiveSkip += 1;
        break;
      case 'no-shape-name':
        adm2MatchStats.noShapeName += 1;
        break;
      case 'no-unique-match':
        adm2MatchStats.noUniqueMatch += 1;
        break;
      case 'ambiguous-shape-name':
        adm2MatchStats.ambiguous += 1;
        break;
      case 'ambiguous-modern-pinyin':
        adm2MatchStats.ambiguousModernPinyin += 1;
        break;
      case 'duplicate-shape-id':
        adm2MatchStats.duplicateShapeId += 1;
        break;
    }

    const place: ModernPlace = {
      id,
      type: 'place',
      name,
      gbCode: code,
      level,
      parentId: parentIdFinal,
      codeSource,
      nameSource,
      codeYear,
      nameYear,
      boundaryYear: 2017,
      aiGenerated: true,
    };
    if (adm2) {
      place.adm2ShapeId = adm2.shapeId;
      place.adm2ShapeName = adm2.shapeName;
    }
    places.push(place);

    let note = MODERN_ADMIN_BOUNDARY_NOTICE;
    if (!inModood) note += '；代码仅见于民政部 2024（modood 2.7.0 无此码）';
    if (codeYear !== nameYear) note += `；codeYear ${codeYear} ≠ nameYear ${nameYear}`;
    const immediate = immediateParentCode(code);
    if (immediate && immediate !== parentCode) {
      note += `；上级跳过未收录码 ${immediate} → ${parentCode || '（无）'}`;
    }
    if (adm2Reason === 'matched') {
      note += `；ADM2 唯一拼音匹配 ${adm2!.shapeName}`;
    } else if (adm2Reason === 'ambiguous-shape-name') {
      note += '；ADM2 shapeName 重名，拒绝匹配';
    } else if (adm2Reason === 'ambiguous-modern-pinyin') {
      note += '；今政区县级去调拼音不唯一，拒绝匹配';
    } else if (adm2Reason === 'duplicate-shape-id') {
      note += '；同一 ADM2 shapeId 将对应多条今政区，全部留空';
    } else if (adm2Reason === 'sensitive-skip') {
      note += '；台港澳/三沙等敏感码跳过 ADM2 名匹配';
    } else if (adm2Reason === 'no-unique-match' && level === 'county') {
      note += '；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）';
    } else if (adm2Reason === 'non-county') {
      note += '；非县级不挂 ADM2 积木';
    }

    crosswalk.push({
      placeId: id,
      gbCode: code,
      name,
      level,
      parentCode,
      codeSource,
      nameSource,
      codeYear,
      nameYear,
      boundaryYear: 2017,
      adm2ShapeId: adm2?.shapeId ?? '',
      adm2ShapeName: adm2?.shapeName ?? '',
      note,
    });
  }

  // Prefetchure/province parents that MCA lists only implicitly? MCA file has all levels.
  // Tree: province → children prefectures → counties
  const byParent = new Map<string | null, ModernPlace[]>();
  for (const p of places) {
    const key = p.parentId;
    const list = byParent.get(key) ?? [];
    list.push(p);
    byParent.set(key, list);
  }
  const provinces = (byParent.get(null) ?? []).filter((p) => p.level === 'province');
  const tree = {
    notice: MODERN_ADMIN_BOUNDARY_NOTICE,
    boundaryYear: 2017,
    nameYear: 2024,
    provinces: provinces.map((prov) => ({
      id: prov.id,
      name: prov.name,
      gbCode: prov.gbCode,
      prefectures: (byParent.get(prov.id) ?? [])
        .filter((c) => c.level === 'prefecture')
        .map((pref) => ({
          id: pref.id,
          name: pref.name,
          gbCode: pref.gbCode,
          counties: (byParent.get(pref.id) ?? [])
            .filter((c) => c.level === 'county')
            .map((co) => ({ id: co.id, name: co.name, gbCode: co.gbCode })),
        })),
      // 省直辖县级（parent = province）
      counties: (byParent.get(prov.id) ?? [])
        .filter((c) => c.level === 'county')
        .map((co) => ({ id: co.id, name: co.name, gbCode: co.gbCode })),
    })),
    adm2BlockCount: args.adm2Blocks.length,
    adm2MatchStats,
  };

  return { places, crosswalk, tree, adm2MatchStats };
}

export function loadAdm2Blocks(rootDir: string = ROOT_DIR): Adm2Block[] {
  let path: string | null = null;
  for (const rel of ADM2_GEOJSON_CANDIDATES) {
    const full = join(rootDir, rel);
    if (existsSync(full)) {
      path = full;
      break;
    }
  }
  if (!path) {
    throw new Error(
      `缺少本地 geoBoundaries CHN ADM2 geojson（试过 ${ADM2_GEOJSON_CANDIDATES.join('、')}）。请先 data:fetch -- --only=geoboundaries；禁止用 OSM 行政边界。`,
    );
  }
  const gj = JSON.parse(readFileSync(path, 'utf8')) as {
    features: { properties?: Record<string, unknown> }[];
  };
  if (!Array.isArray(gj.features) || gj.features.length !== 2391) {
    throw new Error(`ADM2 要素数 ${gj.features?.length ?? 0}，期望 2391`);
  }
  const blocks: Adm2Block[] = [];
  for (const f of gj.features) {
    const shapeId = String(f.properties?.shapeID ?? '');
    const rawName = f.properties?.shapeName;
    const shapeName = typeof rawName === 'string' ? rawName : '';
    if (!shapeId) throw new Error('ADM2 feature 缺少 shapeID');
    blocks.push({
      shapeId,
      shapeName,
      boundaryYear: 2017,
      source: 'geoboundaries-chn-adm2',
      license: 'PDDL-1.0',
    });
  }
  return blocks;
}

export function crosswalkToCsv(rows: CrosswalkRow[]): string {
  const header = [
    'placeId',
    'gbCode',
    'name',
    'level',
    'parentCode',
    'codeSource',
    'nameSource',
    'codeYear',
    'nameYear',
    'boundaryYear',
    'adm2ShapeId',
    'adm2ShapeName',
    'note',
  ];
  const esc = (v: string | number) => {
    const s = String(v);
    if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };
  const lines = [header.join(',')];
  for (const r of rows) {
    lines.push(
      [
        r.placeId,
        r.gbCode,
        r.name,
        r.level,
        r.parentCode,
        r.codeSource,
        r.nameSource,
        r.codeYear,
        r.nameYear,
        r.boundaryYear,
        r.adm2ShapeId,
        r.adm2ShapeName,
        r.note,
      ]
        .map(esc)
        .join(','),
    );
  }
  return `${lines.join('\n')}\n`;
}

export function runPlacesBuild(rootDir: string = ROOT_DIR): void {
  const mcaPath = join(rootDir, MCA_NAMES_OUT_DIR, MCA_NAMES_FILE);
  const areasPath = join(rootDir, MODOOD_OUT_DIR, 'areas.csv');
  const citiesPath = join(rootDir, MODOOD_OUT_DIR, 'cities.csv');
  const provincesPath = join(rootDir, MODOOD_OUT_DIR, 'provinces.csv');
  for (const p of [mcaPath, areasPath, citiesPath, provincesPath]) {
    if (!existsSync(p)) {
      throw new Error(
        `缺少 ${p}。请先 pnpm data:fetch -- --only=modood（不要把 data-raw 软链接进工作树）。`,
      );
    }
  }
  const mcaText = readFileSync(mcaPath, 'utf8');
  const modoodAreas = readCsvRecords(areasPath);
  const modoodCities = readCsvRecords(citiesPath);
  const modoodProvinces = readCsvRecords(provincesPath);
  const adm2Blocks = loadAdm2Blocks(rootDir);
  const { places, crosswalk, tree, adm2MatchStats } = buildPlacesAndCrosswalk({
    mcaText,
    modoodAreas,
    modoodCities,
    modoodProvinces,
    adm2Blocks,
  });

  const outDir = join(rootDir, PLACES_OUT_DIR);
  mkdirSync(outDir, { recursive: true });
  writeFileSync(
    join(outDir, 'places.json'),
    `${JSON.stringify({ notice: MODERN_ADMIN_BOUNDARY_NOTICE, places }, null, 2)}\n`,
  );
  writeFileSync(join(outDir, 'places-tree.json'), `${JSON.stringify(tree, null, 2)}\n`);
  writeFileSync(
    join(outDir, 'adm2-blocks.json'),
    `${JSON.stringify({ notice: MODERN_ADMIN_BOUNDARY_NOTICE, blocks: adm2Blocks, matchStats: adm2MatchStats }, null, 2)}\n`,
  );
  writeFileSync(
    join(outDir, 'adm2-match-stats.json'),
    `${JSON.stringify({ notice: MODERN_ADMIN_BOUNDARY_NOTICE, ...adm2MatchStats }, null, 2)}\n`,
  );

  const crosswalkCsv = crosswalkToCsv(crosswalk);
  writeFileSync(join(rootDir, PLACE_CROSSWALK_PATH), crosswalkCsv);

  console.log(
    `places: ${places.length} place:cn-*（县级 ${adm2MatchStats.countyTotal}），ADM2 积木 ${adm2Blocks.length}，crosswalk → ${PLACE_CROSSWALK_PATH}`,
  );
  console.log(
    `places ADM2 match: matched=${adm2MatchStats.matched} countyMatched=${adm2MatchStats.countyMatched}/${adm2MatchStats.countyTotal} emptyCounty=${adm2MatchStats.countyTotal - adm2MatchStats.countyMatched} ambiguous=${adm2MatchStats.ambiguous} ambiguousModernPinyin=${adm2MatchStats.ambiguousModernPinyin} duplicateShapeId=${adm2MatchStats.duplicateShapeId} sensitiveSkip=${adm2MatchStats.sensitiveSkip} nonCounty=${adm2MatchStats.nonCounty} noUnique=${adm2MatchStats.noUniqueMatch}`,
  );
}

export function main(): void {
  runPlacesBuild();
}

if (isMain(import.meta.url)) {
  main();
}
