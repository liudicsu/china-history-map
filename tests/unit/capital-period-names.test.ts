import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { ROOT_DIR } from '../../scripts/lib/io';
import { loadCapitals, loadPlaces } from '../../scripts/lib/regimes';
import { normalizeText } from '../../scripts/validate/quotes';
import { visibleCapitals } from '../../src/map/capital-display';
import {
  LATER_ZHOU_KAIFENG_ID,
  capitalFilter,
  missingFilter,
  regimesWithoutTerritory,
  type TerritoryIndex,
} from '../../src/map/territory';

/** TR-95（BATCH1_REVIEW P0-8）：都城显示名用时称，今市县名只进 note。 */
const MODERN_NAMES = [
  '林东镇',
  '林東鎮',
  '銀川市',
  '银川市',
  '大理市',
  '開封市',
  '开封市',
  '广州市',
  '廣州市',
  '南京市',
  '杭州市',
  '长沙市',
  '長沙市',
  '成都市',
  '太原市',
  '江陵县',
  '江陵縣',
  '扬州市',
  '揚州市',
  '汴梁',
  '八剌沙衮',
  '金中都',
];

const EXPECTED_NAMES: Record<string, string> = {
  'capital:tang-changan': '长安（唐京师）',
  'capital:tang-luoyang': '洛阳（唐东都）',
  'capital:chengde-zhenzhou': '镇州（真定）',
  'capital:chu-ma-tanzhou': '潭州',
  'capital:chu-ma-changsha': '长沙府',
  'capital:dali-dali': '大理城',
  'capital:former-shu-chengdu': '成都府',
  'capital:goryeo-ganghwa': '江華島',
  'capital:jin-huining': '會寧府',
  'capital:jin-kaifeng-fu': '南京（开封府）',
  'capital:jin-zhongdu': '中都（大兴府）',
  'capital:jingnan-jiangling': '江陵府',
  'capital:khitan-liao-huangdu': '皇都',
  'capital:khitan-liao-lindong': '上京临潢府',
  'capital:later-dali-dali': '大理城',
  'capital:later-jin-bianzhou': '汴州（东京）',
  'capital:later-liang-bianzhou': '汴州（开封府）',
  'capital:later-zhou-kaifeng': '开封府（东京）',
  'capital:northern-han-taiyuan': '太原府',
  'capital:northern-song-bianliang': '开封府（东京）',
  'capital:southern-han-guangzhou': '兴王府',
  'capital:southern-song-jiankang': '建康府',
  'capital:southern-song-linan': '临安府',
  'capital:southern-tang-nanjing': '江宁府',
  'capital:western-liao-balasagun': '虎思斡耳朵',
  'capital:western-xia-yinchuan': '兴庆府',
  'capital:wu-yang-yangzhou': '扬州',
  'capital:wuyue-hangzhou': '杭州',
  'capital:yiwu-dingzhou': '定州',
};

/** 已冻结正史页未见可靠时称、保留保守名并在 note 标「待核时称」的条目。 */
const PENDING_PERIOD_NAME = [
  'capital:jin-huining',
  'capital:wu-yang-yangzhou',
  'capital:western-xia-yinchuan',
  'capital:wuyue-hangzhou',
];

const capitals = loadCapitals().items.map((item) => item.value);
const WIKISOURCE_DIR = join(ROOT_DIR, 'data-raw', 'wikisource');

function hasModernName(name: string): string | undefined {
  const normalized = normalizeText(name);
  return MODERN_NAMES.find((modern) => normalized.includes(normalizeText(modern)));
}

function pinnedRevids(): Map<string, number> {
  const books = parse(
    readFileSync(join(ROOT_DIR, 'data-src', 'wikisource-books.yaml'), 'utf8'),
  ) as { title: string; pages: { name: string; revid?: number }[] }[];
  const out = new Map<string, number>();
  for (const book of books) {
    for (const page of book.pages) {
      if (typeof page.revid === 'number') out.set(`${book.title}·${page.name}`, page.revid);
    }
  }
  return out;
}

interface PrimarySource {
  locator: string;
  textBasis: string;
  quote: string;
}

function primarySources(sources: Record<string, unknown>[]): PrimarySource[] {
  return sources.flatMap((source) =>
    source.kind === 'primary' &&
    typeof source.locator === 'string' &&
    typeof source.textBasis === 'string' &&
    typeof source.quote === 'string'
      ? [{ locator: source.locator, textBasis: source.textBasis, quote: source.quote }]
      : [],
  );
}

