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
  WU_YANG_JINLING_ID,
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
  'capital:chu-ma-changsha': '潭州（长沙府）',
  'capital:dali-dali': '大理城',
  'capital:former-shu-chengdu': '成都府',
  'capital:goryeo-ganghwa': '江華島',
  'capital:jin-huining': '會寧府',
  'capital:jin-kaifeng-fu': '南京（开封府）',
  'capital:jin-zhongdu': '中都（大兴府）',
  'capital:jingnan-jiangling': '江陵府',
  'capital:khitan-liao-lindong': '上京临潢府',
  'capital:later-dali-dali': '大理城',
  'capital:later-jin-bianzhou': '汴州（东京）',
  'capital:later-liang-bianzhou': '汴州（开封府）',
  'capital:later-zhou-kaifeng': '开封府（东京）',
  'capital:northern-han-taiyuan': '太原府',
  'capital:northern-song-bianliang': '开封府（东京）',
  'capital:southern-han-guangzhou': '广州',
  'capital:southern-song-jiankang': '建康府',
  'capital:southern-song-linan': '临安府',
  'capital:southern-tang-nanjing': '江宁府',
  'capital:western-liao-balasagun': '虎思斡耳朵',
  'capital:western-xia-yinchuan': '兴庆府',
  'capital:wu-yang-nanjing': '金陵府',
  'capital:wu-yang-yangzhou': '扬州',
  'capital:wuyue-hangzhou': '杭州',
  'capital:yiwu-dingzhou': '定州',
};

/** 已冻结正史页未见可靠时称、保留保守名并在 note 标「待核时称」的条目。 */
const PENDING_PERIOD_NAME = [
  'capital:jin-huining',
  'capital:southern-han-guangzhou',
  'capital:wu-yang-yangzhou',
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
  it('@m1 locks the 28 display names', () => {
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

  it('@m1 937 Jinling shows exactly one point: Southern Tang', () => {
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
    expect(JSON.stringify(capitalFilter(937))).toContain(
      JSON.stringify(['!=', ['get', 'id'], WU_YANG_JINLING_ID]),
    );
    expect(JSON.stringify(missingFilter(937))).toContain(
      JSON.stringify(['!=', ['get', 'capitalId'], WU_YANG_JINLING_ID]),
    );
    expect(JSON.stringify(capitalFilter(960))).toContain(
      JSON.stringify(['!=', ['get', 'id'], LATER_ZHOU_KAIFENG_ID]),
    );
    expect(JSON.stringify(capitalFilter(936))).not.toContain(WU_YANG_JINLING_ID);
    expect(JSON.stringify(capitalFilter(938))).not.toContain(WU_YANG_JINLING_ID);
  });

  it('@m1 legend lists only the post-handover capital in 937', () => {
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
    expect(byRegime).toEqual({ 'regime:wu-yang': [], 'regime:southern-tang': ['江宁府'] });
  });
});