function realIndex(): TerritoryIndex {
  return {
    schema: 'territory-hand/1',
    range: [907, 1369],
    pieces: [],
    missing: [],
    capitals: capitals.map((capital) => ({
      id: capital.id,
      regimeId: capital.regimeId,
      name: capital.name,
      from: capital.from,
      to: capital.to,
      lng: capital.lng,
      lat: capital.lat,
    })),
    tribal: [],
    regimes: [],
  } as unknown as TerritoryIndex;
}

describe('@m1 TR-95 capital period names', () => {
  it('@m1 locks the 29 display names (TR-96: 辽、楚按时称拆窗，杨吴金陵窗删去)', () => {
    expect(Object.fromEntries(capitals.map((capital) => [capital.id, capital.name]))).toEqual(
      EXPECTED_NAMES,
    );
  });

  it('@m1 no capital or place name contains a modern city/county name (either script)', () => {
    for (const capital of capitals) {
      expect(hasModernName(capital.name), capital.id).toBeUndefined();
    }
    for (const place of loadPlaces().items) {
      for (const segment of place.value.names) {
        expect(hasModernName(segment.name), `${place.value.id} ${segment.name}`).toBeUndefined();
      }
    }
  });

  it('@m1 every capital note says 今址近似 and keeps confidence low', () => {
    for (const capital of capitals) {
      expect(capital.note ?? '', capital.id).toContain('今址近似');
      expect(capital.confidence, capital.id).toBe('low');
    }
  });

  it('@m1 pending entries are marked 待核时称 in the note', () => {
    for (const id of PENDING_PERIOD_NAME) {
      const capital = capitals.find((item) => item.id === id);
      expect(capital?.note ?? '', id).toContain('待核时称');
    }
  });

  it('@m1 every capital cites a frozen official-history page by pinned revid', () => {
    const pinned = pinnedRevids();
    for (const capital of capitals) {
      const primaries = primarySources(capital.sources);
      expect(primaries.length, capital.id).toBeGreaterThan(0);
      for (const source of primaries) {
        const revid = Number(/^wikisource@(\d+)$/.exec(source.textBasis)?.[1]);
        expect(pinned.get(source.locator), `${capital.id} ${source.locator}`).toBe(revid);
      }
    }
  });

  it.skipIf(!existsSync(WIKISOURCE_DIR))(
    '@m1 every capital quote is found verbatim in the frozen page after stripping -{x}-',
    () => {
      for (const capital of capitals) {
        for (const source of primarySources(capital.sources)) {
          const [book, chapter] = source.locator.split('·');
          const file = join(WIKISOURCE_DIR, book!, `${chapter!}.txt`);
          const text = readFileSync(file, 'utf8').replace(/-\{([^}]*)\}-/g, '$1');
          expect(
            text.includes(source.quote),
            `${capital.id} ${source.locator} ${source.quote}`,
          ).toBe(true);
        }
      }
    },
  );
});

describe('@m1 TR-95 same-city handover dedupe', () => {
  const settlementOf = new Map(capitals.map((capital) => [capital.id, capital.settlementId]));

  it('@m1 960 Kaifeng shows exactly one point: Northern Song', () => {
    const shown = visibleCapitals(realIndex(), 960).filter(
      (capital) => settlementOf.get(capital.id) === 'settlement:kaifeng',
    );
    expect(shown.map((capital) => [capital.id, capital.name])).toEqual([
      ['capital:northern-song-bianliang', '开封府（东京）'],
    ]);
  });

  it('@m1 937 Jinling shows exactly one point: Southern Tang (TR-96: 杨吴金陵窗已删)', () => {
    const shown = visibleCapitals(realIndex(), 937).filter(
      (capital) => settlementOf.get(capital.id) === 'settlement:nanjing',
    );
    expect(shown.map((capital) => [capital.id, capital.name])).toEqual([
      ['capital:southern-tang-nanjing', '江宁府'],
    ]);
  });

  it('@m1 no settlement shows two capital points in any year 907–1368', () => {
    const index = realIndex();
    for (let year = 907; year <= 1368; year += 1) {
      const seen = new Map<string, string>();
      for (const capital of visibleCapitals(index, year)) {
        const settlement = settlementOf.get(capital.id)!;
        expect(seen.get(settlement), `${year} ${settlement} ${capital.id}`).toBeUndefined();
        seen.set(settlement, capital.id);
      }
    }
  });

  it('@m1 map and missing filters drop the old regime point in the handover year', () => {
    expect(JSON.stringify(capitalFilter(960))).toContain(
      JSON.stringify(['!=', ['get', 'id'], LATER_ZHOU_KAIFENG_ID]),
    );
    expect(JSON.stringify(missingFilter(960))).toContain(
      JSON.stringify(['!=', ['get', 'capitalId'], LATER_ZHOU_KAIFENG_ID]),
    );
    expect(JSON.stringify(capitalFilter(959))).not.toContain(LATER_ZHOU_KAIFENG_ID);
    expect(JSON.stringify(capitalFilter(937))).not.toContain('capital:wu-yang');
  });

  it('@m1 legend in 937 lists 杨吴扬州 and 南唐江宁府 (different cities, different regimes)', () => {
    const index = {
      ...realIndex(),
      regimes: [
        { id: 'regime:wu-yang', name: '吴', start: 902, end: 937 },
        { id: 'regime:southern-tang', name: '南唐', start: 937, end: 975 },
      ],
      borrows: [],
    } as unknown as TerritoryIndex;
    const byRegime = Object.fromEntries(
      regimesWithoutTerritory(index, 937).map((item) => [
        item.regimeId,
        item.capitals.map((capital) => capital.name),
      ]),
    );
    expect(byRegime).toEqual({ 'regime:wu-yang': ['扬州'], 'regime:southern-tang': ['江宁府'] });
  });
});

/**
 * TR-99 待核时称小批：南汉「兴王府」据新冻结《资治通鉴》卷270 改名（与旧五代史卷135 称帝年对照）；
 * 吴越「西府」、杨吴「江都府」、西夏「中兴府」改名年、金会宁 1115–1122 时称仍无正史 / 通鉴出处，不改；
 * places 北宋南京补「昇州」「江宁府」，937 金陵府 / 江宁府不再重叠。
 */
describe('@m1 TR-99 pending period names', () => {
  const byId = new Map(capitals.map((capital) => [capital.id, capital]));
  const places = new Map(loadPlaces().items.map(({ value }) => [value.id, value]));

  it('@m1 南汉 shows 兴王府 917–971, sourced from 资治通鉴 卷270 (revid 803281) and 旧五代史 卷135', () => {
    const capital = byId.get('capital:southern-han-guangzhou');
    expect(capital?.name).toBe('兴王府');
    expect([capital?.from, capital?.to]).toEqual([917, 971]);
    const quotes = (capital?.sources ?? []).map((source) => [
      source.locator,
      source.textBasis,
      source.quote,
    ]);
    expect(quotes).toContainEqual([
      '资治通鉴·卷270',
      'wikisource@803281',
      '兄隱曰烈宗襄皇帝。以廣州為興王府。',
    ]);
    expect(quotes).toContainEqual([
      '旧五代史·卷135',
      'wikisource@2692156',
      '梁貞明三年八月，陟乃僭號於廣州，國號大漢，偽改元為乾亨。',
    ]);
    expect(capital?.note ?? '').not.toContain('待核时称');
    const segments = places
      .get('settlement:guangzhou')!
      .names.map((segment) => [segment.name, segment.from, segment.to]);
    expect(segments).toEqual([['兴王府', 917, 971]]);
  });

  it('@m1 资治通鉴 卷270 is pinned in wikisource-books.yaml (revid + sha256)', () => {
    const books = parse(
      readFileSync(join(ROOT_DIR, 'data-src', 'wikisource-books.yaml'), 'utf8'),
    ) as { title: string; pages: { name: string; revid?: number; sha256?: string }[] }[];
    const page = books
      .find((book) => book.title === '资治通鉴')
      ?.pages.find((item) => item.name === '卷270');
    expect(page).toMatchObject({
      revid: 803281,
      sha256: '17eab6851eeea3558ef08237ce09779f944f5bef1fdf6e4cc939a6f3b7d3f164',
    });
  });

  it('@m1 吴越 / 杨吴 / 西夏 / 金会宁 keep their conservative names (no 正史 or 通鉴 source)', () => {
    expect(byId.get('capital:wuyue-hangzhou')?.name).toBe('杭州');
    expect(byId.get('capital:wu-yang-yangzhou')?.name).toBe('扬州');
    expect(byId.get('capital:western-xia-yinchuan')?.name).toBe('兴庆府');
    expect(byId.get('capital:jin-huining')?.name).toBe('會寧府');
    for (const id of [
      'capital:wuyue-hangzhou',
      'capital:wu-yang-yangzhou',
      'capital:western-xia-yinchuan',
      'capital:jin-huining',
    ]) {
      expect(byId.get(id)?.note ?? '', id).toContain('TR-99 复查');
    }
    const allNames = capitals.map((capital) => capital.name);
    for (const unsourced of ['西府', '江都府', '中兴府', '中興府', '皇帝寨']) {
      expect(
        allNames.some((name) => name.includes(unsourced)),
        unsourced,
      ).toBe(false);
    }
  });

  it('@m1 places: 北宋南京 昇州 976–1017 and 江宁府 1127–1128; 937 shows only 江宁府', () => {
    const segments = places
      .get('settlement:nanjing')!
      .names.map((segment) => [segment.name, segment.from, segment.to]);
    expect(segments).toEqual([
      ['金陵府', 920, 936],
      ['江宁府', 937, 975],
      ['昇州', 976, 1017],
      ['江宁府', 1127, 1128],
      ['建康府', 1129, 1279],
    ]);
    const at937 = segments.filter(([, from, to]) => Number(from) <= 937 && 937 <= Number(to));
    expect(at937).toEqual([['江宁府', 937, 975]]);
  });

  it('@m1 settlement:nanjing has no overlapping name periods (other places listed in OPEN_ISSUES TR-99)', () => {
    const segments = [...places.get('settlement:nanjing')!.names].sort((a, b) => a.from - b.from);
    for (let index = 1; index < segments.length; index += 1) {
      expect(segments[index]!.from > segments[index - 1]!.to, segments[index]!.name).toBe(true);
    }
  });

  it('@m1 OPEN_ISSUES quotes 新五代史 卷67 verbatim as 「東府」, not 『東府』', () => {
    const doc = readFileSync(join(ROOT_DIR, 'docs', 'OPEN_ISSUES.md'), 'utf8');
    expect(doc).not.toContain('『東府』');
    expect(doc).toContain('號越州為「東府」');
    const capital = byId.get('capital:wuyue-hangzhou');
    expect(capital?.note ?? '').not.toContain('『東府』');
  });
});

/**
 * TR-100：places 名称各段为闭区间，同一地点同一年只留一个名称（交界年留当年后生效之名）。
 * 开封 907/923/938/1127/1153、杭州 1129 原有同年双名，本批收紧前段止年。
 */
describe('@m1 TR-100 one place name per year', () => {
  const places = loadPlaces().items.map(({ value }) => value);
  const byId = new Map(places.map((place) => [place.id, place]));
  const segments = (id: string) =>
    byId.get(id)!.names.map((segment) => [segment.name, segment.from, segment.to]);

  it('@m1 every place in places.yaml has non-overlapping name periods', () => {
    const overlaps: string[] = [];
    for (const place of places) {
      const names = [...place.names].sort((a, b) => a.from - b.from);
      for (let index = 1; index < names.length; index += 1) {
        if (names[index]!.from <= names[index - 1]!.to)
          overlaps.push(`${place.id} ${names[index - 1]!.name}/${names[index]!.name}`);
      }
    }
    expect(overlaps).toEqual([]);
  });

  it('@m1 settlement:kaifeng keeps the later name in 907 / 923 / 938 / 1127 / 1153', () => {
    expect(segments('settlement:kaifeng')).toEqual([
      ['汴州', 780, 906],
      ['开封府（东都）', 907, 922],
      ['汴州（宣武军）', 923, 937],
      ['开封府（东京）', 938, 1126],
      ['汴京', 1127, 1152],
      ['南京（开封府）', 1153, 1234],
    ]);
    const nameAt = (year: number) =>
      segments('settlement:kaifeng')
        .filter(([, from, to]) => Number(from) <= year && year <= Number(to))
        .map(([name]) => name);
    expect([907, 923, 938, 1127, 1153].map(nameAt)).toEqual([
      ['开封府（东都）'],
      ['汴州（宣武军）'],
      ['开封府（东京）'],
      ['汴京'],
      ['南京（开封府）'],
    ]);
  });

  it('@m1 settlement:hangzhou shows only 临安府 in 1129', () => {
    expect(segments('settlement:hangzhou')).toEqual([
      ['杭州', 907, 1128],
      ['临安府', 1129, 1279],
    ]);
  });
});
